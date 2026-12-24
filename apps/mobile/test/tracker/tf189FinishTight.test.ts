/**
 * TF-189 (run 50655137858, U705): in a 252 x 360 dp split window at his text size the Finish sheet's pinned
 * "Save routine and finish" wrapped to 3 lines and left the part that scrolls 72 dp tall, so "Keep going" was out
 * of reach. In a tight window only, the pinned button reads one short line.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(join(__dirname, '..', '..', 'src/tracker/components/FinishSheet.tsx'), 'utf8');

describe('Finish sheet in a tight window', () => {
  it('the pinned save-routine button reads one short line there', () => {
    expect(src).toContain("export const SAVE_ROUTINE_TIGHT = 'Save routine';");
    expect(src).toContain('label={tight && !nothing ? SAVE_ROUTINE_TIGHT : buttonLabel(saveLong, footW, fontScale)}');
  });
  it('round 2 (run 50686836291): the button is one line in a tight window, so "Save routine" cannot wrap', () => {
    expect(src).toMatch(/testID="finish-save-routine"[\s\S]{0,400}oneLine=\{tight\}/);
  });
  it('the full words stay spoken', () => {
    expect(src).toMatch(/testID="finish-save-routine"\s+accessibilityLabel=\{saveLong\}/);
  });
  it('U705 round 3 (run 50792008938): "Keep going" opens the part that scrolls, before the Name box and "Just finish"', () => {
    const body = src.slice(src.indexOf('{facts}</Text> : null}'), src.indexOf('</Sheet>'));
    expect(body).toMatch(/^\{facts\}<\/Text> : null\}\s*\{tight \? keepGoing : null\}/);
    expect(body.indexOf('{tight ? keepGoing : null}')).toBeLessThan(body.indexOf('accessibilityLabel="Workout name"'));
    expect(body.indexOf('{tight ? keepGoing : null}')).toBeLessThan(body.indexOf('{tight && saveChoice ? justFinish : null}'));
    // "Just finish" still ends that part, right above the pinned "Save routine".
    expect(body).toMatch(/\{tight && saveChoice \? justFinish : null\}\s*$/);
  });
  it('negative: a normal or big window keeps "Keep going" pinned in the footer, drawn once', () => {
    expect(src).toMatch(/\{saveChoice && !tight \? justFinish : null\}\s*\{tight \? null : keepGoing\}/);
    expect(src.match(/keepGoing\}/g) ?? []).toHaveLength(1);
    expect(src.match(/\? keepGoing : null\}/g) ?? []).toHaveLength(1);
  });
  it('negative: a normal window and "Tick a set to finish" keep the measured label', () => {
    expect(src).toContain(': buttonLabel(saveLong, footW, fontScale)');
    expect(src).not.toContain('label={SAVE_ROUTINE_TIGHT}');
  });
});
