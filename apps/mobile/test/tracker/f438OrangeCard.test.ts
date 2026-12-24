/**
 * F438 (owner yes 19 Dec 2026, R-1103 #10/#11: "every workout"; board H53MTK8VaJbFKM5rvsyGa6): the finish screen
 * shows the kg ONCE, inside the orange card. Before: a grey kg card on top AND "1,240 kg lifted" in the orange card.
 * These tests fail on the old screen (the kg card sat above the orange card, and the facts line always had the kg).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { finishAnswer } from '@/tracker/services/finishSummary';

const finish = readFileSync(join(__dirname, '../../src/app/session/finish.tsx'), 'utf8');
const code = finish.replace(/\{\/\*[\s\S]*?\*\/\}/g, '');

const base = {
  session: { exercises: [] },
  setMeta: {},
  totalVolumeKg: 1240,
  workingSetCount: 14,
  durationSec: 38 * 60,
  records: [],
} as never;

describe('F438: one orange card holds the kg', () => {
  it('the kg card is drawn once, inside the orange card', () => {
    const uses = code.match(/<KgHeroCard\b/g) ?? [];
    expect(uses).toHaveLength(1);
    const open = code.indexOf('<HeroCard');
    const close = code.indexOf('</HeroCard>');
    const at = code.indexOf('<KgHeroCard onEmber');
    expect(open).toBeGreaterThan(0);
    expect(at).toBeGreaterThan(open);
    expect(at).toBeLessThan(close);
  });

  it('the facts line leaves out the kg when the orange card shows it', () => {
    expect(finishAnswer(base, { kgShown: true })).toBe('38 min · 14 sets');
    expect(code).toMatch(/finishAnswer\([^)]*\), \{ kgShown: hero\?\.hero != null \}\)/);
  });

  it('negative: with no kg card (no kg to compare), the facts line still says the kg', () => {
    expect(finishAnswer(base)).toBe('38 min · 14 sets · 1,240 kg lifted');
    expect(finishAnswer(base, { kgShown: false })).toBe('38 min · 14 sets · 1,240 kg lifted');
  });
});
