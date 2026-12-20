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
