import { afterEach, describe, expect, it, vi } from 'vitest';

import { fetchWithTimeout, orStopped } from '@/lib/fetchTimeout';

afterEach(() => vi.unstubAllGlobals());

const failureOf = async (p: Promise<unknown>): Promise<{ name?: string; message?: string } | null> => {
  try {
    await p;
    return null;
  } catch (e) {
    return e as { name?: string; message?: string };
  }
};
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
const never = <T>(): Promise<T> => new Promise<T>(() => undefined);

describe('fetchWithTimeout (review 21 Oct)', () => {
  it('a stalled request is given up after the limit', async () => {
    vi.stubGlobal('fetch', (_u: string, init: RequestInit) => new Promise((_res, rej) => init.signal?.addEventListener('abort', () => rej(new Error('aborted')))));
    await expect(fetchWithTimeout('https://x', {}, 20)).rejects.toThrow('aborted');
  });
  it('a quick answer comes back untouched', async () => {
    vi.stubGlobal('fetch', async () => new Response('ok', { status: 201 }));
    expect((await fetchWithTimeout('https://x', {}, 1000)).status).toBe(201);
  });
});

describe('fetchWithTimeout: the limit covers the whole call (R-1142)', () => {
  it('the server answers, then the body never comes: given up at the limit', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, status: 200, headers: new Headers(), text: () => never<string>(), json: () => never<unknown>() }));
    const read = async () => (await fetchWithTimeout('https://x', {}, 20)).text();
    const end = await Promise.race([failureOf(read()), wait(1000).then(() => ({ name: 'still waiting' }))]);
    expect(end?.name).toBe('AbortError');
  });
  it('a request that does not listen to the stop signal is given up too', async () => {
    vi.stubGlobal('fetch', () => never<Response>());
    const end = await Promise.race([failureOf(fetchWithTimeout('https://x', {}, 20)), wait(1000).then(() => ({ name: 'still waiting' }))]);
    expect(end?.name).toBe('AbortError');
  });
  it('status, headers and body of a normal answer are kept', async () => {
    vi.stubGlobal('fetch', async () => new Response('{"a":1}', { status: 404, headers: { 'content-type': 'application/json', Location: 'https://x/up' } }));
    const res = await fetchWithTimeout('https://x/y', {}, 1000);
    expect(res.status).toBe(404);
    expect(res.ok).toBe(false);
    expect(res.headers.get('content-type')).toBe('application/json');
    expect(res.headers.get('Location')).toBe('https://x/up');
    expect(await res.json()).toEqual({ a: 1 });
  });
  it('an answer with no body (204) works', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 204 }));
    const res = await fetchWithTimeout('https://x', {}, 1000);
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
  });
});

describe('orStopped (R-1142)', () => {
  it('gives the answer of the job, and its own failure', async () => {
    const { signal } = new AbortController();
    expect(await orStopped(Promise.resolve(7), signal)).toBe(7);
    expect((await failureOf(orStopped(Promise.reject(new Error('refused')), signal)))?.message).toBe('refused');
  });
  it('the signal stops: it fails at once with the name AbortError; a late answer changes nothing', async () => {
    const ac = new AbortController();
    let answer: (v: number) => void = () => undefined;
    const end = failureOf(orStopped(new Promise<number>((done) => (answer = done)), ac.signal));
    ac.abort();
    answer(7);
    expect((await end)?.name).toBe('AbortError');
  });
  it('a late failure of the job is quiet, also when the signal was stopped before the start', async () => {
    const loose: unknown[] = [];
    const note = (e: unknown) => void loose.push(e);
    process.on('unhandledRejection', note);
    try {
      for (const before of [true, false]) {
        const ac = new AbortController();
        if (before) ac.abort();
        let fail: (e: Error) => void = () => undefined;
        const end = failureOf(orStopped(new Promise<number>((_done, no) => (fail = no)), ac.signal));
        if (!before) ac.abort();
        expect((await end)?.name).toBe('AbortError');
        fail(new Error('late'));
        await wait(10);
      }
      expect(loose).toEqual([]);
    } finally {
      process.off('unhandledRejection', note);
    }
  });
});
