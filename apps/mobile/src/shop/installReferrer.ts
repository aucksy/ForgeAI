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

/** What Play says about this install: the referrer text and when Play began the install (epoch ms). */
export interface ReferrerDetails {
  referrer: string | null;
  installBeginMs: number | null;
}

export interface ReferrerDeps {
  platform: string;
  /** The native read (null on iPhone, the web and builds before R-782). */
  read: (() => Promise<string | null>) | null;
  /**
   * R-917 / R-912: the native read that also says when Play began this install (null or absent on builds
   * before it; then `read` is used and a saved mark always counts, the old behaviour).
   */
  readDetails?: (() => Promise<ReferrerDetails | null>) | null;
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  /** A code already waiting (an invite link the member tapped) wins over the referrer. */
  waiting: () => string | null;
  keep: (code: string) => void;
  timeoutMs?: number;
}

/** The saved mark as a time (ms), or null. A mark from before R-917 that is not a number counts as "long ago". */
function markTime(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/**
 * R-782: on Android, once per install, reads Play's referrer and keeps its gym code like an invite link.
 * Returns the kept code, else null. Never throws; gives up after 3 s so the welcome never waits on Play.
 *
 * R-917 / R-912 (F324): safe to call at EVERY app start. A saved mark counts only when it was written after
 * Play began this install (`referrerMarkValid`): a mark Android's backup restored from an older install is
 * ignored and the new install's referrer is read. When Play cannot say when the install began (builds before
 * R-917, a copy not from Play, a slow Play), a saved mark counts, as before. With no saved mark on a build
 * before R-917 nothing native is asked twice; with one, the check costs one quick Play call in the background.
 */
export async function keepGymCodeFromPlay(d: ReferrerDeps): Promise<string | null> {
  if (d.platform !== 'android' || (!d.read && !d.readDetails)) return null;
  try {
    const mark = markTime(await d.getItem(REFERRER_READ_KEY));
    // Old build (no install time from Play): a saved mark always counts, without asking Play.
    if (mark != null && !d.readDetails) return null;
    const late = Symbol('late');
    const ask = async (): Promise<ReferrerDetails | null> => {
      if (d.readDetails) return d.readDetails();
      const text = d.read ? await d.read() : null;
      return { referrer: text, installBeginMs: null };
    };
    const got = await Promise.race([
      ask(),
      new Promise<typeof late>((r) => setTimeout(() => r(late), d.timeoutMs ?? 3000)),
    ]);
    // R-782 G5: a slow Play (cold phone) is not marked as read, so the next app start tries again.
    if (got === late) return null;
    // Read already on THIS install (or Play cannot say when it began): nothing to do.
    if (mark != null && referrerMarkValid(mark, got?.installBeginMs ?? null)) return null;
    await d.setItem(REFERRER_READ_KEY, String(Date.now()));
    const code = gymCodeFromReferrer(got?.referrer);
    if (!code || d.waiting()) return null;
    d.keep(code);
    return code;
  } catch (e) {
    console.warn('[ForgeErr] play referrer: could not read', e);
    return null;
  }
}
