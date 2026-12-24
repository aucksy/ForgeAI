// R-1194: "Ask MettleUp to call me" on the sign-in page: the checks and the answers.
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CALL_ME_WORDS, callAskErrors, sendCallAsk, type CallAsk } from '../../src/crm/auth/callAsk';

const ASK: CallAsk = { gym: 'Iron House', phone: '98290 12345', other: '', when: 'any' };

describe('the boxes', () => {
  it('a good request has no error; each wrong box has its own words', () => {
    expect(callAskErrors(ASK)).toEqual({});
    expect(callAskErrors({ ...ASK, other: '98765 43210' })).toEqual({});
    expect(callAskErrors({ ...ASK, gym: '  ' })).toEqual({ gym: CALL_ME_WORDS.noGym });
    expect(callAskErrors({ ...ASK, phone: '98290' })).toEqual({ phone: CALL_ME_WORDS.badPhone });
    expect(callAskErrors({ ...ASK, other: '98290' })).toEqual({ other: CALL_ME_WORDS.badPhone });
  });
});

describe('sending', () => {
  afterEach(() => vi.restoreAllMocks());
  const answers = (status: number) => vi.fn(async () => new Response('{}', { status })) as unknown as typeof fetch;

  it('saved only when our server says 201; every other answer keeps the boxes and says what to do', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await sendCallAsk(ASK, answers(201))).toBeNull();
    expect(await sendCallAsk(ASK, answers(429))).toBe(CALL_ME_WORDS.tooMany);
    const full = (async () => new Response('{"error":"x","reason":"day"}', { status: 429 })) as unknown as typeof fetch;
    expect(await sendCallAsk(ASK, full)).toBe(CALL_ME_WORDS.tooManyAll);
    for (const s of [200, 404, 503]) expect(await sendCallAsk(ASK, answers(s))).toBe(CALL_ME_WORDS.unsure);
    expect(await sendCallAsk(ASK, (async () => { throw new TypeError('Failed to fetch'); }) as unknown as typeof fetch)).toBe(CALL_ME_WORDS.unsure);
  });

  it('a line that hangs: after 20 seconds the page says what to do, and the buttons work again', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.useFakeTimers();
    try {
      const hangs = ((_: string, init: RequestInit) => new Promise((_ok, no) => { init.signal!.addEventListener('abort', () => no(new Error('stopped'))); })) as unknown as typeof fetch;
      const answer = sendCallAsk(ASK, hangs);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(await answer).toBe(CALL_ME_WORDS.unsure);
    } finally {
      vi.useRealTimers();
    }
  });

  it('the page never says that we call the number that was typed', () => {
    expect(CALL_ME_WORDS.sentNext).toContain('saved for your gym');
    expect(Object.values(CALL_ME_WORDS).join(' ')).not.toMatch(/call you on|call this number/i);
  });
});
