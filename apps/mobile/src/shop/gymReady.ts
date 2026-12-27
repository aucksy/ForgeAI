/**
 * onboarding-signup-fixes D9 (F433, review A4): the Gym part of the Gym tab shows one "Loading your gym…" row until
 * its parts have their first answer, then all at once, so no card replaces another while the member looks.
 * The pure rule here; the gate and the hook are in gymSectionReady.tsx. Shared code: Android and iPhone alike.
 */

/** Every part of the Gym part that reports its first answer (shown, hidden or failed all count). */
export const GYM_READY_KEYS = ['membership', 'busy', 'tip', 'offer', 'friend', 'hours', 'message', 'diet', 'check-in'] as const;
export type GymReadyKey = (typeof GYM_READY_KEYS)[number];

/**
 * Parts of the membership card: they are asked only after the gym said who she is, so they join the wait late.
 * 'money' = the card opened from the phone's copy and its parts are asked already (gymEarly.ts): the picture waits for
 * them too, never past the limit.
 */
export const GYM_LATE_KEYS = ['plan', 'report', 'pay', 'money'] as const;
export type GymPartKey = GymReadyKey | (typeof GYM_LATE_KEYS)[number];

/** The parts about money: a late one never waits, it shows under "Check in" (gymLate.tsx). In their order there. */
export const GYM_MONEY_KEYS = ['plan', 'pay'] as const;
export type LateKey = (typeof GYM_MONEY_KEYS)[number];

export interface LateStore {
  /** null = this part is not late any more. */
  set: (key: LateKey, node: unknown) => void;
  parts: () => [LateKey, unknown][];
  onChange: (f: () => void) => () => void;
}

/** What stands under "Check in" now. One for each gate. */
export function lateStore(): LateStore {
  const held = new Map<LateKey, unknown>();
  const looks = new Set<() => void>();
  return {
    set: (key, node) => {
      if ((held.get(key) ?? null) === node) return;
      if (node == null) held.delete(key);
      else held.set(key, node);
      for (const f of [...looks]) f();
    },
    parts: () => GYM_MONEY_KEYS.filter((k) => held.has(k)).map((k) => [k, held.get(k)]),
    onChange: (f) => {
      looks.add(f);
      return () => void looks.delete(f);
    },
  };
}

/** The longest wait (R-1287, was 4000): then the page shows what it has; a card that comes later waits for the next visit. */
export const GYM_READY_CAP_MS = 1500;
/** Before it nothing stands there: a gym that answers at once shows no loading row. Was 300: on a slow phone the page
 * then stood empty for 0.7 seconds (films of 27 December). */
export const GYM_QUIET_MS = 100;
/** A visit that began with a tap on a gym notification: late cards come in until then. */
export const GYM_TAP_CAP_MS = 4000;
/** A new visit: its reads have started by then (a part that is read again says so first). */
export const GYM_SETTLE_MS = 120;

/** The loading row's words (design "Words": src/shop/ShopScreen.tsx, Gym section loading). */
export const GYM_READY_WORDS = { loading: 'Loading your gym…' } as const;

/** Ready = every part reported, or GYM_READY_CAP_MS since the gate drew. PURE. */
export function gymReady(reported: ReadonlySet<string>, drawnAt: number, now: number): boolean {
  if (GYM_READY_KEYS.every((k) => reported.has(k))) return true;
  return now - drawnAt >= GYM_READY_CAP_MS;
}

let tapped = false;
const tapLooks = new Set<() => void>();
/** A tap on a gym notification opens the Gym tab: what it is about shows in that visit. */
export function noteGymTap(): void {
  tapped = true;
  for (const f of [...tapLooks]) f();
}
/** True once after a tap. */
export function takeGymTap(): boolean {
  const t = tapped;
  tapped = false;
  return t;
}
/** The Gym part may be there already when the tap comes. */
export function onGymTap(f: () => void): () => void {
  tapLooks.add(f);
  return () => void tapLooks.delete(f);
}

export interface GymGateState {
  /** The page is on screen. Never goes back. */
  ready: boolean;
  /** "Loading your gym…" shows. */
  loading: boolean;
  /** This visit's picture is drawn: a card that comes now waits for the next visit. */
  open: boolean;
  /** After a tap on a gym notification: a late card comes in. */
  now: boolean;
}

export interface GymGate {
  state: () => GymGateState;
  /** A visit begins: the tab gets the focus, the app was away, a pull to refresh. */
  begin: (o?: { tap?: boolean }) => void;
  /** A part has its answer, or it is read again. */
  report: (key: GymPartKey, answered: boolean) => void;
  /** A part left the page: nothing waits for it. */
  forget: (key: GymPartKey) => void;
  stop: () => void;
}

/** R-1287: the visits of the Gym part (gymSectionReady.tsx is only its React side). */
export function gymGate(onChange: (s: GymGateState) => void): GymGate {
  let st: GymGateState = { ready: false, loading: false, open: false, now: false };
  const said = new Map<GymPartKey, boolean>();
  const timers = new Set<ReturnType<typeof setTimeout>>();
  // Timers say when a limit is over, not the clock: a phone may set its clock in between.
  let round = 0;
  let settled = false;
  let capped = false;
  let taps = 0;
  let tap = false;

  const publish = (next: GymGateState): void => {
    if (st.ready === next.ready && st.loading === next.loading && st.open === next.open && st.now === next.now) return;
    st = next;
    onChange(st);
  };
  const later = (ms: number, f: () => void): void => {
    const t = setTimeout(() => {
      timers.delete(t);
      f();
    }, ms);
    timers.add(t);
  };
  const stop = (): void => {
    for (const t of timers) clearTimeout(t);
    timers.clear();
  };
  const look = (): void => {
    if (round === 0 || st.open) return;
    const answered = new Set([...said].filter(([, yes]) => yes).map(([key]) => key));
    // A part of the card that is still asked holds the picture too, never past the cap.
    const all = gymReady(answered, 0, 0) && answered.size === said.size && (!st.ready || settled);
    if (!all && !capped) return;
    if (!tap) stop();
    publish({ ready: true, loading: false, open: !tap, now: tap });
  };

  return {
    state: () => st,
    begin: (o) => {
      if (o?.tap) {
        const mine = ++taps;
        tap = true;
        later(GYM_TAP_CAP_MS, () => {
          if (mine !== taps) return;
          tap = false;
          look();
        });
      }
      if (!st.ready && round > 0) return; // still the first wait: its limit counts from its start
      const mine = ++round;
      settled = false;
      capped = false;
      later(GYM_READY_CAP_MS, () => {
        if (mine !== round) return;
        capped = true;
        look();
      });
      if (st.ready) {
        publish({ ...st, open: false, now: tap });
        later(GYM_SETTLE_MS, () => {
          if (mine !== round) return;
          settled = true;
          look();
        });
        return;
      }
      later(GYM_QUIET_MS, () => {
        if (!st.ready) publish({ ...st, loading: true });
      });
      look();
    },
    report: (key, answered) => {
      // Until the first picture a part that has answered once is there, also while it is read again.
      if (!st.ready && !answered && said.get(key) && (GYM_READY_KEYS as readonly string[]).includes(key)) return;
      said.set(key, answered);
      look();
    },
    forget: (key) => {
      said.delete(key);
      look();
    },
    stop,
  };
}
