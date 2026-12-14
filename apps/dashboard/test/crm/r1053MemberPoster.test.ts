/**
 * R-1053 (owner pick 14 Dec 2026, "Yes build it ... make sure the variables are correctly populated"): the member QR
 * poster fills in the gym's own name, code and link, and prints "See how busy the gym is" only when Busy machines is on.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { memberPosterWords, nameSize } from '../../src/crm/shop/MemberPoster';

const gym = { gymName: 'Shakti Gym', joinCode: 'QA0002', link: 'https://app.mettleup.fit/j/QA0002' };

describe('R-1053 member poster words', () => {
  it('fills in the gym name, code and link', () => {
    const w = memberPosterWords({ ...gym, busyOn: false });
    expect(w.gymName).toBe('Shakti Gym');
    expect(w.codeLine).toBe('Or type gym code QA0002 in the MettleUp app.');
    expect(w.code).toBe('QA0002');
    expect(w.linkShown).toBe('app.mettleup.fit/j/QA0002');
    expect(w.file).toBe('invite-poster-QA0002.png');
  });
  it('never prints the example values', () => {
    const all = JSON.stringify(memberPosterWords({ ...gym, busyOn: true }));
    expect(all).not.toMatch(/EXAMPLE|Example Gym/);
  });
  it('busy line only when Busy machines is on, and last', () => {
    expect(memberPosterWords({ ...gym, busyOn: false }).perks).toEqual([
      'Free workout tracking app',
      'Manage your membership',
      'Message your gym',
      'Log sets on your watch',
    ]);
    const on = memberPosterWords({ ...gym, busyOn: true }).perks;
    expect(on).toHaveLength(5);
    expect(on[4]).toBe('See how busy the gym is');
  });
  it('makes no Shop, Pro or iPhone App Store claim', () => {
    const all = JSON.stringify(memberPosterWords({ ...gym, busyOn: true }));
    expect(all).not.toMatch(/shop|\bpro\b|app store|iphone/i);
  });
  it('a missing gym name never prints blank', () => {
    expect(memberPosterWords({ ...gym, gymName: '  ', busyOn: false }).gymName).toBe('Our gym');
  });
  it('long gym names get smaller', () => {
    expect(nameSize('Shakti Gym')).toBe(36);
    expect(nameSize('The Iron Temple Fitness Studio')).toBeLessThan(36);
  });
  it('the invite screen uses the new poster for the screen, the print and the picture', () => {
    const t = readFileSync(join(__dirname, '../../src/crm/shop/InviteScreen.tsx'), 'utf8');
    expect(t).toContain('<MemberPosterPreview');
    expect(t).toContain('<MemberPrintSheet');
    expect(t).toContain('downloadMemberPoster(');
    expect(t).toMatch(/s\.enabled/);
  });
});
