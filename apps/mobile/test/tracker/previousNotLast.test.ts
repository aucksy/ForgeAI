/**
 * R-1111 (20 Dec 2026): owner hard rule, never "Last" for a workout: "Previous" instead. The pure lines are tested
 * in redesignR5, phase5ProgressTop and r660OtherRoutine; this file reads the 3 screens whose words sit in JSX.
 * Kept words ("Last 7 days", "Last name", ...) are not scanned for: only "Last:" and "Last trained" in a string.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import type { Muscle } from '@/tracker/catalog/muscles';
import { workoutDay } from '@/lib/date';
import { trainedText } from '@/tracker/engine/bodyMap';

const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');

/** The string or template pieces of one source file that say "Last:" or "Last trained" (comments skipped). */
function lastWords(src: string): string[] {
  const out: string[] = [];
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*')) continue;
    for (const m of line.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) {
      const s = m[1] ?? m[2] ?? m[3] ?? '';
      if (/\bLast(?::| trained)/.test(s)) out.push(s);
    }
  }
  return out;
}

const SCREENS: [string, RegExp][] = [
  ['src/app/stats.tsx', /`Previous: \$\{tinyDateWithYear\(m\.lastISO, today\)\}`/],
  ['src/app/ready.tsx', /is ready\. Trained \$\{agoText\(last, todayISO\(\)\)\}\./],
  ['src/components/chat/cards/WorkoutPlanCard.tsx', /`Previous: \$\{cw\(t\.last\.weightKg, u\)\} × \$\{t\.last\.topReps\}`/],
];

describe('R-1112: the exercise page never says "Previous · Today"', () => {
  it('a workout of this day shows its date; other days read as before', () => {
    expect(workoutDay('2026-12-24', '2026-12-24')).toBe('Thu, 24 Dec');
    expect(workoutDay('2026-12-23', '2026-12-24')).toBe('Yesterday');
    expect(workoutDay('2026-12-21', '2026-12-24')).toBe('3 days ago');
    expect(workoutDay('2025-12-24', '2026-12-24')).toBe('Wed, 24 Dec 2025');
  });

  it('the page takes the day of the workout from there, on screen and for the screen reader', () => {
    const src = read('src/app/exercise/[id].tsx');
    expect(src.match(/Previous · \$?\{workoutDay\(last\.dateISO\)\}/g)).toHaveLength(2);
    expect(src).not.toContain('relativeDay(');
  });
});

describe('R-1111: member screens say "Previous", never "Last", for a workout', () => {
  it.each(SCREENS)('%s holds the new words and no "Last:" or "Last trained"', (file, want) => {
    const src = read(file);
    expect(src).toMatch(want);
    expect(lastWords(src)).toEqual([]);
  });

  it('each Statistics "Main exercises" row has its hidden test name stats-main-exercise-<id>', () => {
    expect(read('src/app/stats.tsx')).toContain('testID={`stats-main-exercise-${m.exerciseId}`}');
  });

  it('the coach card says "Previous: 8 reps" for a bodyweight move', () => {
    expect(read('src/components/chat/cards/WorkoutPlanCard.tsx')).toMatch(/`Previous: \$\{t\.last\.topReps\} /);
  });

  it('negative: the scan flags an old "Last:" line and leaves a time window alone', () => {
    const sample = [
      "const a = `Last: ${tinyDateWithYear(d, today)}`;",
      "const b = 'Last trained 3 days ago.';",
      "const c = 'Last 7 days';",
      '// "Last: 12 Oct" in a comment',
    ].join('\n');
    expect(lastWords(sample)).toEqual(['Last: ${tinyDateWithYear(d, today)}', 'Last trained 3 days ago.']);
  });
});

/**
 * R-1112 (20 Dec 2026): the rest of the family. Lowercase "last time / last workout / last session" and
 * the word "last" before a name in member strings. The frozen src/engine folder is not read (the coach is off; plan decision,
 * 23 Dec 2026). Comments and console.log lines are skipped; `${...}` is taken out before the word scans.
 */
function strings(src: string): string[] {
  const out: string[] = [];
  for (const line of src.split('\n')) {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*') || t.startsWith('/*') || t.includes('console.log(')) continue;
    for (const m of line.matchAll(/'([^'\n]*)'|"([^"\n]*)"|`([^`]*)`/g)) out.push(m[1] ?? m[2] ?? m[3] ?? '');
  }
  return out;
}
const noExpr = (s: string) => s.replace(/\$\{[^}]*\}/g, ' ');

function familyWords(src: string): string[] {
  // An AI words rule that names the old words ('never "last time"') is not a member line.
  return strings(src).filter(
    (s) =>
      !/never "last/.test(s) &&
      (/(?:\byour|·) last \$\{/.test(s) || /\blast (?:time|workouts?|session|on|done)\b/.test(noExpr(s))),
  );
}

const FAMILY = [
  'src/app/calendar.tsx',
  'src/app/routines/[id].tsx',
  'src/tracker/components/RoutineImportSteps.tsx',
  'src/tracker/components/WorkoutRoutines.tsx',
  'src/tracker/engine/progressTop.ts',
  'src/tracker/engine/progression.ts',
  'src/tracker/services/coachNote.ts',
  'src/tracker/services/shareText.ts',
  'src/db/seed/chat.ts',
];

/** File, new words, old words: the lines the family scan above cannot see. */
const NEW_WORDS: [string, string, string][] = [
  ['src/tracker/engine/bodyMap.ts', 'trained ${agoText(day, todayISO)}', 'last trained'], // old words on purpose
  ['src/components/chat/SuggestedPrompts.tsx', 'What should I lift next?', 'lift today'], // old words on purpose
  ['src/components/chat/payload.ts', 'Next workout', "Today's workout"], // old words on purpose
  ['src/tracker/components/GymWodCard.tsx', 'Start this workout: ${wod.name} at ${today.gymName}', "today's workout"], // old words on purpose
  ['src/tracker/engine/readiness.ts', 'Muscles ready for your next workout', 'Muscles ready today'], // old words on purpose
  ['src/tracker/engine/readiness.ts', 'Train what you like in your next workout.', 'like today'], // old words on purpose
  ['src/app/ready.tsx', 'Ready for your next workout', 'Ready today'], // old words on purpose
];

describe('R-1112: the rest of the "last workout" family says "previous"', () => {
  it.each(FAMILY)('%s has no "last time / last workout / your last ${...}" in a member string', (file) => {
    expect(familyWords(read(file))).toEqual([]);
  });

  it('a long break says "since your previous" and "Your previous ... was ... weeks ago"', () => {
    const src = read('src/tracker/engine/progression.ts');
    expect(src.match(/weeks since your previous \$\{name\}\./g)?.length).toBe(3);
    expect(src.match(/`Your previous \$\{name\} was \$\{weeks\} weeks ago\./g)?.length).toBe(2);
  });

  it.each(NEW_WORDS)('%s says "%s", not "%s"', (file, now, old) => {
    const src = strings(read(file)).join('\n') + read(file).split('\n').filter((l) => /title="/.test(l)).join('\n');
    expect(src).toContain(now);
    expect(src).not.toContain(old);
  });

  it('the "Next workout" prompt still opens the plan: the offline coach takes its exact label', () => {
    expect(read('src/components/chat/SuggestedPrompts.tsx')).toContain("label: 'Next workout'");
    expect(read('src/ai/localCoach.ts')).toContain("t === 'next workout' ||");
  });

  it('negative: the scan flags old lines and leaves time windows alone', () => {
    const sample = [
      "const a = `Hold your last ${hold} rep.`;",
      'const c = `Not done in the last ${rangeDays} days · previous: ${dayText(x, today)}`;',
      "const e = 'Solid 60 kg × 8 last time.';",
      '// "your last workout" in a comment',
    ].join('\n');
    expect(familyWords(sample)).toEqual(['Hold your last ${hold} rep.', 'Solid 60 kg × 8 last time.']);
  });
});

describe('R-1112 review: the muscle sheet age line', () => {
  const last = new Map<Muscle, string>([['chest', '2026-12-20']]);
  it('says when, "not trained yet" for a muscle never trained, and nothing when the days are not read', () => {
    expect(trainedText(last, 'chest', '2026-12-23')).toBe('trained 3 days ago');
    expect(trainedText(last, 'chest', '2026-12-20')).toBe('trained less than a day ago'); // the same day: never "today"
    expect(trainedText(last, 'calves', '2026-12-23')).toBe('not trained yet');
    expect(trainedText(null, 'chest', '2026-12-23')).toBeNull();
  });

  it('the phone test phase3-d accepts every age the sheet can show (run 51665857278 still waited for "today")', () => {
    const flow = readFileSync(join(__dirname, '..', '..', 'qa', 'phase3-d.yaml'), 'utf8');
    const line = /visible: '(\.\* in the last 7 days [^']+)'/.exec(flow);
    expect(line).not.toBeNull();
    const wanted = new RegExp(`^(?:${line![1]})$`);
    for (const day of ['2026-12-20', '2026-12-21', '2026-12-25', '2027-01-20']) {
      expect(wanted.test(`12 sets in the last 7 days · ${trainedText(last, 'chest', day)}`), day).toBe(true);
    }
    expect(wanted.test('12 sets in the last 7 days · trained today')).toBe(false); // old words on purpose
  });
});

/**
 * R-1112 review (23 Dec 2026): the lists above only watch known files. This reads EVERY source file, so an old word in
 * a new file fails too. It cannot see: words put together from parts ("last " + kind), words after a line break inside
 * one string, other wordings ("latest", "most recent"), "today" without "'s workout" beside it, and Kotlin or Swift.
 */
const OLD_WORDS =
  /\b(?:[Yy]our |since |from |than |beat )last \$\{(?!countWord)|\b[Ll]ast (?:time|workouts?|session|trained|done)\b|\bLast:|\b[Tt]oday['’]s (?:workout|target|routine|session)\b/;

function oldWords(src: string): string[] {
  const out: string[] = [];
  let comment = false;
  for (const line of src.split('\n')) {
    const t = line.trim();
    const inside = comment;
    if (/^(?:\{\s*)?\/\*/.test(t) || inside) comment = !t.includes('*/');
    if (inside || /^(?:\/\/|\*|(?:\{\s*)?\/\*)/.test(t) || /\bconsole\.\w+\(/.test(t)) continue;
    const words = [...line.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`|>([^<>{}]*)</g)].map(
      (m) => (m[1] ?? m[2] ?? m[3] ?? m[4] ?? '').replace(/\\(['"`])/g, '$1'),
    );
    // A line of plain words between two JSX tags has no quotes or code marks round it.
    if (/^[A-Z“‘][^=;{}()<>`]*$/.test(t)) words.push(t);
    out.push(...words.filter((w) => OLD_WORDS.test(w)));
  }
  return out;
}

/** Not member words of the live app: the frozen engine, old What's new notes, the watch support report, and what only the AI reads. */
const NOT_READ = ['src/engine/', 'src/lib/whatsNew.ts', 'src/lib/watchDiag.ts', 'src/ai/tools.ts', 'src/ai/system.ts'];

function sources(dir = 'src'): string[] {
  return readdirSync(join(__dirname, '..', '..', dir), { withFileTypes: true }).flatMap((e) => {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) return NOT_READ.includes(`${p}/`) ? [] : sources(p);
    return /\.tsx?$/.test(p) && !NOT_READ.includes(p) ? [p] : [];
  });
}

describe('R-1112 review: no source file brings the old words back', () => {
  it('no "last time / last workout / today\'s workout" in any member string', () => {
    const files = sources();
    expect(files.length).toBeGreaterThan(300);
    const found = files.flatMap((f) => oldWords(read(f)).map((w) => `${f}: ${w}`));
    // The finish note's rule for the AI names the old words to forbid them.
    expect(found.filter((x) => !/coachNote\.ts: .*never "last time" or "last workout"/.test(x))).toEqual([]);
  });

  it('negative: it flags old words in strings and page text, and leaves windows, comments and logs alone', () => {
    const sample = [
      "const a = 'Last workout: Push';",
      '<Text>Beat last time</Text>',
      '  Same as your last session',
      'const b = `Your last ${name} was heavier`;',
      "const c = 'Start today’s workout';",
      "const d = 'Last 7 days';",
      "// 'last time' in a comment",
      "console.warn('last workout could not be read');",
      '{/* the same as',
      "    'last time' */}",
      "const e = 'Previous workout';",
    ].join('\n');
    expect(oldWords(sample)).toEqual(['Last workout: Push', 'Beat last time', 'Same as your last session', 'Your last ${name} was heavier', 'Start today’s workout']); // old words on purpose
  });
});
