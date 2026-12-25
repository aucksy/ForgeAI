/**
 * R-1287 (task 1.10, design 4): one entrance for each page. A shared card, heading or chart does not come in with its own
 * movement: only the page change of the app moves. `entering=` stays where it answers an act of the member (5 files).
 * And the parts of the Workout tab that take the place of grey shapes fade in, opacity only (FADE_MS).
 * [source-text check] No test draws a page; the films and UAT do.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../../src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8').replace(/\r\n/g, '\n');
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [relative(SRC, join(dir, e.name)).replace(/\\/g, '/')] : [],
  );
const ALL = files(SRC);

/** Each one answers an act of the member. */
const ALLOWED = [
  'components/SaveProblemBanner.tsx',
  'components/chat/MessageBubble.tsx',
  'components/ui/UndoBar.tsx',
  'onboarding/components/WelcomeScreen.tsx',
  'tracker/components/RecordToast.tsx',
];

describe('one entrance for each page', () => {
  it('reads the whole app', () => {
    expect(ALL.length).toBeGreaterThan(500);
  });
  it('entering= stands only in the files of the list, and in each of them', () => {
    expect(ALL.filter((f) => /\bentering=/.test(read(f))).sort()).toEqual([...ALLOWED].sort());
  });
  it('no unused movement stays behind in the files that had one', () => {
    const had = [
      'components/ui/Card.tsx', 'components/ui/GlassCard.tsx', 'components/ui/HeroCard.tsx', 'components/ui/EmptyState.tsx', 'components/ui/StatTile.tsx',
      'components/ui/Screen.tsx', 'components/analytics/Section.tsx', 'components/analytics/ReportsCard.tsx', 'components/analytics/WeekCard.tsx',
      'components/analytics/WelcomeCard.tsx', 'components/exercise/ExerciseCharts.tsx', 'tracker/components/ExerciseMetricChart.tsx',
      'tracker/components/ExercisePrRows.tsx', 'app/exercise/[id].tsx',
    ];
    for (const f of had) {
      expect(read(f), f).not.toMatch(/react-native-reanimated|FadeInDown|Animated\.View|\bmotion\b/);
      expect(read(f), f).toMatch(/import \{[^}]*\bView\b[^}]*\} from 'react-native';/);
    }
  });
});

describe('what takes the place of grey shapes fades in', () => {
  const fade = read('components/ui/FadeFromGrey.tsx');
  it('opacity only, FADE_MS, and none with reduced motion', () => {
    expect(fade).toContain('useState(on && !reduced)');
    expect(fade).toContain('useSharedValue(fades ? 0 : 1)');
    expect(fade).toMatch(/withTiming\(1, \{ duration: FADE_MS/);
    expect(fade).toContain('({ opacity: strength.value })');
    expect(fade).not.toMatch(/translate|scale|transform/);
  });
  it('the Workout tab: Up next, the body-part card and the routines, each from its own grey place', () => {
    const tab = read('app/(tabs)/workout.tsx');
    expect(tab).toContain("const upFades = useCameFromGrey(view.upNext === 'grey');");
    expect(tab).toContain("const listFades = useCameFromGrey(view.routines === 'bars');");
    expect(tab).toMatch(/<UpNextCard [^>]*fade=\{upFades\}/);
    expect(tab).toContain('fade={{ body: upFades || listFades, list: listFades }}');
    const list = read('tracker/components/WorkoutRoutines.tsx');
    expect(list.match(/<BodyPartCard [^>]*fade=\{fade\.body\}/g)).toHaveLength(3);
    expect(list.match(/<FadeFromGrey on=\{fade\.list\}/g)).toHaveLength(3);
  });
});
