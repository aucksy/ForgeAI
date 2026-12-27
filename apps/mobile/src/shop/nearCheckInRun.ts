/**
 * R-1208 (F221), check-in by location at work (plan: openspec change checkin-by-location, design D6 and D9). The rules
 * and the words are in nearCheckIn.ts; this file asks the phone, keeps the six values, and sends the visit.
 *
 *  - It looks at the start of a workout and once more 10 minutes later, only while the app is in front. A look that the
 *    app leaves does not count.
 *  - The save makes the visit: a "near" look alone sends nothing. The save and the start never wait for this file, and
 *    nothing here can throw into them.
 *  - The place of the phone is compared here and then gone: it is not in the store, not kept, not sent, not in a log.
 *    So a failure of the location part is logged with fixed words only.
 *  - The phone's own question comes only after a tap of the member: on the sheet (NearCheckInHost.tsx), or on "Allow
 *    location" of the summary page (allowNear).
 *
 * test/shop/nearCheckInRun.test.ts holds it.
 */
import { AppState, Linking } from 'react-native';
import { create } from 'zustand';

import { getStoredAccount } from '@/cloud/accountMeta';
import { profileUnder18 } from '@/cloud/copySync';
import { getDb, getMeta, setMeta } from '@/db';
import { eraseMark } from '@/db/eraseMark';
import { inOneStep } from '@/db/oneStep';
import { enqueueWrite } from '@/db/writeQueue';
import { isDemoData } from '@/onboarding/db/dataActions';
import { isQaPlanBuild } from '@/plan/memberPlanStore';
import { useAccount } from '@/store/accountStore';
import { isCorrecting, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { gymLetGo, syncGymRemindersQuietly } from './gymActions';
import { apiCheckInNear, apiCheckinSpots } from './gymApi';
import { beginGymJob, GymJobStopped } from './gymJob';
import { useGymShop } from './gymStore';
import { onGymKnowsMember } from './membershipKept';
import {
  afterAnswer,
  askAfterSheet,
  askSeen,
  indiaDay,
  nearAnswer,
  nearIsFor,
  nearIsMine,
  offerOfPhone,
  scanOffer,
  shouldLook,
  spotsStillGood,
  type AskState,
  type LookState,
  type NearAsk,
  type NearFix,
  type NearLine,
  type NearResult,
  type NearSent,
  type NearSpot,
  type NearTry,
  type OfferKind,
  type PhoneSays,
  type NearWay,
} from './nearCheckIn';
import { endQaNearPhone, endQaNearSpot, noteQaNear, qaNearAnswer, qaNearPhone, qaNearSpot, qaNearWaitMs, takeQaNearNewDay } from './nearCheckInQa';
import { sendOfferDatesAgain } from './offerActions';

// ------------------------------------------------------------------ the six kept values (this phone only)

const NEAR_SPOTS_KEY = 'near_spots';
const NEAR_OWNER_KEY = 'near_owner';
const NEAR_ASK_KEY = 'near_ask';
const NEAR_TRY_KEY = 'near_try';
const NEAR_DAY_KEY = 'near_day';
const NEAR_WAIT_KEY = 'near_wait';
const NEAR_KEYS = [NEAR_SPOTS_KEY, NEAR_OWNER_KEY, NEAR_ASK_KEY, NEAR_TRY_KEY, NEAR_DAY_KEY, NEAR_WAIT_KEY] as const;
type NearKey = (typeof NEAR_KEYS)[number];

/** `code` = the gym of the "near" look. */
interface KeptTry extends NearTry {
  code: string | null;
}

/** A visit that waits for the gym's answer. `at` = the time of the "near" look, `day` its India day. */
interface WaitingVisit {
  day: string;
  at: number;
  code: string;
  key: string;
  startedAt: number;
}

/** The line on the summary page of the workout that started at `startedAt`; `day` = the India day of the look. */
export interface NearLineNow {
  startedAt: number;
  line: Exclude<NearLine, 'gone'>;
  gym: string;
  day: string;
}

export interface NearState extends Omit<AskState, 'workout'> {
  spots: readonly NearSpot[];
  /** When the gym last answered about its spot, also "none"; null = ask it. */
  spotsAt: number | null;
  tried: KeptTry | null;
  /** The India day on which the QR offer was on the screen. */
  saidDay: string | null;
  waiting: readonly WaitingVisit[];
  looking: boolean;
  /** `phone` and `locationOn` were read from the phone; before that they are only the start values. */
  phoneRead: boolean;
  line: NearLineNow | null;
  /** The QR offer on the summary page of the workout that started at `startedAt`. In the memory only. */
  offer: { startedAt: number; kind: OfferKind } | null;
  /** The app knows if this gym checks this member in by location, so the Gym tab can show its parts. */
  known: boolean;
}

const EMPTY = {
  spots: [],
  spotsAt: null,
  owner: null,
  ask: null,
  tried: null,
  newest: null,
  doneDay: null,
  saidDay: null,
  waiting: [],
  line: null,
  offer: null,
  known: false,
} satisfies Partial<NearState>;

export const useNearCheckIn = create<NearState>()(() => ({
  ...EMPTY,
  under18: false,
  demo: false,
  memberId: '',
  account: null,
  phone: 'no',
  locationOn: false,
  phoneRead: false,
  looking: false,
}));
const now = (): NearState => useNearCheckIn.getState();
const put = (p: Partial<NearState>): void => useNearCheckIn.setState(p);

type Kept = readonly [key: NearKey, value: unknown];

/**
 * Written in the app's one write queue, in the order of the calls; never into a phone that was erased meanwhile. More
 * than one value: all of them or none.
 */
function keep(...values: readonly Kept[]): Promise<void> {
  const mark = eraseMark();
  const write = async (): Promise<void> => {
    for (const [key, value] of values) await setMeta(key, value == null ? '' : JSON.stringify(value));
  };
  return enqueueWrite(async () => {
    if (mark === eraseMark()) await (values.length > 1 ? inOneStep(write) : write());
  }).catch((e: unknown) => console.warn('[ForgeErr] near check-in: could not keep', values.map(([key]) => key).join(), e));
}

function keepTry(tried: KeptTry | null): void {
  put({ tried });
  void keep([NEAR_TRY_KEY, tried]);
}
function keepWaiting(waiting: readonly WaitingVisit[]): void {
  put({ waiting });
  void keep([NEAR_WAIT_KEY, waiting]);
}
function keepSpots(spots: readonly NearSpot[], spotsAt: number | null): void {
  put({ spots, spotsAt });
  void keep([NEAR_SPOTS_KEY, { at: spotsAt, spots }]);
}

/** Test builds only: the made-up spot stands in the store, and is never kept. True = there is one. */
function qaSpot(): boolean {
  const link = linkNow();
  const spot = link && qaNearSpot(link.joinCode, link.gymName);
  if (spot) put({ spots: [spot], spotsAt: null });
  return spot != null;
}
function dayNow(): Kept {
  const s = now();
  return [NEAR_DAY_KEY, { done: s.doneDay, said: s.saidDay, newest: s.newest }];
}
function keepDay(p: Partial<Pick<NearState, 'doneDay' | 'saidDay' | 'newest'>>): void {
  put(p);
  void keep(dayNow());
}

/** Moves on when everything is forgotten: what was asked before that keeps nothing. */
let epoch = 0;
let loaded: Promise<void> | null = null;
let loadedMark = -1;

/** The kept values are in the store; read again after an erase. */
function ready(): Promise<void> {
  if (!loaded || loadedMark !== eraseMark()) {
    loadedMark = eraseMark();
    epoch += 1;
    loaded = load(epoch);
    loaded.catch(() => {
      loaded = null; // quiet: the caller logs it; the next call reads again
    });
  }
  return loaded;
}

async function load(mine: number): Promise<void> {
  put(EMPTY);
  const raw = [
    await getMeta(NEAR_SPOTS_KEY),
    await getMeta(NEAR_OWNER_KEY),
    await getMeta(NEAR_ASK_KEY),
    await getMeta(NEAR_TRY_KEY),
    await getMeta(NEAR_DAY_KEY),
    await getMeta(NEAR_WAIT_KEY),
  ];
  if (mine !== epoch) return;
  const [spots, owner, ask, tried, day, waiting] = raw.map(readKept);
  const gym = spots as { at?: number; spots?: NearSpot[] } | null;
  put({
    spots: gym?.spots ?? [],
    spotsAt: gym?.at ?? null,
    owner: owner as AskState['owner'],
    ask: ask as NearAsk | null,
    tried: tried as KeptTry | null,
    waiting: Array.isArray(waiting) ? (waiting as WaitingVisit[]) : [],
    ...keptDay(day),
  });
}

function readKept(raw: string | null): unknown {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null; // quiet: this file writes it, so only a damaged value; it counts as nothing kept
  }
}

function keptDay(v: unknown): Pick<NearState, 'doneDay' | 'saidDay' | 'newest'> {
  const d = v as { done?: string; said?: string; newest?: NearState['newest'] } | null;
  return { doneDay: d?.done ?? null, saidDay: d?.said ?? null, newest: d?.newest ?? null };
}

/**
 * 3.9: nothing of this gym stays on the phone; a gym that is there now is asked at once. `nobody` ("Delete my account"):
 * the gym link that stays belongs to nobody, so the next person who signs in does not become its owner; a new join
 * sets one again. Never throws.
 */
export async function forgetNearCheckIn(how?: { nobody: true }): Promise<void> {
  const link = linkNow();
  const owner: AskState['owner'] = how && link ? { memberId: link.memberId, account: null } : null;
  epoch += 1;
  running?.stop();
  put({ ...EMPTY, owner });
  // Everything else waits for `loaded`, so nothing of a new gym is written before the old values are gone.
  loaded = clearKept(owner);
  loadedMark = eraseMark();
  if (link) soon(allAgain);
  await loaded;
}

async function clearKept(owner: AskState['owner']): Promise<void> {
  const mark = eraseMark();
  try {
    // Read first: a database that is not open keeps nothing, and a write that fails makes every page read again.
    await getMeta(NEAR_OWNER_KEY);
    await enqueueWrite(async () => {
      if (mark !== eraseMark()) return;
      await inOneStep(async () => {
        for (const k of NEAR_KEYS) await setMeta(k, k === NEAR_OWNER_KEY && owner ? JSON.stringify(owner) : '');
      });
    });
  } catch (e) {
    console.warn('[ForgeErr] near check-in: could not forget the kept values', e);
  }
}

// ------------------------------------------------------------------ who holds the phone, and what the phone allows

const linkNow = () => useGymShop.getState().link;

/** Reads who is signed in, and notes the owner of the gym link. A link of another gym starts with nothing kept. */
async function readWho(): Promise<void> {
  const link = linkNow();
  if (!link) {
    put({ memberId: '', account: null });
    return;
  }
  const [account, under18, demo] = [(await getStoredAccount())?.userId ?? null, await profileUnder18(), await isDemoData()];
  if (linkNow()?.memberId !== link.memberId) return readWho();
  const kept = now().owner;
  if (kept && kept.memberId !== link.memberId) {
    await forgetNearCheckIn();
    return readWho();
  }
  put({ memberId: link.memberId, account, under18, demo });
  if (!now().owner && account && !demo) {
    const owner = { memberId: link.memberId, account };
    put({ owner });
    void keep([NEAR_OWNER_KEY, owner]);
  }
  // Nothing to wait for: this is not the person of the gym link, or the gym has answered in the 12 hours before.
  if (!nearIsMine(now()) || spotsStillGood(now().spotsAt, Date.now())) put({ known: true });
}

/** What the phone allows now. Only read, never asked; and only for a member who said "Continue". */
async function readPhone(): Promise<void> {
  if (!nearIsFor(now()) || now().ask == null) return;
  const { phone, locationOn } = await phoneNow();
  put({ phone, locationOn, phoneRead: true });
  const before = now().ask;
  const ask = askSeen(before, phone, indiaDay(Date.now()));
  if (ask !== before) {
    put({ ask });
    void keep([NEAR_ASK_KEY, ask]);
  }
}

async function phoneNow(): Promise<Pick<NearState, 'phone' | 'locationOn'>> {
  const made = qaNearPhone();
  if (made) return made;
  let phone: PhoneSays = 'no';
  let locationOn = false;
  try {
    const L = await import('expo-location');
    const p = await L.getForegroundPermissionsAsync();
    if (p.granted) phone = p.android?.accuracy === 'coarse' || p.ios?.accuracy === 'reduced' ? 'rough' : 'exact';
    locationOn = await L.hasServicesEnabledAsync();
  } catch {
    console.warn('[ForgeErr] near check-in: the location part of the phone gave no answer'); // no details: see the top
  }
  return { phone, locationOn };
}

// ------------------------------------------------------------------ the gym's spot

/** The server has no such function: nothing is asked or sent until the app asks the gym again (nearGymAsked). */
let missing = false;
let reading: { key: string; epoch: number; done: Promise<void> } | null = null;

/** The spot of the gym; after it the app knows if this gym checks in by location, also when the gym gave no answer. */
async function readSpots(): Promise<void> {
  const mine = epoch;
  const key = linkNow()?.memberKey;
  await askSpots();
  if (mine === epoch && key && linkNow()?.memberKey === key) put({ known: true });
}

/** Asks the gym only when its newest answer is not good any more (12 hours, D6). */
function askSpots(): Promise<void> {
  if (qaSpot()) return Promise.resolve();
  const key = linkNow()?.memberKey;
  if (!key || missing || !nearIsMine(now()) || spotsStillGood(now().spotsAt, Date.now())) return Promise.resolve();
  const mine = epoch;
  if (reading?.key === key && reading.epoch === mine) return reading.done;
  const stillMine = beginGymJob(key);
  const job = async (): Promise<void> => {
    const r = await apiCheckinSpots(key);
    await stillMine();
    if (mine !== epoch) return;
    if (r.ok) keepSpots(r.data, Date.now());
    else if ('missing' in r) serverHasNone();
    // No answer: the kept spot stays, and the next one who needs it asks again. A key that the gym no longer knows is seen by the app's own gym check.
  };
  const done = job()
    .catch(quietStop)
    .finally(() => {
      if (reading?.done === done) reading = null;
    });
  reading = { key, epoch: mine, done };
  return done;
}

function serverHasNone(): void {
  missing = true;
  keepSpots([], null);
}

function quietStop(e: unknown): void {
  if (!(e instanceof GymJobStopped)) console.warn('[ForgeErr] near check-in', e);
}

/** Waits for `job`, at most `ms`. */
async function within<T>(job: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => done(null), ms);
  });
  try {
    return await Promise.race([job, late]);
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------ the look (D6)

const SPOTS_MS = 4_000;
const LOOK_MS = 12_000;
const SECOND_LOOK_MS = 10 * 60_000;

/** A finished look. `code` = the gym, when it was near. */
interface Seen {
  at: number;
  answer: NearResult['answer'];
  code: string | null;
}
let running: { startedAt: number; done: Promise<Seen | null>; stop: () => void } | null = null;
let secondLook: ReturnType<typeof setTimeout> | undefined;

const inFront = (): boolean => AppState.currentState === 'active';

function workoutNow(): LookState['workout'] {
  const w = useActiveWorkout.getState();
  return w.active && w.startedAt != null ? { startedAt: w.startedAt, correcting: isCorrecting(w) } : null;
}

/** Reads everything again and looks when it is time. */
async function step(): Promise<void> {
  clearTimeout(secondLook);
  await ready();
  if (!linkNow()) return;
  await readWho();
  qaSpot();
  // Also with no workout: a yes that is seen on a later day is not "for one time only".
  await readPhone();
  if (!workoutNow()) return;
  const w = workoutNow();
  if (!w || running) return;
  const at = Date.now();
  const secondWaitMs = qaNearWaitMs() ?? SECOND_LOOK_MS;
  const state: LookState = { ...now(), workout: w, inFront: inFront(), secondWaitMs };
  if (shouldLook(state, at)) {
    look(w.startedAt, state.spots);
    return;
  }
  // The second look, when the first one is done and was not near. Back in front, `step` runs anyway.
  const tried = now().tried;
  const newest = now().newest;
  if (tried?.startedAt !== w.startedAt || tried.looks !== 1 || tried.nearAt != null || !newest) return;
  const wait = newest.at + secondWaitMs - at;
  clearTimeout(secondLook);
  if (wait > 0) secondLook = setTimeout(() => soon(step), wait);
}

function look(startedAt: number, spots: readonly NearSpot[]): void {
  let stop = (): void => undefined;
  const left = new Promise<'left'>((done) => {
    stop = () => done('left');
  });
  const sub = AppState.addEventListener('change', (s) => {
    if (s !== 'active') stop();
  });
  const mine = epoch;
  const job = async (): Promise<Seen | null> => {
    try {
      const r = await Promise.race([within(whereAmI(spots), LOOK_MS), left]);
      // Only a look that ended in front counts, and only while nothing was forgotten.
      if (r === 'left' || !inFront() || mine !== epoch) return null;
      const seen: Seen = { at: Date.now(), answer: r?.answer ?? 'unsure', code: r?.answer === 'near' ? r.code : null };
      const isNear = seen.answer === 'near';
      const { tried, ask } = now();
      put({ newest: { at: seen.at, answer: seen.answer } });
      // A new workout has its own try by now: the look of the old one is not used for it.
      if (!tried || tried.startedAt === startedAt) {
        const unsure = seen.answer === 'unsure' || tried?.unsure === true;
        put({ tried: { startedAt, looks: (tried?.looks ?? 0) + 1, nearAt: isNear ? seen.at : null, unsure, code: seen.code } });
      }
      if (isNear && ask) put({ ask: { ...ask, nearOnce: true } });
      void keep(dayNow(), [NEAR_TRY_KEY, now().tried], [NEAR_ASK_KEY, now().ask]);
      return seen;
    } finally {
      sub.remove();
      running = null;
      put({ looking: false });
      soon(step);
    }
  };
  put({ looking: true });
  running = { startedAt, stop, done: job() };
}

/** Compares the place of the phone with the spots. The place stays inside this function. */
async function whereAmI(spots: readonly NearSpot[]): Promise<NearResult> {
  try {
    const L = await import('expo-location');
    const kept = compare(await L.getLastKnownPositionAsync({ maxAge: 30_000, requiredAccuracy: 50 }), spots);
    if (kept.answer === 'near') return kept;
    // `mayShowUserSettingsDialog` false: Android shows no box of its own.
    return compare(await L.getCurrentPositionAsync({ accuracy: L.Accuracy.High, mayShowUserSettingsDialog: false }), spots);
  } catch {
    console.warn('[ForgeErr] near check-in: the phone could not say where it is'); // no details: see the top
    return { answer: 'unsure' };
  }
}

function compare(p: { coords: { latitude: number; longitude: number; accuracy: number | null }; mocked?: boolean } | null, spots: readonly NearSpot[]): NearResult {
  const fix: NearFix | null = p && { lat: p.coords.latitude, lng: p.coords.longitude, error: p.coords.accuracy, mocked: p.mocked === true };
  const result = nearAnswer(fix, spots, isQaPlanBuild());
  noteQaNear(fix, spots, result.answer, isQaPlanBuild());
  return result;
}

// ------------------------------------------------------------------ the start of a workout

async function workoutStarted(startedAt: number): Promise<void> {
  await ready();
  if (!linkNow()) return;
  await readWho();
  // The app was killed and opened again in this workout: its looks still count.
  if (now().tried?.startedAt !== startedAt) {
    await lookBack();
    if (workoutNow()?.startedAt !== startedAt) return;
    if (nearIsMine(now())) keepTry({ startedAt, looks: 0, nearAt: null, code: null });
    await within(readSpots(), SPOTS_MS);
  }
  await step();
  await sendWaiting();
}

/** The app was killed after a save and before the send: the visit of that saved workout is made now. */
async function lookBack(): Promise<void> {
  const t = now().tried;
  if (!t || t.nearAt == null || workoutNow()?.startedAt === t.startedAt) return;
  const saved = await getDb().getFirstAsync<{ id: string }>('SELECT id FROM workout_sessions WHERE started_at = ? LIMIT 1', [t.startedAt]);
  if (saved && now().tried?.startedAt === t.startedAt) makeVisit(t.startedAt, { at: t.nearAt, code: t.code });
}

// ------------------------------------------------------------------ the save makes the visit

const KEEP_MS = 48 * 3_600_000;
const MOST_WAITING = 3;

/**
 * The workout that started at `startedAt` was saved (app/session/active.tsx, onFinish). Gives nothing back, never
 * throws and is never waited for: the save is done before this.
 */
export function nearWorkoutSaved(startedAt: number | null): void {
  try {
    if (startedAt == null || !linkNow()) return;
    const its = running?.startedAt === startedAt ? running : null;
    const s = now();
    const at = s.tried?.startedAt === startedAt ? s.tried.nearAt : null;
    // At once, from what is known now; the checks come after it. A look that still runs says nothing yet.
    if (at != null && nearIsMine(s) && s.doneDay !== indiaDay(at)) showLine(startedAt, 'saving', at);
    void afterSave(startedAt, its?.done ?? null)
      .catch(quietStop)
      .finally(() => {
        if (now().line?.startedAt === startedAt && now().line?.line === 'saving') put({ line: null });
      });
  } catch (e) {
    console.warn('[ForgeErr] near check-in: after the save', e);
  }
}

async function afterSave(startedAt: number, its: Promise<Seen | null> | null): Promise<void> {
  const seen = await its;
  await ready();
  // Who is signed in is read again: another person's save sends nothing for the owner of the link.
  await readWho();
  const t = now().tried?.startedAt === startedAt ? now().tried : null;
  const near = t?.nearAt != null ? { at: t.nearAt, code: t.code } : seen?.answer === 'near' ? seen : null;
  const made = near != null && makeVisit(startedAt, near);
  if (now().tried?.startedAt === startedAt) keepTry(null);
  if (!near) await offerScan(startedAt, t);
  if (!made) return;
  showLine(startedAt, 'saving', near.at);
  await sendWaiting();
  // A send that was already on its way when this visit came may have ended without it.
  if (now().line?.startedAt === startedAt && now().line?.line === 'saving') await sendWaiting();
}

/** No look was near: does the summary page offer the QR scan (D8)? `tried` = the looks of this workout. */
async function offerScan(startedAt: number, tried: NearTry | null): Promise<void> {
  await readPhone();
  // The next workout runs already: the page is gone.
  if (workoutNow()) return;
  const kind = scanOffer(now(), tried, Date.now());
  if (kind) put({ offer: { startedAt, kind } });
}

/** Puts the visit with the waiting ones. False = there is none: not this person, too old, or the day is done. */
function makeVisit(startedAt: number, near: { at: number; code: string | null }): boolean {
  const s = now();
  const key = linkNow()?.memberKey;
  const day = indiaDay(near.at);
  if (!key || !near.code || !nearIsMine(s) || s.doneDay === day || Date.now() - near.at > KEEP_MS) return false;
  const others = s.waiting.filter((v) => v.day !== day);
  // The first time of a day stays; the line follows the newest workout.
  const first = s.waiting.find((v) => v.day === day) ?? { day, at: near.at, code: near.code, key };
  keepWaiting([...others, { ...first, startedAt }].sort((a, b) => a.at - b.at).slice(-MOST_WAITING));
  if (s.tried?.startedAt === startedAt) keepTry(null);
  return true;
}

function showLine(startedAt: number, line: NearLine, at: number): void {
  if (line === 'gone') put({ line: null });
  else put({ line: { startedAt, line, gym: linkNow()?.gymName ?? '', day: indiaDay(at) } });
}

// ------------------------------------------------------------------ the send (D9)

/** The page says "when the internet is back" after this, also when the call still runs. */
const LINE_MS = 15_000;
let sending: Promise<void> | null = null;
let again: ReturnType<typeof setTimeout> | undefined;

/** Sends the waiting visits, the oldest first; one sender at a time. Never throws. */
function sendWaiting(): Promise<void> {
  sending ??= (async () => {
    clearTimeout(again);
    await ready();
    while (!missing && now().waiting.length > 0 && nearIsMine(now())) {
      if (!(await sendOne(now().waiting[0]))) break;
    }
  })()
    .catch(quietStop)
    .finally(() => {
      sending = null;
    });
  return sending;
}

/** True = go on with the next one. */
async function sendOne(v: WaitingVisit): Promise<boolean> {
  const drop = (): void => keepWaiting(now().waiting.filter((x) => x.day !== v.day));
  const line = (to: NearLine): void => {
    if (now().line?.startedAt === v.startedAt) showLine(v.startedAt, to, v.at);
  };
  const link = linkNow();
  const age = Date.now() - v.at;
  if (link?.memberKey !== v.key || age > KEEP_MS) {
    drop();
    line('gone');
    return true;
  }
  const mine = epoch;
  const stillMine = beginGymJob(v.key);
  const slow = setTimeout(() => line('waiting'), LINE_MS);
  let sent: NearSent;
  try {
    const made = qaNearAnswer(link.gymName, v.day);
    sent = made ? await made : await apiCheckInNear(v.key, v.code, Math.max(0, age) / 60_000);
  } catch (e) {
    console.warn('[ForgeErr] near check-in: the send', e);
    sent = { ok: false, error: { kind: 'other' } };
  } finally {
    clearTimeout(slow);
  }
  const next = afterAnswer(sent);
  if (next.letGo) {
    // Only the gym whose key was sent; its own steps then forget the six values.
    gymLetGo(v.key);
    return false;
  }
  await stillMine();
  if (mine !== epoch) return false;
  if (next.featureOff) serverHasNone();
  if (next.dayDone) {
    // A late answer for an earlier day never sets the finished day back.
    if ((now().doneDay ?? '') <= v.day) keepDay({ doneDay: v.day });
  }
  if (next.spotAgain) spotIsWrong(v.startedAt);
  if (!next.keep) drop();
  line(next.line);
  if (next.reminders) syncGymRemindersQuietly();
  if (next.datesAgain) void sendOfferDatesAgain(link).catch((e: unknown) => console.warn('[ForgeErr] near check-in: the offer dates', e));
  if (next.retryMs != null) {
    clearTimeout(again);
    again = setTimeout(() => {
      if (inFront()) void sendWaiting();
    }, next.retryMs);
  }
  return !next.keep;
}

/**
 * The gym refused a visit at its own spot: this phone's copy is wrong. So it goes at once, and with it the look, and the
 * Gym tab has "Check in" again. The page of that workout offers the QR scan, once a day like every offer.
 */
function spotIsWrong(startedAt: number): void {
  endQaNearSpot();
  keepSpots([], null);
  if (now().line?.startedAt === startedAt && now().saidDay !== indiaDay(Date.now())) put({ offer: { startedAt, kind: 'not-asked' } });
  void readSpots().catch(quietStop);
}

// ------------------------------------------------------------------ what the rest of the app tells this file

/** Another gym, another person, or the gym was asked: its spot when that is due, the waiting visits, and a look. */
async function allAgain(): Promise<void> {
  await ready();
  if (!linkNow()) return;
  await readWho();
  if (takeQaNearNewDay()) {
    keepWaiting([]);
    keepDay({ doneDay: null, saidDay: null, newest: null });
  }
  await readSpots();
  await sendWaiting();
  await step();
}

/** The app has just asked the gym (gymActions.checkGymNow). Never throws. */
export async function nearGymAsked(): Promise<void> {
  missing = false;
  await allAgain().catch(quietStop);
}

/** The gym knows this member since now: a "no spot" from before may have been about a person that it did not know. */
async function gymKnowsMember(): Promise<void> {
  await ready();
  await reading?.done;
  if (now().spots.length === 0) put({ spotsAt: null });
  await allAgain();
}

/** A QR scan on this phone worked, new or already in: this day has its visit, and the offer to scan goes. */
export function nearGymScanned(): void {
  put({ offer: null });
  soon(async () => {
    await ready();
    keepDay({ doneDay: indiaDay(Date.now()) });
  });
}

// ------------------------------------------------------------------ what the screens tell this file

/** "Continue" on the sheet, and the phone has had its own question already. Never throws. */
export async function nearSheetAnswered(): Promise<void> {
  try {
    await ready();
    const mine = epoch;
    const says = await phoneNow();
    if (mine !== epoch || !nearIsFor(now())) return;
    const ask = askAfterSheet(now().ask, says.phone, indiaDay(Date.now()));
    put({ ...says, phoneRead: true, ask });
    void keep([NEAR_ASK_KEY, ask]);
    soon(step);
  } catch (e) {
    quietStop(e);
  }
}

/** The QR offer is on the screen now: not again on this India day, and 'far' at most 3 times ever. */
export function noteNearSaid(): void {
  const today = indiaDay(Date.now());
  const { offer, ask, saidDay } = now();
  if (saidDay === today) return;
  put({ saidDay: today });
  if (offer?.kind === 'far' && ask) put({ ask: { ...ask, farSaid: (ask.farSaid ?? 0) + 1 } });
  void keep(dayNow(), [NEAR_ASK_KEY, now().ask]);
}

/** "Allow location" on the summary page: the phone's own question, or its settings page when it asks no more. Never throws. */
export async function allowNear(): Promise<void> {
  endQaNearPhone();
  let settings = false;
  try {
    const L = await import('expo-location');
    // The phone's question takes the app out of front. It did not: the phone asks no more, so its settings page opens.
    let asked = false;
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') asked = true;
    });
    try {
      const p = await L.requestForegroundPermissionsAsync();
      settings = !p.granted && !p.canAskAgain && !asked;
    } finally {
      sub.remove();
    }
  } catch {
    console.warn('[ForgeErr] near check-in: the phone could not ask about location'); // no details: see the top
  }
  try {
    if (settings) await Linking.openSettings();
    await offerAgain();
  } catch (e) {
    console.warn('[ForgeErr] near check-in: after "Allow location"', e);
  }
}

/** The phone's settings may have changed: an offer that stands because of them says what is true now. */
async function offerAgain(): Promise<void> {
  const offer = now().offer;
  if (!offer || offer.kind === 'not-asked' || offer.kind === 'not-found' || offer.kind === 'far') return;
  await readPhone();
  const kind = offerOfPhone(now());
  if (now().offer === offer && kind !== offer.kind) put({ offer: { ...offer, kind } });
}

/** Runs it after what happens now; a failure is logged and goes no further. */
function soon(job: () => Promise<void>): void {
  setTimeout(() => void job().catch(quietStop), 0);
}

/** The start time of the workout that runs, or null; the listener below hears every tick of a set, so it stays cheap. */
let workoutSeen: number | null = null;
function seeWorkout(): void {
  try {
    const w = workoutNow();
    const startedAt = w && !w.correcting ? w.startedAt : null;
    if (startedAt === workoutSeen) return;
    workoutSeen = startedAt;
    if (startedAt == null) return;
    put({ offer: null });
    soon(() => workoutStarted(startedAt));
  } catch (e) {
    console.warn('[ForgeErr] near check-in: the start of a workout', e);
  }
}

let started = false;

/** The root layout, once the database is open and the phone is set up. Safe to call again. Never throws. */
export function startNearCheckIn(): void {
  if (started) return;
  started = true;
  const backInFront = async (): Promise<void> => {
    await offerAgain();
    await step();
    await sendWaiting();
  };
  soon(async () => {
    await ready();
    if (linkNow()) await readWho();
    // Asked here too: with no internet the app's own gym check ends before it comes to the spot, and the Gym tab would wait.
    void readSpots().catch(quietStop);
    await lookBack();
    await sendWaiting();
  });
  useActiveWorkout.subscribe(seeWorkout);
  seeWorkout();
  AppState.addEventListener('change', (s) => {
    if (s === 'active') soon(backInFront);
  });
  useGymShop.subscribe((s, before) => {
    if (s.link?.memberKey === before.link?.memberKey) return;
    put({ known: false, offer: null });
    soon(allAgain);
  });
  useAccount.subscribe((s, before) => {
    if (s.account?.userId !== before.account?.userId) soon(allAgain);
  });
  onGymKnowsMember(() => soon(gymKnowsMember));
  void import('@react-native-community/netinfo')
    .then((m) => {
      let reachable = false;
      m.default.addEventListener((state) => {
        const is = state.isInternetReachable === true;
        if (is && !reachable) void sendWaiting();
        reachable = is;
      });
    })
    .catch((e: unknown) => console.warn('[ForgeErr] near check-in: could not watch the internet', e));
}

/**
 * How does this member check in at a gym with check-in by location? 'save' = a saved workout does it, 'scan' = by hand,
 * because the phone does not share its exact place (or was not asked yet); null = this gym has no such check-in for this
 * person. For the gym reminders, which are also set in the background, where startNearCheckIn has not run: so the kept
 * values are read first. Rejects when the phone cannot read them.
 */
export async function nearForReminder(): Promise<NearWay | null> {
  await ready();
  await readWho();
  if (!nearIsFor(now())) return null;
  if (now().ask == null) return 'scan';
  await readPhone();
  return offerOfPhone(now()) === 'allowed' ? 'save' : 'scan';
}

/**
 * Test builds only: "Measure now" on the page qa-plan (design D10, the walk of task 0.3). One look at the phone's place,
 * the same as in a workout, for the test line of noteQaNear. It makes no visit and keeps nothing. Never throws.
 */
export async function measureNearQa(): Promise<void> {
  if (!isQaPlanBuild()) return;
  try {
    await ready();
    qaSpot();
    // The line of an earlier look goes first: a phone that gives no answer now must not read "near".
    noteQaNear(null, [], 'unsure', true);
    await within(whereAmI(now().spots), LOOK_MS);
  } catch (e) {
    quietStop(e);
  }
}
