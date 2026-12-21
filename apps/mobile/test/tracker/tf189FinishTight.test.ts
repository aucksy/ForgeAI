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
  it('negative: a normal window and "Tick a set to finish" keep the measured label', () => {
    expect(src).toContain(': buttonLabel(saveLong, footW, fontScale)');
    expect(src).not.toContain('label={SAVE_ROUTINE_TIGHT}');
  });
});
