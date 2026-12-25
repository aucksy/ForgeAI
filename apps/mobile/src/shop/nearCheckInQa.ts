/**
 * R-1208 (F221) task 3.11, QA builds only (design D10): check-in by location for the phone tests, with no real gym spot
 * and no real server. app/qa-plan.tsx calls it, for a link of its own:
 *
 *   mettleup://qa-plan?near=here                 the gym's spot is where this phone is now. Location must be allowed for
 *                                                the app before (in the phone's settings): this link never asks.
 *   mettleup://qa-plan?near=19.0760,72.8777      the gym's spot is there (latitude, longitude)
 *   &nearanswer=ok|already|planended|offline|off the server's answer to the visit is made up; `off` = SPOT_OFF, the owner
 *                                                turned check-in by location off
 *   &nearwait=5                                  the second look comes after 5 seconds, not 10 minutes
 *
 * The app must have a gym link and a signed-in member. Everything is in the memory only: a new start of the app ends it.
 * The spot can be the phone's own place, so it is never kept and never in a log. Any other build never sets a value.
 */
import { distanceM, type NearFix, type NearResult, type NearSent, type NearSpot } from './nearCheckIn';

type Point = Pick<NearSpot, 'lat' | 'lng'>;

const ANSWERS = ['ok', 'already', 'planended', 'offline', 'off'] as const;
type QaAnswer = (typeof ANSWERS)[number];

let point: Point | null = null;
let answer: QaAnswer | null = null;
let waitMs: number | null = null;
let line: string | null = null;

/**
 * `isQaBuild` = isQaPlanBuild(): false takes every value away. True back = something was set, so the app must look
 * again. A word that it does not know changes nothing. Never throws.
 */
export async function setQaNear(p: Record<string, string | undefined>, isQaBuild: boolean): Promise<boolean> {
  if (!isQaBuild) {
    point = answer = waitMs = line = null;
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
  if (p.near) {
    const to = p.near === 'here' ? await whereNow() : typed(p.near);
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

/** The made-up answer to a visit; null = the server is asked. */
export function qaNearAnswer(gymName: string, day: string): NearSent | null {
  if (!answer) return null;
  if (answer === 'offline') return { ok: false, error: { kind: 'offline' } };
  if (answer === 'off') return { ok: true, data: { ok: false, problem: 'SPOT_OFF' } };
  return { ok: true, data: { ok: true, alreadyIn: answer === 'already', gymName, day, planOk: answer !== 'planended' } };
}

/** The wait before the second look; null = the real one. */
export function qaNearWaitMs(): number | null {
  return waitMs;
}

const WORDS: Record<NearResult['answer'], string> = { near: 'near', far: 'far', unsure: 'cannot tell' };

/** Notes a look for the line in the row: metres to the nearest spot, never the place. */
export function noteQaNear(fix: NearFix | null, spots: readonly NearSpot[], result: NearResult['answer'], isQaBuild: boolean): void {
  if (!isQaBuild) return;
  const metres = fix && spots.length > 0 ? `${Math.round(Math.min(...spots.map((s) => distanceM(fix, s))))} m away` : null;
  const error = fix?.error == null ? 'error unknown' : `error ${Math.round(fix.error)} m`;
  line = `Test build: ${metres ? `${metres}, ${error}` : 'no position'}, ${WORDS[result]}`;
}

/** The extra line of the row "Check-in by location"; null in any other build, and before a look. */
export function qaNearLine(): string | null {
  return line;
}
