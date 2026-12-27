/**
 * R-1207: the two notes of a new request or alert (ui/NeedsYou.tsx). A browser plays no sound on a page that nobody has
 * tapped or typed on since it was loaded. So one sound context is made at the first tap or key and kept, and when a sound
 * could not be heard, "blocked" is true until the next tap: Today's card then says so.
 *
 * Kept and never closed: Safari plays only from a context that was made or woken inside a tap, and may ask for a new tap
 * each time. No sound is made at the tap itself.
 */

/** A mouse counts when it is pressed, a finger only when it is lifted: so both pointer events. */
const TOUCHES = ['pointerdown', 'pointerup', 'keydown'] as const;
const LISTEN = { capture: true, passive: true } as const;

export interface AlertSound {
  /** Plays the two notes, or says "blocked" when the browser does not let it. Never throws. */
  chime(): Promise<void>;
  /** The last sound was not heard, and nobody has tapped since. */
  blocked(): boolean;
  subscribe(fn: () => void): () => void;
  /** Waits for the first tap or key on the page. One set of listeners, however often it is called. The answer takes them away. */
  arm(): () => void;
}

const asleep = (ctx: AudioContext): boolean => ['suspended', 'interrupted'].includes(ctx.state as string);

/** Asks the browser to wake the sound. A refusal is not an error: the state says what came of it. */
async function wake(ctx: AudioContext): Promise<void> {
  try {
    await ctx.resume?.();
  } catch (e) {
    console.info('[alert sound] the browser keeps the sound asleep', e);
  }
}

function twoNotes(ctx: AudioContext): void {
  [660, 880].forEach((hz, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = hz;
    const at = ctx.currentTime + i * 0.18;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.2, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(at);
    osc.stop(at + 0.17);
  });
}

/** `waitMs`: how long a sound waits for the browser to wake up before it counts as not heard. */
export function createAlertSound(o: { make: () => AudioContext | null; target: EventTarget; waitMs?: number }): AlertSound {
  const waitMs = o.waitMs ?? 300;
  const readers = new Set<() => void>();
  let kept: AudioContext | null = null;
  let isBlocked = false;
  let armed = false;

  const context = (): AudioContext | null => {
    if (!kept || kept.state === 'closed') kept = o.make();
    return kept;
  };

  const setBlocked = (next: boolean): void => {
    if (next === isBlocked) return;
    isBlocked = next;
    readers.forEach((fn) => fn());
  };

  const onTouch = (): void => {
    try {
      const ctx = context();
      if (!ctx) return;
      const done = (): void => {
        if (asleep(ctx)) return;
        disarm();
        setBlocked(false);
      };
      void wake(ctx).then(done);
      done();
    } catch (e) {
      console.warn('[needs] sound not ready', e);
    }
  };

  function disarm(): void {
    if (!armed) return;
    armed = false;
    TOUCHES.forEach((name) => o.target.removeEventListener(name, onTouch, LISTEN));
  }

  const arm = (): (() => void) => {
    if (!armed) {
      armed = true;
      TOUCHES.forEach((name) => o.target.addEventListener(name, onTouch, LISTEN));
    }
    return disarm;
  };

  const chime = async (): Promise<void> => {
    try {
      const ctx = context();
      if (!ctx) return;
      if (asleep(ctx)) {
        await Promise.race([wake(ctx), new Promise<void>((resolve) => setTimeout(resolve, waitMs))]);
        if (asleep(ctx)) {
          // No note is set now: else every missed sound plays at once at the next tap.
          setBlocked(true);
          arm();
          return;
        }
      }
      twoNotes(ctx);
      setBlocked(false);
    } catch (e) {
      console.warn('[needs] sound not played', e);
    }
  };

  return {
    chime,
    blocked: () => isBlocked,
    subscribe: (fn) => {
      readers.add(fn);
      return () => {
        readers.delete(fn);
      };
    },
    arm,
  };
}

/** The page's own sound. */
export const alertSound: AlertSound = createAlertSound({
  make: () => {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    return Ctx ? new Ctx() : null;
  },
  target: typeof window === 'undefined' ? new EventTarget() : window,
});
