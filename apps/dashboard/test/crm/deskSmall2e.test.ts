/**
 * R-1207 (openspec desk-small-2, part B), lines 11 and 38: "fully paid" is never said of someone whose cancelled plan
 * has money open, and the sell form asks by UPI only for a sum that can be saved. The real screens:
 * e2e/desk-small-2e.spec.mjs.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { HINGLISH } from '../../src/crm/lang/hinglish';
import { ONE_FORM_WORDS } from '../../src/crm/logic/oneForm';

const read = (path: string) => readFileSync(fileURLToPath(new URL(`../../src/crm/ui/${path}`, import.meta.url)), 'utf8');

/** These two lines are not written inside t('...'), so hinglish.test.ts does not find them. */
describe('R-1207: two lines that are kept outside the screens have their Hinglish', () => {
  const NOTHING_OWED = 'Nothing is owed for this plan now. Open the member’s page to see what they still owe.';

  it('"Nothing is owed for this plan now" is the line of the assistant', () => {
    expect(read('../assistant/plan.ts')).toContain(`'${NOTHING_OWED}'`);
  });

  it.each([NOTHING_OWED, ONE_FORM_WORDS.detailsNotSaved])('%s', (english) => {
    const names = (words: string) => words.match(/\{name\}/g)?.length ?? 0;
    const hinglish = HINGLISH[english] ?? '';
    expect(hinglish.trim()).not.toBe('');
    expect(hinglish).not.toBe(english);
    expect(names(hinglish) > 0).toBe(names(english) > 0);
  });
});

describe('R-1207, line 11: "fully paid" only when it is true', () => {
  it.each(['forms/CollectPaymentSheet.tsx', 'screens/Money.tsx', 'OwnerNumbers.tsx'])('%s does not say it of everybody', (path) => {
    const text = read(path);
    expect(text).not.toContain('Every membership is fully paid');
    expect(text).not.toContain('Every plan is fully paid');
  });
});

describe('R-1207, line 38: the UPI QR of a sale', () => {
  it('asks for the sum that can be saved, never for a sum made in the form', () => {
    const text = read('forms/SellMembershipSheet.tsx');
    expect(text).toContain('amountP={sale.payNowP}');
    expect(text.match(/amountP=\{/g)).toHaveLength(1);
  });
});
