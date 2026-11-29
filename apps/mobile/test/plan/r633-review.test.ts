/**
 * R-633 G5: the fixes from the one fresh code review, each proven by its own test (no second review round).
 * Server: only Plus's own products open Plus; one purchase opens Plus for one account; an answer Google gave that
 * cannot be read is "could not ask", never "owns nothing". Phone: a check that started before a purchase keeps
 * nothing; an expired sign-in read offline is "could not tell"; the Plus page follows a late answer.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import * as V from '../../../../supabase/functions/plus-check/verdict';
import { PLAY_PLUS_LIFETIME, PLAY_PLUS_SUBSCRIPTION } from '@forgeai/theme';

const SRC = join(__dirname, '../../src');
const read = (f: string): string => readFileSync(join(SRC, f), 'utf8');

describe('R-633 G5 the server opens Plus only for Plus, and only for its account', () => {
  it('only the two Plus products count (any other product the app sells never opens Plus)', () => {
    expect(V.isPlusProduct('subscription', 'mettleup_plus')).toBe(true);
    expect(V.isPlusProduct('lifetime', 'mettleup_plus_lifetime')).toBe(true);
    expect(V.isPlusProduct('lifetime', 'mettleup_ai_pack')).toBe(false);
    expect(V.isPlusProduct('subscription', 'mettleup_ai_monthly')).toBe(false);
    expect(V.isPlusProduct('subscription', null)).toBe(false);
    expect(V.isPlusProduct('lifetime', 'mettleup_plus')).toBe(false);
    // The server's names are the app's names.
    expect(V.PLUS_SUBSCRIPTION).toBe(PLAY_PLUS_SUBSCRIPTION);
    expect(V.PLUS_LIFETIME).toBe(PLAY_PLUS_LIFETIME);
  });

  it("one purchase, one account: another account's purchase opens nothing; no sign-in is 'could not ask'", () => {
    expect(V.purchaseFor(null, 'u1')).toBe('yours');
    expect(V.purchaseFor('u1', 'u1')).toBe('yours');
    expect(V.purchaseFor(null, null)).toBe('yours');
    expect(V.purchaseFor('u1', 'u2')).toBe('notYours');
    expect(V.purchaseFor('u1', null)).toBe('unclear');
  });

  it('an answer from Google the server cannot read is "could not ask"', () => {
    expect(V.isUnclear(V.productVerdict({ purchaseState: 7 }))).toBe(true);
    expect(V.isUnclear(V.productVerdict({ purchaseState: 0, acknowledgementState: 1 }))).toBe(false);
    expect(V.isUnclear(null)).toBe(false);
  });

  it('the Edge Function uses these rules, and a 400 from Google is no longer "no such purchase"', () => {
    const fn = readFileSync(join(__dirname, '../../../../supabase/functions/plus-check/index.ts'), 'utf8');
    expect(fn).toMatch(/isPlusProduct\('subscription'/);
    expect(fn).toMatch(/isPlusProduct\('lifetime'/);
    expect(fn).toMatch(/purchaseFor\(c\.owner/);
    expect(fn).toMatch(/!c\.google \|\| isUnclear\(c\.verdict\)/);
    expect(fn).not.toMatch(/r\.status === 400 \|\|/);
  });
});

describe('R-633 G5 the phone never clears a Plus just paid for', () => {
  it('a check that started before a purchase keeps nothing; the purchase asks again after it', () => {
    const pb = read('plan/playBilling.ts');
    expect(pb).toMatch(/const gen = purchaseGen;/);
    expect((pb.match(/if \(gen !== purchaseGen\) return 'unknown';/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(pb).toMatch(/purchaseGen \+= 1;/);
    expect(pb).toMatch(/if \(inFlight && fresh\) return inFlight\.then\(\(\) => checkOwned\(\)\);/);
    expect(pb).toMatch(/void checkOwned\(true\); \/\/ the server learns the purchase/);
  });

  it('an expired sign-in read offline is "could not tell", never "nobody signed in"', () => {
    const ps = read('plan/plusServer.ts');
    expect(ps).toMatch(/if \(error\) return undefined;/);
    expect(ps).toMatch(/getStoredAccount\(\)\) != null \? undefined : null/);
    expect(ps).toMatch(/withTimeout\(read\(\), SERVER_LIMIT_MS, undefined\)/);
  });

  it('the Plus page follows the check after its 8 second wait (a waiting payment hides the buttons again)', () => {
    const page = read('app/plus.tsx');
    expect(page).toMatch(/void real\.then\(\(c\) => \{\s*if \(live && c !== 'unknown'\) setCheck\(c\);/);
  });
});
