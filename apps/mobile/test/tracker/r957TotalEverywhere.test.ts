/**
 * R-957 (owner, 10 Dec 2026, Release approval item 96: "this is a change throughout the app then for all the
 * exercises, right? ... it's applied everywhere then, right? Wherever it is used."): every place that shows an
 * exercise's sets added up (kilos or reps) carries the same small heading, "Total of all sets" (BOX_TITLE), from
 * one component, TotalHead. R-951 put it only on the live box (while a set is open).
 *
 * The family guard: any file under src/ that draws an exercise total (kgToBeatLine, repsToBeatLine, liveBox,
 * kgLiveLine, repLiveLine, deltaTag) must also draw <TotalHead />, so a new screen can't show a bare total.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { BOX_TITLE, spokenBox } from '@/tracker/lib/kgTarget';

const root = path.join(__dirname, '../..');
const read = (p: string): string => fs.readFileSync(path.join(root, p), 'utf8');

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...filesUnder(rel));
    else if (/\.tsx?$/.test(e.name)) out.push(rel);
  }
  return out;
}

const TOTAL_CALLS = /\b(kgToBeatLine|repsToBeatLine|liveBox|kgLiveLine|repLiveLine|deltaTag)\(/;
// The words' own home (and the pure compare helpers) draw nothing.
const PURE = new Set(['src/tracker/lib/kgTarget.ts', 'src/tracker/lib/workoutCompare.ts']);

describe('R-957: "Total of all sets" wherever an exercise total is shown', () => {
  it('TotalHead draws BOX_TITLE on one line, hidden from screen readers unless spoken (the spoken label says it)', () => {
    const head = read('src/tracker/components/TotalHead.tsx');
    expect(head).toContain('BOX_TITLE.toUpperCase()');
    expect(head).toContain('numberOfLines={1}');
    expect(head).toContain('adjustsFontSizeToFit');
    expect(head).toContain('accessibilityElementsHidden={!spoken}');
  });

  it('every component that draws an exercise total also draws TotalHead (family guard)', () => {
    const drawers = filesUnder('src').filter((f) => !PURE.has(f) && TOTAL_CALLS.test(read(f)));
    // ExerciseLogCard (live box and finished line), ExerciseKgRow (See exercises), CompareNote (finish rows).
    expect(drawers.length).toBeGreaterThanOrEqual(3);
    const bare = drawers.filter((f) => !read(f).includes('<TotalHead'));
    expect(bare).toEqual([]);
  });

  it('the workout card keeps the heading after the last set (every box state, not only while a set is open)', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    // R-1047: the live box draws the same heading inside its head's sentence (liveBoxLine, from BOX_TITLE).
    expect(card).toMatch(/\{kgLine != null && !oneLineHead \? <TotalHead \/> : null\}/);
    expect(card).toContain('{liveBoxLine(kgLine.box.head).title}');
    expect(card).not.toMatch(/kgLine\?\.box != null && !headIsNote \? \(\s*<Text/);
    // and a screen reader hears the heading first in every state
    expect(card).toMatch(/spokenBox\(kgLine\.text\.split\(GREEN_LINE_BREAK\)\.join\('\. '\), true, kgLine\.box\?\.titleOn\)/);
  });

  it('R-1154: on a weight-change day the live box draws the heading on the done line, once', () => {
    const card = read('src/tracker/components/ExerciseLogCard.tsx');
    const head = card.indexOf("{kgLine.box.titleOn === 'head' ? (");
    const done = card.indexOf("{kgLine.box.titleOn === 'done' ? (");
    expect(head).toBeGreaterThan(0);
    expect(done).toBeGreaterThan(head);
    expect(card.indexOf('{glueParts(kgLine.box.done)}')).toBeGreaterThan(done);
    expect(card.split('{liveBoxLine(kgLine.box.head).title}')).toHaveLength(3);
  });

  it('the See exercises row shows the heading above "990 kg target" and speaks it', () => {
    const row = read('src/tracker/components/ExerciseKgRow.tsx');
    expect(row).toMatch(/\{toBeat \? \(\s*<>\s*\{newWeight \? <Text [^\n]*\{newWeight\}<\/Text> : null\}\s*<TotalHead/);
    expect(row).toContain('${BOX_TITLE}: ${toBeat}');
  });

  it('the finish screen opens its exercise list under the heading', () => {
    // There each row speaks alone ("Bench: up 40 kg"), so the heading is spoken too.
    expect(read('src/tracker/components/KgHeroCard.tsx')).toContain('<TotalHead spoken />');
    expect(read('src/tracker/components/CompareNote.tsx')).toContain('<TotalHead spoken />');
  });

  it('a finished line is spoken with the heading first', () => {
    expect(spokenBox('Previous total beaten! +40 kg. Done 940 kg · Previous 900 kg', true)).toBe(
      `${BOX_TITLE}: Previous total beaten! +40 kg. Done 940 kg · Previous 900 kg`,
    );
    expect(spokenBox('Done: 850 of 990 kg · 140 kg less, fine for this workout', true)).toBe(
      `${BOX_TITLE}: Done: 850 of 990 kg · 140 kg less, fine for this workout`,
    );
  });
});
