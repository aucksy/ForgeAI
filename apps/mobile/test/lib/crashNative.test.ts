// R-1139 (design D1 to D5): what the phone part tells becomes one report, with an allow list.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.99.0', extra: {} } } }));

import { reportFromNative } from '@/lib/crashNative';

const AT = 1893456000000;
const APPLE = readFileSync(resolve(__dirname, '../fixtures/apple-crash.json'), 'utf8');

/** One line in the Android form of the phone part. */
const android = (over: Record<string, unknown> = {}): string =>
  JSON.stringify({ kind: 'java', name: 'java.lang.IllegalStateException', where: '', frames: ['com.forgeai.rest.RestCard.show:120'], app: '0.86.0', at: AT, ...over });
/** The sample of Apple's form, with other fields. */
const apple = (over: Record<string, unknown> = {}): string => JSON.stringify({ ...(JSON.parse(APPLE) as object), ...over });

const read = (line: string) => {
  const r = reportFromNative(line);
  return r && { ...r, body: JSON.parse(r.body) as { source: string; message: string; stack: string; app: string; screen: string; fatal: boolean } };
};
const bodyOf = (line: string) => read(line)!.body;

type Frame = [string, number];
function tree(frames: Frame[], attributed = true) {
  const root = frames.reduceRight<object | null>(
    (inner, [binaryName, offsetIntoBinaryTextSegment]) => ({ binaryName, offsetIntoBinaryTextSegment, sampleCount: 1, ...(inner ? { subFrames: [inner] } : {}) }),
    null,
  );
  return { callStackTree: { callStackPerThread: true, callStacks: [{ threadAttributed: attributed, callStackRootFrames: root ? [root] : [] }] } };
}

describe('Android', () => {
  it('a Java crash: class, place, the version that crashed, and its time', () => {
    const r = read(android())!;
    expect(r.at).toBe(AT);
    expect(r.body).toEqual({
      source: 'member',
      message: 'Phone crash (java): java.lang.IllegalStateException',
      stack: 'com.forgeai.rest.RestCard.show:120',
      app: '0.86.0',
      screen: 'android/java',
      fatal: true,
    });
  });

  it.each([
    [{ kind: 'native', name: 'SIGSEGV', where: 'on screen' }, 'android/native', 'Phone crash (native): SIGSEGV, on screen'],
    [{ kind: 'native', name: 'SIGABRT', where: 'in the background' }, 'android/native', 'Phone crash (native): SIGABRT, in the background'],
    [{ kind: 'native', name: '', where: 'on screen' }, 'android/native', 'Phone crash (native): unknown signal, on screen'],
    [{ kind: 'frozen', name: '', where: 'on screen' }, 'android/frozen', 'Phone froze, on screen'],
    [{ kind: 'frozen', name: '', where: 'in the background' }, 'android/frozen', 'Phone froze, in the background'],
    [{ kind: 'memory', name: '', where: 'on screen', frames: [] }, 'android/memory', 'Phone memory ran out, on screen'],
    [{ kind: 'start', name: '', where: '', frames: [] }, 'android/start', 'App could not start'],
  ] as [Record<string, unknown>, string, string][])('%o', (over, screen, message) => {
    expect(bodyOf(android(over))).toMatchObject({ screen, message, fatal: true });
  });

  it('a crash before the version was known is still told', () => {
    expect(bodyOf(android({ app: '' })).app).toBe('');
  });

  it('a screen-code error that also ended the phone part is not told twice', () => {
    expect(reportFromNative(android({ name: 'com.facebook.react.common.JavascriptException' }))).toBeNull();
  });

  it('text behind a class name, a strange place word and unknown fields never cross', () => {
    const line = android({ name: 'java.lang.Error: Rahul', where: 'at Rahul', message: 'Rahul', device: 'Pixel', app: 'Rahul Sharma' });
    const r = reportFromNative(line)!;
    expect(r.body).not.toContain('Rahul');
    expect(r.body).not.toContain('Pixel');
    expect(JSON.parse(r.body).message).toBe('Phone crash (java): java.lang.Error');
  });

  it('at most 12 places, text only, one line each', () => {
    const frames = ['a.b:1\nRahul', 7, null, ...Array.from({ length: 20 }, (_, i) => `c.d.E.f:${i + 1}`)];
    const places = bodyOf(android({ frames })).stack.split('\n');
    expect(places).toHaveLength(12);
    expect(places[0]).toBe('a.b:1');
    expect(places[1]).toBe('c.d.E.f:1');
  });
});

describe('iPhone', () => {
  it('a crash: signal and places, and nothing else of the report', () => {
    const r = read(APPLE)!;
    expect(r.at).toBe(AT);
    expect(r.body).toMatchObject({ screen: 'iphone/native', message: 'Phone crash (native): SIGABRT', app: '0.87.0+123', fatal: true });
    expect(Object.keys(r.body).sort()).toEqual(['app', 'fatal', 'message', 'screen', 'source', 'stack']);
    const sent = JSON.stringify(r.body);
    for (const never of ['Rahul', 'Namespace', 'Abort trap', 'binaryUUID', '00000000-0000']) expect(sent, never).not.toContain(never);
  });

  it('our own places come first (at most 4), then the others, in the order of the stack that crashed', () => {
    expect(bodyOf(APPLE).stack.split('\n')).toEqual([
      'MettleUp +fkcn',
      'React +haaa',
      'hermesvm +iaaa',
      'libsystem_kernel.dylib +baaa',
      'libsystem_pthread.dylib +caaa',
      'libsystem_c.dylib +daaa',
      'libc++abi.dylib +eaaa',
      'libobjc.A.dylib +faaa',
      'CoreFoundation +gaaa',
      'UIKitCore +jaaa',
      'dyld +kaaa',
    ]);
  });

  it('the same crash gives the same places when Apple starts at the other end', () => {
    const frames: Frame[] = [['libsystem_kernel.dylib', 4096], ['MettleUp', 23085], ['React', 28672], ['UIKitCore', 36864], ['dyld', 40960]];
    const down = bodyOf(apple({ tree: tree(frames) })).stack;
    expect(down.split('\n')).toEqual(['MettleUp +fkcn', 'React +haaa', 'libsystem_kernel.dylib +baaa', 'UIKitCore +jaaa', 'dyld +kaaa']);
    expect(bodyOf(apple({ tree: tree([...frames].reverse()) })).stack).toBe(down);
    const thread: Frame[] = [...frames.slice(0, 4), ['libsystem_pthread.dylib', 8192]];
    expect(bodyOf(apple({ tree: tree([...thread].reverse()) })).stack).toBe(bodyOf(apple({ tree: tree(thread) })).stack);
  });

  it('more than 4 of our own: the first 4 lead; more than 12 in all: 12', () => {
    const own: Frame[] = Array.from({ length: 6 }, (_, i) => ['MettleUp', i + 1]);
    const other: Frame[] = Array.from({ length: 9 }, (_, i) => ['UIKitCore', i + 1]);
    const places = bodyOf(apple({ tree: tree([...other, ...own]) })).stack.split('\n');
    expect(places).toHaveLength(12);
    expect(places.slice(0, 5)).toEqual(['MettleUp +b', 'MettleUp +c', 'MettleUp +d', 'MettleUp +e', 'UIKitCore +b']);
  });

  it('no stack is marked as the one that crashed: the first one counts', () => {
    expect(bodyOf(apple({ tree: tree([['MettleUp', 23085]], false) })).stack).toBe('MettleUp +fkcn');
  });

  it.each([
    ['no tree', undefined],
    ['an empty stack', tree([])],
    ['no stacks', { callStackTree: { callStacks: [] } }],
    ['another form', { callStackTree: 'x' }],
  ])('%s: the report goes out without places', (_name, t) => {
    expect(bodyOf(apple({ tree: t }))).toMatchObject({ message: 'Phone crash (native): SIGABRT', stack: '' });
  });

  it.each(['FRONTBOARD, Code 0x8badf00d', 'FRONTBOARD, Code 0x8BADF00D', '<RBSTerminateContext| code:2343432205 Rahul>'])('%s is a freeze', (stop) => {
    const b = bodyOf(apple({ signal: 9, stop }));
    expect(b).toMatchObject({ screen: 'iphone/frozen', message: 'Phone froze' });
    expect(JSON.stringify(b)).not.toContain('Rahul');
  });

  it('a longer number that only holds the freeze code is no freeze', () => {
    expect(bodyOf(apple({ stop: 'code 12343432205' })).screen).toBe('iphone/native');
  });

  it.each([
    [4, 'SIGILL'],
    [5, 'SIGTRAP'],
    [6, 'SIGABRT'],
    [8, 'SIGFPE'],
    [9, 'SIGKILL'],
    [10, 'SIGBUS'],
    [11, 'SIGSEGV'],
    [12, 'signal 12'],
    [undefined, 'unknown signal'],
  ])('signal %s is %s', (signal, name) => {
    expect(bodyOf(apple({ signal })).message).toBe(`Phone crash (native): ${name}`);
  });

  it('a fatal screen-code error is not told twice', () => {
    expect(reportFromNative(apple({ name: 'RCTFatalException' }))).toBeNull();
    expect(reportFromNative(apple({ name: 'RCTFatalException: Unhandled JS Exception: Rahul' }))).toBeNull();
  });

  it('no build number: the version alone', () => {
    expect(bodyOf(apple({ build: '' })).app).toBe('0.87.0');
  });
});

describe('a line that says nothing', () => {
  it.each(['', '{', 'null', '5', '[]', '{}', '{"kind":"other"}', '{"kind":5}'])('%s gives null', (line) => {
    expect(reportFromNative(line)).toBeNull();
  });

  it('no usable time: the report comes without one', () => {
    for (const at of [undefined, 'x', 0, -5]) expect(reportFromNative(android({ at }))!.at, String(at)).toBeUndefined();
  });
});
