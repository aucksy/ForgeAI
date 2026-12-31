/**
 * R-1023 (ledger ON-B; owner-approved member prototype ef9e5b51 v1796836800-d909, screen joinW "Quiet list"; design
 * note docs/designs/R-1023.md): "Join your gym" in one step on Android once signed in. Centred gym logo and "Join
 * <gym>", a grouped Name / Phone card, one "Additional benefits" switch with "Review benefits", and one pinned button
 * "Join and verify with WhatsApp". The WhatsApp check runs FIRST; the join happens only after the proof arrives
 * (owner 10 Dec, decision 1: joining a gym needs a verified number). From Find my gym with a fresh proof the same
 * screen shows verified, with "Join <gym>". R-1059: the same screen on iPhone too, and for the app's own joins. PURE.
 */
import type { SharingChoice } from '@/shop/joinSharing';
import { shownNumber, verifyNumber, type VerifyStep } from '@/shop/verifyMembership';

import { GYM_FIRST_WORDS } from './gymFirst';
import { isOffline, SIGN_FIRST_WORDS, type NetShape } from './signFirst';

/** The words, exactly as the approved prototype shows them (joinW), plus the offline card (gap G7, note 3e). */
export const JOIN_QUIET_WORDS = {
  title: (gym: string) => `Join ${gym}`,
  leadPre: 'Verify your membership and get ',
  leadPlus: 'MettleUp Plus free',
  leadPost: ' while your plan is active.',
  verifiedPre: '✓ Membership verified. ',
  verifiedPlus: 'MettleUp Plus is free',
  verifiedPost: ' while your plan is active.',
  nameRow: 'Name',
  addName: 'Add your name',
  firstLabel: 'First name',
  lastLabel: 'Last name',
  firstHint: 'e.g. Rahul',
  lastHint: 'e.g. Sharma',
  nameNoteGoogle: 'From your Google account. One letter is fine for the last name.',
  nameNote: 'One letter is fine for the last name.',
  phoneRow: 'Phone',
  prefix: '+91',
  phoneHint: '10-digit mobile',
  verified: '✓ Verified',
  caption: 'Use the number you gave the gym. Your gym sees your name.',
  captionVerified: 'Your gym sees your name.',
  /** join-one-journey B2: under the number box, while it holds the number that "Find my gym" just verified. */
  proofKept: 'You verified this number a moment ago. You do not need WhatsApp again.',
  benefits: 'Additional benefits',
  allSwitch: 'All additional benefits',
  summaryAll: 'Trainer coaching, live gym crowd and gym news',
  summaryOff: 'Off. Switch them on anytime in Settings.',
  review: 'Review benefits',
  hide: 'Hide benefits',
  stay: 'You stay in your gym even if you switch these off. You can change them anytime in Settings. Your gym always gets 2 numbers each day: how many workouts you did and the total weight you lifted. Other members see your name and workouts only if you share with gym mates.',
  notYourGym: GYM_FIRST_WORDS.notYourGym,
  button: 'Join and verify with WhatsApp',
  buttonVerified: (gym: string) => `Join ${gym}`,
  firstMissing: 'Type your first name.',
  lastMissing: 'Type your last name, or just its first letter.',
  offlineTitle: SIGN_FIRST_WORDS.offlineTitle,
  offlineBody: 'Joining your gym needs the internet. Your workouts still work without it.',
  tryAgain: GYM_FIRST_WORDS.tryAgain,
} as const;

/**
 * The Quiet list shows whenever a gym code waits, on Android AND iPhone (R-1059 B2, D21). Signing in comes first on the
 * welcome (its first view decides that, signFirst.firstScreen), so the gate here is the gym code only. PURE.
 */
export function quietJoinShown(i: { android: boolean; signedIn: boolean; code: string | null }): boolean {
  return (i.code ?? '').trim().length > 0;
}

export type WelcomeJoinView = 'quiet' | 'progress' | 'verify' | 'old';

/**
 * Which join view the welcome draws (G2 A2). A held join (check first) shows the Quiet list on the form step (Start
 * again, a failed check, a refused join land there with the message) and the waiting / checking / not-on-list cards
 * otherwise, never the old verify form. An old R-917 join keeps its verify screen. PURE.
 */
export function welcomeJoinView(i: { held: boolean; joinedOld: boolean; step: VerifyStep; quiet: boolean }): WelcomeJoinView {
  if (i.held) return i.step === 'form' ? 'quiet' : 'progress';
  if (i.joinedOld) return 'verify';
  return i.quiet ? 'quiet' : 'old';
}

export type JoinQuietFace = 'loading' | 'form' | 'verified' | 'offline' | 'failed' | 'none';

/** The face of the Quiet list: offline wins over every look (gap G7), then the gym preview's state. PURE. */
/**
 * A NetInfo change while the join screen shows (gap G7, F-1081 iPhone 21 Dec 2026): 'offline' puts up the offline card;
 * 'back' = the card is up and the phone is reachable again: ask the gym again by itself. iOS can send one short
 * "unreachable" while the app goes to the background or comes back; before this the card stayed until "Try again"
 * (iPhone trial 50688552580). The typed name and number stay: the face changes, the screen does not unmount.
 * `noAnswer` (U1023, run 50742140778): the gym's look got no answer and its card is up; an online event asks once more. PURE.
 */
export function joinQuietNetStep(offlineShown: boolean, st: NetShape | null | undefined, noAnswer = false): 'offline' | 'back' | 'again' | null {
  if (isOffline(st)) return offlineShown ? null : 'offline';
  if (offlineShown) return 'back';
  return noAnswer ? 'again' : null;
}

/** U1023: the first look right after the network returns often gets no answer. The waits before each look by itself. */
export const JOIN_QUIET_RETRY_MS = [3_000, 6_000, 12_000] as const;

/** No answer from the server ('offline', 'timeout'); any other error was an answer, so asking again is no help. PURE. */
export function gotNoAnswer(kind: string): boolean {
  return kind === 'offline' || kind === 'timeout';
}

/** The wait before the next look by itself, or null: another kind of error, or every look is used. PURE. */
export function joinQuietRetryMs(kind: string, used: number): number | null {
  return gotNoAnswer(kind) ? (JOIN_QUIET_RETRY_MS[used] ?? null) : null;
}

export function joinQuietFace(i: { look: 'loading' | 'found' | 'none' | 'failed'; offline: boolean; verified: boolean }): JoinQuietFace {
  if (i.offline) return 'offline';
  if (i.look === 'found') return i.verified ? 'verified' : 'form';
  return i.look;
}

/** The prototype's nameOk: a first name, and a last name (one letter is fine). Null when both are there. PURE. */
/**
 * R-1081 F397 (design D1): a name box's value when the sign-in name arrives (often after the screen drew: the real
 * Google sign-in marks the account signed in before its name read finishes). The late name fills a box that is empty
 * and never typed in; a held join's name (held) wins; a box the member typed in is never overwritten. PURE.
 */
export function lateNameFill(i: { current: string; incoming: string; typed: boolean; held: boolean }): string {
  if (i.held || i.typed || !i.incoming || i.current) return i.current;
  return i.incoming;
}

export function nameCheck(first: string, last: string): string | null {
  if (!first.trim()) return JOIN_QUIET_WORDS.firstMissing;
  if (!last.trim()) return JOIN_QUIET_WORDS.lastMissing;
  return null;
}

/** join-one-journey B2: the verified number that goes in the number box: into an empty box only, else null. PURE. */
export function keptNumberFill(typed: string, kept: string | null): string | null {
  return typed.trim() === '' ? kept : null;
}

/** join-one-journey B2: the box holds the number of the kept proof, so this join needs no WhatsApp. PURE. */
export function keptNumberTyped(typed: string, kept: string | null): boolean {
  const n = verifyNumber(typed);
  return kept != null && n.ok && n.mobile === kept;
}

/** The name row's start: Google's parts when Google gave a first name, else the draft name split at the first space. PURE. */
export function quietStartName(i: { google: { first: string | null; last: string | null } | null; draft: string }): { first: string; last: string } {
  const g = i.google;
  if (g?.first?.trim()) return { first: g.first.trim(), last: (g.last ?? '').trim() };
  const d = i.draft.trim().replace(/\s+/g, ' ');
  const at = d.indexOf(' ');
  return at < 0 ? { first: d, last: '' } : { first: d.slice(0, at), last: d.slice(at + 1) };
}

/**
 * J5: a WhatsApp check still waits for ANOTHER gym (she scanned a second QR), and nothing is joined there: the tap on
 * this page ends it and starts its own. Before, the tap did nothing and said nothing. A join on its way is left alone.
 * PURE.
 */
export function otherGymWaits(i: { step: string; held: { code: string; joined: boolean } | null; code: string }): boolean {
  if (i.step !== 'waiting' && i.step !== 'taken') return false;
  return i.held != null && !i.held.joined && i.held.code.toUpperCase() !== i.code.toUpperCase();
}

/**
 * J1: the first name that "Verify later" sets the app up with: the held join's, else the one she typed on the page, else
 * the one that the page started with. PURE.
 */
export function laterFirstName(i: { held: string | null | undefined; typed: string | null | undefined; start: string }): string {
  return (i.held ?? '').trim() || (i.typed ?? '').trim() || i.start.trim();
}

/** The line under "Additional benefits" (prototype benSummary), over the shown switches only. PURE. */
export function benefitsSummary(c: SharingChoice, keys: (keyof SharingChoice)[]): string {
  const on = keys.filter((k) => c[k]).length;
  if (on === keys.length) return JOIN_QUIET_WORDS.summaryAll;
  if (on === 0) return JOIN_QUIET_WORDS.summaryOff;
  return `${on} of ${keys.length} on`;
}

/** The all-switch shows on while any shown benefit is on (prototype `any`). PURE. */
export function allBenefitsOn(c: SharingChoice, keys: (keyof SharingChoice)[]): boolean {
  return keys.some((k) => c[k]);
}

/** The all-switch sets every SHOWN benefit; a hidden one keeps its value (never saved on by accident). PURE. */
export function setAllBenefits(c: SharingChoice, keys: (keyof SharingChoice)[], on: boolean): SharingChoice {
  const next = { ...c };
  for (const k of keys) next[k] = on;
  return next;
}

/**
 * Large text on a narrow phone (G5 feel finding, run 48991984503): side by side, the last-name hint "e.g. Sharma" wrapped
 * and was cut inside its half-width box, and "10-digit mobile" was cut at the row's edge. Stack instead when the hint
 * would not fit: names = First above Last (each full width); phone = "Phone" on its own line, +91 and the box below.
 * Widths in dp: 16 screen padding and 12 row padding each side, 8 gap, 26 box padding and border; Manrope 15 sp is
 * about 92 dp for "e.g. Sharma", 144 dp for "+91" + "10-digit mobile" (gaps in), 47 dp for "Phone"; 10% to spare.
 * PURE.
 */
export function joinQuietStack(widthDp: number, fontScale: number): { names: boolean; phone: boolean } {
  const inner = widthDp - 2 * 16 - 2 * 12;
  const halfBox = (inner - 8) / 2 - 26;
  return {
    names: 92 * fontScale * 1.1 > halfBox,
    phone: Math.max(64, 47 * fontScale) + 8 + 144 * fontScale * 1.1 > inner,
  };
}

// ------------------------------------------------------------------ the held join kept on the phone

/**
 * The join waiting for its checked number (G2 A1, A7): own key, version 1, 24 h at most, phone only (not in the
 * Google backup). `joined` turns true once the join went through, so a retry only claims (G2 A3).
 */
export interface HeldJoin {
  v: 1;
  code: string;
  gymName: string;
  first: string;
  last: string;
  choice: SharingChoice;
  joined: boolean;
  at: number;
  /**
   * join-one-journey A4: `then` and `from` of the join page's link (/j/CODE?then=checkin&from=door), so a join that
   * comes back after a closed app still ends at the check-in, or on the Gym tab.
   */
  then?: string;
  from?: string;
}

/** `then` and `from` as a held join keeps them: plain small words only; anything else is left out. PURE. */
export function heldRoute(then: unknown, from: unknown): Pick<HeldJoin, 'then' | 'from'> {
  const word = (v: unknown): string | null => (typeof v === 'string' && /^[a-z]{1,12}$/.test(v) ? v : null);
  const t = word(then);
  const f = word(from);
  return { ...(t ? { then: t } : {}), ...(f ? { from: f } : {}) };
}

/** The join page's link for a held join, with where it goes on to. PURE. */
export function heldJoinPath(h: Pick<HeldJoin, 'code' | 'then' | 'from'>): string {
  const q = [h.then ? `then=${h.then}` : '', h.from ? `from=${h.from}` : ''].filter(Boolean).join('&');
  return `/j/${h.code}${q ? `?${q}` : ''}`;
}

const HELD_MS = 24 * 60 * 60 * 1000;

/** A saved held join, read back; null when none, another version, an old R-917 record, too old or unreadable. PURE. */
export function parseHeldJoin(raw: string | null, nowMs: number): HeldJoin | null {
  if (!raw) return null;
  try {
    const o = JSON.parse(raw) as Partial<HeldJoin> | null;
    if (!o || o.v !== 1 || typeof o.code !== 'string' || typeof o.gymName !== 'string' || typeof o.at !== 'number') return null;
    if (typeof o.first !== 'string' || typeof o.last !== 'string') return null;
    if (!(nowMs - o.at >= 0 && nowMs - o.at < HELD_MS)) return null;
    const c = (o.choice ?? {}) as Partial<Record<keyof SharingChoice, unknown>>;
    const choice: SharingChoice = { trainers: c.trainers === true, machines: c.machines === true, messages: c.messages === true };
    return { v: 1, code: o.code, gymName: o.gymName, first: o.first, last: o.last, choice, joined: o.joined === true, at: o.at, ...heldRoute(o.then, o.from) };
  } catch {
    // quiet: a damaged record is the same as none (the Quiet list shows again)
    return null;
  }
}

/**
 * After a proof (G2 A3, B9): not joined yet = join (needs the proof alive, else a fresh check); joined already = never
 * a second join: claim with the live proof, else one "My membership" read. PURE.
 */
export function heldNextStep(i: { joined: boolean; proofLive: boolean }): 'join' | 'check' | 'claim' | 'membership' {
  if (!i.joined) return i.proofLive ? 'join' : 'check';
  return i.proofLive ? 'claim' : 'membership';
}

/**
 * The verified Quiet list (G2 A4, A8, B14): only with a fresh Find my gym proof for THIS gym, a number kept with it,
 * and the phone in no gym. Stale proof: unverified, with that gym's number filled in. PURE.
 */
export function verifiedFace(i: {
  proofWaiting: boolean;
  foundCode: string | null;
  code: string;
  foundMobile: string | null;
  inGym: boolean;
}): { verified: boolean; phone: string; shown: string } {
  const sameGym = i.foundCode != null && i.foundCode.trim().toUpperCase() === i.code.trim().toUpperCase();
  const phone = sameGym && i.foundMobile ? i.foundMobile : '';
  return { verified: i.proofWaiting && sameGym && phone !== '' && !i.inGym, phone, shown: phone ? shownNumber(phone) : '' };
}
