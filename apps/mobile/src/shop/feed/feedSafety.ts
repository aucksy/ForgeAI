/**
 * F153 Gym feed: report, block and unblock (design D1.4 and D2.4).
 *
 *  - A report: a reported post leaves the phone at once and never comes back. Without internet the report waits on the phone and
 *    goes at the next start, return or question of Feed. The server counts the same report one time, so a second send does no harm.
 *    After a switch-off the server takes no report of this member any more, so the reports that wait go first (`reportsFirst`).
 *  - A block: the person leaves every page at once, before the server answers; a fault brings them back and says so. The other
 *    person is never told.
 *  - A block taken back: the next look at Feed, a profile or the ranking asks the server again.
 */
import { askConfirm } from '@/components/ui/confirmStore';

import { refreshErrorText } from '../gym';
import { beginGymJob, GymJobStopped } from '../gymJob';
import { termsPaused } from '../termsReask';
import { feedWithout } from './feedAnswer';
import { apiFeedBlock, apiFeedReport, apiFeedUnblock, type FeedCall } from './feedApi';
import { feedFaces } from './feedFaces';
import { askFeed, look, without } from './feedLive';
import { useFeedNow } from './feedNow';
import { FEED_REPORTED_MAX, FEED_REPORTS_MAX, useFeedStore, type FeedStore } from './feedStore';
import type { FeedBlocked, FeedReport, FeedReportAnswer } from './feedTypes';
import { FEED_WORDS } from './feedWords';

/** A report that cannot be sent for so long is dropped: its post is old news. */
const REPORT_DAYS_MS = 7 * 86_400_000;
const RETRY_MS = 60_000;
const TRIES = 3;
const NONE: ReadonlySet<number> = new Set();

const S = (): FeedStore => useFeedStore.getState();
const made = (): boolean => useFeedNow.getState().sample;
/** Only a member who shares and has no new terms to agree to. */
const mayAct = (): boolean => S().on === true && !termsPaused();
const quiet = (what: string) => (e: unknown): void => {
  if (!(e instanceof GymJobStopped)) console.warn(`[feed] ${what}`, e);
};

/** Test builds: the made-up feed without a person or a post. */
function madeWithout(people: ReadonlySet<number>, posts: ReadonlySet<number>): void {
  useFeedNow.setState((s) => ({
    view: s.view?.kind === 'on' ? { ...s.view, list: feedWithout(s.view.list, people, posts)! } : s.view,
    persons: Object.fromEntries(Object.entries(s.persons).map(([k, a]) => [k, people.has(Number(k)) ? { state: 'closed' as const } : a.state === 'on' ? { ...a, list: a.list.filter((r) => !posts.has(r.id)) } : a])),
  }));
}

// ------------------------------------------------------------------ report

const said = new WeakMap<FeedReport, FeedReportAnswer>();
let fails = 0;
let offline = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function sendAll(): Promise<void> {
  const gym = await look();
  // Also while a switch-off waits: until the server has heard it, the member shares there.
  if (!gym || termsPaused() || !(S().on === true || S().offWaiting)) return;
  const still = beginGymJob(gym.key);
  const tried = new Set<FeedReport>();
  let failed = false;
  offline = false;
  for (;;) {
    await still();
    const x = S().reports.find((r) => !tried.has(r));
    if (!x) break;
    tried.add(x);
    const { epoch } = S();
    const old = Date.now() - x.at > REPORT_DAYS_MS;
    const r = old ? null : await apiFeedReport(gym.key, x);
    await still();
    if (S().epoch !== epoch) return;
    if (r && !r.ok && r.why !== 'INVALID') {
      failed = true;
      offline = r.why === 'offline';
      if (offline) break;
      continue;
    }
    if (r?.ok) said.set(x, r.data);
    useFeedStore.setState((s) => ({ reports: s.reports.filter((y) => y !== x) }));
  }
  fails = failed ? fails + 1 : 0;
  clearTimeout(timer);
  if (failed && fails < TRIES) timer = setTimeout(() => void sendReports(), RETRY_MS);
}

let running: Promise<void> | null = null;
/** The reports that wait. One run at a time. Never throws. */
export function sendReports(): Promise<void> {
  running ??= sendAll()
    .catch(quiet('the reports were not sent'))
    .finally(() => {
      running = null;
    });
  return running;
}

/**
 * Before the switch-off goes to the server. false = no internet: the switch-off waits together with the reports. A fault of the
 * server holds the switch-off for two tries only; what is left then stays on the phone and goes when the member shares again.
 * Never throws.
 */
export async function reportsFirst(): Promise<boolean> {
  if (running) await running;
  for (let i = 0; i < 2 && S().reports.length > 0; i += 1) {
    await sendReports();
    if (offline && S().reports.length > 0) return false;
  }
  return true;
}

/** A tap on a reason. The answer of the server; null = it has not heard the report yet, and it goes later. */
export async function reportFeed(about: Pick<FeedReport, 'kind' | 'id' | 'reason'>): Promise<FeedReportAnswer | null> {
  const { kind, id, reason } = about;
  if (made()) {
    if (kind === 'post') madeWithout(NONE, new Set([id]));
    return 'saved';
  }
  const x: FeedReport = { kind, id, reason, at: Date.now() };
  useFeedStore.setState((s) => ({
    reports: [...s.reports.filter((r) => r.kind !== kind || r.id !== id), x].slice(-FEED_REPORTS_MAX),
    reported: kind === 'post' ? [id, ...s.reported.filter((p) => p !== id)].slice(0, FEED_REPORTED_MAX) : s.reported,
  }));
  fails = 0;
  // A run that is at its end may not have seen this one.
  await sendReports();
  if (!said.has(x) && S().reports.includes(x) && fails === 0) await sendReports();
  return said.get(x) ?? null;
}

// ------------------------------------------------------------------ block

const say = (title: string): void => void askConfirm({ title, confirmLabel: FEED_WORDS.state.gotIt, notice: true });
const faultWords = (why: string): string => refreshErrorText({ kind: why === 'offline' ? 'offline' : 'timeout' }, false);

/** After the yes to "Block <name>?". Never throws. */
export async function blockPerson(person: number): Promise<void> {
  const out = new Set([person]);
  if (made()) return madeWithout(out, NONE);
  if (S().away.some((x) => x.person === person && x.at == null)) return;
  const others = (s: FeedStore) => s.away.filter((x) => x.person !== person);
  useFeedStore.setState((s) => ({ away: [...others(s), { person, at: null }] }));
  const back = (): void => void useFeedStore.setState((s) => ({ away: others(s) }));
  let { epoch } = S();
  try {
    const gym = await look();
    epoch = S().epoch;
    let r: Awaited<ReturnType<typeof apiFeedBlock>> = { ok: false, why: 'failed' };
    if (gym && mayAct()) {
      const still = beginGymJob(gym.key);
      r = await apiFeedBlock(gym.key, person);
      await still();
    }
    // Switched off or emptied meanwhile: nobody shows any more.
    if (S().epoch !== epoch) return;
    if (!r.ok) {
      back();
      say(r.why === 'FULL' ? FEED_WORDS.block.full : faultWords(r.why));
      // The feed is closed for this member by now: Feed says why.
      if (r.why === 'CLOSED') void askFeed(true);
      return;
    }
    const at = Date.now();
    useFeedStore.setState((s) => ({
      ...without(s, out, out, NONE),
      away: [...others(s), { person, at }],
      changedAt: at,
      profiles: { ...s.profiles, [String(person)]: { answer: { state: 'closed' }, at, asked: at } },
    }));
    await feedFaces.tidy([{ person, photoV: null }]);
    if (r.data === 'gone') say(FEED_WORDS.state.gone);
  } catch (e) {
    back();
    if (e instanceof GymJobStopped) return;
    quiet('the block was not made')(e);
    say(faultWords('failed'));
  }
}

/** "Blocked people": the list; with `block` that one is taken back first. Never throws. */
export async function readBlocked(block: number | null): Promise<FeedCall<FeedBlocked[]>> {
  if (made()) return { ok: true, data: [] };
  try {
    const gym = await look();
    if (!gym) return { ok: false, why: 'failed' };
    const still = beginGymJob(gym.key);
    const r = await apiFeedUnblock(gym.key, block);
    await still();
    // Who came back is known only to the server: every answer on the phone is old now.
    if (r.ok && block != null) useFeedStore.setState((s) => ({ changedAt: Date.now(), away: s.away.filter((x) => x.at == null), profiles: {} }));
    return r;
  } catch (e) {
    quiet('the blocked people were not read')(e);
    return { ok: false, why: 'failed' };
  }
}
