/**
 * landing-train C (F406 change 11, R-1091, 18 Dec 2026): the phone test's crash scan (qa/qa_report.py scan)
 * allows the app's own server fallback line ("[ForgeErr] our server address <ours>/sb failed (no answer); <next>
 * for 10 minutes") in a part that PASSED, lists every allowed line, and counts them. It stays strict everywhere
 * else:
 *   - only the exact fallback wording between our own two addresses is allowed, never by its tag or head;
 *   - in a part that failed, the same line stays a finding;
 *   - the final logcat excuses a line only when a part's own log excused the same moment (time, process id, text);
 *   - more than 2 fallback events (canceled "(no answer)" fetches never count) fail the piece as "SERVER OR NETWORK DOWN?".
 * Runs the real script with python when this machine has one (CI's ubuntu does).
 * Spec: openspec/changes/landing-train/specs/test-trust/spec.md.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

const SCRIPT = resolve(__dirname, '../../qa/qa_report.py');

function findPython(): string | null {
  for (const p of ['python3', 'python']) {
    const r = spawnSync(p, ['-c', 'print("ok")'], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim() === 'ok') return p;
  }
  return null;
}
const PY = findPython();

// Real log lines copied 18 Dec 2026 from the job logs (the label prefix removed), byte for byte.
// R1: run 50012002281 job 154171467394 part INV.
const R1 = String.raw`12-17 09:28:37.985 W/ReactNativeJS( 9241): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
// R2: run 50036724269 job 154285266420 part UATR630SHORT.
const R2 = String.raw`12-17 14:55:42.059 W/ReactNativeJS(18853): '[ForgeErr] our server address https://forgeai.aakashpahuja.in/sb failed (no answer); https://app.mettleup.fit/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
// R3: run 50056730557 job 154408049569 part UATGT.
const R3 = String.raw`12-17 17:53:50.984 W/ReactNativeJS(16717): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
// R4: same job, part UATT74 (4 lines; only the time differs). The backslash before 's is in the real line.
const R4 = String.raw`12-17 18:05:19.451 W/ReactNativeJS(22365): '[ForgeErr] our server address https://forgeai.aakashpahuja.in/sb failed (no answer); Supabase\'s own for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
const R4_ALL = ['451', '550', '567', '901'].map((ms) => R4.replace('18:05:19.451', `18:05:19.${ms}`));
// R5: run 50056730557 job 154408049595 part UATR878D.
const R5 = String.raw`12-17 18:20:41.163 W/ReactNativeJS( 3031): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
// R6: run 50036727912 job 154285743726 part UATF203 (2 lines, .983 and .984).
const R6 = String.raw`12-17 21:11:40.983 W/ReactNativeJS(18853): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
const R6B = R6.replace('21:11:40.983', '21:11:40.984');
// R7: same job, the final logcat copy of R6 (threadtime form; also at .984).
const R7 = String.raw`12-17 21:11:40.983 18853 18901 W ReactNativeJS: '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }`;
const R7B = R7.replace('21:11:40.983', '21:11:40.984');
// R8: same job, part UATPICS ("database call rejected", stays a finding).
const R8 = String.raw`12-17 19:03:48.924 W/ReactNativeJS(12858): '[ForgeErr] start/account', { [Error: Call to function 'NativeDatabase.prepareAsync' has been rejected.`;
// R9 (coordinator addition, 18 Dec 2026; fault row TF-138, a real app bug): NOT copied from a log. Phone run
// 50219836127 (owner profile, part I2) was still running when this was written, so its log could not be read;
// this is the text "[ForgeErr] profile photo: start check failed" in R8's format. Replace it with the real line.
const R9 = String.raw`12-17 19:03:48.924 W/ReactNativeJS(12858): '[ForgeErr] profile photo: start check failed'`;

const CANCELED = 'Fetch request has been canceled';
// N1: R1 as a fallback that is not a canceled fetch (canceled fetches never count toward the outage limit).
const N1 = R1.replace(CANCELED, 'Network request failed');
const at = (line: string, time: string) => time + line.slice(18);
const noHead = (line: string) => line.slice(19);

// From qaExpectedErrors.test.ts (run 49940420957's shape).
const BOOT = '10-17 18:00:00.123  1234  1250 E ReactNativeJS: [boot] start-up failed: [Error: Call to function rejected.';
const CRASH = [
  '10-17 18:00:06.000  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main',
  '10-17 18:00:06.000  1234  1234 E AndroidRuntime: Process: com.mettleup.app, PID: 1234',
].join('\n');

function scan(
  files: Record<string, string>,
  expected: string,
  passed: string[],
  failed: string[],
): { code: number; out: string } {
  const dir = mkdtempSync(join(tmpdir(), 'qa-fallback-'));
  for (const [rel, text] of Object.entries(files)) {
    const p = join(dir, rel);
    mkdirSync(resolve(p, '..'), { recursive: true });
    writeFileSync(p, text + '\n');
  }
  writeFileSync(join(dir, 'expected-errors.txt'), expected);
  for (const [names, failures] of [[passed, '0'], [failed, '1']] as const) {
    for (const n of names) {
      writeFileSync(
        join(dir, `part-${n.toLowerCase()}.xml`),
        `<testsuites><testsuite failures="${failures}"/></testsuites>`,
      );
    }
  }
  const r = spawnSync(PY as string, [SCRIPT, 'scan', dir], { encoding: 'utf8' });
  return { code: r.status ?? -1, out: r.stdout };
}

const log = (part: string) => `part-${part.toLowerCase()}/x/device-logcat.txt`;
const count = (out: string, re: RegExp) => (out.match(new RegExp(re.source, 'g')) ?? []).length;

describe.runIf(PY != null)('qa_report scan: the app\'s server fallback line', () => {
  it('(a) "the fallback line in a part that passed": allowed, listed and counted', () => {
    const r = scan({ [log('INV')]: R1 }, '', ['INV'], []);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/SERVER FALLBACK \(INV\): 12-17 09:28:37\.985/);
    expect(r.out).toMatch(/scan: clean/);
    expect(r.out).toMatch(/\[qa\] Server fallbacks: 1 \(the app moved to its next address\)/);
  });

  it('(b) "the other wordings the app writes": each is allowed in a passed part', () => {
    const wordings = [
      R2,
      R1.replace('(no answer)', '(no answer in 10 s)'),
      R4,
      R4.replace(String.raw`Supabase\'s`, "Supabase's"),
    ];
    for (const line of wordings) {
      const r = scan({ [log('INV')]: line }, '', ['INV'], []);
      expect(r.code).toBe(0);
    }
  });

  it('(c) "an answer without the gym server\'s stamp": stays a finding', () => {
    const line = R1.replace('(no answer)', "(answer 503 without the gym server's stamp)");
    const r = scan({ [log('INV')]: line }, '', ['INV'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(INV\)/);
  });

  it('(d) "an address that is not ours": stays a finding', () => {
    const line = R1.replace('https://app.mettleup.fit/sb', 'https://example.com/sb')
      .replace('https://forgeai.aakashpahuja.in/sb', 'https://example.com/sb');
    const r = scan({ [log('INV')]: line }, '', ['INV'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(INV\)/);
  });

  it('(e) "the database call rejected line": stays a finding, never a fallback', () => {
    const r = scan({ [log('UATPICS')]: R8 }, '', ['UATPICS'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(UATPICS\)/);
    expect(r.out).not.toContain('SERVER FALLBACK');
  });

  it('(e2) a real app bug ("profile photo: start check failed", TF-138) in a passed part stays a finding', () => {
    const r = scan({ [log('I2')]: R9 }, '', ['I2'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(I2\)/);
    expect(r.out).not.toContain('SERVER FALLBACK');
  });

  it('(f) "the fallback line in a part that failed": stays a finding', () => {
    const r = scan({ [log('INV')]: R1 }, '', [], ['INV']);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(INV\)/);
  });

  it('(g) "run 50056730557 (land/start-as-new-member, default phone, 4-workout)": passes with 5 lines', () => {
    const r = scan({ [log('UATGT')]: R3, [log('UATT74')]: R4_ALL.join('\n') }, '', ['UATGT', 'UATT74'], []);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/Server fallbacks: 5 \(the app moved to its next address\)/);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
  });

  it('(h) "a 3rd event": 3 counted events fail the piece', () => {
    const r = scan(
      {
        [log('P1')]: at(N1, '12-17 09:00:00.000'),
        [log('P2')]: at(N1, '12-17 09:00:10.000'),
        [log('P3')]: at(N1, '12-17 09:00:20.000'),
      },
      '',
      ['P1', 'P2', 'P3'],
      [],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(
      /SERVER OR NETWORK DOWN\? \(P3\): 3 server fallback events in this test piece \(at most 2 allowed\): 12-17 09:00:20\.000/,
    );
  });

  it('(h2) "canceled lines in the count line": 3 canceled fetches count no event', () => {
    const r = scan(
      {
        [log('P1')]: at(R1, '12-17 09:00:00.000'),
        [log('P2')]: at(R1, '12-17 09:00:10.000'),
        [log('P3')]: at(R1, '12-17 09:00:20.000'),
      },
      '',
      ['P1', 'P2', 'P3'],
      [],
    );
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
    expect(r.out).toMatch(
      /Server fallbacks: 3 \(the app moved to its next address\); 3 canceled fetches \(not counted\); 0 counted events \(at most 2\)/,
    );
  });

  // landing-train part 10 review fix 2: a canceled fetch is skipped from the count ONLY when the line says
  // "(no answer)". "(no answer in 10 s)" is the app's own 10-second timeout, so it always counts.
  it('(h4) "a canceled line that timed out": (no answer in 10 s) always counts, 3 events fail the piece', () => {
    const T = R1.replace('(no answer)', '(no answer in 10 s)');
    const r = scan(
      {
        [log('P1')]: at(T, '12-17 09:00:00.000'),
        [log('P2')]: at(T, '12-17 09:00:10.000'),
        [log('P3')]: at(T, '12-17 09:00:20.000'),
      },
      '',
      ['P1', 'P2', 'P3'],
      [],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(
      /SERVER OR NETWORK DOWN\? \(P3\): 3 server fallback events in this test piece \(at most 2 allowed\)/,
    );
    expect(r.out).toMatch(/Server fallbacks: 3 \(the app moved to its next address\); 0 canceled fetches \(not counted\); 3 counted events/);
  });

  it('(h5) "negative: a canceled (no answer) line": still not counted next to timed-out lines', () => {
    const T = R1.replace('(no answer)', '(no answer in 10 s)');
    const r = scan(
      {
        [log('P1')]: at(T, '12-17 09:00:00.000'),
        [log('P2')]: at(T, '12-17 09:00:10.000'),
        [log('P3')]: at(R1, '12-17 09:00:20.000'),
      },
      '',
      ['P1', 'P2', 'P3'],
      [],
    );
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
    expect(r.out).toMatch(/Server fallbacks: 3 \(the app moved to its next address\); 1 canceled fetches \(not counted\); 2 counted events/);
  });

  it('(h3) "the 8 real fallback lines of 17 Dec": all canceled, 0 counted events, passes', () => {
    const r = scan(
      {
        [log('INV')]: R1,
        [log('UATR630SHORT')]: R2,
        [log('UATGT')]: R3,
        [log('UATT74')]: R4_ALL.join('\n'),
        [log('UATR878D')]: R5,
      },
      '',
      ['INV', 'UATR630SHORT', 'UATGT', 'UATT74', 'UATR878D'],
      [],
    );
    expect(r.code).toBe(0);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
    expect(r.out).toMatch(
      /Server fallbacks: 8 \(the app moved to its next address\); 8 canceled fetches \(not counted\); 0 counted events/,
    );
  });

  it('(i) "a line with no readable time": each is its own event', () => {
    const r = scan(
      { [log('P1')]: [at(N1, '12-17 09:00:00.000'), noHead(N1), noHead(N1)].join('\n') },
      '',
      ['P1'],
      [],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/SERVER OR NETWORK DOWN\?/);
  });

  it('(j) "a piece that runs past New Year": the January line is the next year', () => {
    const r = scan(
      {
        [log('P1')]: [
          at(N1, '12-31 22:00:00.000'),
          at(N1, '12-31 23:59:58.000'),
          at(N1, '01-01 00:00:02.000'),
        ].join('\n'),
      },
      '',
      ['P1'],
      [],
    );
    expect(r.code).toBe(0);
  });

  it('(k) "run 50036727912 (F408, owner phone, 8-uat-e)": the final copies are excused, UATPICS stays', () => {
    const r = scan(
      {
        [log('UATF203')]: `${R6}\n${R6B}`,
        [log('UATPICS')]: R8,
        'logcat.txt': `${R7}\n${R7B}`,
      },
      '',
      ['UATF203', 'UATPICS'],
      [],
    );
    expect(r.code).toBe(1);
    expect(count(r.out, /EXCUSED IN ITS PART \(final logcat\): 12-17 21:11:40\.98[34] 18853 18901/)).toBe(2);
    expect(r.out).toMatch(/CAUGHT ERROR \(UATPICS\)/);
    expect(r.out.split(/\r?\n/).filter((l) => l.startsWith('[qa]   CAUGHT ERROR')).length).toBe(1);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
  });

  it('(k2) "the final copies count as events": a copy joins its part\'s event, never adds one', () => {
    const n6 = R6.replace(CANCELED, 'Network request failed');
    const n7 = R7.replace(CANCELED, 'Network request failed');
    const r = scan(
      {
        [log('UATF203')]: `${n6}\n${at(n6, '12-17 21:20:00.000')}`,
        'logcat.txt': `${n7}\n${at(n7, '12-17 21:20:00.000')}`,
      },
      '',
      ['UATF203'],
      [],
    );
    expect(r.code).toBe(0);
    expect(count(r.out, /EXCUSED IN ITS PART \(final logcat\)/)).toBe(2);
    expect(r.out).toMatch(/2 counted events/);
    expect(r.out).not.toContain('SERVER OR NETWORK DOWN');
  });

  it('(l) "a final-log line that no part excused": stays a finding', () => {
    const r = scan({ 'logcat.txt': R7 }, '', [], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\)/);
  });

  it('(m) "a fallback line from a part that failed": its final copy is marked as that part\'s copy', () => {
    const r = scan({ [log('UATF203')]: R6, 'logcat.txt': R7 }, '', [], ['UATF203']);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(UATF203\): 12-17 21:11:40\.983/);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat, copy of UATF203\): 12-17 21:11:40\.983 18853 18901/);
    expect(r.out).not.toMatch(/CAUGHT ERROR \(final logcat\): /);
  });

  it('(m2) "negative: a final-log fallback line with no matching failed part": another time is no copy', () => {
    const r = scan(
      { [log('UATF203')]: R6, 'logcat.txt': at(R7, '12-17 21:11:45.000') },
      '',
      [],
      ['UATF203'],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\): 12-17 21:11:45\.000/);
    expect(r.out).not.toContain('copy of');
  });

  it('(m3) "negative: a final-log fallback line with no matching failed part": another process is no copy', () => {
    const r = scan(
      { [log('UATF203')]: R6, 'logcat.txt': R7.replace('18853 18901', '19999 18901') },
      '',
      [],
      ['UATF203'],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\): /);
    expect(r.out).not.toContain('copy of');
  });

  it('(m4) "negative: a failed part with a different caught error": only fallback lines are marked as copies', () => {
    const r8Final = '12-17 19:03:48.924 12858 12900 W ReactNativeJS: ' + R8.slice(R8.indexOf("'[ForgeErr]"));
    const r = scan({ [log('UATPICS')]: R8, 'logcat.txt': r8Final }, '', [], ['UATPICS']);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\): 12-17 19:03:48\.924/);
    expect(r.out).not.toContain('copy of');
  });

  it('(n) "a crash in the final log": never excused', () => {
    const r = scan({ [log('UATF203')]: R6, 'logcat.txt': `${R7}\n${CRASH}` }, '', ['UATF203'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/APP CRASH \(final logcat\)/);
  });

  it('(o) "run 49940420957 (land/flaky-fence, default phone, 2-gym-backup)": the final copy of an expected line is excused', () => {
    const r = scan({ [log('U1014')]: BOOT, 'logcat.txt': BOOT }, 'U1014\tstart-up failed\n', ['U1014'], []);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/EXCUSED IN ITS PART \(final logcat\)/);
    expect(r.out).not.toMatch(/(CRASH|ANR|ERROR) \(final logcat\)/);
  });

  it('(p) "no allowed line": the count line says 0', () => {
    const r = scan({ [log('INV')]: '12-17 09:28:37.985 I/ReactNativeJS( 9241): the app started' }, '', ['INV'], []);
    expect(r.out.split(/\r?\n/)).toContain('[qa] Server fallbacks: 0');
  });

  it('(q) "2 allowed lines": the clean line, then the count line, then the allowed lines', () => {
    const r = scan({ [log('INV')]: R1 }, '', ['INV'], []);
    const clean = r.out.indexOf('scan: clean');
    const header = r.out.indexOf('Server fallbacks: 1');
    const line = r.out.indexOf('SERVER FALLBACK (INV)');
    expect(clean).toBeGreaterThanOrEqual(0);
    expect(clean).toBeLessThan(header);
    expect(header).toBeLessThan(line);
  });

  it('(r) "the same text at another time": stays a finding', () => {
    const r = scan(
      { [log('UATF203')]: R6, 'logcat.txt': at(R7, '12-17 21:11:45.000') },
      '',
      ['UATF203'],
      [],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\): 12-17 21:11:45\.000/);
  });

  it('(s) "the same text from another process": stays a finding', () => {
    const r = scan(
      { [log('UATF203')]: R6, 'logcat.txt': R7.replace('18853 18901', '19999 18901') },
      '',
      ['UATF203'],
      [],
    );
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\)/);
  });

  it('(t) "part-br-welcome": a dashed part name reads its own result', () => {
    const r = scan({ [log('BR-WELCOME')]: R1 }, '', ['BR-WELCOME'], ['BR']);
    expect(r.code).toBe(0);
    expect(r.out).toMatch(/SERVER FALLBACK \(BR-WELCOME\): 12-17 09:28:37\.985/);
  });

  it('(u) "a failed part with a dash in its name": stays a finding', () => {
    const r = scan({ [log('BR-WELCOME')]: R1 }, '', [], ['BR-WELCOME']);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(BR-WELCOME\)/);
  });

  it('(v) "a final-log line with no time or process id": stays a finding', () => {
    const r = scan({ [log('INV')]: R1, 'logcat.txt': noHead(R1) }, '', ['INV'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/CAUGHT ERROR \(final logcat\)/);
  });

  it('(w) "negative: a different error in the same millisecond": only the fallback line is allowed', () => {
    const other = R8.replace('12-17 19:03:48.924 W/ReactNativeJS(12858)', '12-17 09:28:37.985 W/ReactNativeJS( 9241)');
    const r = scan({ [log('INV')]: `${R1}\n${other}` }, '', ['INV'], []);
    expect(r.code).toBe(1);
    expect(r.out).toMatch(/SERVER FALLBACK \(INV\): 12-17 09:28:37\.985/);
    expect(r.out).toMatch(
      /CAUGHT ERROR \(INV\): 12-17 09:28:37\.985 W\/ReactNativeJS\( 9241\): '\[ForgeErr\] start\/account'/,
    );
  });
});
