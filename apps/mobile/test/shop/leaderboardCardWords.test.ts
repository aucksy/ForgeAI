/**
 * R-1157: the leaderboard shows the kg you lift. Where the card says what counts: under the tabs of the kg list, or in a kg
 * challenge that still runs, one time only. Reads the source, as the test lane draws no screen; the look is proven by
 * qa/uat-leaderboard-kg.yaml and qa/ios-leaderboard-kg.yaml.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// F153: the challenge block is a file of its own.
const src = ['LeaderboardCard', 'ChallengeCard'].map((f) => readFileSync(join(__dirname, `../../src/shop/${f}.tsx`), 'utf8').replace(/\r\n/g, '\n')).join('\n');
const count = (part: string): number => src.split(part).length - 1;

describe('the card says what the kg count', () => {
  it('the line: under the tabs of the kg list, and in the challenge (the text and the spoken label)', () => {
    expect(count('BOARD_WORDS.kgNote}')).toBe(3);
    expect(count("{tab === 'kg' && !kgNoteInChallenge(board.challenge, today) ? <Text style={textStyle()}>{BOARD_WORDS.kgNote}</Text> : null}")).toBe(1);
    expect(count('const says = kgNoteInChallenge(c, today);')).toBe(1);
    expect(count('{says ? <Text style={textStyle()}>{BOARD_WORDS.kgNote}</Text> : null}')).toBe(1);
    expect(count("${says ? ` ${BOARD_WORDS.kgNote}` : ''}")).toBe(1);
  });

  it('the line stands directly under the tabs', () => {
    expect(src).toMatch(/<SegmentedTabs [^\n]*\/>\n\s*\{tab === 'kg' && !kgNoteInChallenge/);
  });

  it('the empty list and "not on this list" have their own words for kg', () => {
    expect(count('BOARD_WORDS.kgEmpty')).toBe(1);
    expect(count("tab === 'kg' ? BOARD_WORDS.kgEmpty : BOARD_WORDS.empty")).toBe(1);
    expect(count('BOARD_WORDS.kgNotListed')).toBe(1);
    expect(count("tab === 'kg' ? BOARD_WORDS.kgNotListed : BOARD_WORDS.notListed")).toBe(1);
  });
});
