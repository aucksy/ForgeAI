/**
 * R-782 (owner, 2 Dec 2026): after the welcome, an Android member with no gym sees one screen that asks them to
 * connect their gym membership. Owner: "Say Plus features" - never "paid features". iPhone never sees it
 * (everything is open there; Apple 3.1.1). A kept gym code (Play install, invite link) skips it.
 */
export const CONNECT_GYM = {
  scan: 'Scan the QR code at your gym',
  typeCode: 'Type a gym code',
  skip: 'Continue without gym membership',
  body: 'Your gym has a QR code at the front desk. Scan it with your phone to connect your membership.',
  codeLabel: 'Gym code (6 letters or numbers)',
  codeGo: 'Find this gym',
  codeBad: 'A gym code has 6 letters or numbers. Ask the front desk for it.',
} as const;

/** The title: "Keep" during the free month, "Unlock" after it. PURE. */
export function connectGymTitle({ inFreeMonth }: { inFreeMonth: boolean }): string {
  return inFreeMonth
    ? 'Keep every MettleUp Plus feature after your free month by connecting your gym membership'
    : 'Unlock all MettleUp Plus features by connecting your gym membership';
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
