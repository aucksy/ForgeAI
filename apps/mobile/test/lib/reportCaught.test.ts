/**
 * R-634 slice 1: the one shared helper that records a caught failure (docs/designs/R-634.md).
 * - reportCaught writes ONE phone log line "[ForgeErr] <where>: <message>" (the message only, never
 *   the whole error object) and never throws;
 * - the sending to MettleUp is built but switched OFF until the owner approves the privacy notice
 *   line (CAUGHT_REPORTS_SEND = false); when on, a caught report carries where + the error's KIND,
 *   never its text, with its OWN per-run limit so a real crash still has room after 5 caught ones;
 * - "no profile yet" (the profile read before demo data loads / after Erase all data) is normal.
 *
 * Written first as `it.fails` (G3); the build (G4, 29 Nov 2026) made them pass, so they are plain
 * `it`. The modules still load at run time, which keeps each test's failure to itself.
 */
import { resolve } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

// crashReport.ts reads the app version from expo-constants, a native module the test lane cannot load.
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.0.0-test', extra: {} } } }));

const SRC = resolve(__dirname, '../../src/lib');
type Mod = Record<string, unknown>;
async function load(name: string): Promise<Mod> {
  return (await import(/* @vite-ignore */ resolve(SRC, `${name}.ts`))) as Mod;
}
const fn = <T>(m: Mod, k: string): T => {
  if (typeof m[k] !== 'function') throw new Error(`${k} is not exported`);
  return m[k] as T;
};

type ReportCaught = (where: string, error: unknown, log?: Pick<Console, 'warn'>) => void;

describe('reportCaught writes one log line and never throws', () => {
  it('logs "[ForgeErr] <where>: <message>" with the message only', async () => {
    const reportCaught = fn<ReportCaught>(await load('reportCaught'), 'reportCaught');
    const lines: unknown[][] = [];
    reportCaught('calendar/day-read', new Error('database is locked'), { warn: (...a: unknown[]) => lines.push(a) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toEqual(['[ForgeErr] calendar/day-read: Error: database is locked']);
  });

  it('never logs a whole error object (database errors carry member data in "details")', async () => {
    const reportCaught = fn<ReportCaught>(await load('reportCaught'), 'reportCaught');
    const lines: unknown[][] = [];
    reportCaught('body/photos-read', { message: 'oops', details: 'Bench 100 kg on 12 Nov' }, { warn: (...a: unknown[]) => lines.push(a) });
    expect(lines).toHaveLength(1);
    expect(lines[0].every((x) => typeof x === 'string')).toBe(true);
    expect(String(lines[0][0])).not.toContain('Bench');
  });

  it('never throws, whatever was thrown (null, a string, an odd object, a log that throws)', async () => {
    const reportCaught = fn<ReportCaught>(await load('reportCaught'), 'reportCaught');
    const quiet = { warn: () => undefined };
    expect(() => reportCaught('x/null', null, quiet)).not.toThrow();
    expect(() => reportCaught('x/text', 'plain text', quiet)).not.toThrow();
    const odd = Object.create(null) as object;
    expect(() => reportCaught('x/odd', odd, quiet)).not.toThrow();
    expect(() => reportCaught('x/log', new Error('e'), { warn: () => { throw new Error('log broke'); } })).not.toThrow();
  });
});

describe('"no profile yet" is a normal answer, not a failure', () => {
  it('isNoProfileYet knows the profile read\'s own "not found" and nothing else', async () => {
    const isNoProfileYet = fn<(e: unknown) => boolean>(await load('reportCaught'), 'isNoProfileYet');
    expect(isNoProfileYet(new Error('User profile not found — demo data has not been seeded yet'))).toBe(true);
    expect(isNoProfileYet(new Error('database is locked'))).toBe(false);
    expect(isNoProfileYet(null)).toBe(false);
  });
});

type CaughtReporter = (where: string, error: unknown) => Promise<unknown> | null;

describe('sending caught failures to MettleUp (built, switched off)', () => {
  it('is switched off until the owner approves the privacy notice line', async () => {
    const m = await load('crashReport');
    expect(m.CAUGHT_REPORTS_SEND).toBe(false);
    const report = fn<(w: string, e: unknown) => unknown>(m, 'reportCaughtFailure');
    expect(report('calendar/day-read', new Error('x'))).toBeNull();
  });

  it('when on: where + the error kind only, never its text; fatal false', async () => {
    const make = fn<(send: (b: string) => Promise<unknown>, app: string, max?: number) => CaughtReporter>(await load('crashReport'), 'makeCaughtReporter');
    const bodies: string[] = [];
    const report = make(async (b) => bodies.push(b), '0.99.0');
    void report('calendar/day-read', new TypeError('member Asha, bench 100 kg'));
    expect(bodies).toHaveLength(1);
    const b = JSON.parse(bodies[0]) as Record<string, unknown>;
    expect(b.source).toBe('member');
    expect(b.screen).toBe('caught/calendar/day-read');
    expect(b.fatal).toBe(false);
    expect(b.app).toBe('0.99.0');
    expect(String(b.message)).toContain('TypeError');
    expect(bodies[0]).not.toContain('Asha');
    expect(bodies[0]).not.toContain('100');
  });

  it('when on: each place and kind once, at most 5 per run, on its own count', async () => {
    const m = await load('crashReport');
    const make = fn<(send: (b: string) => Promise<unknown>, app: string, max?: number) => CaughtReporter>(m, 'makeCaughtReporter');
    const makeCrash = fn<(send: (b: string) => Promise<unknown>, app: string, max?: number) => (e: unknown, s: string, f: boolean) => unknown>(m, 'makeReporter');
    const caught: string[] = [];
    const report = make(async (b) => caught.push(b), '1');
    for (let i = 0; i < 3; i++) void report('a/one', new Error('same'));
    for (let i = 0; i < 10; i++) void report(`b/place-${i}`, new Error('x'));
    expect(caught).toHaveLength(5);
    expect(caught.filter((b) => b.includes('caught/a/one'))).toHaveLength(1);
    // A real crash keeps its own room after 5 caught ones.
    const crashes: string[] = [];
    const crash = makeCrash(async (b) => crashes.push(b), '1');
    expect(crash(new Error('real crash'), 'app', true)).not.toBeNull();
    expect(crashes).toHaveLength(1);
  });

  it('the place name keeps only characters the server keeps (letters, digits, / - _ .)', async () => {
    const make = fn<(send: (b: string) => Promise<unknown>, app: string) => CaughtReporter>(await load('crashReport'), 'makeCaughtReporter');
    const bodies: string[] = [];
    void make(async (b) => bodies.push(b), '1')('Calendar: day read!', new Error('x'));
    const screen = String((JSON.parse(bodies[0]) as Record<string, unknown>).screen);
    expect(screen).toMatch(/^[A-Za-z0-9/_.-]{1,80}$/);
  });
});
