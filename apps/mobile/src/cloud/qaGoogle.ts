/**
 * R-1011 device UAT stand-in, QA builds only (qa-device.yml writes 'googleSignIn' into app.json's
 * extra.qaStandIns). The cloud phone has no Google account, so mettleup://qa-google?answer=ok|cancel|error&first=&last=
 * sets the made-up answer the first screen's "Continue with Google" gets for this run; SignFirst says on screen that
 * it was made up. No server account is made: "ok" goes on as a new account with no profile. A store or release build
 * has no 'googleSignIn' in its list, so the link does nothing there. PURE apart from the one kept answer.
 */
import { maskedAccount } from './accountLook';
import type { ServerItem } from './copyPlan';
import { packProfile } from './pack';

/**
 * R-1081 (task 1.10 answer, 17 Dec 2026): 'phone' = the real S4 refused answer for a phone-number account ("This phone
 * has another person's workouts" with "Sign in as the number ending in <end>"). Its button opens the welcome phone
 * screen, the one way into it after the "Used MettleUp before?" link went. QA builds only, as every answer here.
 */
export type QaGoogleAnswer = 'ok' | 'cancel' | 'error' | 'phone';

export interface QaGoogle {
  answer: QaGoogleAnswer;
  first: string | null;
  last: string | null;
  /** R-1081 (D1b): late=1: the name comes 1,500 ms after the account counts as signed in (the real Google order). */
  late?: boolean;
  /** answer=phone: the last 4 digits of the phone-number account on this phone (end=, default 4321). */
  end?: string;
  /**
   * join-one-journey A3 (F481): profile=nogym (with answer=ok) = the account already has a profile with no gym: the
   * phone is set up with the given name and the app opens by itself, as for a saved profile. No server is asked.
   */
  profile?: 'nogym';
  /**
   * F370: then=new|back|fail (with answer=ok) = the real order of a sign-in: the store names a made-up account at once,
   * and 3 seconds later the answer comes: a new person, "Welcome back" (a saved gym, 12 workouts), or a copy that did
   * not come. Only in memory: no server is asked and nothing is kept on the phone.
   */
  then?: 'new' | 'back' | 'fail';
  /**
   * R-1340: units=lb (with then=back) = her saved profile says pounds, and it really comes in: it sets the app up and the
   * bring-back reads it, as a saved profile of the server (qaSavedProfile). gym= names the gym in it.
   */
  units?: 'lb';
  gym?: string;
  /** R-1291: save=fail (with then=back) = the first save at the end of "Welcome back" fails, the next one works. */
  save?: 'fail';
}

export const QA_COPY_MS = 3_000;

/** The made-up account of `then`. PURE. */
export function qaAccount(way: 'google' | 'apple', name: string | null): { userId: string; email: null; name: string | null; since: number; way: 'google' | 'apple' } {
  return { userId: 'qa-account', email: null, name, since: 0, way };
}

/** then=back: what a real sign-in says for a member whose saved profile names a gym. PURE. */
export function qaWelcomeBack(qa: QaGoogle): { firstName: string; workouts: number; photoUrl: null; gymCode: null; gymName: string } {
  return { firstName: qa.first ?? 'Priya', workouts: 12, photoUrl: null, gymCode: null, gymName: qa.gym ?? 'QA Test Gym' };
}

/** Does this build carry the stand-in? Pass Constants.expoConfig?.extra. PURE. */
export function hasQaGoogleStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('googleSignIn');
}

/** The answer from the link's words (the qa-google route hands them over as params). null = no valid answer. PURE. */
export function qaGoogleFrom(p: Record<string, string | undefined>): QaGoogle | null {
  const a = p.answer;
  if (a !== 'ok' && a !== 'cancel' && a !== 'error' && a !== 'phone') return null;
  const name = (s: string | undefined): string | null => {
    const t = (s ?? '').trim();
    return t ? t : null;
  };
  const end = /^\d{4}$/.test((p.end ?? '').trim()) ? (p.end ?? '').trim() : '4321';
  return { answer: a, first: name(p.first), last: name(p.last), ...(p.late === '1' ? { late: true } : {}), ...(a === 'phone' ? { end } : {}), ...(a === 'ok' && p.profile === 'nogym' ? { profile: 'nogym' as const } : {}), ...(a === 'ok' && (p.then === 'new' || p.then === 'back' || p.then === 'fail') ? { then: p.then } : {}), ...(a === 'ok' && p.then === 'back' && p.units === 'lb' ? { units: 'lb' as const } : {}), ...(a === 'ok' && p.then === 'back' && name(p.gym) ? { gym: name(p.gym) ?? undefined } : {}), ...(a === 'ok' && p.then === 'back' && p.save === 'fail' ? { save: 'fail' as const } : {}) };
}

/** answer=phone: the refused answer SignFirst gets, exactly as a real refused sign-in (accountStore S4). PURE. */
export function qaPhoneRefusal(qa: QaGoogle, words: string): { kind: 'error'; words: string; refused: true; other: string; otherWay: 'phone' } {
  return { kind: 'error', words, refused: true, other: maskedAccount({ way: 'phone', email: null, phoneEnd: qa.end ?? '4321' }), otherWay: 'phone' };
}

/** mettleup://qa-google?answer=... (two or three slashes). null = not a qa-google link with a valid answer. PURE. */
export function qaGoogleFromUrl(url: string | null | undefined): QaGoogle | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/\/?qa-google\/?(?:\?(.*))?$/i.exec(String(url ?? '').trim());
  if (!m) return null;
  const p: Record<string, string> = {};
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue;
    const at = part.indexOf('=');
    const k = at < 0 ? part : part.slice(0, at);
    const v = at < 0 ? '' : part.slice(at + 1);
    try {
      p[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
    } catch {
      // quiet: a broken %-escape in a test link; that word is left out, as a link with it missing.
    }
  }
  return qaGoogleFrom(p);
}

let kept: QaGoogle | null = null;

/** Keep the answer for this run; only in a build with the stand-in. True when kept. */
export function keepQaGoogle(qa: QaGoogle | null, extra: unknown): boolean {
  if (!qa || !hasQaGoogleStandIn(extra)) return false;
  kept = qa;
  console.log(`[QA] google stand-in: answer=${qa.answer}`);
  return true;
}

/** The made-up answer set by a qa-google link this run, or null (the real Google sign-in). */
export function qaGoogleAnswer(): QaGoogle | null {
  return kept;
}

/** R-1291: true one time after a link with save=fail (kept only in a build with the stand-in). */
export function takeQaSaveFail(): boolean {
  if (kept?.save !== 'fail') return false;
  const { save: _once, ...rest } = kept;
  kept = rest;
  return true;
}

let keptItem: ServerItem | null = null;

/** R-1340: the made-up saved profile of `then=back&units=lb`, kept for this run. Null in a build without the stand-in. */
export function qaSavedProfile(qa: QaGoogle, extra: unknown): ServerItem | null {
  if (qa.then !== 'back' || qa.units !== 'lb' || !hasQaGoogleStandIn(extra)) return null;
  const data = packProfile({
    name: [qa.first ?? 'Priya', qa.last].filter(Boolean).join(' '),
    age: 30,
    height_cm: 165,
    goal: 'muscle',
    experience: 'intermediate',
    gym_name: qa.gym ?? 'QA Test Gym',
    member_since_iso: '2026-01-05',
    calorie_target: 2000,
    protein_target_g: 110,
    carbs_target_g: 230,
    fat_target_g: 60,
    unit_system: 'imperial',
    language: 'en',
    bio: null,
    link: null,
  });
  keptItem = { kind: 'u', id: 'me', v: 1, data, editedAt: Date.now() };
  return keptItem;
}

/** The kept made-up profile, or null. */
export function keptQaItem(): ServerItem | null {
  return keptItem;
}

/** Is this exactly that one made-up item, in a build with the stand-in? By the object itself, never by its words. */
export function isKeptQaItem(items: readonly ServerItem[] | undefined, extra: unknown): boolean {
  return keptItem !== null && items?.length === 1 && items[0] === keptItem && hasQaGoogleStandIn(extra);
}
