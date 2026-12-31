/**
 * "Find my gym with my number" (R-458 + F56 R-461, 12 Nov 2026). PURE: the answers, checked, and every word.
 *
 * The member proves their mobile number with "Verify with WhatsApp" (they send ONE message from their own phone to
 * MettleUp's number; nothing is sent by us; deploy/panel/phoneInbound.js purpose 'member'). The proof then asks the
 * gym server which MettleUp gyms list this number, with the member's first name, and a plan running today or a
 * pass (supabase 0068 member_find_gyms). R-1060 (approved onboarding prototype): a found gym opens its join screen
 * straight away (several: "Pick your gym"); after the join the same proof links the gym's list to the app
 * (member_claim_phone). Not found (join-one-journey B1): "Which gym do you train at?" with the scan, "Type a gym code",
 * "Try another number", "Recommend MettleUp to my gym" (the member's own share menu) and "Not now". The old found card,
 * "Tell my gym" and the gym name and city boxes are gone (D24).
 * member-words skill, 12 Nov 2026 (brief + Gemini pass). Shared code: Android and iPhone alike.
 */

// ------------------------------------------------------------------ the WhatsApp check (the panel Worker)

export interface CheckStart {
  id: string;
  code: string;
  /** The business number, digits with the country code ("91..."). */
  waNumber: string;
  /** "MettleUp code 123456. After you send this, go back to the MettleUp app." */
  waText: string;
  expiresAt: number;
  /** The app-review number: a fixed code in place of the WhatsApp message (waitingMode). Never `false`: no key. */
  review?: true;
}

export type CheckState = 'waiting' | 'verified' | 'wrong_number' | 'expired' | 'too_many';
export interface CheckStatus {
  state: CheckState;
  proof?: string;
  hint?: 'no_code';
}

/**
 * Why a start was refused (the Worker's error words; NOT_AVAILABLE = this check is not switched on yet; BUSY_HERE =
 * F465, too many starts from this network in an hour: the number itself is fine). OFFLINE = the phone reached no server;
 * SLOW (F475, R-1145) = the phone has internet and our server gave no answer in time, or a fault with no known word.
 */
export type CheckProblem = 'BAD_PHONE' | 'TOO_SOON' | 'TOO_MANY' | 'BUSY_HERE' | 'NOT_AVAILABLE' | 'OFFLINE' | 'SLOW' | 'TRY_AGAIN';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The Worker's start answer, checked (null = not usable). PURE. */
export function checkStartFrom(raw: unknown): CheckStart | null {
  if (!isObj(raw)) return null;
  const ok =
    typeof raw.id === 'string' &&
    /^[0-9a-f-]{36}$/i.test(raw.id) &&
    typeof raw.code === 'string' &&
    typeof raw.waNumber === 'string' &&
    /^\d{8,15}$/.test(raw.waNumber) &&
    typeof raw.waText === 'string' &&
    typeof raw.expiresAt === 'number';
  if (!ok) return null;
  const start: CheckStart = { id: raw.id as string, code: raw.code as string, waNumber: raw.waNumber as string, waText: raw.waText as string, expiresAt: raw.expiresAt as number };
  if (raw.review === true) start.review = true;
  return start;
}

const STATES: readonly CheckState[] = ['waiting', 'verified', 'wrong_number', 'expired', 'too_many'];

/** The Worker's status answer; anything odd reads as "still waiting". PURE. */
export function checkStatusFrom(raw: unknown): CheckStatus {
  const r = isObj(raw) ? raw : {};
  const state = (STATES as readonly unknown[]).includes(r.state) ? (r.state as CheckState) : 'waiting';
  const out: CheckStatus = { state };
  if (typeof r.proof === 'string' && r.proof.length > 10) out.proof = r.proof;
  if (r.hint === 'no_code') out.hint = 'no_code';
  return out;
}

/**
 * A refused start (HTTP status + body) as one of the problems. A Worker without the 'member' check yet answers 400
 * BAD_REQUEST ("unknown purpose"): that is "not open yet", never "your number is wrong". PURE.
 */
export function checkProblemFrom(status: number, raw: unknown): CheckProblem {
  const e = isObj(raw) && typeof raw.error === 'string' ? raw.error : '';
  if (e === 'BAD_PHONE') return 'BAD_PHONE';
  if (e === 'TOO_SOON') return 'TOO_SOON';
  if (e === 'TOO_MANY') return 'TOO_MANY';
  if (e === 'BUSY_HERE') return 'BUSY_HERE';
  // F475: the Worker says TRY_AGAIN with a 503 too: that is a failure now, never "not open yet".
  if (e === 'TRY_AGAIN') return 'TRY_AGAIN';
  if (e === 'NOT_AVAILABLE' || e === 'BAD_REQUEST' || status === 404) return 'NOT_AVAILABLE';
  if (status >= 500) return 'SLOW';
  return 'TRY_AGAIN';
}

/** wa.me to the business number with the message typed in. PURE. */
export function whatsAppLink(start: Pick<CheckStart, 'waNumber' | 'waText'>): string {
  return `https://wa.me/${start.waNumber}?text=${encodeURIComponent(start.waText)}`;
}

/**
 * F590 (R-1138): the message came from another WhatsApp number. The waiting card draws its own page for this line
 * (WaCheckWaiting.tsx), so it is one sentence, and it never names the number that the message came from.
 */
export const OTHER_NUMBER_LINE = 'Your message came from another number.';

/** Is this the line of F590? PURE. */
export function isOtherNumber(error: string | null): boolean {
  return error === OTHER_NUMBER_LINE;
}

/** "+91 90000 99999" from "919000099999". PURE. */
export function showWaNumber(digits: string): string {
  const d = digits.replace(/\D/g, '');
  return /^91\d{10}$/.test(d) ? `+91 ${d.slice(2, 7)} ${d.slice(7)}` : `+${d}`;
}

// ------------------------------------------------------------------ the gym server (0068)

export interface FoundGym {
  gymId: string;
  gymName: string;
  joinCode: string;
  /** The running plan's last day; null on a pass (or no end known). */
  endsOn: string | null;
  pass: boolean;
}

/**
 * R-1060 (G3, D23): nameCheck = no gym found, but a gym's list has this number on a plan that ended or starts later
 * and the first name did not match. The member is asked for the first name her gym has, never told "not on MettleUp".
 * Today's server never sends it (false); the widened search (migration 0163) does, once it is live.
 */
export type FindAnswer = { ok: true; gyms: FoundGym[]; nameCheck: boolean } | { ok: false; problem: 'BAD_PROOF' | 'NAME_NEEDED' | 'TOO_MANY' | 'OTHER' };

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** member_find_gyms's answer, checked; a gym line with anything odd is dropped. PURE. */
export function findAnswerFrom(raw: unknown): FindAnswer {
  if (!isObj(raw)) return { ok: false, problem: 'OTHER' };
  if (raw.error === 'BAD_PROOF' || raw.error === 'NAME_NEEDED' || raw.error === 'TOO_MANY') return { ok: false, problem: raw.error };
  if (raw.ok !== true || !Array.isArray(raw.gyms)) return { ok: false, problem: 'OTHER' };
  const gyms: FoundGym[] = [];
  for (const g of raw.gyms.slice(0, 5)) {
    if (!isObj(g) || typeof g.gymId !== 'string' || typeof g.gymName !== 'string' || typeof g.joinCode !== 'string') continue;
    const code = g.joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) continue;
    gyms.push({
      gymId: g.gymId,
      gymName: g.gymName.trim().slice(0, 80) || 'Your gym',
      joinCode: code,
      endsOn: typeof g.endsOn === 'string' && DAY.test(g.endsOn) ? g.endsOn : null,
      pass: g.pass === true,
    });
  }
  return { ok: true, gyms, nameCheck: gyms.length === 0 && raw.nameCheck === true };
}

export type ClaimAnswer = { ok: true; gymName: string } | { ok: false; problem: 'BAD_PROOF' | 'NOT_ON_ROSTER' | 'NAME_MISMATCH' | 'UNKNOWN' | 'OTHER' };

/** member_claim_phone's answer, checked. UNKNOWN (R-1140) = a refusal that this app does not know: never tried again. PURE. */
export function claimAnswerFrom(raw: unknown): ClaimAnswer {
  if (!isObj(raw)) return { ok: false, problem: 'OTHER' };
  if (raw.ok === true) return { ok: true, gymName: typeof raw.gymName === 'string' ? raw.gymName : '' };
  if (raw.error === 'BAD_PROOF' || raw.error === 'NOT_ON_ROSTER' || raw.error === 'NAME_MISMATCH') return { ok: false, problem: raw.error };
  return { ok: false, problem: typeof raw.error === 'string' && raw.error !== 'OTHER' ? 'UNKNOWN' : 'OTHER' };
}

/** The 10-digit Indian mobile, or null. "+91 98765 43210", "098765 43210". PURE. */
export function mobile10(raw: string): string | null {
  let d = String(raw ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** The first word of the member's name (the gym's list is matched on it), or ''. PURE. */
export function firstNameOf(name: string | null | undefined): string {
  return String(name ?? '').trim().split(/\s+/)[0]?.slice(0, 40) ?? '';
}

/**
 * R-1060 (D9, G3): the first-name box shows only when the app does not know her first name, or when the gym may have
 * another first name for her (the server's nameCheck). Otherwise the phone box alone. PURE.
 */
export function findNameBoxShown(o: { knownName: string; nameCheck: boolean }): boolean {
  return !firstNameOf(o.knownName) || o.nameCheck;
}

/** "98765 43210" from a 10-digit mobile (as typed otherwise). PURE. */
export function showMobile(raw: string): string {
  const d = mobile10(raw);
  return d ? `${d.slice(0, 5)} ${d.slice(5)}` : raw.trim();
}

// ------------------------------------------------------------------ the words

export const FIND_GYM = {
  title: 'Find my gym',
  // R-1060 (approved onboarding prototype, verify in find mode).
  intro: 'We look for your number on the member lists of gyms that use MettleUp. We only show you your own gym.',
  // R-1060 (P, D15), join-one-journey A3: the iPhone's own ask after a sign-in with no gym. Also true for a person who
  // never scanned a gym's code.
  titleIphoneCode: 'Find your gym',
  introIphoneCode:
    'Does your gym use MettleUp? Type the phone number that you gave your gym, and we find it. If you scanned a QR code before you installed the app, scan it again: the App Store does not pass it on.',
  scanAgain: 'Scan the QR code at your gym',
  phoneLabel: 'Your mobile number',
  phonePlaceholder: 'e.g. 98765 43210',
  nameLabel: 'Your first name, as your gym has it',
  namePlaceholder: 'e.g. Priya',
  // R-1060 (G3): asked only when the server found her number under another first name.
  nameCheck: 'Your gym may have saved a different first name for you. Type the first name your gym uses for you, then tap “Verify with WhatsApp”.',
  go: 'Verify with WhatsApp',
  // R-1060 (D22): true today. The proven number stays on this phone; if she joins, the gym keeps it on her record.
  privacy: 'We use your number only to find you on your gym’s member list. If you join, your gym keeps it with your member record.',
  how: 'WhatsApp opens with a short message to MettleUp. Send it, then come back to this app. You pay nothing. We reply once to say it arrived, and send nothing else.',
  waitingTitle: 'Send the message in WhatsApp',
  waitingBody: 'After you send it, come back here. We look for your gym as soon as it arrives.',
  openWhatsApp: 'Open WhatsApp',
  startAgain: 'Start again',
  checking: 'Verifying your number…',
  checkingSub: 'This takes a few seconds.',
  // R-1060: several gyms have her number (a found gym otherwise opens its join screen straight away).
  pickTitle: 'Pick your gym',
  pickBody: 'Your number is on the member list of more than one gym. Pick the gym where you train.',
  // R-1060 (findNone), join-one-journey B1 (F482): no gym on MettleUp has the number. Her gym can still use MettleUp
  // (she is new there, or it has another number), so the card asks for the gym and never says that it is not here.
  noneTitle: 'Which gym do you train at?',
  noneBody: (phone: string): string =>
    `No gym on MettleUp has ${phone.replace(/ /g, '\u00A0')} on its member list. If your gym uses MettleUp, scan its QR code or type its code. Then you can ask the desk to add you.`,
  tryAnother: 'Try another number',
  notNow: 'Not now',
  noneSmall: 'Everything else works without a gym. Your workouts are saved to your account.',
  join: (gym: string): string => `Join ${gym}`,
  skip: 'Skip',
  testBuild: 'Test build: no WhatsApp message. This answer is made up.',
} as const;

export const FIND_PHONE_ERROR = 'Type your 10-digit mobile number.';
export const FIND_NAME_ERROR = 'Type your first name, as your gym has it.';
/** F475: the phone is online, but MettleUp's server was slow or failed. Never "No internet". */
export const SLOW_ANSWER = 'MettleUp did not answer. Try again in a moment.';

/**
 * K3: the scanner's camera words for a person with no gym: she scans to JOIN, so nothing about check-in, and typing the
 * code is the other way. null = she is in a gym: the check-in words of scanPoster.ts stay. PURE.
 */
export function scanToJoinWords(inGym: boolean): { asking: string; refused: string; camOff: string } | null {
  if (inGym) return null;
  const ask = 'MettleUp needs your camera to scan your gym’s QR code, so you can join your gym. You can also type your gym’s code.';
  return {
    asking: ask,
    refused: ask,
    camOff: 'The camera is off for MettleUp. Turn it on in Settings to scan your gym’s QR code and join, or type your gym’s code. The front desk can give you this code.',
  };
}

/** The words for a refused start or a check that went wrong. `gymDesk` false: a page with no gym (Settings, phone backup). PURE. */
export function checkProblemWords(p: CheckProblem, gymDesk = true): string {
  switch (p) {
    case 'BAD_PHONE':
      return FIND_PHONE_ERROR;
    case 'TOO_SOON':
      return 'You asked a moment ago. Wait a minute, then try again.';
    case 'TOO_MANY':
      // K2: one answer for two limits (3 an hour, 5 a day), so the words are true for both.
      return `This number was tried too many times. Wait at least an hour, then try again.${gymDesk ? ' Your gym’s front desk can also help you.' : ''}`;
    case 'BUSY_HERE':
      return 'Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes.';
    case 'NOT_AVAILABLE':
      return 'Finding your gym by number is not open yet. Ask your gym for its 6-letter code and type it on the Gym tab.';
    case 'OFFLINE':
      return 'No internet. Connect and try again.';
    case 'SLOW':
      return SLOW_ANSWER;
    case 'TRY_AGAIN':
      return 'That did not work. Try again.';
  }
}

/** QA builds only: the made-up proof of a search that no gym had the number for (findGymApi noteQaProof). */
export const QA_PROOF = 'qa-not-on-list';

/** The words for a check that ended without a proof. PURE. */
export function stateWords(s: CheckState, hint?: 'no_code'): string | null {
  if (s === 'wrong_number' && hint !== 'no_code') return OTHER_NUMBER_LINE;
  if (s === 'expired') return 'This took too long. Tap Start again.';
  if (s === 'too_many') return 'Too many messages came from other numbers. Tap Start again.';
  if (hint === 'no_code') return 'The message arrived without its code. Send it again without changing it.';
  return null;
}

// ------------------------------------------------------------------ the app-review number (ios-store-review)

/** The demo gym's code: the only gym where the review number takes its code. */
export const REVIEW_GYM = '3A9DE2';

/** Only a reviewer of Apple or Google reads these, so there is no Hinglish. */
export const REVIEW_WORDS = {
  intro: 'This phone number is for app review. Enter the 6-digit review code we gave you instead of verifying with WhatsApp.',
  codeLabel: '6-digit review code',
  verify: 'Verify',
  wrong: 'That review code is wrong. Enter the 6-digit code we gave you and tap "Verify" again.',
  off: 'We turned off the review code. Write to us at contact@mettleup.fit.',
  paused: 'Review codes are paused for today. Write to us at contact@mettleup.fit.',
  demoGymOnly: 'You can use the app review phone number only at the demo gym. Enter your own mobile number.',
  signInFirst: 'Sign in with Apple or Google first. Then join the demo gym.',
  ended: 'This review attempt has ended. Tap "Start again" and enter the code once more.',
} as const;

export type WaitingMode = 'whatsapp' | 'reviewCode' | 'reviewSignIn' | 'reviewRefused';

/**
 * What the waiting card shows. `reviewGym`: the code of the gym that she joins or verifies at, 'find' = Find my gym, null =
 * a phone sign-in (its proof makes an account, so it never takes the review number, signed in or not). PURE.
 */
export function waitingMode(o: { review: boolean; reviewGym: string | null; signedIn: boolean }): WaitingMode {
  if (!o.review) return 'whatsapp';
  if (o.reviewGym === null) return 'reviewRefused';
  if (!o.signedIn) return 'reviewSignIn';
  return o.reviewGym === 'find' || o.reviewGym.toUpperCase() === REVIEW_GYM ? 'reviewCode' : 'reviewRefused';
}

/** The panel's answer to a review code (findGymApi sendReviewCode). */
export type ReviewAnswer = { kind: 'ok' } | { kind: 'wrong'; triesLeft: number } | { kind: 'locked' | 'off' | 'notReview' | 'offline' | 'retry' };

/** After an answer: the box with a line, the "Verifying your number…" row, or only a line because the box is over. PURE. */
export function reviewAnswerShows(a: ReviewAnswer): { look: 'box' | 'sent' | 'ended'; line: string | null } {
  switch (a.kind) {
    case 'ok':
      return { look: 'sent', line: null };
    case 'wrong':
      return a.triesLeft > 0 ? { look: 'box', line: REVIEW_WORDS.wrong } : { look: 'ended', line: REVIEW_WORDS.ended };
    case 'notReview':
      return { look: 'ended', line: REVIEW_WORDS.ended };
    case 'locked':
      return { look: 'ended', line: REVIEW_WORDS.paused };
    case 'off':
      return { look: 'ended', line: REVIEW_WORDS.off };
    case 'offline':
      return { look: 'box', line: checkProblemWords('OFFLINE') };
    case 'retry':
      return { look: 'box', line: checkProblemWords('TRY_AGAIN') };
  }
}

/** The page's own line (its 3-second question) when it ends the review code box; null = the box stays. PURE. */
export function reviewPollEnds(error: string | null): string | null {
  if (error === null) return null;
  // The server counts wrong review codes as it counts messages from other numbers.
  if (error === stateWords('too_many')) return REVIEW_WORDS.ended;
  return error === stateWords('expired') ? error : null;
}

/** The words for a search the gym server refused. She is back on the form, so they name the form's button. PURE. */
export function findProblemWords(p: Exclude<FindAnswer, { ok: true }>['problem'] | 'OFFLINE' | 'SLOW'): string {
  if (p === 'BAD_PROOF') return 'This took too long. Tap “Verify with WhatsApp” again.';
  if (p === 'NAME_NEEDED') return FIND_NAME_ERROR;
  if (p === 'TOO_MANY') return 'Too many searches. Tap “Verify with WhatsApp” again.';
  if (p === 'OFFLINE') return 'No internet. Connect and try again.';
  if (p === 'SLOW') return SLOW_ANSWER;
  return 'That did not work. Try again.';
}
