/**
 * R-1064 (night run 49423170195, 15 Dec 2026, U637 red): on Android a child's tap box is cut to its parent's box.
 * The live workout card's chip-and-rest row had `marginBottom: -8` inside the card head, so the head ended 8 dp
 * above the row's bottom and the "Superset A" chip and the rest button were only 40 dp tall (r637-targets.txt).
 * The drag bar's `marginTop: -8` stuck out of the head (the hold area) the same way. The head now takes both
 * pulls, so every tap box lies inside it and the card looks the same.
 * U951 red: the totals line joins its words with no-break spaces; the flow matches any character there.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string): string => readFileSync(join(__dirname, '../..', p), 'utf8').replace(/\r\n/g, '\n');
const card = read('src/tracker/components/ExerciseLogCard.tsx');
const flow = read('qa/uat-rel-r951.yaml');

/** The opening tag of the View that holds the chip-and-rest row (the one with onLayout={onRowLayout}). */
function rowTag(): string {
  const at = card.indexOf('onLayout={onRowLayout}');
  expect(at).toBeGreaterThan(0);
  return card.slice(card.lastIndexOf('<View', at), card.indexOf('>', at));
}

describe('R-1064: no tap box of the card head sticks out of the head (Android cuts it)', () => {
  it('the chip-and-rest row has no negative bottom margin', () => {
    expect(rowTag()).not.toMatch(/marginBottom:\s*(compact \? 0 : )?-/);
  });

  it('the head takes the pull instead, only when the row shows and the card is not compact', () => {
    expect(card).toMatch(/marginBottom: cardRowShown && !compact \? -space\.sm : 0/);
    // One shared value decides both, so the row and the pull never drift apart.
    expect(card).toContain('{!cardRowShown ? null : (');
  });

  it('negative: a card with no row (no superset, no Previous line, editing) gets no pull, so no 8 dp jump', () => {
    expect(card).toMatch(/const cardRowShown = !\(group == null && !\(sourceLine && !compact\) && editing\);/);
  });

  it('the drag bar has no negative top margin; the head moves up instead, so the bar stays in the hold area', () => {
    const at = card.indexOf('<DragGrip');
    expect(at).toBeGreaterThan(0);
    expect(card.slice(at, card.indexOf('/>', at))).not.toMatch(/marginTop:\s*-/);
    expect(card).toMatch(/marginTop: canDrag \? -space\.sm : 0/);
  });

  it('U951: the totals line test matches the no-break spaces and keeps its heading and anchors', () => {
    expect(flow).not.toContain('Previous 900.kg · Target');
    expect(flow).toContain("'^(TOTAL OF ALL SETS: )?Previous.900.kg.· Target.[0-9,]+.kg$'");
  });
});
