/**
 * R-782 item 1 (owner, 2 Dec 2026): the gym's QR poster says the app is free, is powered by MettleUp, lists 3 perks
 * (free workout tracking, check in with the phone, send feedback to the gym) and never mentions the Shop. The A4
 * download picture (1754 px tall) must always show the last line: the QR shrinks to make room.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { CHECKIN_POSTER } from '../../src/crm/shop/checkin';
import { GYM_PAGE_POSTER, JOIN_ONLINE_POSTER, POSTER, POSTER_PX, qrBoxFor } from '../../src/crm/shop/InviteScreen';

describe('R-782 poster words', () => {
  it('free, powered by MettleUp, 3 perks', () => {
    expect(POSTER.lead).toBe("Our gym's free workout app, powered by MettleUp");
    expect(POSTER.perks).toEqual(['Free: track every workout', 'Check in with your phone', 'Send feedback to the gym']);
    expect(POSTER.codeLine('RAMS01')).toBe('Or type gym code RAMS01 in the MettleUp app');
  });
  it('never mentions the Shop', () => {
    const all = [POSTER.lead, ...POSTER.steps, ...(POSTER.perks ?? []), POSTER.codeLine('RAMS01')].join(' | ');
    expect(all).not.toMatch(/shop/i);
  });
  it('the other posters keep no perks', () => {
    for (const p of [CHECKIN_POSTER, JOIN_ONLINE_POSTER, GYM_PAGE_POSTER]) expect(p.perks ?? []).toEqual([]);
  });
});

describe('R-782 the download picture always fits', () => {
  it('keeps the full QR when there is room', () => {
    expect(qrBoxFor(800)).toBe(POSTER_PX.qrMax);
  });
  it('shrinks the QR so the last line ends above the bottom margin', () => {
    const rest = 1100;
    const box = qrBoxFor(rest);
    expect(box).toBeLessThan(POSTER_PX.qrMax);
    expect(rest + box + POSTER_PX.bottom).toBeLessThanOrEqual(POSTER_PX.height);
  });
  it('never shrinks the QR below a size a phone can scan from 1 m', () => {
    expect(qrBoxFor(5000)).toBe(POSTER_PX.qrMin);
  });
  it('the longest real case (logo, 3-line gym name, perks, steps) fits', () => {
    // Logo 150 + 110 gap, gym name 3 lines of 84, lead 2 lines of 52, 3 perks of 46, 3 steps of 50, code 2 lines of 44,
    // link 1 line of 40, plus the fixed gaps the drawing adds (top 120, 30, 30, 20, 70, 40, 20).
    const rest = 120 + 150 + 110 + 3 * 84 + 30 + 2 * 52 + 30 + 3 * 46 + 20 + 70 + 3 * 50 + 40 + 2 * 44 + 20 + 40;
    const box = qrBoxFor(rest);
    expect(box).toBeGreaterThanOrEqual(POSTER_PX.qrMin);
    expect(rest + box + POSTER_PX.bottom).toBeLessThanOrEqual(POSTER_PX.height);
  });
  it('the picture is measured first, then drawn with the fitted QR', () => {
    const t = readFileSync(join(__dirname, '../../src/crm/shop/InviteScreen.tsx'), 'utf8');
    expect(t).toContain('qrBoxFor(');
    expect(t).toMatch(/words\.perks/);
  });
});
