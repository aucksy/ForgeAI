/**
 * "Verify with WhatsApp" (8 Nov 2026): the panel side. The Worker's answers are checked before use, the wa.me
 * link carries the exact message, the business number and the countdown read right, and the mode switch keeps
 * the old "we send you a code" way when inbound is off. The Worker itself: deploy/panel/phoneInbound.test.mjs.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  PhoneCodeFailure,
  formatWaNumber,
  inboundLink,
  inboundStartFrom,
  inboundStatus,
  inboundStatusFrom,
  minutesLeft,
  phoneCodeAvailable,
  phoneCodeMode,
} from '../../src/crm/auth/phoneCode';

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the mode', () => {
  it("is 'inbound' only when the Worker says so; 'send' for the old answer; 'off' for anything else", async () => {
    const cases: [unknown, number, string][] = [
      [{ available: true, mode: 'inbound' }, 200, 'inbound'],
      [{ available: true, mode: 'send' }, 200, 'send'],
      [{ available: true }, 200, 'send'],
      [{ available: false }, 200, 'off'],
      [{ available: 'yes', mode: 'inbound' }, 200, 'off'],
      [{ available: true, mode: 'inbound' }, 500, 'off'],
    ];
    for (const [body, status, want] of cases) {
      vi.stubGlobal('fetch', vi.fn(async () => answer(body, status)));
      expect(await phoneCodeMode()).toBe(want);
    }
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    expect(await phoneCodeMode()).toBe('off');
    expect(await phoneCodeAvailable()).toBe(false);
  });
});

describe('the Worker answers', () => {
  const good = { ok: true, id: '0b8c1c1e-1111-4222-8333-444455556666', code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913', expiresAt: 1_800_000 };

  it('a start answer is used only when every part is there', () => {
    expect(inboundStartFrom(good)).toEqual({ id: good.id, code: '482913', waNumber: '919000099999', waText: 'MettleUp code 482913', expiresAt: 1_800_000 });
    for (const bad of [{ ...good, id: 1 }, { ...good, waNumber: '+91 90000' }, { ...good, expiresAt: '1' }, { ok: true }]) {
      expect(() => inboundStartFrom(bad as Record<string, unknown>)).toThrow(PhoneCodeFailure);
    }
  });

  it('a status answer: the five states, the proof and the "changed message" hint; anything odd is still waiting', () => {
    expect(inboundStatusFrom({ state: 'verified', proof: 'v1.pin.9000000001.1.n.h' })).toEqual({ state: 'verified', proof: 'v1.pin.9000000001.1.n.h' });
    expect(inboundStatusFrom({ state: 'waiting', hint: 'no_code' })).toEqual({ state: 'waiting', hint: 'no_code' });
    for (const s of ['wrong_number', 'expired', 'too_many']) expect(inboundStatusFrom({ state: s }).state).toBe(s);
    expect(inboundStatusFrom({ state: 'hacked', hint: 'x' })).toEqual({ state: 'waiting' });
  });

  it('status: no network is OFFLINE (the screen keeps asking); the id goes in the address, never the number', async () => {
    const seen: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        seen.push(url);
        return answer({ ok: true, state: 'waiting' });
      }),
    );
    expect((await inboundStatus(good.id)).state).toBe('waiting');
    expect(seen).toEqual([`/api/phone-code/inbound/status?id=${good.id}`]);
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));
    await expect(inboundStatus(good.id)).rejects.toMatchObject({ code: 'OFFLINE' });
  });

  /** As the browser does it: a promise that never ends, and fails only when the question is ended. */
  const hangs = (signal?: AbortSignal | null) => new Promise<never>((_, no) => signal?.addEventListener('abort', () => no(new DOMException('ended', 'AbortError'))));
  /** What the question gave, or 'open' while it still runs. */
  const outcome = (question: Promise<unknown>) => {
    const box: { is: unknown } = { is: 'open' };
    question.then((v) => (box.is = v), (e: unknown) => (box.is = e instanceof PhoneCodeFailure ? e.code : e));
    return box;
  };

  it('R-1329: a question that hangs, or whose body hangs, ends after 15 seconds and is no "no internet"', async () => {
    vi.useFakeTimers();
    const body = (signal?: AbortSignal | null) => Promise.resolve({ ok: true, status: 200, json: () => hangs(signal) });
    for (const never of [hangs, body]) {
      vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => never(init?.signal)));
      const got = outcome(inboundStatus(good.id));
      await vi.advanceTimersByTimeAsync(14_999);
      expect(got.is, never.name).toBe('open');
      await vi.advanceTimersByTimeAsync(1);
      expect(got.is, never.name).toBe('TRY_AGAIN');
      expect(vi.getTimerCount(), 'no timer is left').toBe(0);
    }
  });

  it('R-1329: the page can end its question at once; a good answer leaves no timer', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => hangs(init?.signal)));
    const ctl = new AbortController();
    const got = outcome(inboundStatus(good.id, ctl.signal));
    ctl.abort();
    await vi.advanceTimersByTimeAsync(0);
    expect(got.is).toBe('TRY_AGAIN');
    vi.stubGlobal('fetch', vi.fn(async () => answer({ ok: true, state: 'waiting' })));
    expect((await inboundStatus(good.id)).state).toBe('waiting');
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('R-1329: one clock for the server, the panel and the join page', () => {
  /** The value of `NAME = 17 * 60_000` or `NAME = 120_000` in a file, in minutes. */
  const minutes = (file: string, name: string) => {
    const m = new RegExp(`\\b${name} = (\\d[\\d_]*)(?: \\* ([\\d_]+))?[,;]`).exec(readFileSync(resolve(__dirname, '../..', file), 'utf8'));
    if (!m) throw new Error(`${name} is not in ${file}`);
    return (Number(m[1].replace(/_/g, '')) * Number((m[2] ?? '1').replace(/_/g, ''))) / 60_000;
  };
  const SERVER = '../../deploy/panel/phoneInbound.js';
  const PANEL = 'src/crm/auth/WhatsAppVerify.tsx';
  const JOIN = 'public/join-online.html';

  it('a person can come back for 17 minutes, for a new PIN 10, and a lost answer is asked again for 2', () => {
    expect([minutes(SERVER, 'KEEP_MS'), minutes(PANEL, 'LATE_MS'), minutes(JOIN, 'LATE_MS')]).toEqual([17, 17, 17]);
    expect([minutes(SERVER, 'KEEP_PIN_MS'), minutes(PANEL, 'LATE_PIN_MS')]).toEqual([10, 10]);
    expect([minutes(SERVER, 'AGAIN_MS'), minutes(PANEL, 'LATE_TRY_MS'), minutes(JOIN, 'LATE_TRY_MS')]).toEqual([2, 2, 2]);
  });

  it('Forgot PIN has the short time, a new gym the long one', () => {
    const src = (f: string) => readFileSync(resolve(__dirname, '../../src/crm/auth', f), 'utf8');
    expect(src('ForgotPin.tsx')).toContain('lateMs={LATE_PIN_MS}');
    expect(src('SignInForms.tsx')).toContain('lateMs={LATE_MS}');
  });
});

describe('the words and links', () => {
  it('wa.me goes to the business number with the exact message', () => {
    expect(inboundLink({ waNumber: '919000099999', waText: 'MettleUp code 482913' })).toBe('https://wa.me/919000099999?text=MettleUp%20code%20482913');
  });

  it('the business number reads like an Indian number', () => {
    expect(formatWaNumber('919000099999')).toBe('+91 90000 99999');
    expect(formatWaNumber('14155550100')).toBe('+14155550100');
  });

  it('the countdown: m:ss, never below 0:00', () => {
    expect(minutesLeft(10 * 60_000)).toBe('10:00');
    expect(minutesLeft(581_000)).toBe('9:41');
    expect(minutesLeft(500)).toBe('0:01');
    expect(minutesLeft(-5000)).toBe('0:00');
  });
});
