/**
 * R-782 (owner, 2 Dec 2026): after the welcome, an Android member with no gym sees one screen that asks them to
 * connect their gym membership. Owner: "Say Plus features" - never "paid features". iPhone never sees it
 * (everything is open there; Apple 3.1.1). A kept gym code (Play install, invite link) skips it.
 */
import { accentTint } from '@/theme/tint';

export const CONNECT_GYM = {
  scan: 'Scan the QR code at your gym',
  typeCode: 'Type a gym code',
  skip: 'Continue without gym membership',
  title: 'Connect your gym',
  hint: 'The QR code is at the front desk.',
  // G5 feel review (tour-20d): codes mix letters and numbers, so the box shows one, not "6-letter".
  codeLabel: 'Gym code, like RAMS01',
  codeGo: 'Find this gym',
  codeBad: 'A gym code has 6 letters or numbers. Ask the front desk for it.',
  // R-891 (owner, 4 Dec 2026: "Yes, build it", board E2anxCCi6PSEDqVoHzd4Yo): for a member invited by a WhatsApp
  // link who installs the app away from the gym, with no QR in front of them.
  phone: 'Connect with my phone number',
  phoneHint: 'Use the number you gave your gym.',
} as const;

/**
 * R-1060 (approved onboarding prototype, screen gymDoor e2; decisions D16, D24): the Gym tab door for a member with no
 * gym, in the prototype's order: title, "Verify with my phone number" (Find my gym), its small hint, then scan and
 * "Type a gym code" (CONNECT_GYM), then what the gym brings, then the no-gym line.
 */
export const GYM_DOOR = {
  title: 'Join your gym',
  verify: 'Verify with my phone number',
  verifyHint: 'Use the number you gave your gym. It takes one WhatsApp message.',
  perksTitle: 'With your gym in the app',
  perks: [
    'Your trainer’s workout plans, right on your Workout tab.',
    'Your membership: your plan, its end date and the days left.',
    'Send questions or feedback to your gym.',
  ],
  noGym: 'No gym? Everything else works without one.',
} as const;

/**
 * R-1060 G2 / J14: the door's line. Android (and iPhone once Plus can be bought with Apple) names MettleUp Plus; an
 * iPhone without its payments switch does not (Apple 3.1.1). The caller passes iphonePaymentsLiveHere(). PURE.
 */
export function gymDoorLine(iphone: boolean, iphonePaymentsLive: boolean): string {
  const what = iphone && !iphonePaymentsLive ? 'every MettleUp feature' : 'every MettleUp Plus feature';
  return `If your gym uses MettleUp gym software, verify your membership. You get ${what} free while your gym plan is active.`;
}

/** R-1060 (D16, D25): where "Start training" lands: no gym -> the Gym tab door; in a gym -> the Workout tab. PURE. */
export function afterSetupPath({ inGym }: { inGym: boolean }): string {
  return inGym ? '/workout' : '/shop';
}

/** R-1060: Find my gym; 'iphonecode' = an iPhone that scanned a gym QR but lost the code at install (P, D15). PURE. */
export function findGymPath(from?: 'iphonecode'): string {
  return from === 'iphonecode' ? '/find-gym?from=iphonecode' : '/find-gym';
}

/** The one line under the title: "Keep" during the free month, "Get" after it. PURE. (Owner approved the design, 2 Dec 2026.) */
export function connectGymLine({ inFreeMonth }: { inFreeMonth: boolean }): string {
  return inFreeMonth
    ? 'Keep every MettleUp Plus feature after your free month.'
    : 'Get every MettleUp Plus feature through your gym membership.';
}

/** Shown only on Android, with no gym and no kept gym code. PURE. */
export function showConnectGym(o: { platform: string; inGym: boolean; keptCode: string | null }): boolean {
  return o.platform === 'android' && !o.inGym && !o.keptCode;
}

/** A typed gym code, cleaned ("rams 01" -> "RAMS01"), or null when it is not 6 letters or numbers. PURE. */
export function gymCodeFromTyped(text: string): string | null {
  const t = text.replace(/[\s-]/g, '').toUpperCase();
  return /^[A-Z0-9]{6}$/.test(t) ? t : null;
}

/** R-891: the phone button opens the existing Find my gym page, marked as opened from this screen. PURE. */
export function phoneConnectPath(): string {
  return '/find-gym?from=connect';
}

/** R-891: the phone button's outline, the live accent at 55% (dark look) or 45% (light look), as on the board. */
export function phoneButtonBorder(light: boolean): string {
  return accentTint(light ? 0.45 : 0.55);
}

/**
 * R-891: Find my gym found no gym for the number. Opened from the verify pop-up or from Connect your gym, the member's
 * gym already uses MettleUp, so the answer is "Not on your gym's list yet" with Try again ('list'); a plain Find my gym
 * offers "Tell my gym" ('tell'). PURE.
 */
export function findNoneCard(from: string | undefined): 'list' | 'tell' {
  return from === 'verify' || from === 'connect' ? 'list' : 'tell';
}

/** R-891: the Join screen for a gym Find my gym found; from Connect your gym it also says so (after=connect). PURE. */
export function joinPathFromFind(joinCode: string, from: string | undefined): string {
  return `/j/${joinCode}?from=find${from === 'connect' ? '&after=connect' : ''}`;
}

/**
 * R-891: a join that started on Connect your gym (phone number -> Find my gym -> Join) clears those pages once the
 * join went through, so Back from the Workout tab never shows them again. Only after the join: Back from the Join
 * screen itself still returns to the found gym and Connect your gym. PURE.
 */
export function joinClearsConnect(after: unknown): boolean {
  const a = Array.isArray(after) ? after[0] : after;
  return a === 'connect';
}

/**
 * Open the Connect your gym screen now? Never since R-1060 (it used to: straight after a real welcome, on Android, with no
 * gym and no gym link waiting, while the plan gate was on). PURE.
 */
export function connectGymAfterWelcome(_o: {
  justWelcomed: boolean;
  platform: string;
  inGym: boolean;
  keptCode: string | null;
  why: string;
}): boolean {
  // R-1060 (G46, G49, D16): the Connect your gym page is gone from the approved journey; "Start training" lands on
  // afterSetupPath() instead. Kept as a function (always false) so an older caller never opens the page.
  return false;
}

// Set by the welcome's last step, taken once by the app's first screen (memory only: a restart never shows it).
let welcomed = false;
export function markWelcomeDone(): void {
  welcomed = true;
}
export function takeWelcomeDone(): boolean {
  const w = welcomed;
  welcomed = false;
  return w;
}

/**
 * R-782 G6 (picture tour-20d, run 46892192339): while a gym code is typed, the keyboard covered "Find this gym"
 * (Android only brings the box itself into view). When the page's visible height shrinks while the code box is open,
 * the page scrolls to its end so the box, "Find this gym" and "Continue without gym membership" sit above the keyboard.
 * PURE.
 */
export function codeBoxScrollToEnd(o: { typing: boolean; prevHeight: number; nextHeight: number }): boolean {
  return o.typing && o.prevHeight > 0 && o.nextHeight > 0 && o.nextHeight < o.prevHeight;
}
