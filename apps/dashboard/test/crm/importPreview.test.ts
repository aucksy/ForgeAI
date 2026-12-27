import { describe, expect, it, vi } from 'vitest';

import { previewImportMoney } from '../../src/crm/data/importPreview';
import { emptySnapshot, LocalCrmData, memoryStore, SCHEMA_VERSION } from '../../src/crm/data/local';
import { planImport, guessColumns, termsPreview } from '../../src/crm/logic/importMembers';
import { makePlan } from './fixtures';

const TODAY = '2026-10-17';

/** A payments list: Ravi's quarter paid in two goes with a running "paid so far", and Sita's month. */
const SHEET = [
  ['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till', 'Plan price', 'Amount paid', 'Payment date'],
  ['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '2000', '01/08/2026'],
  ['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '4500', '01/09/2026'],
  ['Sita Devi', '9829050002', 'Monthly', '05/10/2026', '04/11/2026', '1500', '1500', '05/10/2026'],
];

function inputs(rows: string[][]) {
  const plan = planImport(rows, 0, guessColumns(rows[0]!), [], TODAY);
  const adds = plan.rows.filter((r) => r.status === 'add' && r.draft).map((r) => r.draft!);
  const terms = plan.rows
    .filter((r) => r.term && r.draft && (r.status === 'add' || r.existing !== null || r.sameAsRow !== null))
    .sort((a, b) => a.rowNumber - b.rowNumber)
    .map((r) => ({ phone: r.draft!.phone, term: r.term! }));
  return { plan, adds, terms };
}

/** R-1065: these sheets say what was paid, so nothing is asked. */
const NOTHING_ELSE = { markedPaidP: 0, askMembers: 0, duesP: 0, duesMembers: 0, bookedP: 0, owing: [] };

describe('U-A10: the import preview says the money the receipts will really hold', () => {
  it('a running "paid so far" is not added up twice: Rs 6,000 on 3 receipts, not Rs 8,000', async () => {
    const { plan, adds, terms } = inputs(SHEET);
    // The old figure added every row's paid column.
    expect(termsPreview(plan.rows).paidP).toBe(800000);
    const preview = await previewImportMoney(emptySnapshot(1, 'Gym'), adds, terms, TODAY);
    expect(preview).toEqual({
      ...NOTHING_ELSE,
      receipts: 3,
      paidP: 600000,
      // Ravi paid 4,500 of 6,000: the 1,500 he still owes is said before the import (R-1065).
      duesP: 150000,
      duesMembers: 1,
      owing: [{ name: 'Ravi Kumar', plan: 'Quarterly', amountP: 150000, booked: false }],
      plans: [{ name: 'Quarterly', unit: 'month', count: 3 }, { name: 'Monthly', unit: 'month', count: 1 }],
    });
  });

  it('matches what the import then saves, and saves nothing itself', async () => {
    const { adds, terms } = inputs(SHEET);
    const snapshot = emptySnapshot(1, 'Gym');
    const before = JSON.stringify(snapshot);
    const preview = await previewImportMoney(snapshot, adds, terms, TODAY);
    expect(JSON.stringify(snapshot)).toBe(before);
    const db = new LocalCrmData({ store: memoryStore(JSON.stringify({ version: SCHEMA_VERSION, snapshot })), today: () => TODAY });
    await db.createMembers(adds.map((d) => ({ ...d, importId: 'real' })));
    await db.importTerms(terms, 'real');
    const paid = (await db.load()).payments.reduce((t, p) => t + p.amountP, 0);
    expect(preview?.paidP).toBe(paid);
  });

  it('single payments on separate rows still add up (C7-37)', async () => {
    const rows = [SHEET[0]!, ['Riya', '9876543210', 'Quarterly', '01/08/2026', '31/10/2026', '4500', '2000', '01/08/2026'], ['Riya', '9876543210', 'Quarterly', '01/08/2026', '31/10/2026', '4500', '2500', '01/09/2026']];
    const { adds, terms } = inputs(rows);
    expect(await previewImportMoney(emptySnapshot(1, 'Gym'), adds, terms, TODAY)).toEqual({
      receipts: 2,
      paidP: 450000,
      ...NOTHING_ELSE,
      plans: [{ name: 'Quarterly', unit: 'month', count: 3 }],
    });
  });
});

describe('desk-day-fixes: the plans the import will make, with their lengths', () => {
  const HEAD = ['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till'];
  const plansOf = async (rows: string[][], snapshot = emptySnapshot(1, 'Gym')) => {
    const { adds, terms } = inputs([HEAD, ...rows]);
    return (await previewImportMoney(snapshot, adds, terms, TODAY))?.plans;
  };

  it('the owner reads the preview', async () => {
    // One name in two spellings of capitals is one plan, as the import makes it.
    expect(
      await plansOf([
        ['Ravi Kumar', '9829050001', 'Gold 1500 Monthly', '01/10/2026', ''],
        ['Sita Devi', '9829050002', 'gold 1500 monthly', '02/10/2026', ''],
        ['Asha Verma', '9829050003', '3 days a week monthly', '03/10/2026', ''],
      ]),
    ).toEqual([
      { name: 'Gold 1500 Monthly', unit: 'month', count: 1 },
      { name: '3 days a week monthly', unit: 'month', count: 1 },
    ]);
  });

  it('a member stands in the file more than once', async () => {
    expect(
      await plansOf([
        ['Ravi Kumar', '9829050001', 'Monthly', '01/08/2026', '31/08/2026'],
        ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'],
      ]),
    ).toEqual([
      { name: 'Monthly', unit: 'month', count: 1 },
      { name: 'Quarterly', unit: 'month', count: 3 },
    ]);
    // A near name on the same dates is the same plan for the import, so the list has it once.
    expect(
      await plansOf([
        ['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026'],
        ['Ravi Kumar', '9829050001', 'Quartely', '01/08/2026', '31/10/2026'],
      ]),
    ).toEqual([{ name: 'Quarterly', unit: 'month', count: 3 }]);
  });

  it('the gym has a plan of that name', async () => {
    const snapshot = { ...emptySnapshot(1, 'Gym'), plans: [makePlan({ name: 'Gold 1500 Monthly', durationCount: 2 })] };
    expect(await plansOf([['Ravi Kumar', '9829050001', 'Gold 1500 Monthly', '01/10/2026', '']], snapshot)).toEqual([]);
    // The import itself: the plan of the gym is used, and it still runs 2 months.
    const { adds, terms } = inputs([HEAD, ['Ravi Kumar', '9829050001', 'Gold 1500 Monthly', '01/10/2026', '']]);
    const db = new LocalCrmData({ store: memoryStore(JSON.stringify({ version: SCHEMA_VERSION, snapshot })), today: () => TODAY });
    await db.createMembers(adds.map((d) => ({ ...d, importId: 'real' })));
    await db.importTerms(terms, 'real');
    const after = await db.load();
    expect(after.plans.map((p) => [p.name, p.durationUnit, p.durationCount])).toEqual([['Gold 1500 Monthly', 'month', 2]]);
    expect(after.memberships.map((m) => m.planId)).toEqual([snapshot.plans[0]!.id]);
  });

  it('rows with dates and no plan name', async () => {
    expect(await plansOf([['Ravi Kumar', '9829050001', '', '01/10/2026', '31/10/2026']])).toEqual([{ name: 'Imported plan', unit: 'month', count: 1 }]);
  });

  it('the list cannot be worked out', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { adds, terms } = inputs([HEAD, ['Ravi Kumar', '9829050001', 'Monthly', '01/10/2026', '']]);
    // The same person twice: the copy refuses the save, as the import would.
    expect(await previewImportMoney(emptySnapshot(1, 'Gym'), [...adds, ...adds], terms, TODAY)).toBeNull();
    vi.restoreAllMocks();
  });
});
