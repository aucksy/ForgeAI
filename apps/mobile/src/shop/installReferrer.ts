/**
 * R-782: the gate QR sends a phone without the app to Google Play with the gym code in the install referrer
 * (join.html: &referrer=gym%3DCODE). After install, the app reads it once and keeps the code like a gym invite
 * link, so the gym's join screen opens after the welcome with no second scan. The join screen still asks first.
 */
const CODE = /^[A-Za-z0-9]{6}$/;

/** The gym code in a Play install referrer ("gym=RAMS01", maybe among other fields or still encoded once), else null. PURE. */
export function gymCodeFromReferrer(referrer: string | null | undefined): string | null {
  if (!referrer) return null;
  let text = referrer.trim();
  if (!text.includes('=')) {
    try {
      text = decodeURIComponent(text);
    } catch {
      return null;
    }
  }
  for (const part of text.split('&')) {
    const eq = part.indexOf('=');
    if (eq < 0 || part.slice(0, eq) !== 'gym') continue;
    let value = part.slice(eq + 1);
    try {
      value = decodeURIComponent(value);
    } catch {
      return null;
    }
    return CODE.test(value) ? value.toUpperCase() : null;
  }
  return null;
}

/** Saved after the first read, so a later welcome (after "Start over") never brings back an old poster's gym. */
export const REFERRER_READ_KEY = 'forgeai-play-referrer-read';

/**
 * R-917 / R-912: Android's automatic backup restores the "referrer read" mark onto a new install, so the new install's
 * gym code was never read (F324). A mark counts only when it was written after Play began this install. PURE.
 */
export function referrerMarkValid(markAt: number | null, installBeginAt: number | null): boolean {
  if (markAt == null || !Number.isFinite(markAt)) return false;
  if (installBeginAt == null || !Number.isFinite(installBeginAt) || installBeginAt <= 0) return true;
  return markAt >= installBeginAt;
}

export interface ReferrerDeps {
  platform: string;
  /** The native read (null on iPhone, the web and builds before R-782). */
  read: (() => Promise<string | null>) | null;
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  /** A code already waiting (an invite link the member tapped) wins over the referrer. */
  waiting: () => string | null;
  keep: (code: string) => void;
  timeoutMs?: number;
}

/**
 * R-782: on Android, once per install, reads Play's referrer and keeps its gym code like an invite link.
 * Returns the kept code, else null. Never throws; gives up after 3 s so the welcome never waits on Play.
 */
export async function keepGymCodeFromPlay(d: ReferrerDeps): Promise<string | null> {
  if (d.platform !== 'android' || !d.read) return null;
  try {
    if (await d.getItem(REFERRER_READ_KEY)) return null;
    const late = Symbol('late');
    const text = await Promise.race([
      d.read(),
      new Promise<typeof late>((r) => setTimeout(() => r(late), d.timeoutMs ?? 3000)),
    ]);
    // R-782 G5: a slow Play (cold phone) is not marked as read, so the next app start tries again.
    if (text === late) return null;
    await d.setItem(REFERRER_READ_KEY, String(Date.now()));
    const code = gymCodeFromReferrer(text);
    if (!code || d.waiting()) return null;
    d.keep(code);
    return code;
  } catch (e) {
    console.warn('[ForgeErr] play referrer: could not read', e);
    return null;
  }
}
