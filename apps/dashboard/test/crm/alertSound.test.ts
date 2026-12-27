/**
 * R-1207 (openspec desk-small-2, D7): the alert sound after a page is loaded again. A browser plays nothing before the
 * first tap or key, so the panel must know that a sound was not heard. The real card: e2e/desk-small-2b.spec.mjs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createAlertSound } from '../../src/crm/ui/alertSound';

afterEach(() => vi.restoreAllMocks());

/** A made-up AudioContext: it writes down each note. `resume` says what the browser does when it is asked to wake up. */
function fakeContext(state: string | undefined, resume: (ctx: { state?: string }) => Promise<void> = async () => {}) {
  const notes: number[] = [];
  const param = { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
  const ctx = {
    ...(state === undefined ? {} : { state }),
    currentTime: 0,
    destination: {},
    resume: vi.fn((): Promise<void> => resume(ctx as { state?: string })),
    createOscillator: () => {
      const osc = { frequency: { value: 0 }, connect: (x: unknown) => x, start: () => void notes.push(osc.frequency.value), stop: () => {} };
      return osc;
    },
    createGain: () => ({ gain: param, connect: (x: unknown) => x }),
  };
  return { ctx: ctx as unknown as AudioContext, notes, resume: ctx.resume };
}

function sound(fake: ReturnType<typeof fakeContext>) {
  const target = new EventTarget();
  const added = vi.spyOn(target, 'addEventListener');
  const make = vi.fn(() => fake.ctx);
  const s = createAlertSound({ make, target, waitMs: 0 });
  const told = vi.fn();
  s.subscribe(told);
  return { s, make, added, told, touch: (name = 'pointerup') => void target.dispatchEvent(new Event(name)) };
}

const settled = () => new Promise<void>((resolve) => setTimeout(resolve, 5));
const never = () => new Promise<void>(() => {});
/** The browser wakes the sound only while `open.now` is true (inside a tap). */
const onlyWhen = (open: { now: boolean }) => (ctx: { state?: string }) => {
  if (!open.now) return never();
  ctx.state = 'running';
  return Promise.resolve();
};

describe('R-1207: the alert sound', () => {
  it('(a) a page that may play: two notes, not blocked', async () => {
    const f = fakeContext('running');
    const { s, told } = sound(f);
    await s.chime();
    expect(f.notes).toEqual([660, 880]);
    expect(s.blocked()).toBe(false);
    expect(told).not.toHaveBeenCalled();
  });

  it('(b, c) no tap yet: no note, and the page is told; one tap ends that with no sound; the next one rings', async () => {
    const open = { now: false };
    const f = fakeContext('suspended', onlyWhen(open));
    const { s, make, told, touch } = sound(f);
    await s.chime();
    expect(f.notes).toEqual([]);
    expect(s.blocked()).toBe(true);
    expect(told).toHaveBeenCalledTimes(1);
    expect(f.resume).toHaveBeenCalledTimes(1);

    open.now = true;
    touch();
    await settled();
    expect(f.resume).toHaveBeenCalledTimes(2);
    expect(s.blocked()).toBe(false);
    expect(told).toHaveBeenCalledTimes(2);
    expect(f.notes).toEqual([]);

    await s.chime();
    expect(f.notes).toEqual([660, 880]);
    expect(make).toHaveBeenCalledTimes(1);
    touch();
    await settled();
    expect(f.resume).toHaveBeenCalledTimes(2);
  });

  it('(d) three sounds that are not heard: one set of listeners, one context', async () => {
    const f = fakeContext('suspended', never);
    const { s, make, added } = sound(f);
    await s.chime();
    await s.chime();
    await s.chime();
    expect(added.mock.calls.map((c) => c[0])).toEqual(['pointerdown', 'pointerup', 'keydown']);
    expect(make).toHaveBeenCalledTimes(1);
    expect(f.notes).toEqual([]);
  });

  it('(e) asleep, and the browser wakes it at once: two notes, never blocked', async () => {
    const f = fakeContext('suspended', onlyWhen({ now: true }));
    const { s, told } = sound(f);
    await s.chime();
    expect(f.notes).toEqual([660, 880]);
    expect(told).not.toHaveBeenCalled();
  });

  it('(f) a context that says no state: two notes', async () => {
    const f = fakeContext(undefined);
    const { s } = sound(f);
    await s.chime();
    expect(f.notes).toEqual([660, 880]);
    expect(s.blocked()).toBe(false);
  });

  it('(g) a browser with no sound, or one that refuses: nothing is thrown', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const none = createAlertSound({ make: () => null, target: new EventTarget(), waitMs: 0 });
    await expect(none.chime()).resolves.toBeUndefined();
    expect(warned).not.toHaveBeenCalled();
    const target = new EventTarget();
    const refuses = createAlertSound({ make: () => { throw new Error('no sound here'); }, target, waitMs: 0 });
    await expect(refuses.chime()).resolves.toBeUndefined();
    expect(warned).toHaveBeenCalledWith('[needs] sound not played', expect.any(Error));
    refuses.arm();
    expect(() => target.dispatchEvent(new Event('pointerup'))).not.toThrow();
  });

  it('(h) a tap before the first request: the sound is made in the tap, plays nothing then, and rings later', async () => {
    const open = { now: false };
    const f = fakeContext('suspended', onlyWhen(open));
    const { s, make, told, touch } = sound(f);
    s.arm();
    open.now = true;
    touch();
    open.now = false;
    await settled();
    expect(make).toHaveBeenCalledTimes(1);
    expect(f.notes).toEqual([]);
    await s.chime();
    expect(f.notes).toEqual([660, 880]);
    expect(make).toHaveBeenCalledTimes(1);
    expect(told).not.toHaveBeenCalled();
  });

  it('(i) armed twice: one set of listeners, and the answer takes them away', async () => {
    const f = fakeContext('running');
    const { s, make, added, touch } = sound(f);
    s.arm();
    const stop = s.arm();
    expect(added).toHaveBeenCalledTimes(3);
    stop();
    touch();
    await settled();
    expect(make).not.toHaveBeenCalled();
  });
});
