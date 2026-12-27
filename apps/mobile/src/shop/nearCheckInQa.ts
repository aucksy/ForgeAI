/**
 * R-1208 (F221) task 3.11, QA builds only (design D10): check-in by location for the phone tests, with no real gym spot
 * and no real server. app/qa-plan.tsx calls it, for a link of its own:
 *
 *   mettleup://qa-plan?near=here                 the gym's spot is where this phone is now. Location must be allowed for
 *                                                the app before (in the phone's settings): this link never asks.
 *   mettleup://qa-plan?near=19.0760,72.8777      the gym's spot is there (latitude, longitude)
 *   &nearanswer=ok|already|planended|offline|off the server's answer to the visit is made up; `off` = SPOT_OFF, the owner
 *                                                turned check-in by location off; the made-up spot ends with it
 *   &nearanswer=slow                             the answer "ok" comes after 13 seconds, so "Saving your gym visit…" stays
 *   &nearwait=5                                  the second look comes after 5 seconds, not 10 minutes
 *   near=lost                                    every look ends with "cannot tell"
 *   &nearphone=no|rough|off|real                 what the phone allows is made up: nothing, a rough place, location is off;
 *                                                "Allow location" on the summary page ends it
 *   &nearshow=1                                  the page stays open: the test line, and the button "Measure now", which looks
 *                                                once (app/qa-plan.tsx). Without it the link goes straight back
 *   &nearday=new                                 today has no visit, no look and no waiting visit yet (kept, unlike the rest)
 *
 * The app must have a gym link and a signed-in member. Everything is in the memory only: a new start of the app ends it.
 * The spot can be the phone's own place, so it is never kept and never in a log. Any other build never sets a value.
 */
import { distanceM, type PhoneSays, type NearFix, type NearResult, type NearSent, type NearSpot } from './nearCheckIn';

type Point = Pick<NearSpot, 'lat' | 'lng'>;

const ANSWERS = ['ok', 'already', 'planended', 'offline', 'off', 'slow'] as const;
type QaAnswer = (typeof ANSWERS)[number];

/** What the phone allows, made up. */
export interface QaPhone {
  phone: PhoneSays;
  locationOn: boolean;
}
const PHONES: Readonly<Record<string, QaPhone | null>> = {
  no: { phone: 'no', locationOn: true },
  rough: { phone: 'rough', locationOn: true },
  off: { phone: 'exact', locationOn: false },
  real: null,
};

let point: Point | null = null;
let answer: QaAnswer | null = null;
let waitMs: number | null = null;
let phone: QaPhone | null = null;
let newDay = false;
let line: string | null = null;

/**
 * `isQaBuild` = isQaPlanBuild(): false takes every value away. True back = something was set, so the app must look
 * again. A word that it does not know changes nothing. Never throws.
 */
export async function setQaNear(p: Record<string, string | undefined>, isQaBuild: boolean): Promise<boolean> {
  if (!isQaBuild) {
    point = answer = waitMs = line = phone = null;
    newDay = false;
    return false;
  }
  let set = false;
  const said = ANSWERS.find((a) => a === p.nearanswer);
  if (said) {
    answer = said;
    set = true;
    console.log(`[QA] near: the made-up answer is ${said}`);
  }
  const seconds = /^\d{1,3}$/.test(p.nearwait ?? '') ? Number(p.nearwait) : 0;
  if (seconds > 0) {
    waitMs = seconds * 1000;
    set = true;
    console.log(`[QA] near: the second look comes after ${seconds} s`);
  }
  if (p.nearphone && Object.prototype.hasOwnProperty.call(PHONES, p.nearphone)) {
    phone = PHONES[p.nearphone];
    set = true;
    console.log(`[QA] near: the phone says ${p.nearphone}`);
  }
  if (p.nearday === 'new') {
    newDay = set = true;
    console.log('[QA] near: the day starts again');
  }
  if (p.near) {
    // No distance to such a spot = "cannot tell", whatever the phone says.
    const to = p.near === 'here' ? await whereNow() : p.near === 'lost' ? { lat: NaN, lng: NaN } : typed(p.near);
    if (to) {
      point = to;
      set = true;
      console.log('[QA] near: the made-up spot is set');
    } else if (p.near !== 'here') console.warn('[QA] near: "here" or two numbers with a comma are needed');
  }
  return set;
}

/** "19.0760,72.8777"; null when it is not a place. */
function typed(raw: string): Point | null {
  const m = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/.exec(raw);
  if (!m) return null;
  const to = { lat: Number(m[1]), lng: Number(m[2]) };
  return Math.abs(to.lat) <= 90 && Math.abs(to.lng) <= 180 ? to : null;
}

const HERE_MS = 12_000;

/** Where the phone is; null = not allowed, or no answer in 12 seconds. The log says which, never where. */
async function whereNow(): Promise<Point | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    timer = setTimeout(() => done(null), HERE_MS);
  });
  try {
    const L = await import('expo-location');
    if (!(await L.getForegroundPermissionsAsync()).granted) {
      console.warn("[QA] near: allow location for the app in the phone's settings first; this link does not ask");
      return null;
    }
    const p = await Promise.race([L.getCurrentPositionAsync({ accuracy: L.Accuracy.High, mayShowUserSettingsDialog: false }), late]);
    if (!p) console.warn('[QA] near: no answer of the phone in 12 seconds');
    return p && { lat: p.coords.latitude, lng: p.coords.longitude };
  } catch {
    console.warn('[QA] near: the phone could not say where it is'); // no details: its error can name the place
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** The made-up spot for the gym of now; null = the real one counts. */
export function qaNearSpot(code: string, gymName: string): NearSpot | null {
  return point && { code, gymName, ...point };
}

/** The gym refused a visit: its spot is wrong or off, so the made-up one ends too. */
export function endQaNearSpot(): void {
  point = null;
}

/** Below the 15 seconds after which the page says "when the internet is back". */
const SLOW_MS = 13_000;

/** The made-up answer to a visit, for "slow" a late one; null = the server is asked. */
export function qaNearAnswer(gymName: string, day: string): NearSent | Promise<NearSent> | null {
  if (!answer) return null;
  if (answer === 'offline') return { ok: false, error: { kind: 'offline' } };
  if (answer === 'off') return { ok: true, data: { ok: false, problem: 'SPOT_OFF' } };
  const sent: NearSent = { ok: true, data: { ok: true, alreadyIn: answer === 'already', gymName, day, planOk: answer !== 'planended' } };
  return answer === 'slow' ? new Promise((done) => setTimeout(() => done(sent), SLOW_MS)) : sent;
}

/** What the phone allows, made up; null = the phone is asked. */
export function qaNearPhone(): QaPhone | null {
  return phone;
}

/** "Allow location" was tapped: from now on the real phone counts. */
export function endQaNearPhone(): void {
  phone = null;
}

/** True once after nearday=new. */
export function takeQaNearNewDay(): boolean {
  const was = newDay;
  newDay = false;
  return was;
}

/** The wait before the second look; null = the real one. */
export function qaNearWaitMs(): number | null {
  return waitMs;
}

const WORDS: Record<NearResult['answer'], string> = { near: 'near', far: 'far', unsure: 'cannot tell' };

/** Notes a look for the line on the page qa-plan: metres to the nearest spot, never the place. */
export function noteQaNear(fix: NearFix | null, spots: readonly NearSpot[], result: NearResult['answer'], isQaBuild: boolean): void {
  if (!isQaBuild) return;
  const near = fix && spots.length > 0 ? Math.round(Math.min(...spots.map((s) => distanceM(fix, s)))) : NaN;
  const metres = Number.isFinite(near) ? `${near} m away` : null;
  const error = fix?.error == null ? 'error unknown' : `error ${Math.round(fix.error)} m`;
  line = `Test build: ${metres ? `${metres}, ${error}` : 'no position'}, ${WORDS[result]}`;
}

/** The test line on the page qa-plan; null in any other build, and before a look. */
export function qaNearLine(): string | null {
  return line;
}
