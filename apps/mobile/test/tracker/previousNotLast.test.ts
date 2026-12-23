/**
 * R-1111 (20 Dec 2026): owner hard rule, never "Last" for a workout: "Previous" instead. The pure lines are tested
 * in redesignR5, phase5ProgressTop and r660OtherRoutine; this file reads the 3 screens whose words sit in JSX.
 * Kept words ("Last 7 days", "Last name", ...) are not scanned for: only "Last:" and "Last trained" in a string.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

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
 * "your last ${...}" in member strings. The frozen src/engine folder is not read (the coach is off; plan decision,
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
  ['src/components/analytics/MuscleSheet.tsx', '· trained ${ago}', 'last trained'],
  ['src/components/chat/SuggestedPrompts.tsx', 'What should I lift next?', 'lift today'],
  ['src/components/chat/payload.ts', 'Next workout', "Today's workout"],
  ['src/tracker/components/GymWodCard.tsx', 'this workout at ${today.gymName}', "today's workout"],
  ['src/tracker/engine/readiness.ts', 'Muscles ready for your next workout', 'Muscles ready today'],
  ['src/tracker/engine/readiness.ts', 'Train what you like in your next workout.', 'like today'],
  ['src/app/ready.tsx', 'Ready for your next workout', 'Ready today'],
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
