// R-1201 (D5): typed rupees are read in one place, logic/money.ts readTypedRupees. The boxes of the assistant's cards and of
// the ready offers used to delete all but digits: "1499.00" became 1,49,900 rupees. This test reads the source.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const CRM = join(__dirname, '../../src/crm');
const text = (path: string) => readFileSync(join(CRM, path), 'utf8');
const part = (s: string, from: string, to: string) => {
  const a = s.indexOf(from);
  const b = s.indexOf(to, a);
  expect(a, from).toBeGreaterThan(-1);
  expect(b, to).toBeGreaterThan(a);
  return s.slice(a, b);
};
const DIGITS_ONLY = 'replace(/\\D/g';

describe('one reader of typed rupees', () => {
  it("the assistant's cards: the three money boxes are RupeeBox, and nothing deletes letters or dots of an amount", () => {
    const cards = text('assistant/ui/Cards.tsx');
    expect(cards.match(/<RupeeBox label=\{t\('Paid now'\)\}/g)).toHaveLength(1);
    expect(cards.match(/<RupeeBox label=\{t\('Amount'\)\}/g)).toHaveLength(2);
    expect(cards).not.toMatch(/<TextField label=\{t\('(Paid now|Amount)'\)\}/);
    expect(cards).not.toContain('toPaise');
    expect(cards).not.toContain('replace(/[^\\d.]/g');
    expect(cards).toContain('readTypedRupees(');
    // "Extra days" is a count: digits only, as before.
    expect(part(cards, "label={t('Extra days')}", '/>')).toContain(DIGITS_ONLY);
  });

  it('the ready offers: a price and a discount keep the text as typed; days and numbers stay digits only', () => {
    const boxes = part(text('shop/MessagesSection.tsx'), 'function SlotBox(', '/** The message as one card');
    const money = part(boxes, "case 'amount':", "case 'days':");
    expect(money).toContain("case 'discount':");
    expect(money).not.toContain(DIGITS_ONLY);
    expect(part(boxes, "case 'days':", "case 'plan':")).toContain(DIGITS_ONLY);
  });
});
