/**
 * R-782 (owner, 2 Dec 2026): a member scans the gate QR without the app. Android sends them to Google Play with the
 * gym code in the install referrer (join.html: &referrer=gym%3DCODE). After install, the app reads it once and keeps
 * the code like a gym invite link, so the gym's join screen opens after the welcome with no second scan.
 * A missing, odd or look-alike referrer does nothing. The join screen still asks before anything is joined.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { gymCodeFromReferrer } from '@/shop/installReferrer';

describe('R-782 gym code from the Play install referrer', () => {
  it('reads gym=CODE, also among other Play fields, in capitals', () => {
    expect(gymCodeFromReferrer('gym=RAMS01')).toBe('RAMS01');
    expect(gymCodeFromReferrer('gym=rams01')).toBe('RAMS01');
    expect(gymCodeFromReferrer('utm_source=google-play&utm_medium=organic&gym=RAMS01')).toBe('RAMS01');
    expect(gymCodeFromReferrer('gym%3DRAMS01')).toBe('RAMS01'); // still encoded once
  });
  it('ignores everything else', () => {
    expect(gymCodeFromReferrer(null)).toBeNull();
    expect(gymCodeFromReferrer(undefined)).toBeNull();
    expect(gymCodeFromReferrer('')).toBeNull();
    expect(gymCodeFromReferrer('utm_source=google-play&utm_medium=organic')).toBeNull();
    expect(gymCodeFromReferrer('gym=RAMS0')).toBeNull(); // too short
    expect(gymCodeFromReferrer('gym=RAMS011')).toBeNull(); // too long
    expect(gymCodeFromReferrer('gym=RAM$01')).toBeNull();
    expect(gymCodeFromReferrer('xgym=RAMS01')).toBeNull();
    expect(gymCodeFromReferrer('gym=%E0%A4')).toBeNull(); // bad encoding never throws
  });
});

describe('R-782 join.html sends the gym code to Google Play', () => {
  const html = readFileSync(join(__dirname, '../../../dashboard/public/join.html'), 'utf8');
  it('every way to Google Play carries referrer=gym%3D<code>, the app button included', () => {
    expect(html).toContain("encodeURIComponent('gym=' + code)");
    expect(html).toMatch(/\$\('open'\)\.href = joinIntent\(c, playForGym\(c\)\)/);
    expect(html).toMatch(/\$\('play-late'\)\.href = playForGym\(c\)/);
    expect(html).toMatch(/\$\('play'\)\.href = playForGym\(g\.joinCode\)/);
  });
  it('the page does not talk about the shop', () => {
    expect(html).not.toMatch(/gym shop/i);
  });
});
