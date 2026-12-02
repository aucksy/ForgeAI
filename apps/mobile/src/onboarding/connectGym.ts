/**
 * R-782 (owner, 2 Dec 2026): after the welcome, an Android member with no gym sees one screen that asks them to
 * connect their gym membership. Owner: "Say Plus features" - never "paid features". iPhone never sees it
 * (everything is open there; Apple 3.1.1). A kept gym code (Play install, invite link) skips it.
 */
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
} as const;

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

/**
 * Open the screen now? Only straight after a real welcome (not the demo, not a normal app start), on Android,
 * with no gym and no gym link waiting, and only while the plan gate is on (free month or free plan). PURE.
 */
export function connectGymAfterWelcome(o: {
  justWelcomed: boolean;
  platform: string;
  inGym: boolean;
  keptCode: string | null;
  why: string;
}): boolean {
  if (!o.justWelcomed) return false;
  if (o.why !== 'trial' && o.why !== 'free') return false;
  return showConnectGym(o);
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
