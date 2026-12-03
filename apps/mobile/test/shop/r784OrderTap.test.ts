/**
 * R-784 (F294): "Place order" in the Shop bag must never spin for good, and one tap makes one order.
 * A failed order says so in plain words, is logged, and the button works again. The same family on
 * My orders: Cancel and the refresh never stay stuck after an error.
 *
 * Tests first: BUILT = false landed these as it.fails (commit 149a6ef9a); the build (G4) flipped it to true.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { CANCEL_FAILED, ORDER_NOT_PLACED, cancelOrderTap, placeOrderTap, type PlaceAnswer, type PlaceIo } from '@/shop/orderTap';

const BUILT = true;
const check = BUILT ? it : it.fails;

const SRC = resolve(__dirname, '../../src');
const read = (p: string) => readFileSync(resolve(SRC, p), 'utf8');

/** A promise the test settles by hand, to hold an order "in flight". */
function later<T>() {
  let settle!: (v: T) => void;
  let fail!: (e: unknown) => void;
  const p = new Promise<T>((res, rej) => {
    settle = res;
    fail = rej;
  });
  return { p, settle, fail };
}

function placeIo(place: () => Promise<PlaceAnswer>) {
  const busy: boolean[] = [];
  const words: (string | null)[] = [];
  const io: PlaceIo & { placed: number } = {
    placed: 0,
    place,
    setBusy: (b) => busy.push(b),
    onPlaced: () => {
      io.placed += 1;
    },
    onProblem: (w) => words.push(w),
  };
  return { io, busy, words };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('R-784 Place order: one tap, one order', () => {
  check('two fast taps send the order once', async () => {
    const guard = { current: false };
    const hold = later<PlaceAnswer>();
    const place = vi.fn(() => hold.p);
    const { io } = placeIo(place);
    const first = placeOrderTap(guard, io);
    const second = await placeOrderTap(guard, io);
    expect(second).toBe('busy');
    hold.settle({ ok: true });
    expect(await first).toBe('ok');
    expect(place).toHaveBeenCalledTimes(1);
    expect(io.placed).toBe(1);
  });

  check('after a placed order the button stays held while the page leaves (a late tap cannot order again)', async () => {
    const guard = { current: false };
    const place = vi.fn(async (): Promise<PlaceAnswer> => ({ ok: true }));
    const { io } = placeIo(place);
    await placeOrderTap(guard, io);
    expect(guard.current).toBe(true);
    expect(await placeOrderTap(guard, io)).toBe('busy');
    expect(place).toHaveBeenCalledTimes(1);
  });
});

describe('R-784 Place order: a failure never spins for good', () => {
  check('a refusal shows the gym’s own words, stops the spinner and frees the button', async () => {
    const guard = { current: false };
    const { io, busy, words } = placeIo(async () => ({ ok: false, message: 'Protein bar just sold out.' }));
    expect(await placeOrderTap(guard, io)).toBe('ok');
    expect(words.at(-1)).toBe('Protein bar just sold out.');
    expect(busy).toEqual([true, false]);
    expect(guard.current).toBe(false);
    expect(io.placed).toBe(0);
  });

  check('an error shows the plain line, is logged, stops the spinner, and the next tap works', async () => {
    const guard = { current: false };
    let calls = 0;
    const { io, busy, words } = placeIo(async () => {
      calls += 1;
      if (calls === 1) throw new Error('boom');
      return { ok: true };
    });
    expect(await placeOrderTap(guard, io)).toBe('failed');
    expect(words.at(-1)).toBe(ORDER_NOT_PLACED);
    expect(busy).toEqual([true, false]);
    expect(guard.current).toBe(false);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('[ForgeErr]'))).toBe(true);
    expect(await placeOrderTap(guard, io)).toBe('ok');
    expect(io.placed).toBe(1);
  });

  check('an error while leaving the page after a placed order is logged, never shown as a failed order', async () => {
    const guard = { current: false };
    const { io, words } = placeIo(async () => ({ ok: true }));
    io.onPlaced = () => {
      throw new Error('navigation');
    };
    expect(await placeOrderTap(guard, io)).toBe('ok');
    expect(words.filter((w) => w)).toEqual([]);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('[ForgeErr]'))).toBe(true);
  });

  check('an order that lands after the member left the bag frees the button for their return', async () => {
    const guard = { current: false };
    const { io, busy } = placeIo(async () => ({ ok: true }));
    io.onPlaced = () => false;
    await placeOrderTap(guard, io);
    expect(busy).toEqual([true, false]);
    expect(guard.current).toBe(false);
  });

  check('a new tap clears the last problem line first', async () => {
    const guard = { current: false };
    const { io, words } = placeIo(async () => ({ ok: true }));
    await placeOrderTap(guard, io);
    expect(words[0]).toBeNull();
  });

  it('the failure line is plain and complete', () => {
    expect(ORDER_NOT_PLACED).toBe('We do not know if your order went through. Check "My orders" before you tap "Place order" again, so you do not place it twice.');
  });
});

describe('R-784 Cancel order: never stuck on "Cancelling…"', () => {
  function cancelIo(cancel: () => Promise<string | null>, confirm = async () => true) {
    const on: boolean[] = [];
    const words: (string | null)[] = [];
    return { io: { confirm, cancel, setCancelling: (b: boolean) => on.push(b), onWords: (w: string | null) => words.push(w) }, on, words };
  }

  check('an error shows the calm line, is logged, and frees Cancel', async () => {
    const guard = { current: false };
    const { io, on, words } = cancelIo(async () => {
      throw new Error('boom');
    });
    expect(await cancelOrderTap(guard, io)).toBe('failed');
    expect(on).toEqual([true, false]);
    expect(words.at(-1)).toBe(CANCEL_FAILED);
    expect(guard.current).toBe(false);
    expect(warn.mock.calls.some((c) => String(c[0]).includes('[ForgeErr]'))).toBe(true);
  });

  check('two fast taps cancel once', async () => {
    const guard = { current: false };
    const hold = later<string | null>();
    const cancel = vi.fn(() => hold.p);
    const { io } = cancelIo(cancel);
    const first = cancelOrderTap(guard, io);
    expect(await cancelOrderTap(guard, io)).toBe('busy');
    hold.settle(null);
    await first;
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(guard.current).toBe(false);
  });

  check('"Keep order" sends nothing and frees Cancel', async () => {
    const guard = { current: false };
    const cancel = vi.fn(async () => null);
    const { io, on } = cancelIo(cancel, async () => false);
    expect(await cancelOrderTap(guard, io)).toBe('ok');
    expect(cancel).not.toHaveBeenCalled();
    expect(on).toEqual([]);
    expect(guard.current).toBe(false);
  });

  check('the server’s own words still show (a refused cancel)', async () => {
    const guard = { current: false };
    const { io, words } = cancelIo(async () => 'This order is no longer at the gym.');
    await cancelOrderTap(guard, io);
    expect(words.at(-1)).toBe('This order is no longer at the gym.');
  });
});

describe('R-784 family guard: the order buttons go through the helper', () => {
  check('the Shop bag never calls placeGymOrder( itself', () => {
    const src = read('shop/BagScreen.tsx');
    expect(src).not.toMatch(/placeGymOrder\(/);
    expect(src).toMatch(/placeOrderTap\(/);
  });

  check('My orders calls cancelGymOrder( only as the cancel step of the helper', () => {
    const src = read('shop/OrdersScreen.tsx');
    const calls = src.match(/.*cancelGymOrder\(/g) ?? [];
    expect(calls.length).toBeGreaterThan(0);
    for (const line of calls) expect(line).toMatch(/cancel: \(\) => cancelGymOrder\($/);
    expect(src).toMatch(/cancelOrderTap\(cancelGuard,/);
  });

  check('My orders refresh always ends (finally) so the pull spinner and the updates never stop for good', () => {
    const src = read('shop/OrdersScreen.tsx');
    const at = src.indexOf('const refresh = useCallback');
    const body = src.slice(at, src.indexOf('}, [loadPay]);', at));
    expect(body).toMatch(/finally\s*\{[^}]*running\.current = false/);
  });

  check('the saved order id is cleared only after the bag and order list are updated', () => {
    const src = read('shop/gymActions.ts');
    const at = src.indexOf('export async function placeGymOrder');
    const body = src.slice(at, src.indexOf('export async function cancelGymOrder', at));
    const cleared = body.indexOf('setPendingOrder(null)');
    expect(cleared).toBeGreaterThan(body.indexOf('after.putOrder(r.data)'));
  });
});
