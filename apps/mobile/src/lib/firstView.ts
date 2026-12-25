/**
 * R-1287: a page opens in one go. PURE (no React): the limits, the rules, and the rounds that
 * `useFirstView` runs. All parts of a page's first picture are read together and drawn in one update;
 * a thing that comes late waits for the next visit, so nothing moves above what the member reads.
 */

/** Before it the page shows its title and fixed parts only; from it the grey shapes. */
export const QUIET_MS = 300;
/** The page shows what it has. A part with a kept place stays grey; the rest waits for the next visit. */
export const FIRST_VIEW_CAP_MS = 800;
/** After the reads answered: this much more time for the guests (notice cards, tip), never past the cap. */
export const NOTICE_GRACE_MS = 120;
/** A part with a kept place that has not answered counts as failed. */
export const PLACE_FAIL_MS = 3000;
/** The app comes back after this or more: a new visit. Shorter (share sheet, picker): the same visit. */
export const AWAY_VISIT_MS = 60_000;
/** Opacity only, only when grey shapes were on screen, none with reduced motion. */
export const FADE_MS = 160;
/** The logo leaves although no page has said that it is there. */
export const SPLASH_APP_MS = 800;
/** From the end of start-up: the logo leaves in every case. */
export const SPLASH_HARD_MS = 9000;
/** Start-up gives no answer: the logo leaves, the page "MettleUp is still starting" shows. */
export const START_SLOW_MS = 15_000;

export type Reads<T> = { [K in keyof T]: () => Promise<T[K]> };
export type Answer = 'wait' | 'ok' | 'failed';
export interface FirstRead<T> {
  values: Partial<T>;
  answers: Record<keyof T, Answer>;
}
export type LateAnswer<V> = { ok: true; value: V } | { ok: false };

/**
 * Starts all reads together. Resolves when each one answered or failed, or at `capMs`. Never rejects.
 * A read that answers after `capMs` goes to `onLate`, once.
 */
export function readTogether<T>(
  reads: Reads<T>,
  o: { capMs: number; onLate?: <K extends keyof T>(key: K, a: LateAnswer<T[K]>) => void },
): Promise<FirstRead<T>> {
  const keys = Object.keys(reads) as (keyof T)[];
  const values: Partial<T> = {};
  const answers = Object.fromEntries(keys.map((k) => [k, 'wait'])) as Record<keyof T, Answer>;
  return new Promise((resolve) => {
    let left = keys.length;
    let done = false;
    let cap: ReturnType<typeof setTimeout> | undefined;
    const finish = (): void => {
      done = true;
      clearTimeout(cap);
      resolve({ values, answers });
    };
    const take = <K extends keyof T>(key: K, a: LateAnswer<T[K]>): void => {
      if (done) {
        o.onLate?.(key, a);
        return;
      }
      answers[key] = a.ok ? 'ok' : 'failed';
      if (a.ok) values[key] = a.value;
      left -= 1;
      if (left === 0) finish();
    };
    if (left === 0) {
      finish();
      return;
    }
    cap = setTimeout(finish, o.capMs);
    const read = async <K extends keyof T>(key: K): Promise<void> => {
      let a: LateAnswer<T[K]>;
      try {
        a = { ok: true, value: await reads[key]() };
      } catch (e) {
        console.warn(`[ForgeErr] first view: "${String(key)}" could not be read`, e);
        a = { ok: false };
      }
      take(key, a);
    };
    for (const k of keys) void read(k);
  });
}

/** What the page draws now. `shown` never goes back to another phase. */
export type Phase = 'quiet' | 'grey' | 'shown';
export function phaseAt(i: { shown: boolean; openedAt: number; now: number }): Phase {
  if (i.shown) return 'shown';
  return i.now - i.openedAt >= QUIET_MS ? 'grey' : 'quiet';
}

/** Page drawn now? All answered and (guests ready, or NOTICE_GRACE_MS after the final answer), or the cap. */
export function mayShow(i: { allAnsweredAt: number | null; guestsReady: boolean; openedAt: number; now: number; capMs?: number }): boolean {
  if (i.now - i.openedAt >= (i.capMs ?? FIRST_VIEW_CAP_MS)) return true;
  if (i.allAnsweredAt == null) return false;
  return i.guestsReady || i.now - i.allAnsweredAt >= NOTICE_GRACE_MS;
}

/**
 * The one rule for things that come late. `open` = this visit's first picture is drawn. Not open: the new
 * value. `now`: the new value. Else the held one.
 */
export function heldValue<T>(i: { held: T; value: T; open: boolean; now: boolean }): T {
  return !i.open || i.now ? i.value : i.held;
}

/** Was the app away long enough for its return to be a new visit? */
export function isNewVisit(awayMs: number): boolean {
  return awayMs >= AWAY_VISIT_MS;
}

export interface FirstViewState<T> {
  phase: Phase;
  /** One state: set once per read round, in one update. */
  data: Partial<T>;
  /** What each part answered. A later round that has no answer yet keeps the former one. */
  answers: Record<keyof T, Answer>;
  /** This visit's first picture is drawn. */
  open: boolean;
  /** Grey shapes were shown before the page: it fades in with FADE_MS. */
  faded: boolean;
}

export interface FirstViewRounds<T> {
  state: () => FirstViewState<T>;
  /** A visit begins: read all parts. A round that still runs is dropped. */
  visit: (reads: Reads<T>) => void;
  /** After a change made on this page: read again, the new values show at once. `open` does not change. */
  reread: (reads: Reads<T>) => void;
  /** The guests (notice cards, tip) are ready, or not yet. */
  guests: (ready: boolean) => void;
  /** When this visit began (Date.now), or 0 before the first one. */
  openedAt: () => number;
  /** The screen closed: no answer is stored after this. */
  stop: () => void;
}

/** The read rounds of one page (`useFirstView` is only its React side). */
export function firstViewRounds<T>(
  keys: readonly (keyof T)[],
  o: {
    capMs?: number;
    placeKeys?: readonly (keyof T)[];
    guestsReady?: boolean;
    onChange: (s: FirstViewState<T>) => void;
    /** A visit's first picture is drawn: after how long, and which parts were late. */
    onDrawn?: (ms: number, late: (keyof T)[]) => void;
  },
): FirstViewRounds<T> {
  const capMs = o.capMs ?? FIRST_VIEW_CAP_MS;
  const place = new Set<keyof T>(o.placeKeys ?? []);
  let guestsReady = o.guestsReady ?? true;
  let st: FirstViewState<T> = {
    phase: 'quiet',
    data: {},
    answers: Object.fromEntries(keys.map((k) => [k, 'wait'])) as Record<keyof T, Answer>,
    open: false,
    faded: false,
  };
  let round = 0;
  let openedAt = 0;
  let quiet: ReturnType<typeof setTimeout> | undefined;
  let grace: ReturnType<typeof setTimeout> | undefined;
  let fail: ReturnType<typeof setTimeout> | undefined;
  /** Kept places that counted as failed at PLACE_FAIL_MS of this visit: their later answer waits for the next one. */
  let gaveUp = new Set<keyof T>();
  /** The answered round that waits for its guests. */
  let ready: { read: FirstRead<T>; at: number } | null = null;
  /** Late answers of parts without a kept place: they belong to the next picture. */
  let held: FirstRead<T> = { values: {}, answers: {} as Record<keyof T, Answer> };

  const publish = (next: Partial<FirstViewState<T>>): void => {
    st = { ...st, ...next };
    o.onChange(st);
  };
  /** Former state plus these answers: a part that failed keeps its former value, a part still read its former answer. */
  const merged = (reads: FirstRead<T>[]): Pick<FirstViewState<T>, 'data' | 'answers'> => {
    const data = { ...st.data };
    const answers = { ...st.answers };
    for (const r of reads) {
      for (const k of Object.keys(r.answers) as (keyof T)[]) {
        if (r.answers[k] === 'wait') continue;
        answers[k] = r.answers[k];
        if (r.answers[k] === 'ok') data[k] = r.values[k];
      }
    }
    return { data, answers };
  };
  const draw = (read: FirstRead<T>): void => {
    clearTimeout(quiet);
    clearTimeout(grace);
    ready = null;
    const first = !st.open;
    const next = merged([held, read]);
    held = { values: {}, answers: {} as Record<keyof T, Answer> };
    publish({ ...next, phase: 'shown', open: true });
    if (first) o.onDrawn?.(Date.now() - openedAt, keys.filter((k) => read.answers[k] === 'wait'));
  };
  const drawIfMay = (): void => {
    if (!ready) return;
    if (st.open || mayShow({ allAnsweredAt: ready.at, guestsReady, openedAt, now: Date.now(), capMs })) draw(ready.read);
  };
  const run = (reads: Reads<T>, again: boolean): void => {
    const mine = ++round;
    clearTimeout(grace);
    ready = null;
    const now = Date.now();
    const left = st.open ? capMs : Math.max(0, openedAt + capMs - now);
    void readTogether<T>(reads, {
      capMs: left,
      onLate: (key, a) => {
        if (mine !== round) return;
        const one: FirstRead<T> = { values: {}, answers: {} as Record<keyof T, Answer> };
        one.answers[key] = a.ok ? 'ok' : 'failed';
        if (a.ok) one.values[key] = a.value;
        // The answer to a tap and a part with a kept place show at once; the rest waits for the next visit.
        if (again || (place.has(key) && !gaveUp.has(key))) publish(merged([one]));
        else {
          held.answers[key] = one.answers[key];
          if (a.ok) held.values[key] = a.value;
        }
      },
    }).then((read) => {
      if (mine !== round) return;
      ready = { read, at: Date.now() };
      drawIfMay();
      if (!ready) return;
      // All answered, the guests did not: a little more time for them, never past the cap.
      grace = setTimeout(() => {
        if (mine === round && ready) draw(ready.read);
      }, Math.min(NOTICE_GRACE_MS, Math.max(0, openedAt + capMs - Date.now())));
    });
  };

  return {
    state: () => st,
    visit: (reads) => {
      openedAt = Date.now();
      if (st.open) publish({ open: false });
      clearTimeout(quiet);
      clearTimeout(fail);
      gaveUp = new Set();
      if (place.size > 0) {
        fail = setTimeout(() => {
          gaveUp = new Set([...place].filter((k) => st.answers[k] === 'wait'));
          if (gaveUp.size === 0) return;
          const answers = { ...st.answers };
          for (const k of gaveUp) answers[k] = 'failed';
          publish({ answers });
        }, PLACE_FAIL_MS);
      }
      if (st.phase !== 'shown') {
        quiet = setTimeout(() => {
          if (phaseAt({ shown: st.phase === 'shown', openedAt, now: openedAt + QUIET_MS }) === 'grey') publish({ phase: 'grey', faded: true });
        }, QUIET_MS);
      }
      run(reads, false);
    },
    reread: (reads) => run(reads, true),
    guests: (r) => {
      guestsReady = r;
      drawIfMay();
    },
    openedAt: () => openedAt,
    stop: () => {
      round++;
      clearTimeout(fail);
      ready = null;
      clearTimeout(quiet);
      clearTimeout(grace);
    },
  };
}
