/**
 * F438 (owner, 19 Dec 2026, his screenshot of the short card): "Why do we have 'start empty workout' ? ... and also
 * why its not symmetrical to Train by body part". The orange link sat beside the title and broke it onto 2 lines.
 * Now every open card ends in 2 equal buttons: "Empty workout" (outline) and "Next" (greyed until a tick, then
 * "Next (2)"). Fails on the old code: no nextLabel, the link sat in the short card's title row, Next was hidden
 * until a tick on the short card.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EMPTY_WORKOUT_SPOKEN, EMPTY_WORKOUT_WORD, nextLabel, nextSpoken } from '@/tracker/lib/bodyPartCard';

const card = readFileSync(join(__dirname, '..', '..', 'src/tracker/components/BodyPartCard.tsx'), 'utf8');
const ghost = readFileSync(join(__dirname, '..', '..', 'src/components/ui/GhostButton.tsx'), 'utf8');

describe('F438: the body-part card ends in 2 equal buttons', () => {
  it('his case: Next counts the ticked body parts and is plain "Next" with none', () => {
    expect(nextLabel(0)).toBe('Next');
    expect(nextLabel(1)).toBe('Next (1)');
    expect(nextLabel(2)).toBe('Next (2)');
    expect(nextSpoken(1)).toBe('Next, 1 body part');
    expect(nextSpoken(3)).toBe('Next, 3 body parts');
  });

  it('negative: no tick (or a broken count) never shows a number, and Next is greyed out', () => {
    expect(nextLabel(Number.NaN)).toBe('Next');
    expect(nextLabel(-1)).toBe('Next');
    expect(nextSpoken(0)).toBe('Next. Tick a body part first');
    expect(card).toContain('disabled={parts.length === 0}');
  });

  it('the words (member-words, 19 Dec 2026): "Empty workout" on the button, "Start empty workout" spoken', () => {
    expect(EMPTY_WORKOUT_WORD).toBe('Empty workout');
    expect(EMPTY_WORKOUT_SPOKEN).toBe('Start empty workout');
  });

  it('same size: both halves flex 1, the same height (50) and the round ends of both buttons', () => {
    expect(card).toContain("<GhostButton label={EMPTY_WORKOUT_WORD} accessibilityLabel={EMPTY_WORKOUT_SPOKEN} onPress={onStartEmpty} oneLine testID=\"body-part-start-empty\" />");
    expect(card).toContain('minHeight={50}');
    expect(card.match(/<View style=\{\{ flex: 1 \}\}>/g)?.length).toBe(2);
    expect(ghost).toContain('minHeight: 50,');
    expect(ghost).toContain('paddingHorizontal: oneLine ? space.lg : space.xl,');
  });

  it('the short card: the title stands alone; the hint and the 2 buttons follow the tiles (all 3 open cards)', () => {
    const short = card.slice(card.indexOf("if (size === 'short')"), card.indexOf('const tiles = ('));
    expect(short).not.toContain('{startLink}');
    expect(short).toContain('{hint}');
    expect(short).toContain('{actions}');
    const closed = card.slice(card.indexOf("if (size === 'closed')"), card.indexOf("if (size === 'short')"));
    expect(closed).toContain('{actions}');
    expect(closed).not.toContain('{startLink}');
    expect(card).toContain('{full ? tiles : startLink}');
  });

  it('still works: the hidden test names stay, so every phone test that taps them still finds them', () => {
    expect(card).toContain('testID="body-part-start-empty"');
    expect(card).toContain('testID="body-part-next"');
  });
});
