/**
 * R-722 (F300, owner 30 Nov 2026): release notes have up to 5 picked lines, plus an optional 6th line exactly
 * "Stability improvements." from the entry's `stability: true` flag (never typed by hand). Every place that caps
 * the lines agrees on 6 (the update pop-up here; whats-new.json, our feed and Play in their own tests). The
 * line-choice rule is written at the top of WHATS_NEW_LOG. 0.81.0 and older are history: not rewritten.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { NEWS_MAX, isNewer, readReleaseNews } from '@/lib/appUpdate';
import {
  STABILITY_LINE,
  WHATS_NEW_LOG,
  releaseNoteProblems,
  withStability,
  type WhatsNewEntry,
} from '@/lib/whatsNew';

const entry = (lines: string[], stability = false): WhatsNewEntry => ({
  version: '9.9.9',
  date: '1 Dec 2026',
  lines: lines.map((text) => ({ text })),
  ...(stability ? { stability: true as const } : {}),
});
const FIVE = ['One.', 'Two.', 'Three.', 'Four.', 'Five.'];

describe('R-722 the 5-line rule', () => {
  it('passes 5 lines', () => {
    expect(releaseNoteProblems(entry(FIVE))).toEqual([]);
  });

  // Tests first (G3): it.fails until the R-722 build.
  it.fails('fails a 6th hand-typed line', () => {
    expect(releaseNoteProblems(entry([...FIVE, 'Six.'])).join(' ')).toContain('6 lines');
  });

  // Tests first (G3): it.fails until the R-722 build.
  it.fails('fails "Stability improvements." typed by hand (it comes from the flag)', () => {
    expect(releaseNoteProblems(entry(['One.', STABILITY_LINE])).join(' ')).toContain('stability: true');
  });

  // Tests first (G3): it.fails until the R-722 build.
  it.fails('the flag adds the line last, exactly once, and 5 + 1 passes', () => {
    const [e] = withStability([entry(FIVE, true)]);
    expect(e.lines.map((l) => l.text)).toEqual([...FIVE, 'Stability improvements.']);
    expect(releaseNoteProblems(e)).toEqual([]);
    const [plain] = withStability([entry(FIVE)]);
    expect(plain.lines).toHaveLength(5);
  });

  it('every version newer than 0.81.0 keeps the rule (and its line comes only from the flag)', () => {
    for (const e of WHATS_NEW_LOG.filter((x) => isNewer(x.version, '0.81.0'))) {
      expect(releaseNoteProblems(e), e.version).toEqual([]);
      expect(e.lines.filter((l) => l.text === STABILITY_LINE)).toHaveLength(e.stability ? 1 : 0);
    }
  });
});

describe('R-722 every place shows the same up to 6 lines', () => {
  // Tests first (G3): it.fails until the R-722 build.
  it.fails('the update pop-up keeps 6 lines (5 + stability)', () => {
    expect(NEWS_MAX).toBe(6);
    const lines = [...FIVE, STABILITY_LINE, 'Seven.'];
    expect(readReleaseNews({ version: '9.9.9', lines })?.lines).toEqual([...FIVE, STABILITY_LINE]);
  });

  // Tests first (G3): it.fails until the R-722 build.
  it.fails('the line-choice rule is written at the top of WHATS_NEW_LOG', () => {
    const src = readFileSync(resolve(__dirname, '../../src/lib/whatsNew.ts'), 'utf8');
    const at = src.indexOf('export const WHATS_NEW_LOG');
    const above = src.slice(Math.max(0, at - 1500), at);
    expect(above).toContain('any member understands at once');
    expect(above).toMatch(/back-end|database/);
    expect(above).toContain('never gets a line');
    expect(above).toMatch(/most valuable first/i);
    expect(above).toContain('stability: true');
  });
});
