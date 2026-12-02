/**
 * R-781 (owner, 1 Dec 2026: "yes please keep it one QR"): the gym's join QR on the gate also checks in. A member
 * already in that gym who scans it gets "Check in now"; one tap opens the check-in screen with go=1, and that screen
 * checks in at once. Without the tap nothing happens (a forwarded link must not count a visit).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  armCheckInNow,
  CHECK_IN_NOW,
  CHECK_IN_NOW_TICKET_MS,
  checkInNowPath,
  takeCheckInNow,
  wantsCheckInNow,
} from '@/shop/checkInNow';

describe('R-781 one gate QR', () => {
  it('"Check in now" opens the check-in screen for the same gym, asking it to check in at once', () => {
    expect(checkInNowPath('RAMS01')).toBe('/c/RAMS01?go=1');
    expect(CHECK_IN_NOW).toBe('Check in now');
  });
  it('only go=1 checks in at once; a plain poster link still waits for the tap', () => {
    expect(wantsCheckInNow('1')).toBe(true);
    expect(wantsCheckInNow(['1'])).toBe(true);
    expect(wantsCheckInNow(undefined)).toBe(false);
    expect(wantsCheckInNow('')).toBe(false);
    expect(wantsCheckInNow('yes')).toBe(false);
    expect(wantsCheckInNow(['0'])).toBe(false);
  });
  // G5 review, 2 Dec 2026: go=1 alone must never check in. Only the member's own tap (the ticket) does.
  it('a forwarded go=1 link with no tap does NOT check in', () => {
    takeCheckInNow('RAMS01', '1'); // clear any old ticket
    expect(takeCheckInNow('RAMS01', '1')).toBe(false);
  });
  it('the tap checks in once, for that gym only, and only while fresh', () => {
    armCheckInNow('RAMS01', 1000);
    expect(takeCheckInNow('RAMS01', '1', 1500)).toBe(true);
    expect(takeCheckInNow('RAMS01', '1', 1600)).toBe(false); // used up
    armCheckInNow('RAMS01', 1000);
    expect(takeCheckInNow('OTHER1', '1', 1500)).toBe(false); // other gym
    expect(takeCheckInNow('RAMS01', '1', 1600)).toBe(false); // the wrong ask used it up
    armCheckInNow('RAMS01', 1000);
    expect(takeCheckInNow('RAMS01', '1', 1000 + CHECK_IN_NOW_TICKET_MS + 1)).toBe(false); // too old
    armCheckInNow('RAMS01', 1000);
    expect(takeCheckInNow('RAMS01', undefined, 1500)).toBe(false); // no go=1: plain poster link
    expect(takeCheckInNow(null, '1', 1500)).toBe(false);
  });
});

describe('R-781 wiring', () => {
  const src = (f: string): string => readFileSync(join(__dirname, '../../src/shop', f), 'utf8');
  it('the invite screen offers "Check in now" only in the already-in-this-gym branch', () => {
    const t = src('InviteScreen.tsx');
    const same = t.slice(t.indexOf("standing === 'same' ?"), t.indexOf(') : (', t.indexOf("standing === 'same' ?")));
    expect(same).toContain('label={CHECK_IN_NOW}');
    expect(same).toContain('checkInNowPath(code)');
    expect(same).toMatch(/armCheckInNow\(code\);\s*router\.replace\(checkInNowPath\(code\)\)/);
  });
  it('the check-in screen checks in once, only for go=1 and only in that gym', () => {
    const t = src('CheckInScreen.tsx');
    expect(t).toContain('takeCheckInNow(code, params.go)');
    expect(t).not.toContain('wantsCheckInNow(params.go)');
    expect(t).toMatch(/goFired\.current = true;\s*void run\(null\);/);
    expect(t).toContain("standing !== 'same'");
  });
});
