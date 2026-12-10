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
  /** R-966: when the gym link was tapped (the phone's clock; null when Play does not say or on older builds). */
  clickMs?: number | null;
  /** R-966: the same two times on Google's clock (null when Play does not say). */
  installBeginServerMs?: number | null;
  clickServerMs?: number | null;
}

const HOUR_MS = 60 * 60 * 1000;
/** R-966: the gym link must be tapped at most this long before the install began (Play may wait for Wi-Fi). */
export const REFERRER_CLICK_WINDOW_MS = 7 * 24 * HOUR_MS;
/** R-966: and the app must read it at most this long after the install began ("clear data" on an old install). */
export const REFERRER_OPEN_WINDOW_MS = 7 * 24 * HOUR_MS;
/** R-966: clock slack between the tap and the install begin. */
const SLACK_MS = 5 * 60 * 1000;

const known = (n: number | null | undefined): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0;

/**
 * R-966 (F358, owner's test 10 Dec 2026): Play hands an install the referrer of the LAST gym link the phone followed,
 * also weeks later and after "clear data", so a stale gym code opened "Join <gym>" instead of the welcome. A code is
 * trusted only when the link was tapped at most 7 days before THIS install began (Google's clock when Play gives both
 * times, else the phone's) AND the app reads it within 7 days of the install (the phone's own install time against
 * the phone's own clock). An unknown time is not trusted. PURE.
 */
export function referrerFresh(d: ReferrerDetails, nowMs: number): boolean {
  if (!known(d.installBeginMs) || !known(nowMs)) return false;
  const sinceInstall = nowMs - d.installBeginMs;
  if (sinceInstall < -SLACK_MS || sinceInstall > REFERRER_OPEN_WINDOW_MS) return false;
  const server = known(d.installBeginServerMs) && known(d.clickServerMs);
  const begin = server ? (d.installBeginServerMs as number) : d.installBeginMs;
  const click = server ? (d.clickServerMs as number) : d.clickMs;
  if (!known(click)) return false;
  const gap = begin - click;
  return gap >= -SLACK_MS && gap <= REFERRER_CLICK_WINDOW_MS;
}

/**
 * R-966, QA builds only: mettleup://qa-referrer?gym=CODE&clickAgoH=N&installAgoH=M as the launch link stands in for
 * Play's answer (the cloud emulator has no Play install), so the device run proves stale -> welcome, fresh -> join.
 * A store build (`qaBuild` false) ignores it. PURE.
 */
export function qaReferrerFromUrl(url: string | null | undefined, nowMs: number, qaBuild: boolean): ReferrerDetails | null {
  if (!qaBuild || !url || !/^[a-z]+:\/\/qa-referrer\b/i.test(url.trim())) return null;
  const q = url.includes('?') ? url.slice(url.indexOf('?') + 1) : '';
  const p: Record<string, string> = {};
  for (const part of q.split('&')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      try {
        p[decodeURIComponent(part.slice(0, eq))] = decodeURIComponent(part.slice(eq + 1));
      } catch {
        return null;
      }
    }
  }
  const hours = (k: string): number | null => {
    const n = Number(p[k]);
    return p[k] != null && Number.isFinite(n) ? n : null;
  };
  const click = hours('clickAgoH');
  const install = hours('installAgoH');
  return {
    referrer: p.gym ? `gym=${p.gym}` : null,
    installBeginMs: install == null ? null : nowMs - install * HOUR_MS,
    clickMs: click == null ? null : nowMs - click * HOUR_MS,
    installBeginServerMs: null,
    clickServerMs: null,
  };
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
  /** R-966: the clock (tests set it). */
  now?: () => number;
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
    const now = d.now ? d.now() : Date.now();
    await d.setItem(REFERRER_READ_KEY, String(now));
    const code = gymCodeFromReferrer(got?.referrer);
    if (!code) return null;
    // R-966 (F358): a gym code from an old tap is not this install's: the normal welcome shows. Logged (no member
    // data: times and a yes/no) so a real Play install shows which times Play gives.
    const fresh = got != null && referrerFresh(got, now);
    console.log(
      `[referrer] gym code ${fresh ? 'kept' : 'ignored (not from a tap just before this install)'}; ` +
        `install ${got?.installBeginMs ?? '-'} click ${got?.clickMs ?? '-'} server ${got?.installBeginServerMs ?? '-'}/${got?.clickServerMs ?? '-'} now ${now}`,
    );
    if (!fresh || d.waiting()) return null;
    d.keep(code);
    return code;
  } catch (e) {
    console.warn('[ForgeErr] play referrer: could not read', e);
    return null;
  }
}
