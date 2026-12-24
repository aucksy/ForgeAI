// #34 alerts: the member app's crash reports (src/lib/crashReport.ts).
import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.59.0', extra: {} } } }));

import { CRASH_FILE, makeOutbox } from '@/lib/crashOutbox';
import { CRASH_URLS, FATAL_WAIT_MS, MAX_PER_RUN, crashBody, describeError, installCrashReports, makeReporter, postCrash, sendCrash, sendKept, useCrashOutbox } from '@/lib/crashReport';

function fakeErrorUtils() {
  const calls: { error: unknown; fatal?: boolean }[] = [];
  let handler = (error: unknown, fatal?: boolean) => void calls.push({ error, fatal });
  return {
    calls,
    getGlobalHandler: () => handler,
    setGlobalHandler: (h: typeof handler) => {
      handler = h;
    },
    fire: (e: unknown, fatal?: boolean) => handler(e, fatal),
  };
}

describe('member crash reports', () => {
  it('the body has only the error, the version, where, and fatal', () => {
    const b = JSON.parse(crashBody('TypeError: x', 'at A', '0.59.0', 'app', true));
    expect(Object.keys(b).sort()).toEqual(['app', 'fatal', 'message', 'screen', 'source', 'stack']);
    expect(b.source).toBe('member');
    expect(describeError(new RangeError('bad')).message).toBe('RangeError: bad');
  });

  it('a long path is cut to the name of the script; the place in the script stays', () => {
    const id = '7A1B2C3D-0E4F-4A5B-8C6D-7E8F9A0B1C2D';
    const app = `/var/containers/Bundle/Application/${id}/MettleUp.app`;
    const stack = [
      'TypeError: x',
      `    at show (address at ${app}/main.jsbundle:1:1234567)`,
      `    at file:///private${app}/main.jsbundle:1:89`,
      `close@${app}/main.jsbundle:1:90`,
    ].join('\n');
    const b = JSON.parse(crashBody(`Error: no file /var/mobile/Containers/Data/Application/${id}/Documents/a.db`, stack, '0.87.0', 'app', true));
    expect(JSON.stringify(b)).not.toContain(id);
    expect(b.message).toBe('Error: no file Documents/a.db');
    expect(b.stack.split('\n')).toEqual(['TypeError: x', '    at show (address at main.jsbundle:1:1234567)', '    at main.jsbundle:1:89', 'close@main.jsbundle:1:90']);
    const android = '    at show (address at index.android.bundle:1:1234567)';
    expect(JSON.parse(crashBody('m', android, '0.87.0', 'app', true)).stack).toBe(android);
  });

  it('each kind once, at most a few per run', () => {
    const send = vi.fn(async () => undefined);
    const report = makeReporter(send, '0.59.0');
    expect(report(new Error('a'), 'app', false)).not.toBeNull();
    expect(report(new Error('a'), 'app', false)).toBeNull();
    for (let i = 0; i < 10; i++) report(new Error(`b${i}`), 'app', false);
    expect(send).toHaveBeenCalledTimes(MAX_PER_RUN);
  });

  it('does nothing in development', () => {
    expect(installCrashReports({ dev: true, errorUtils: fakeErrorUtils() })).toBe(false);
  });

  it('a non-fatal error is sent and the old handler still runs at once', () => {
    const eu = fakeErrorUtils();
    const send = vi.fn(async () => undefined);
    const log = { error: vi.fn() };
    expect(installCrashReports({ dev: false, errorUtils: eu, send, app: '0.59.0', log })).toBe(true);
    eu.fire(new Error('soft'), false);
    expect(eu.calls).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('a fatal error waits for its report (never longer than the limit), then the old handler runs', async () => {
    vi.useFakeTimers();
    try {
      const eu = fakeErrorUtils();
      const send = vi.fn(() => new Promise(() => undefined)); // never answers
      installCrashReports({ dev: false, errorUtils: eu, send, app: '0.59.0', log: { error: vi.fn() } });
      eu.fire(new Error('hard'), true);
      expect(eu.calls).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(FATAL_WAIT_MS);
      expect(eu.calls).toHaveLength(1);
      expect(eu.calls[0].fatal).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it('a screen that crashed (the boundary log line) is sent, and the log still prints', () => {
    const send = vi.fn(async () => undefined);
    const printed = vi.fn();
    const log = { error: printed };
    installCrashReports({ dev: false, errorUtils: fakeErrorUtils(), send, app: '0.59.0', log });
    log.error('[ScreenErrorBoundary] a screen crashed:', new TypeError('oops'), '\n    in Workout');
    log.error('something else', new Error('not a crash'));
    expect(printed).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledTimes(1);
    const body = JSON.parse((send.mock.calls[0] as unknown as [string])[0]);
    expect(body).toMatchObject({ message: 'TypeError: oops', screen: 'screen', fatal: false });
    expect(body.stack).toContain('in Workout');
  });

  it('tries the old address when the new one has no box', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const post = vi.fn(async (url: string) => new Response('', { status: url === CRASH_URLS[0] ? 404 : 201 }));
    await postCrash('{}', post as unknown as typeof fetch);
    expect(post.mock.calls.map((c) => c[0])).toEqual([...CRASH_URLS]);
    warn.mockRestore();
  });
});

// R-1139: a report is saved on the phone first, and the server's answer decides whether it stays there.
describe('a report that can wait', () => {
  const replies = (...statuses: (number | 'none')[]) => {
    let i = 0;
    return vi.fn(async (_url: string) => {
      const s = statuses[Math.min(i++, statuses.length - 1)];
      if (s === 'none') throw new Error('no network');
      return { status: s } as Response;
    });
  };
  const ask = (post: unknown) => sendCrash('{}', post as typeof fetch);

  it.each([
    ['201', [201], 'sent', 1],
    ['200, seen before', [200], 'sent', 1],
    ['400', [400], 'refused', 1],
    ['413', [413], 'refused', 1],
    ['429', [429], 'keep', 1],
    ['403 (a guard in front of the server)', [403], 'keep', 1],
    ['408', [408], 'keep', 1],
    ['404, then 403', [404, 403], 'keep', 2],
    ['404 on both', [404, 404], 'keep', 2],
    ['404, then 201', [404, 201], 'sent', 2],
    ['500 on both', [500, 503], 'keep', 2],
    ['500, then 400', [500, 400], 'refused', 2],
    ['no answer on both', ['none', 'none'], 'keep', 2],
    ['no answer, then 201', ['none', 201], 'sent', 2],
  ] as [string, (number | 'none')[], string, number][])('the server answers %s', async (_name, statuses, answer, calls) => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const post = replies(...statuses);
    expect(await ask(post)).toBe(answer);
    expect(post.mock.calls.map((c) => c[0])).toEqual(CRASH_URLS.slice(0, calls));
    warn.mockRestore();
  });

  const phone = () => {
    const files: Record<string, string> = {};
    return {
      files,
      read: (n: string) => files[n] ?? null,
      write: (n: string, t: string) => void (files[n] = t),
      move: (from: string, to: string) => {
        files[to] = files[from];
        delete files[from];
      },
    };
  };
  const body = crashBody('TypeError: x', 'at A', '0.87.0', 'app', true);

  it('the file is written before the send, and the report leaves it after "sent" and "refused" only', async () => {
    for (const [answer, left] of [['sent', 0], ['refused', 0], ['keep', 1]] as const) {
      const store = phone();
      const outbox = makeOutbox(store);
      useCrashOutbox(outbox);
      let savedBeforeSend = '';
      await sendKept(body, async () => {
        savedBeforeSend = store.files[CRASH_FILE];
        return answer;
      });
      expect(savedBeforeSend, answer).toContain('TypeError: x');
      expect(outbox.waiting(), answer).toHaveLength(left);
    }
    useCrashOutbox(null);
  });

  it('without a phone file, or with one that cannot be written, the report is still sent', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const send = vi.fn(async (_b: string) => 'sent' as const);
    useCrashOutbox(null);
    await sendKept(body, send);
    useCrashOutbox(makeOutbox({ read: () => null, write: () => { throw new Error('disk full'); }, move: () => undefined }));
    await sendKept(body, send);
    expect(send.mock.calls.map((c) => c[0])).toEqual([body, body]);
    useCrashOutbox(null);
    warn.mockRestore();
  });

  it('the app\'s own reporter saves a fatal error at once, before the app can close', () => {
    const store = phone();
    useCrashOutbox(makeOutbox(store));
    vi.stubGlobal('fetch', () => new Promise(() => undefined)); // no answer yet
    const eu = fakeErrorUtils();
    installCrashReports({ dev: false, errorUtils: eu, app: '0.87.0', log: { error: vi.fn() } });
    eu.fire(new Error('hard'), true);
    expect(store.files[CRASH_FILE]).toContain('Error: hard');
    vi.unstubAllGlobals();
    useCrashOutbox(null);
  });
});
