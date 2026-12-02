/**
 * R-782 (owner, 2 Dec 2026): after the welcome, an Android member with no gym sees one screen that asks them to
 * connect their gym membership. Owner: "Say Plus features" - never "paid features". iPhone never sees it
 * (everything is open there; Apple 3.1.1). A kept gym code (Play install, invite link) skips it.
 */
export const CONNECT_GYM = {
  scan: 'Scan the QR code at your gym',
  typeCode: 'Type a gym code',
  skip: 'Continue without gym membership',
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
