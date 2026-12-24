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

/**
 * The mark of builds up to 0.86: written after the first ask, also when Play had failed (F483). Only read now, never
 * written: it says that this person used an older build, so a late code only becomes the card on the Gym tab.
 */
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

// ------------------------------------------------------------------ join-one-journey A2 (F483): the rule

/** How Play answered (InstallReferrer.kt answerKind). Only 'ok' can be read; every other kind is asked again. */
export type ReferrerKind = 'ok' | 'unavailable' | 'unsupported' | 'timeout' | 'error';
export interface ReferrerAnswer extends ReferrerDetails {
  answer: ReferrerKind;
  /** The phone's own time of the first install, there for every kind (null on older builds). */
  firstInstallMs: number | null;
}

/**
 * Written only when Play really answered (and the phone saved the gym), or when the person joined, left or erased.
 * A new name, so a phone that updates from 0.86 asks one more time.
 */
export const REFERRER_DONE_KEY = 'forgeai-play-referrer-done';
/** In one run Play is asked again after these waits; then at the next start, or when the app comes to the front. */
export const REFERRER_WAITS_MS = [1000, 3000, 8000] as const;
/** "Finding your gym..." shows at most this long; the asks go on behind the sign-in screen. */
export const REFERRER_SPIN_MS = 3000;
/** Back in the app: Play is asked again when the last ask ended without an answer more than this long ago. */
export const REFERRER_AGAIN_MS = 60_000;
/** A little longer than the phone side's own 8 s, so its answer (with the first-install time) comes first. */
const ASK_LIMIT_MS = 9000;

export type ReferrerTap = 'fresh' | 'old' | 'unknown';
export type ReferrerStep = { kind: 'later' } | { kind: 'done'; code: string | null; tap: 'fresh' | 'unknown' | null };

/** Play's install time, else the phone's own first-install time. PURE. */
function installTime(a: ReferrerAnswer): number | null {
  if (known(a.installBeginMs)) return a.installBeginMs;
  return known(a.firstInstallMs) ? a.firstInstallMs : null;
}

/**
 * Was the gym link tapped for THIS install? Google's clock when both of its times are known, else the phone's.
 * 'old' (F358) = after the install, or more than 7 days before it. No tap time or no install time = 'unknown'. PURE.
 */
export function referrerTap(d: ReferrerDetails): ReferrerTap {
  const server = known(d.installBeginServerMs) && known(d.clickServerMs);
  const begin = server ? d.installBeginServerMs : d.installBeginMs;
  const click = server ? d.clickServerMs : d.clickMs;
  if (!known(begin) || !known(click)) return 'unknown';
  const gap = begin - click;
  return gap >= -SLACK_MS && gap <= REFERRER_CLICK_WINDOW_MS ? 'fresh' : 'old';
}

/** What one answer of Play means (design A2's table, first match wins). PURE. */
export function referrerStep(a: ReferrerAnswer, nowMs: number): ReferrerStep {
  const none: ReferrerStep = { kind: 'done', code: null, tap: null };
  const installed = installTime(a);
  if (installed != null && nowMs - installed > REFERRER_OPEN_WINDOW_MS) return none;
  if (a.answer !== 'ok') return { kind: 'later' };
  // Play always gives a text to a real install, so no text is not an answer yet.
  if (!a.referrer?.trim()) return { kind: 'later' };
  const code = gymCodeFromReferrer(a.referrer);
  if (!code) return none;
  const tap = referrerTap({ ...a, installBeginMs: installed });
  if (tap === 'old' || installed == null) return none;
  return { kind: 'done', code, tap };
}

/** Where a gym code from Play goes (design A2's table "what happens"). */
export type ReferrerPlace = 'linkWins' | 'gymTab' | 'welcome' | 'open' | 'nothing' | 'switch';
export interface ReferrerPlaceInput {
  /** Another gym link already waits. */
  codeWaiting: boolean;
  /** A join is running (held or joined), or one of its pages is open (isJoinPage). */
  joinBusy: boolean;
  /** False on the welcome. */
  setUp: boolean;
  /** The mark of 0.86 counts for this install (referrerMarkValid): this person may have said no to this gym before. */
  oldMark: boolean;
  tap: 'fresh' | 'unknown';
  code: string;
  linkedGymCode: string | null;
}

/** First match wins. PURE. */
export function referrerPlace(i: ReferrerPlaceInput): ReferrerPlace {
  if (i.codeWaiting) return 'linkWins';
  if (i.joinBusy) return 'gymTab';
  if (!i.setUp) return 'welcome';
  const linked = i.linkedGymCode?.trim().toUpperCase() || null;
  if (!linked) return i.oldMark || i.tap === 'unknown' ? 'gymTab' : 'open';
  if (linked === i.code.trim().toUpperCase()) return 'nothing';
  return i.tap === 'fresh' && !i.oldMark ? 'switch' : 'nothing';
}

/** A page of a join: a code from Play never opens over it. PURE. */
export function isJoinPage(path: string): boolean {
  return /^\/(?:j|c|find-gym|verify-gym|scan)(?:\/|$)/.test(path);
}

/**
 * The person joined, left or erased: an old answer of Play never brings a gym back. Exactly 3 callers: joinGym and
 * leaveGym (gymActions.ts) and the erase in Settings (DataCard.tsx). Never the erases on the welcome (S23). Never throws.
 */
export async function closeReferrer(nowMs: number = Date.now()): Promise<void> {
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    await AsyncStorage.setItem(REFERRER_DONE_KEY, String(nowMs));
  } catch (e) {
    console.warn('[ForgeErr] play referrer: could not write the mark', e);
  }
}

// ------------------------------------------------------------------ QA builds only: the stand-in for Play

/** The held stand-in ({ url, asked }), test builds only. An erase keeps it (eraseList.ts), as Play keeps its answer. */
export const QA_REFERRER_KEY = 'mettleup-qa-play-stand-in';

function qaReferrerParams(url: string | null | undefined, qaBuild: boolean): Record<string, string> | null {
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
  return p;
}

/** hold=1: save this stand-in and do nothing now (the next starts read it); hold=0: let the saved one go. PURE. */
export function qaReferrerHold(url: string | null | undefined, qaBuild: boolean): 'keep' | 'drop' | null {
  const hold = qaReferrerParams(url, qaBuild)?.hold;
  return hold === '1' ? 'keep' : hold === '0' ? 'drop' : null;
}

/**
 * R-966, QA builds only: mettleup://qa-referrer?gym=CODE&clickAgoH=N&installAgoH=M as the launch link stands in for
 * Play's answer (the cloud emulator has no Play install), so the device run proves stale -> welcome, fresh -> join.
 * join-one-journey 1.4: &answer=ok|unavailable|timeout|error|blank, &tap=unknown, and &fails=N = the first N asks give
 * `answer` (an error when none is named), then ok. `asked` = the asks before this one. A store build (`qaBuild` false)
 * ignores it. PURE.
 */
export function qaReferrerFromUrl(url: string | null | undefined, nowMs: number, qaBuild: boolean, asked: number = 0): ReferrerAnswer | null {
  const p = qaReferrerParams(url, qaBuild);
  if (!p) return null;
  const hours = (k: string): number | null => {
    const n = Number(p[k]);
    return p[k] != null && Number.isFinite(n) ? n : null;
  };
  const click = p.tap === 'unknown' ? null : hours('clickAgoH');
  const install = hours('installAgoH');
  const installedAt = install == null ? null : nowMs - install * HOUR_MS;
  const fails = hours('fails');
  const named = p.answer ?? (fails != null ? 'error' : 'ok');
  const word = fails != null && asked >= fails ? 'ok' : named;
  const none = { installBeginServerMs: null, clickServerMs: null, firstInstallMs: installedAt };
  if (word === 'unavailable' || word === 'timeout' || word === 'error') {
    return { answer: word, referrer: null, installBeginMs: null, clickMs: null, ...none };
  }
  return {
    answer: 'ok',
    referrer: p.gym && word !== 'blank' ? `gym=${p.gym}` : null,
    installBeginMs: installedAt,
    clickMs: click == null ? null : nowMs - click * HOUR_MS,
    ...none,
  };
}

// ------------------------------------------------------------------ the runner

export interface ReferrerDeps {
  platform: string;
  /** The native read (null on iPhone, the web and builds before R-782). */
  read: (() => Promise<string | null>) | null;
  /**
   * R-917 / R-912: the native read that also says when Play began this install (null or absent on builds
   * before it; then `read` is used and a saved mark always counts, the old behaviour).
   */
  readDetails?: (() => Promise<ReferrerDetails | null>) | null;
  /** join-one-journey A1: the native read that also says HOW Play answered. Absent on older builds. */
  readAnswer?: (() => Promise<ReferrerAnswer | null>) | null;
  getItem: (k: string) => Promise<string | null>;
  setItem: (k: string, v: string) => Promise<void>;
  /** R-966: the clock (tests set it). */
  now?: () => number;
  /** A code already waiting (an invite link the member tapped) wins over the referrer. */
  waiting: () => string | null;
  /**
   * Puts the gym code where it belongs; true only when the phone saved it (else the next start asks again). `oldMark` =
   * the mark of 0.86 is there and not older than this install (a phone backup can put an older one back).
   */
  keep: (code: string, tap: 'fresh' | 'unknown', oldMark: boolean) => boolean | Promise<boolean>;
  timeoutMs?: number;
  /** The wait between two asks (tests make it short). */
  wait?: (ms: number) => Promise<void>;
}

/** The saved mark as a time (ms), or null. A mark from before R-917 that is not a number counts as "long ago". */
function markTime(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : 0;
}

/** Asks Play one time, on any build. A null, a throw or no answer in time is a failure, never "read". */
async function askPlay(d: ReferrerDeps): Promise<ReferrerAnswer> {
  const failed = (answer: ReferrerKind): ReferrerAnswer => ({ answer, referrer: null, installBeginMs: null, firstInstallMs: null });
  const ask = async (): Promise<ReferrerAnswer> => {
    if (d.readAnswer) return (await d.readAnswer()) ?? failed('unavailable');
    if (d.readDetails) {
      const got = await d.readDetails();
      return got ? { ...got, answer: 'ok', firstInstallMs: null } : failed('unavailable');
    }
    const text = d.read ? await d.read() : null;
    return text == null ? failed('unavailable') : { ...failed('ok'), referrer: text };
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      ask(),
      new Promise<ReferrerAnswer>((r) => {
        timer = setTimeout(() => r(failed('timeout')), d.timeoutMs ?? ASK_LIMIT_MS);
      }),
    ]);
  } catch (e) {
    console.warn('[ForgeErr] play referrer: the ask failed', e);
    return failed('error');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * R-782: on Android, reads Play's referrer and keeps its gym code like an invite link. Returns the kept code; null when
 * there is nothing to keep; 'later' when Play gave no real answer (or the phone did not save the code): then NO mark is
 * written and the caller asks again (next start, or back in the app). Never throws.
 *
 * R-917 / R-912 (F324): safe to call at EVERY app start. A saved mark counts only when it was written after
 * Play began this install (`referrerMarkValid`): a mark Android's backup restored from an older install is
 * ignored and the new install's referrer is read. When no install time is known, a saved mark counts.
 *
 * join-one-journey A2 (F483): before, a failed or empty answer was marked as read and a slow one was dropped, so the
 * gym of the QR was lost. Now it asks again after 1, 3 and 8 s (referrerStep).
 */
export async function keepGymCodeFromPlay(d: ReferrerDeps): Promise<string | 'later' | null> {
  if (d.platform !== 'android' || (!d.read && !d.readDetails && !d.readAnswer)) return null;
  const now = (): number => (d.now ? d.now() : Date.now());
  const wait = d.wait ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  try {
    const mark = markTime(await d.getItem(REFERRER_DONE_KEY));
    const old = markTime(await d.getItem(REFERRER_READ_KEY));
    // Old build (no install time from Play): a saved mark always counts, without asking Play.
    if (mark != null && !d.readDetails && !d.readAnswer) return null;
    for (let asked = 0; ; asked += 1) {
      const got = await askPlay(d);
      // Read already on THIS install (or nobody can say when it began): nothing to do.
      // Looked up again after each ask: she may have joined, left or erased meanwhile (closeReferrer).
      if (referrerMarkValid(markTime(await d.getItem(REFERRER_DONE_KEY)), installTime(got))) return null;
      const step = referrerStep(got, now());
      // Logged (no member data: a kind, times and a yes/no), so a real Play install shows what Play gives.
      console.log(
        `[referrer] ${got.answer}: ${step.kind === 'later' ? 'asked again later' : step.code ? `gym code kept (${step.tap} tap)` : 'no gym code for this install'}; ` +
          `install ${got.installBeginMs ?? '-'} click ${got.clickMs ?? '-'} server ${got.installBeginServerMs ?? '-'}/${got.clickServerMs ?? '-'} first ${got.firstInstallMs ?? '-'}`,
      );
      if (step.kind === 'later') {
        if (got.answer === 'unsupported' || asked >= REFERRER_WAITS_MS.length) return 'later';
        await wait(REFERRER_WAITS_MS[asked]);
        continue;
      }
      const code = step.code && step.tap && !d.waiting() ? step.code : null;
      if (code && step.tap && (await d.keep(code, step.tap, referrerMarkValid(old, installTime(got)))) !== true) return 'later';
      await d.setItem(REFERRER_DONE_KEY, String(now()));
      return code;
    }
  } catch (e) {
    console.warn('[ForgeErr] play referrer: could not read', e);
    return 'later';
  }
}
