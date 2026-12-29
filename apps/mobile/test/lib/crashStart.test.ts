// R-1139 (design D7): what the crash reporter does at each start, and in which order.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.99.0', extra: {} } } }));

/** The cache folder behind expo-file-system 56: a write empties the file first, a move wants "overwrite". */
const disk = vi.hoisted(() => ({ files: {} as Record<string, string>, full: false }));
vi.mock('expo-file-system', () => ({
  Paths: { cache: 'cache' },
  File: class {
    constructor(_folder: string, public name: string) {}
    get exists(): boolean {
      return this.name in disk.files;
    }
    textSync(): string {
      return disk.files[this.name];
    }
    create(): void {
      if (this.exists) throw new Error('file already exists');
      disk.files[this.name] = '';
    }
    write(text: string): void {
      disk.files[this.name] = disk.full ? '' : text;
      if (disk.full) throw new Error('disk full');
    }
    moveSync(to: { name: string }, options?: { overwrite?: boolean }): void {
      if (to.name in disk.files && !options?.overwrite) throw new Error('destination already exists');
      disk.files[to.name] = disk.files[this.name];
      delete disk.files[this.name];
    }
  },
}));

import { CRASH_FILE, makeOutbox, type CrashAnswer } from '@/lib/crashOutbox';
import { sendKept, useCrashOutbox } from '@/lib/crashReport';
import { phoneStore, startCrashReports, type NativeCrash } from '@/lib/crashStart';

const NOW = Date.UTC(2030, 0, 10, 12);
const now = () => NOW;
const line = (n: number, over: Record<string, unknown> = {}): string =>
  JSON.stringify({ kind: 'java', name: `com.forgeai.Error${n}`, where: '', frames: [`com.forgeai.A.a:${n}`], app: '0.87.0', at: NOW - 1000 + n, ...over });

/** A phone that writes down, in order, what happens on it. */
function phone(log: string[] = []) {
  const files: Record<string, string> = {};
  return {
    log,
    files,
    full: false,
    read(name: string): string | null {
      return files[name] ?? null;
    },
    /** A full phone does what a real one does: the write first empties the file, then fails. */
    write(name: string, text: string): void {
      files[name] = this.full ? '' : text;
      if (this.full) throw new Error('disk full');
    },
    move(from: string, to: string): void {
      log.push('save');
      files[to] = files[from];
      delete files[from];
    },
  };
}
/** A phone part: each read gives the next list; the last one stays empty. */
function phonePart(log: string[], reads: string[][]) {
  let listener: () => void = () => undefined;
  const native = {
    collect: vi.fn(async (): Promise<string[]> => {
      log.push('collect');
      return reads.shift() ?? [];
    }),
    done: vi.fn(async (): Promise<void> => void log.push('done')),
    addListener: vi.fn((_event: 'onCrash', cb: () => void): unknown => {
      log.push('listen');
      listener = cb;
      return { remove: () => undefined };
    }),
  };
  return { native, onCrash: () => listener() };
}
const sender = (log: string[], answer: CrashAnswer = 'sent') =>
  vi.fn(async (body: string): Promise<CrashAnswer> => {
    log.push(`send ${JSON.parse(body).message.replace('Phone crash (java): com.forgeai.', '')}`);
    return answer;
  });
const waitingIn = (p: { files: Record<string, string> }): number => (JSON.parse(p.files[CRASH_FILE] ?? '[]') as unknown[]).length;

afterEach(() => {
  useCrashOutbox(null);
  vi.restoreAllMocks();
});

describe('the app entry', () => {
  const root = resolve(__dirname, '../..');
  const file = (p: string) => readFileSync(resolve(root, p), 'utf8');
  const imports = (p: string) => [...file(p).matchAll(/^import (?:[^;'"]*? from )?['"]([^'"]+)['"];/gm)].map((m) => m[1]);

  it('the reporter and its start come first, then the theme before the router, and the background jobs stay', () => {
    expect(imports('index.js')).toEqual([
      './src/lib/crashReport',
      './src/lib/crashStart',
      './src/theme/bootTheme',
      './src/shop/noticeTask',
      './src/lib/catchUpTask',
      'expo-router/entry',
    ]);
  });

  it('nothing that loads before the theme imports a theme file', () => {
    const allowed: Record<string, string[]> = {
      'src/lib/crashReport.ts': ['expo-constants', './crashOutbox'],
      'src/lib/crashStart.ts': ['expo-file-system', './crashNative', './crashOutbox', './crashReport'],
      'src/lib/crashNative.ts': ['./crashReport'],
      'src/lib/crashOutbox.ts': [],
    };
    for (const [path, list] of Object.entries(allowed)) expect(imports(path), path).toEqual(list);
  });
});

describe('a start', () => {
  it('nothing in development', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [[line(1)]]);
    const send = sender(p.log);
    await startCrashReports({ dev: true, store: p, native, send, now });
    expect(p.log).toEqual([]);
  });

  it('listens before the first read, saves before "done", and sends after it', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [[line(1), line(2)]]);
    await startCrashReports({ dev: false, store: p, native, send: sender(p.log), now });
    expect(p.log.filter((x) => x !== 'save')).toEqual(['listen', 'collect', 'done', 'send Error1', 'send Error2']);
    expect(p.log.indexOf('save')).toBeLessThan(p.log.indexOf('done'));
    expect(waitingIn(p)).toBe(0);
  });

  it('what waits already goes out first, before the phone part is read', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [[line(1)]]);
    await startCrashReports({ dev: false, store: p, native, send: sender([], 'keep'), now });
    expect(waitingIn(p)).toBe(1);

    p.log.length = 0;
    await startCrashReports({ dev: false, store: p, native, send: sender(p.log), now });
    expect(p.log.filter((x) => x !== 'save')).toEqual(['send Error1', 'listen', 'collect']);
    expect(waitingIn(p)).toBe(0);
  });

  it('the same crash read twice is told once, also when the first copy goes out before the second read', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [[line(1)], [line(1)]]);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const done = native.done;
    native.done = vi.fn(async (): Promise<void> => Promise.reject(new Error('died')));
    await startCrashReports({ dev: false, store: p, native, send: sender([], 'keep'), now });
    native.done = done;
    const send = sender(p.log);
    await startCrashReports({ dev: false, store: p, native, send, now });
    expect(native.collect).toHaveBeenCalledTimes(2);
    expect(waitingIn(p)).toBe(0);
    await startCrashReports({ dev: false, store: p, native, send, now });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('the same crash read twice with no internet is one report on the phone', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [[line(1)], [line(1)]]);
    native.done = vi.fn(async (): Promise<void> => Promise.reject(new Error('died')));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const start = () => startCrashReports({ dev: false, store: p, native, send: sender(p.log, 'keep'), now });
    await start();
    await start();
    expect(waitingIn(p)).toBe(1);
  });

  it('a full phone: "done" is not called, so the phone part keeps the crash, and what waits already stays', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const p = phone();
    const { native } = phonePart(p.log, [[line(2)], [line(1)]]);
    await startCrashReports({ dev: false, store: p, native, send: sender([], 'keep'), now });
    native.done.mockClear();
    p.full = true;
    await startCrashReports({ dev: false, store: p, native, send: sender([], 'keep'), now });
    expect(native.done).toHaveBeenCalledTimes(0);
    expect(waitingIn(p)).toBe(1);
  });

  it('the real file of the phone: a second save goes over the first, and a full phone keeps the old one', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const outbox = makeOutbox(phoneStore, now);
    expect(outbox.waiting()).toHaveLength(0);
    expect(outbox.add('{"message":"a"}').saved).toBe(true);
    expect(outbox.add('{"message":"b"}').saved).toBe(true);
    expect(Object.keys(disk.files)).toEqual([CRASH_FILE]);
    disk.full = true;
    expect(outbox.add('{"message":"c"}').saved).toBe(false);
    disk.full = false;
    expect(makeOutbox(phoneStore, now).waiting().map((r) => r.body)).toEqual(['{"message":"a"}', '{"message":"b"}']);
  });

  it('a line that says nothing, or a crash the screen code told already, is dropped for good', async () => {
    const p = phone();
    const { native } = phonePart(p.log, [['{', line(1, { name: 'com.facebook.react.common.JavascriptException' })]]);
    const send = sender(p.log);
    await startCrashReports({ dev: false, store: p, native, send, now });
    expect(send).toHaveBeenCalledTimes(0);
    expect(native.done).toHaveBeenCalledTimes(1);
  });

  it('a build without the phone part: the waiting reports still go out, and the reporter has its file', async () => {
    const p = phone();
    await startCrashReports({ dev: false, store: p, native: null, send: sender(p.log), now });
    await sendKept('{"message":"x"}', async () => 'keep');
    expect(waitingIn(p)).toBe(1);
  });

  it('a phone part that fails stops nothing', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const p = phone();
    const bad: NativeCrash = {
      collect: async () => Promise.reject(new Error('no file')),
      done: async () => undefined,
      addListener: () => {
        throw new Error('no events');
      },
    };
    await startCrashReports({ dev: false, store: p, native: bad, send: sender(p.log), now });
    expect(warn.mock.calls.map((c) => String(c[0]).startsWith('[crash] '))).toEqual([true, true]);
  });
});

describe('a report that Apple gives later', () => {
  it('during a read: one more read afterwards, never two at the same time', async () => {
    const p = phone();
    const { native, onCrash } = phonePart(p.log, []);
    const open: ((lines: string[]) => void)[] = [];
    native.collect = vi.fn(() => new Promise<string[]>((r) => void open.push(r)));
    const end = startCrashReports({ dev: false, store: p, native, send: sender(p.log), now });
    await vi.waitFor(() => expect(open).toHaveLength(1));
    onCrash();
    onCrash();
    expect(native.collect).toHaveBeenCalledTimes(1);
    open[0]([line(1)]);
    await vi.waitFor(() => expect(open).toHaveLength(2));
    open[1]([line(2)]);
    await end;
    expect(native.collect).toHaveBeenCalledTimes(2);
    expect(p.log.filter((x) => x.startsWith('send'))).toEqual(['send Error1', 'send Error2']);
  });

  it('after the start: it is read and sent then', async () => {
    const p = phone();
    const { native, onCrash } = phonePart(p.log, [[], [line(3)]]);
    await startCrashReports({ dev: false, store: p, native, send: sender(p.log), now });
    onCrash();
    await vi.waitFor(() => expect(p.log).toContain('send Error3'));
  });
});
