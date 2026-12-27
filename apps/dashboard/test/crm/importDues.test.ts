/**
 * R-1065: importing a member file never makes up dues. A price with nothing in a paid or balance
 * column is not "paid nothing": the owner answers for those members, the review page shows the dues
 * before Add, and money an import records is never "collected". Every name and number is invented.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { answerAsk } from '../../src/crm/assistant/answer';
import { branchSummary } from '../../src/crm/branches/logic';
import type { ImportTermItem } from '../../src/crm/data/adapter';
import { CloudCrmData, IMPORT_TERMS_BATCH, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { otherBalanceMembers, previewImportMoney } from '../../src/crm/data/importPreview';
import { emptySnapshot, LocalCrmData, memoryStore, settlePriceOnly } from '../../src/crm/data/local';
import { countedTerms, monthRow } from '../../src/crm/logic/businessGrowth';
import { buildLedger, collectionSummary, RECEIPT_EXPORT_HEADERS, receiptExportRow } from '../../src/crm/logic/collections';
import { monthSummary } from '../../src/crm/logic/expenses';
import { collectedOn } from '../../src/crm/logic/homeTiles';
import { defaultPriceOnlyAnswer, guessColumns, planImport } from '../../src/crm/logic/importMembers';
import { mergeSaveResults, rowsToRetry, saveImport, type ImportSaver } from '../../src/crm/logic/importSave';
import { similarPlanName, type PriceOnlyAnswer } from '../../src/crm/logic/importTerms';
import { pastImports } from '../../src/crm/logic/undoImport';
import { dueNowForMember, unpaidForMembership } from '../../src/crm/logic/membership';
import { weekNumbers } from '../../src/crm/logic/weekSummary';
import type { Payment } from '../../src/crm/types';
import { answerData, fixtureGym } from './assistant/gym';
import { makeMember, makeMembership, makePayment } from './fixtures';

const TODAY = '2026-10-15';
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${TODAY}T12:00:00+05:30`) }));
afterAll(() => void vi.useRealTimers());
const HEAD = ['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till', 'Plan price'];
const RUNNING = ['01/10/2026', '31/10/2026'];

const planOf = (rows: string[][]) => planImport(rows, 0, guessColumns(rows[0]!), [], TODAY);

function itemsOf(rows: string[][], answer?: PriceOnlyAnswer) {
  const plan = planOf(rows);
  const adds = plan.rows.filter((r) => r.status === 'add' && r.draft).map((r) => r.draft!);
  const items: ImportTermItem[] = plan.rows
    .filter((r) => r.term && r.draft)
    .map((r) => ({ phone: r.draft!.phone, term: { ...r.term!, priceOnlyAnswer: answer } }));
  return { adds, items };
}

const newDb = () => new LocalCrmData({ store: memoryStore(), today: () => TODAY, seed: () => emptySnapshot(1, 'Gym') });

async function importInto(db: LocalCrmData, rows: string[][], answer: PriceOnlyAnswer, importId = 'imp') {
  const { adds, items } = itemsOf(rows, answer);
  const here = new Set((await db.load()).members.map((m) => m.phone));
  await db.createMembers(adds.filter((d) => !here.has(d.phone)).map((d) => ({ ...d, importId })));
  await db.importTerms(items, importId);
  return db.load();
}

describe('which rows are "a price, and nothing about paying"', () => {
  const read = (head: string, cell: string) =>
    planOf([[...HEAD, head], ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '1500', cell]]).rows[0]!.term!;

  it('a file with no paid column, and a truly blank paid, balance or yes / no cell', () => {
    const none = planOf([HEAD, ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '1500']]).rows[0]!.term!;
    expect(none.priceOnly).toBe(true);
    for (const head of ['Amount paid', 'Balance', 'Paid']) expect([head, read(head, '  ').priceOnly]).toEqual([head, true]);
  });

  // 26 Dec 2026: a "Nil" balance is now a 0 (paid in full), no longer an unread word: a CSV writes a zero balance that way.
  it('"Pending", "Baki", "-", "No", a 0 and a balance of 0 are facts, never a blank', () => {
    for (const [head, cell] of [
      ['Amount paid', 'Pending'],
      ['Amount paid', 'Baki'],
      ['Amount paid', '-'],
      ['Amount paid', '0'],
      ['Amount paid', '500'],
      ['Balance', 'Nil'],
      ['Balance', '0'],
      ['Balance', '700'],
      ['Paid', 'No'],
      ['Paid', 'Yes'],
      ['Paid', 'maybe'],
    ] as const) {
      expect([head, cell, !!read(head, cell).priceOnly]).toEqual([head, cell, false]);
    }
  });

  it('a row with no price is never asked about', () => {
    const t = planOf([HEAD, ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '']]).rows[0]!.term!;
    expect(!!t.priceOnly).toBe(false);
  });
});

describe('what the answer saves', () => {
  const one = (start: string, end: string) => [HEAD, ['Ravi Kumar', '9829050001', 'Monthly', start, end, '1500']];

  it('Yes: one receipt for the price, marked as an import, and nothing owed', async () => {
    const s = await importInto(newDb(), one('01/10/2026', '31/10/2026'), 'paid');
    expect(s.payments.map((p) => [p.amountP, p.note, p.importId, p.paidOn, p.method])).toEqual([
      [150000, 'Imported: marked paid at import', 'imp', '2026-10-01', 'other'],
    ]);
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(0);
  });

  it('Yes: a plan that starts next month is paid today at the latest', async () => {
    const s = await importInto(newDb(), one('01/11/2026', '30/11/2026'), 'paid');
    expect(s.payments.map((p) => p.paidOn)).toEqual([TODAY]);
  });

  it('No: a running plan owes its price, with no receipt', async () => {
    const s = await importInto(newDb(), one('01/10/2026', '31/10/2026'), 'owe');
    expect(s.payments).toEqual([]);
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(150000);
  });

  it('No: ended 30 days ago still owes; ended 31 days ago is history, with no due and no receipt', async () => {
    const recent = await importInto(newDb(), one('16/08/2026', '15/09/2026'), 'owe');
    expect(unpaidForMembership(recent.memberships[0]!, recent.payments)).toBe(150000);
    const old = await importInto(newDb(), one('15/08/2026', '14/09/2026'), 'owe');
    expect(old.payments).toEqual([]);
    expect(unpaidForMembership(old.memberships[0]!, old.payments)).toBe(0);
    expect(old.memberships[0]!.notes).toMatch(/not chased/i);
    expect(old.memberships[0]!.notes).toContain('₹1,500');
    // A renewal still starts from the file's price.
    expect(old.plans.map((p) => p.priceP)).toEqual([150000]);
  });

  it('a balance in the file is a real due, however old the plan', async () => {
    const rows = [[...HEAD, 'Balance'], ['Ravi Kumar', '9829050001', 'Monthly', '01/01/2026', '31/01/2026', '1500', '700']];
    const s = await importInto(newDb(), rows, 'owe');
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(70000);
  });

  it('a plan with money on another row is decided as a whole: a part payment is never wiped', async () => {
    const pay = ['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '2000'];
    const blank = [...pay.slice(0, 6), ''];
    for (const lines of [[blank, pay], [pay, blank]]) {
      const s = await importInto(newDb(), [[...HEAD, 'Amount paid'], ...lines], 'paid');
      expect(s.payments.map((p) => p.amountP)).toEqual([200000]);
      expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(400000);
    }
  });

  it('never answers for a plan already in the gym, and the same file twice adds nothing', async () => {
    const db = newDb();
    const first = await importInto(db, one('01/10/2026', '31/10/2026'), 'owe');
    const again = await importInto(db, one('01/10/2026', '31/10/2026'), 'paid', 'imp-2');
    expect([again.memberships.length, again.payments.length]).toEqual([1, 0]);
    expect(unpaidForMembership(again.memberships[0]!, again.payments)).toBe(unpaidForMembership(first.memberships[0]!, first.payments));
  });

  it('a payments file after "Yes" adds no second money', async () => {
    const db = newDb();
    await importInto(db, one('01/10/2026', '31/10/2026'), 'paid');
    const later = [['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till', 'Amount paid', 'Payment date'], ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '500', '05/10/2026']];
    const s = await importInto(db, later, 'paid', 'imp-2');
    expect([s.payments.map((p) => p.amountP), s.memberships.map((m) => m.priceP)]).toEqual([[150000], [150000]]);
  });

  it('a payments file after "No" never brings an old plan\'s due back, unless it gives a balance', async () => {
    const head = [...HEAD, 'Amount paid', 'Payment date', 'Balance'];
    const pay = ['Ravi Kumar', '9829050001', 'Monthly', '01/01/2026', '31/01/2026', '1500', '500', '05/01/2026'];
    for (const [balance, owed] of [['', 0], ['1000', 100000]] as const) {
      const db = newDb();
      await importInto(db, one('01/01/2026', '31/01/2026'), 'owe');
      const s = await importInto(db, [head, [...pay, balance]], 'owe', 'imp-2');
      expect(s.payments.map((p) => p.amountP)).toEqual([50000]);
      expect([balance, unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([balance, owed]);
    }
  });

  it('another row of the plan that says "No", 0, "Pending" or a balance stops the "Yes"', async () => {
    const row = ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '1500'];
    for (const [head, cell] of [['Paid', 'No'], ['Amount paid', '0'], ['Amount paid', 'Pending'], ['Balance', '1500']] as const) {
      const s = await importInto(newDb(), [[...HEAD, head], [...row, ''], [...row, cell]], 'paid');
      expect([head, cell, unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([head, cell, 150000]);
    }
  });

  it('a payment row of the same plan without dates also stops the "Yes"', async () => {
    const dated = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026', '6000', ''];
    const other = ['Sita Devi', '9829050002', 'Quarterly', '01/09/2026', '30/11/2026', '6000', ''];
    for (const name of ['Quarterly', '']) {
      const undated = ['Ravi Kumar', '9829050001', name, '', '', '', '2000'];
      for (const lines of [[dated, undated, other], [undated, dated, other]]) {
        const s = await importInto(newDb(), [[...HEAD, 'Amount paid'], ...lines], 'paid');
        const owed = (who: string) => {
          const id = s.members.find((m) => m.fullName === who)!.id;
          return dueNowForMember(s.memberships.filter((m) => m.memberId === id), s.payments, TODAY);
        };
        expect([name, owed('Ravi Kumar'), owed('Sita Devi')]).toEqual([name, 600000, 0]);
      }
    }
  });

  it('a payment row of ANOTHER plan without dates leaves the question open', async () => {
    const dated = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026', '6000', ''];
    const undated = ['Ravi Kumar', '9829050001', 'Locker', '', '', '', '200'];
    const { items } = itemsOf([[...HEAD, 'Amount paid'], dated, undated]);
    expect(items.map((i) => i.term.priceOnly)).toEqual([true]);
  });

  it('a payment without a price never wipes the rest of a price already known', async () => {
    const head = [...HEAD, 'Amount paid', 'Payment date'];
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const oneFile = await importInto(newDb(), [head, [...plan, '6000', '', ''], [...plan, '', '2000', '05/09/2026']], 'owe');
    expect(unpaidForMembership(oneFile.memberships[0]!, oneFile.payments)).toBe(400000);
    const db = newDb();
    await importInto(db, [head, [...plan, '6000', '', '']], 'owe');
    const s = await importInto(db, [head, [...plan, '', '2000', '05/09/2026']], 'owe', 'imp-2');
    expect([s.payments.map((p) => p.amountP), unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([[200000], 400000]);
  });

  it('a payment row without a price BEFORE the row with the price keeps the rest of the due', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const pay = [...plan, '', '2000', ''];
    for (const paidCell of ['', '0']) {
      for (const lines of [[pay, [...plan, '6000', paidCell, '']], [[...plan, '6000', paidCell, ''], pay]]) {
        const s = await importInto(newDb(), [[...HEAD, 'Amount paid', 'Balance'], ...lines], 'paid');
        expect([s.payments.map((p) => p.amountP), unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([[200000], 400000]);
      }
    }
    // A balance in the file speaks first: 5,000 paid and nothing left is a discount, not a due.
    const settled = [...plan, '6000', '5000', '0'];
    const s = await importInto(newDb(), [[...HEAD, 'Amount paid', 'Balance'], settled, [...plan, '6000', '', '']], 'paid');
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(0);
  });

  it('a balance anywhere in the file speaks before a price, also when the file is saved in parts', async () => {
    const head = [...HEAD, 'Amount paid', 'Balance'];
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const owed = (s: Awaited<ReturnType<typeof importInto>>) => unpaidForMembership(s.memberships[0]!, s.payments);
    const late = await importInto(newDb(), [head, [...plan, '', '5000', ''], [...plan, '6000', '', ''], [...plan, '', '5000', '0']], 'paid');
    expect([late.payments.map((p) => p.amountP), owed(late)]).toEqual([[500000], 0]);

    const db = newDb();
    const { adds, items } = itemsOf([head, [...plan, '6000', '5000', '0'], [...plan, '6000', '', '']], 'owe');
    await db.createMembers(adds.map((d) => ({ ...d, importId: 'imp' })));
    const settled = settlePriceOnly(items);
    for (const one of settled) await db.importTerms([one], 'imp');
    expect(owed(await db.load())).toBe(0);
  });

  it('every small payment list of one plan owes what is really left, oldest or newest payment first', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const head = [...HEAD, 'Amount paid', 'Balance'];
    const wrong: string[] = [];
    let lists = 0;
    for (const pays of [[2000, 1000], [1000, 2000], [2000, 4000], [1500, 1000, 2000], [1000, 2000, 3000]]) {
      const all = (1 << pays.length) - 1;
      for (const running of [false, true]) {
        const cells = pays.map((amount, i) => {
          const soFar = pays.slice(0, i + 1).reduce((t, a) => t + a, 0);
          return { paid: String(running ? soFar : amount), left: String(6000 - soFar) };
        });
        // `shown`: which rows give the balance. `price`: nowhere, in a row of its own, or on every row.
        for (let shown = running ? all : 1; shown <= all; shown += 1) {
          for (const price of ['none', 'first', 'last', 'every']) {
            for (const newestFirst of [false, true]) {
              // No price, newest first and a balance missing: the file does not say what is left.
              if (price === 'none' && newestFirst && shown !== all) continue;
              const rows = cells.map((c, i) => [...plan, price === 'every' ? '6000' : '', c.paid, shown & (1 << i) ? c.left : '']);
              if (newestFirst) rows.reverse();
              const alone = [...plan, '6000', '', ''];
              const lines = price === 'first' ? [alone, ...rows] : price === 'last' ? [...rows, alone] : rows;
              const s = await importInto(newDb(), [head, ...lines], 'paid');
              const got = [s.payments.reduce((t, p) => t + p.amountP, 0) / 100, unpaidForMembership(s.memberships[0]!, s.payments) / 100];
              const paid = pays.reduce((t, a) => t + a, 0);
              lists += 1;
              if (got[0] !== paid || got[1] !== 6000 - paid) {
                wrong.push(`${lines.map((l) => l.slice(5).map((c) => c || '-').join(' ')).join(' | ')} => paid ${got[0]}, owes ${got[1]}`);
              }
            }
          }
        }
      }
    }
    expect(lists).toBeGreaterThan(100);
    expect(wrong).toEqual([]);
  });

  it('the newest balance counts, not an older or a bigger one', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const lists: [string[][], number, number][] = [
      [[['', '2000', ''], ['', '', '4000'], ['', '3000', ''], ['', '', '1000']], 5000, 1000],
      [[['', '1000', '3000'], ['', '', '4000']], 1000, 3000],
      [[['', '5000', ''], ['6000', '', ''], ['', '1000', '0']], 6000, 0],
      [[['', '1000', ''], ['', '2000', ''], ['', '', '3000']], 3000, 3000],
      // The price was lowered for them: what the balance says is all that is left.
      [[['6000', '2000', '3000'], ['', '500', '']], 2500, 2500],
      // A price and a balance with the paid cell blank is no payment when the payment has its own row.
      [[['', '2000', ''], ['6000', '', '4000']], 2000, 4000],
      [[['6000', '', '4000'], ['', '1000', '']], 3000, 3000],
      // A copied row, "paid so far" with a blank balance, a joining fee, a payment after the balance.
      [[['6000', '2000', '4000'], ['6000', '2000', '4000'], ['', '1000', '']], 3000, 3000],
      [[['6000', '2000', '4000'], ['6000', '4500', '']], 4500, 1500],
      [[['6000', '2000', '4500'], ['6000', '1000', '3500']], 3000, 3500],
      [[['6000', '', ''], ['', '2000', ''], ['', '', '4000'], ['', '1000', '']], 3000, 3000],
    ];
    for (const [lines, paid, owes] of lists) {
      const s = await importInto(newDb(), [[...HEAD, 'Amount paid', 'Balance'], ...lines.map((l) => [...plan, ...l])], 'paid');
      expect([lines, s.payments.reduce((t, p) => t + p.amountP, 0) / 100, unpaidForMembership(s.memberships[0]!, s.payments) / 100]).toEqual([lines, paid, owes]);
    }
  });

  it('dated payments in any order, with or without a copied row, owe what is really left', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const head = [...HEAD, 'Amount paid', 'Payment date', 'Balance'];
    const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]];
    const wrong: string[] = [];
    let lists = 0;
    for (const pays of [[2000, 1000, 500], [1000, 1000, 1000], [500, 2000, 3500]]) {
      for (const price of [6000, 5500, 6500]) {
        const paid = pays.reduce((t, a) => t + a, 0);
        // 500, 2,000 (4,000 left), 3,500 under a price of 6,000 is exactly a "paid so far" column: nobody can tell.
        if (paid > price || (paid === 6000 && price === 6500)) continue;
        for (let shown = 1; shown < 8; shown += 1) {
          for (const order of orders) {
            for (const copied of [false, true]) {
              let soFar = 0;
              const rows = pays.map((a, i) => {
                soFar += a;
                return [...plan, '6000', String(a), `0${i + 1}/09/2026`, shown & (1 << i) ? String(price - soFar) : ''];
              });
              const lines = order.map((i) => rows[i]!);
              if (copied) lines.push(rows[0]!);
              const s = await importInto(newDb(), [head, ...lines], 'paid');
              const got = [s.payments.reduce((t, p) => t + p.amountP, 0) / 100, unpaidForMembership(s.memberships[0]!, s.payments) / 100];
              lists += 1;
              if (got[0] !== paid || got[1] !== price - paid) wrong.push(`${lines.map((l) => l.slice(6).map((c) => c || '-').join(' ')).join(' | ')} => paid ${got[0]}, owes ${got[1]}`);
            }
          }
        }
      }
    }
    expect(lists).toBeGreaterThan(500);
    expect(wrong).toEqual([]);
  });

  it.each([
    ['two halves, both rows showing the balance now', [['6000', '3000', '01/09/2026', '0'], ['6000', '3000', '05/10/2026', '0']], [3000, 3000], 0],
    ['two halves, the second with a blank balance', [['6000', '3000', '01/09/2026', '0'], ['6000', '3000', '05/10/2026', '']], [3000, 3000], 0],
    ['a later payment with a blank balance: the lower due', [['6000', '2000', '01/09/2026', '3000'], ['6000', '1000', '05/10/2026', '']], [2000, 1000], 2000],
    ['two halves and one of them copied', [['6000', '3000', '01/09/2026', '0'], ['6000', '3000', '05/10/2026', '0'], ['6000', '3000', '05/10/2026', '0']], [3000, 3000], 0],
    ['equal payments on one day, one with a blank balance', [['6000', '1000', '01/09/2026', '5000'], ['6000', '1000', '01/09/2026', ''], ['6000', '2000', '01/09/2026', '2000']], [1000, 1000, 2000], 2000],
    ['receipts never pass the price, one day', [['6000', '6000', '01/09/2026', ''], ['6000', '3000', '01/09/2026', '0']], [6000], 0],
    ['paid in full with a joining fee on top of the price', [['6000', '3500', '01/09/2026', '3000'], ['6000', '3000', '05/10/2026', '']], [3500, 3000], 0],
    ['a joining fee, paid in three parts', [['6000', '3500', '01/09/2026', '3000'], ['6000', '2500', '05/09/2026', '500'], ['6000', '500', '05/10/2026', '']], [3500, 2500, 500], 0],
    ['two equal payments on one day', [['6000', '3000', '01/09/2026', '3000'], ['6000', '3000', '01/09/2026', '0']], [3000, 3000], 0],
    ['both rows showing the balance now, still owing', [['6000', '2000', '01/09/2026', '3000'], ['6000', '1000', '05/10/2026', '3000']], [2000, 1000], 3000],
    ['a copied row is still one payment', [['6000', '3000', '01/09/2026', '3000'], ['6000', '3000', '01/09/2026', '3000']], [3000], 3000],
  ])('%s', async (_what, cells, receipts, owes) => {
    const lines = [[...HEAD, 'Amount paid', 'Payment date', 'Balance'], ...cells.map((c) => ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026', ...c])];
    const db = newDb();
    for (const importId of ['one', 'two']) {
      const s = await importInto(db, lines, 'paid', importId);
      expect(s.payments.map((p) => p.amountP / 100)).toEqual(receipts);
      expect(unpaidForMembership(s.memberships[0]!, s.payments) / 100).toBe(owes);
    }
  });

  it.each(['P.T. Monthly', 'PTMonthly', 'pt monthly'])('"PT Monthly" and "%s" are one plan', async (other) => {
    const who = ['Ravi Kumar', '9829050001'];
    const s = await importInto(newDb(), [
      [...HEAD, 'Amount paid', 'Balance'],
      [...who, 'PT Monthly', ...RUNNING, '6000', '2000', '4000'],
      [...who, other, ...RUNNING, '6000', '1000', '3000'],
    ], 'paid');
    expect(s.memberships.map((m) => unpaidForMembership(m, s.payments))).toEqual([300000]);
  });

  it('one letter wrong in "Personal Training" is still that plan', () => {
    expect(similarPlanName('Personal Training', 'Personal Trainng')).toBe(true);
    expect(similarPlanName('Personal Training', 'Personal Trainings')).toBe(true);
    for (const other of ['Persnal Training', 'Personnel Training', 'Pesonal Training', 'Presonal Training']) expect([other, similarPlanName('Personal Training', other)]).toEqual([other, true]);
    for (const other of ['Trainers Monthly', 'Trianer Monthly', 'Traner Monthly']) expect([other, similarPlanName('Trainer Monthly', other)]).toEqual([other, true]);
    for (const [a, b] of [['Sep Offer 1 Month', 'Sept Offer 1 Month'], ['Concep Gym', 'Concept Gym'], ['VIP Trainng', 'V.I.P. Training']] as const) expect([a, similarPlanName(a, b)]).toEqual([a, true]);
    for (const plan of ['3 Month', '1 Year', 'Annual']) expect([plan, similarPlanName(plan, `${plan}PT`)]).toEqual([plan, false]);
    for (const pt of ['PT Monthly', 'P.T. Monthly', 'P T Monthly', 'P/T Monthly', 'P-T Monthly', 'MonthlyPT']) expect([pt, similarPlanName('Monthly', pt)]).toEqual([pt, false]);
  });

  it('when the details and the plans both failed, "Try again" never makes up a receipt', async () => {
    const db = newDb();
    const lines = [[...HEAD, 'Email', 'Amount paid', 'Balance'], ...[['6000', 'ravi@example.com', '', ''], ['', '', '2000', '3000']].map((c) => ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026', ...c])];
    const [old] = await db.createMembers([{ ...planOf(lines).rows[0]!.draft!, email: null }]);
    const { rows } = planImport(lines, 0, guessColumns(lines[0]!), [old!], TODAY);
    let online = false;
    const gone = () => Promise.reject(new Error('offline'));
    const saver: ImportSaver = {
      createMembers: (d) => db.createMembers(d),
      updateMember: (id, patch) => (online ? db.updateMember(id, patch) : gone()),
      importTerms: (items, id) => (online ? db.importTerms(items, id) : gone()),
      setMemberArchived: (id, archived) => db.setMemberArchived(id, archived),
    };
    const save = (r: typeof rows) => saveImport({ rows: r, dupMode: 'fill', role: 'owner', importId: 'imp', priceOnlyAnswer: 'paid', saverFor: async () => saver });
    const first = await save(rows);
    online = true;
    const all = mergeSaveResults(first, await save(rowsToRetry(first)));
    expect(all.branches[0]!.updated).toBe(1);
    expect(all.branches[0]!.termsError).toBe('offline');
    expect((await db.load()).payments).toEqual([]);
  });

  it('a gym plan and a personal training plan on the same dates stay two plans', async () => {
    const who = ['Ravi Kumar', '9829050001'];
    const s = await importInto(newDb(), [
      [...HEAD, 'Amount paid', 'Balance'],
      [...who, 'Monthly', ...RUNNING, '1500', '1000', '500'],
      [...who, 'PT Monthly', ...RUNNING, '5000', '3000', '2000'],
    ], 'paid');
    expect(s.memberships.map((m) => unpaidForMembership(m, s.payments))).toEqual([50000, 200000]);
  });

  it('"Try again" after only the blank details failed adds no payment and no due', async () => {
    const db = newDb();
    const lines = [[...HEAD, 'Email', 'Amount paid', 'Balance'], ...[['6000', 'ravi@example.com', '', ''], ['', '', '2000', '3000']].map((c) => ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026', ...c])];
    const [old] = await db.createMembers([{ ...planOf(lines).rows[0]!.draft!, email: null }]);
    const { rows } = planImport(lines, 0, guessColumns(lines[0]!), [old!], TODAY);
    let online = false;
    const saver: ImportSaver = {
      createMembers: (d) => db.createMembers(d),
      updateMember: (id, patch) => (online ? db.updateMember(id, patch) : Promise.reject(new Error('offline'))),
      importTerms: (items, id) => db.importTerms(items, id),
      setMemberArchived: (id, archived) => db.setMemberArchived(id, archived),
    };
    const save = (r: typeof rows) => saveImport({ rows: r, dupMode: 'fill', role: 'owner', importId: 'imp', saverFor: async () => saver });
    const first = await save(rows);
    const money = async () => {
      const s = await db.load();
      return [s.payments.map((p) => p.amountP), unpaidForMembership(s.memberships[0]!, s.payments)];
    };
    expect(await money()).toEqual([[200000], 300000]);
    online = true;
    const again = await save(rowsToRetry(first));
    expect(again.branches[0]!.updated).toBe(1);
    expect(await money()).toEqual([[200000], 300000]);
  });

  it('payment dates decide which payments came after the balance, not the place in the file', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const early = [...plan, '6000', '2000', '01/09/2026', '3000'];
    const late = [...plan, '', '1000', '05/10/2026', ''];
    for (const lines of [[early, late], [late, early]]) {
      const s = await importInto(newDb(), [[...HEAD, 'Amount paid', 'Payment date', 'Balance'], ...lines], 'paid');
      expect([s.payments.length, unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([2, 200000]);
    }
  });

  it('a row with only a balance is what is left after the payments, in either order', async () => {
    const plan = ['Ravi Kumar', '9829050001', 'Quarterly', '01/09/2026', '30/11/2026'];
    const pay = [...plan, '', '2000', ''];
    const left = [...plan, '', '', '3000'];
    for (const lines of [[pay, left], [left, pay]]) {
      const s = await importInto(newDb(), [[...HEAD, 'Amount paid', 'Balance'], ...lines], 'paid');
      expect([s.payments.map((p) => p.amountP), unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([[200000], 300000]);
    }
  });

  it('with no answer a price-only row keeps its due: it is never treated as paid', async () => {
    const db = newDb();
    const { adds, items } = itemsOf(one('01/10/2026', '31/10/2026'));
    await db.createMembers(adds);
    await db.importTerms(items, 'imp');
    const s = await db.load();
    expect([s.payments.length, unpaidForMembership(s.memberships[0]!, s.payments)]).toEqual([0, 150000]);
  });
});

describe('an old plan that is not chased, a later file, and Undo', () => {
  const OLD = ['Ravi Kumar', '9829050001', 'Quarterly', '01/01/2026', '31/03/2026'];
  const first = [HEAD, [...OLD, '6000']];
  const noPrice = (cells: string[]) => [['Name', 'Mobile', 'Plan', 'Plan start', 'Valid till', 'Amount paid', 'Payment date', 'Balance'], [...OLD, ...cells]];
  const priced = (cells: string[]) => [[...HEAD, 'Amount paid', 'Payment date', 'Balance'], [...OLD, '6000', ...cells]];
  const owedOn = (s: Awaited<ReturnType<typeof importInto>>) => unpaidForMembership(s.memberships[0]!, s.payments);

  it('a balance is a real due, with or without a price in that file', async () => {
    for (const later of [noPrice(['2000', '05/01/2026', '4000']), priced(['2000', '05/01/2026', '4000'])]) {
      const db = newDb();
      await importInto(db, first, 'owe');
      const s = await importInto(db, later, 'owe', 'imp-2');
      expect([s.payments.map((p) => p.amountP), owedOn(s)]).toEqual([[200000], 400000]);
      expect(s.memberships[0]!.notes).toBe('Imported from Excel');
    }
  });

  it('two single payments, the second with a balance: both are kept and only the balance is owed', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    await importInto(db, noPrice(['2000', '05/01/2026', '']), 'owe', 'imp-2');
    const s = await importInto(db, noPrice(['2500', '05/02/2026', '1500']), 'owe', 'imp-3');
    expect([s.payments.map((p) => p.amountP), owedOn(s)]).toEqual([[200000, 250000], 150000]);
  });

  it('Undo of that later file puts the plan back exactly: nothing owed, still not chased', async () => {
    for (const later of [
      noPrice(['2000', '05/01/2026', '']),
      noPrice(['2000', '05/01/2026', '4000']),
      priced(['2000', '05/01/2026', '4000']),
      priced(['2000', '05/01/2026', '']),
    ]) {
      const db = newDb();
      const before = (await importInto(db, first, 'owe')).memberships[0]!;
      await importInto(db, later, 'owe', 'imp-2');
      await db.undoImport('imp-2');
      const s = await db.load();
      expect([s.payments.length, owedOn(s)]).toEqual([0, 0]);
      expect(s.memberships).toEqual([before]);
      // And the first import can still be taken back whole.
      await db.undoImport('imp');
      const empty = await db.load();
      expect([empty.members.length, empty.memberships.length, empty.payments.length, empty.plans.length]).toEqual([0, 0, 0, 0]);
    }
  });

  it('R-1367: a later file that only made the old plan owed again, with no receipt, is in Past imports and its undo works', async () => {
    const db = newDb();
    const before = (await importInto(db, first, 'owe')).memberships[0]!;
    const s = await importInto(db, noPrice(['2000', '05/01/2026', '6000']), 'owe', 'imp-2');
    expect([s.payments.length, owedOn(s)]).toEqual([0, 600000]);
    expect(pastImports(s).map((x) => x.importId)).toContain('imp-2');
    expect((await db.undoImport('imp-2')).more).toBe(false);
    const after = await db.load();
    expect([owedOn(after), after.memberships]).toEqual([0, [before]]);
    expect(pastImports(after).map((x) => x.importId)).not.toContain('imp-2');
  });

  it('a balance never turns into a payment nobody wrote: the receipt is what the row says was paid', async () => {
    for (const [paid, balance] of [[2000, 0], [3500, 1500]] as const) {
      const db = newDb();
      await importInto(db, first, 'owe');
      const s = await importInto(db, noPrice([String(paid), '05/01/2026', String(balance)]), 'owe', 'imp-2');
      expect([s.payments.map((p) => p.amountP), owedOn(s)]).toEqual([[paid * 100], balance * 100]);
    }
  });

  it('two later files with a balance: undoing either leaves what the other says, in any order', async () => {
    const two = noPrice(['2000', '05/01/2026', '4000']);
    for (const [three, left3] of [[noPrice(['2500', '05/02/2026', '1500']), 150000], [[[...HEAD, 'Amount paid', 'Payment date', 'Balance'], [...OLD, '7000', '1000', '05/02/2026', '4000']], 400000]] as const) {
      for (const part of [1, 1000]) {
        for (const order of [['imp-2', 'imp-3'], ['imp-3', 'imp-2']]) {
          const db = newDb();
          const before = (await importInto(db, first, 'owe')).memberships[0]!;
          await importInto(db, two, 'owe', 'imp-2');
          await importInto(db, three.map((r) => [...r]), 'owe', 'imp-3');
          const undo = async (id: string) => {
            while ((await db.undoImport(id, part)).more);
          };
          await undo(order[0]!);
          expect([order[0], part, owedOn(await db.load())]).toEqual([order[0], part, order[0] === 'imp-2' ? left3 : 400000]);
          await undo(order[1]!);
          expect((await db.load()).memberships).toEqual([before]);
        }
      }
    }
  });

  it('a payment file without a balance never raises what an old plan owes, whatever file is undone', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    await importInto(db, noPrice(['2000', '05/01/2026', '4000']), 'owe', 'imp-2');
    const three = await importInto(db, [[...HEAD, 'Amount paid', 'Payment date'], [...OLD, '7000', '1000', '05/02/2026']], 'owe', 'imp-3');
    expect(owedOn(three)).toBe(300000);
    expect(owedOn(await importInto(db, noPrice(['1000', '05/03/2026', '2500']), 'owe', 'imp-4'))).toBe(250000);
    await db.undoImport('imp-4');
    expect(owedOn(await db.load())).toBe(300000);
    await db.undoImport('imp-2');
    expect(owedOn(await db.load())).toBe(0);
  });

  it('a file that repeats what an old plan already has leaves nothing behind to undo', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    await importInto(db, noPrice(['2000', '05/01/2026', '4000']), 'owe', 'imp-2');
    const s = await importInto(db, noPrice(['2000', '06/01/2026', '4000']), 'owe', 'imp-3');
    expect([s.payments.length, owedOn(s)]).toEqual([1, 400000]);
    await db.undoImport('imp-2');
    expect(owedOn(await db.load())).toBe(0);
  });

  it('a big Undo counts the plans it changes, so one part never holds more records than asked', async () => {
    const db = newDb();
    const who = Array.from({ length: 12 }, (_, i) => [`Member ${String.fromCharCode(65 + i)}`, `98290500${10 + i}`, ...OLD.slice(2)]);
    await importInto(db, [HEAD, ...who.map((w) => [...w, '6000'])], 'owe');
    const before = (await db.load()).memberships;
    await importInto(db, [noPrice([])[0]!, ...who.map((w, i) => [...w, '2000', '05/01/2026', i % 2 ? '4000' : ''])], 'owe', 'imp-2');
    let more = true;
    let parts = 0;
    while (more && parts < 50) {
      const was = await db.load();
      more = (await db.undoImport('imp-2', 10)).more;
      const now = await db.load();
      const changed = now.memberships.filter((m) => JSON.stringify(m) !== JSON.stringify(was.memberships.find((x) => x.id === m.id)));
      expect(changed.length + was.payments.length - now.payments.length).toBeLessThanOrEqual(10);
      parts += 1;
    }
    expect(parts).toBeGreaterThan(1);
    const end = await db.load();
    expect([end.payments.length, end.memberships]).toEqual([0, before]);
  });

  it('Undo after the desk cancelled one of its receipts adds no due', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    await importInto(db, noPrice(['2000', '05/01/2026', '']), 'owe', 'imp-2');
    const s2 = await importInto(db, noPrice(['2500', '05/02/2026', '']), 'owe', 'imp-3');
    await db.voidPayment(s2.payments[0]!.id, 'Wrong entry');
    const was = owedOn(await db.load());
    await db.undoImport('imp-3');
    expect(owedOn(await db.load())).toBe(was);
  });

  it('Undo of one later file keeps the money of the other', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    await importInto(db, noPrice(['2000', '05/01/2026', '']), 'owe', 'imp-2');
    await importInto(db, noPrice(['2500', '05/02/2026', '1500']), 'owe', 'imp-3');
    await db.undoImport('imp-3');
    const s = await db.load();
    expect([s.payments.map((p) => p.amountP), owedOn(s)]).toEqual([[200000], 0]);
    expect(s.memberships[0]!.notes).toMatch(/not chased/i);
  });

  it('Undo after the desk gave extra days: the days stay, the due goes', async () => {
    const db = newDb();
    await importInto(db, first, 'owe');
    const later = await importInto(db, noPrice(['2000', '05/01/2026', '4000']), 'owe', 'imp-2');
    const longer = await db.extendMembership(later.memberships[0]!.id, 200, 'Was ill');
    await db.undoImport('imp-2');
    const s = await db.load();
    expect([s.memberships[0]!.endsOn, owedOn(s)]).toEqual([longer.endsOn, 0]);
    expect(s.memberships[0]!.notes).toMatch(/not chased/i);
  });

  it('Undo after "Yes" takes the marked receipt and the plan away together', async () => {
    const db = newDb();
    await importInto(db, first, 'paid');
    await db.undoImport('imp');
    const s = await db.load();
    expect([s.payments.length, s.memberships.length, s.members.length]).toEqual([0, 0, 0]);
  });
});

describe('the answer goes with every branch and with "Try again"', () => {
  const rows = () => planOf([HEAD, ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '1500'], ['Sita Devi', '9829050002', 'Monthly', ...RUNNING, '1500']]).rows;
  const input = { dupMode: 'skip' as const, role: 'owner' as const, importId: 'imp', priceOnlyAnswer: 'paid' as const };

  it('two branches: each gets its own receipts', async () => {
    const dbs: Record<string, LocalCrmData> = { a: newDb(), b: newDb() };
    const split = rows().map((r, i) => ({ ...r, gymId: i === 0 ? 'a' : 'b' }));
    await saveImport({ ...input, rows: split, currentGymId: 'a', saverFor: async (id) => dbs[id]! });
    for (const id of ['a', 'b']) {
      const s = await dbs[id]!.load();
      expect([id, s.payments.map((p) => [p.amountP, p.note])]).toEqual([id, [[150000, 'Imported: marked paid at import']]]);
    }
  });

  it('a save that stops half way ends the same after "Try again"', async () => {
    const db = newDb();
    let calls = 0;
    const flaky: ImportSaver = {
      createMembers: async (d) => {
        calls += 1;
        if (calls === 2) throw new Error('No internet');
        return db.createMembers(d);
      },
      updateMember: (id, p) => db.updateMember(id, p),
      importTerms: (i, id) => db.importTerms(i, id),
      setMemberArchived: (id, archived) => db.setMemberArchived(id, archived),
    };
    const saved = await saveImport({ ...input, rows: rows(), batchSize: 1, saverFor: async () => flaky });
    expect(rowsToRetry(saved).length).toBe(1);
    const again = await saveImport({ ...input, rows: rowsToRetry(saved), saverFor: async () => flaky });
    const s = await db.load();
    expect(s.payments.map((p) => p.amountP)).toEqual([150000, 150000]);
    expect(mergeSaveResults(saved, again).branches[0]!.terms!.payments).toBe(2);
  });

  it('starts on Yes only when the file has no paid, balance or yes / no column', () => {
    const start = (...more: string[]) => defaultPriceOnlyAnswer(guessColumns([...HEAD, ...more]));
    expect(start()).toBe('paid');
    for (const h of ['Amount paid', 'Balance', 'Paid']) expect([h, start(h)]).toEqual([h, 'owe']);
  });
});

/** crm_pull / crm_push with the server's rules (as in auditC7.test.ts). */
class FakeServer implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; v: number }>();
  async pull(_key: string, since: number): Promise<PullResult> {
    const records = [...this.rows.values()].filter((x) => x.v > since).sort((a, b) => a.v - b.v).map((x) => x.r);
    return { version: this.version, gym: { gymId: 'g1', name: 'Gym', joinCode: 'ABC123', createdAt: 1 }, records: JSON.parse(JSON.stringify(records)) };
  }
  async push(_key: string, base: number, records: CrmRecord[]): Promise<number> {
    if (base !== this.version) throw new Error('STALE');
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)), v: this.version });
    return this.version;
  }
}

describe('a file saved in parts', () => {
  it("a plan's price row and paid row in two parts save the same as in one go", async () => {
    const rows = [[...HEAD, 'Amount paid']];
    rows.push(['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '']);
    for (let i = 0; i < IMPORT_TERMS_BATCH; i += 1) {
      rows.push([`Member ${String.fromCharCode(65 + (i % 26))}`, `98291${String(i).padStart(5, '0')}`, 'Monthly', ...RUNNING, '1500', '1500']);
    }
    rows.push(['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '2000']);
    const { adds, items } = itemsOf(rows, 'paid');
    expect(items.length).toBe(IMPORT_TERMS_BATCH + 2);
    const cloud = new CloudCrmData('k', new FakeServer());
    await cloud.createMembers(adds.map((d) => ({ ...d, importId: 'imp' })));
    await cloud.importTerms(items, 'imp');
    const s = await cloud.load();
    const ravi = s.members.find((m) => m.phone.endsWith('9829050001'))!;
    expect(s.payments.filter((p) => p.memberId === ravi.id).map((p) => p.amountP)).toEqual([200000]);
  });

  it('the whole-plan check only ever clears, so running it twice changes nothing', () => {
    const pay = ['Ravi Kumar', '9829050001', 'Quarterly', '01/08/2026', '31/10/2026', '6000', '2000'];
    const other = ['Sita Devi', '9829050002', 'Monthly', ...RUNNING, '1500', ''];
    const { items } = itemsOf([[...HEAD, 'Amount paid'], [...pay.slice(0, 6), ''], pay, other], 'paid');
    const once = settlePriceOnly(items);
    expect(once.map((x) => !!x.term.priceOnly)).toEqual([false, false, true]);
    expect(settlePriceOnly(once)).toEqual(once);
  });
});

describe('the review page says the dues before Add', () => {
  const SHEET = [
    [...HEAD, 'Amount paid'],
    ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '1500', ''],
    ['Sita Devi', '9829050002', 'Monthly', ...RUNNING, '1500', '1000'],
    ['Mohan Lal', '9829050003', 'Monthly', '01/11/2026', '30/11/2026', '1500', ''],
    ['Geeta Rani', '9829050004', 'Monthly', '01/01/2026', '31/01/2026', '1500', ''],
  ];

  it.each(['paid', 'owe'] as const)('answer "%s": every number is what the import then saves', async (answer) => {
    const { adds, items } = itemsOf(SHEET, answer);
    const shown = (await previewImportMoney(emptySnapshot(1, 'Gym'), adds, items, TODAY))!;
    const s = await importInto(newDb(), SHEET, answer);
    const dueNow = s.members.reduce(
      (t, m) => t + dueNowForMember(s.memberships.filter((x) => x.memberId === m.id), s.payments.filter((p) => p.memberId === m.id), TODAY),
      0,
    );
    expect(shown.duesP).toBe(dueNow);
    expect(shown.paidP + shown.markedPaidP).toBe(s.payments.reduce((t, p) => t + p.amountP, 0));
    expect(shown).toMatchObject(
      answer === 'paid'
        ? { askMembers: 3, paidP: 100000, markedPaidP: 450000, duesP: 50000, bookedP: 0 }
        : { askMembers: 3, paidP: 100000, markedPaidP: 0, duesP: 200000, bookedP: 150000 },
    );
    expect(shown.owing.map((o) => [o.name, o.plan, o.amountP, o.booked])).toEqual(
      answer === 'paid'
        ? [['Sita Devi', 'Monthly', 50000, false]]
        : [
            ['Ravi Kumar', 'Monthly', 150000, false],
            ['Sita Devi', 'Monthly', 50000, false],
            ['Mohan Lal', 'Monthly', 150000, true],
          ],
    );
  });

  it('does not ask when every plan has a paid amount', async () => {
    const rows = [[...HEAD, 'Amount paid'], ['Sita Devi', '9829050002', 'Monthly', ...RUNNING, '1500', '1500']];
    const { adds, items } = itemsOf(rows, 'owe');
    expect((await previewImportMoney(emptySnapshot(1, 'Gym'), adds, items, TODAY))!.askMembers).toBe(0);
  });
});

describe('a balance written as a dash or "Nil"', () => {
  it.each([
    ['Balance', '-', 0],
    ['Balance', ' – ', 0],
    ['Balance', '—', 0],
    ['Balance', 'NIL', 0],
    ['Balance', '₹ -', 0],
    ['Balance', 'Pending', 600000],
    ['Balance', 'Baki', 600000],
    ['Amount paid', '-', 600000],
  ] as const)('%s "%s" leaves %d owed', async (head, cell, owed) => {
    const rows = [[...HEAD, head], ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '6000', cell]];
    const s = await importInto(newDb(), rows, 'owe');
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(owed);
    expect(planOf(rows).rows[0]!.warnings.some((w) => w.includes('not an amount we can read'))).toBe(owed > 0);
  });
});

describe('a file with another balance for a plan that is already here', () => {
  const MONEY = [...HEAD, 'Amount paid', 'Balance'];
  const ravi = (...money: string[]) => [MONEY, ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '6000', ...money]];
  const PRICE_ONLY = [HEAD, ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '6000']];
  const otherOf = async (db: LocalCrmData, rows: string[][]) => {
    const { items } = itemsOf(rows, 'owe');
    return (await previewImportMoney(await db.load(), [], items, TODAY))!.otherBalance;
  };

  it('a later file says he paid the rest: said before Add, and no money changes', async () => {
    const db = newDb();
    await importInto(db, ravi('2000', '4000'), 'owe');
    const list = await otherOf(db, ravi('6000', '0'));
    expect(list).toMatchObject([{ name: 'Ravi Kumar', plan: 'Monthly', fileP: 0, nowP: 400000, byHand: false }]);
    expect(otherBalanceMembers(list!)).toEqual({ undo: 1, hand: 0 });
    const s = await importInto(db, ravi('6000', '0'), 'owe', 'imp-2');
    expect(unpaidForMembership(s.memberships[0]!, s.payments)).toBe(400000);
  });

  it('marked paid by the owner, then a file with a balance of 1,000', async () => {
    const db = newDb();
    await importInto(db, PRICE_ONLY, 'paid');
    expect(await otherOf(db, ravi('5000', '1000'))).toMatchObject([{ fileP: 100000, nowP: 0, byHand: false }]);
  });

  it('a price and a paid amount give a balance too', async () => {
    const db = newDb();
    await importInto(db, ravi('2000', '4000'), 'owe');
    expect(await otherOf(db, ravi('5000', ''))).toMatchObject([{ fileP: 100000, nowP: 400000 }]);
  });

  it('nothing is said for the same file, a blank or unread cell, or a file that changes the money', async () => {
    const db = newDb();
    await importInto(db, ravi('2000', '4000'), 'owe');
    for (const rows of [ravi('2000', '4000'), ravi('', ''), ravi('Pending', ''), ravi('', 'Baki'), PRICE_ONLY]) expect(await otherOf(db, rows)).toBeUndefined();
    const dated = [[...MONEY, 'Payment date'], ['Ravi Kumar', '9829050001', 'Monthly', ...RUNNING, '6000', '3000', '1000', '10/10/2026']];
    expect(await otherOf(db, dated)).toBeUndefined();
  });

  it('a plan typed by hand, or used by the gym since its import, is changed by hand', async () => {
    const typed = newDb();
    await importInto(typed, ravi('2000', '4000'), 'owe');
    const s = await typed.load();
    const byHand = { ...s, memberships: s.memberships.map((m) => ({ ...m, importId: null })), payments: s.payments.map((p) => ({ ...p, importId: null })) };
    const { items } = itemsOf(ravi('6000', '0'), 'owe');
    const list = (await previewImportMoney(byHand, [], items, TODAY))!.otherBalance!;
    expect(list).toMatchObject([{ fileP: 0, nowP: 400000, byHand: true }]);
    expect(otherBalanceMembers(list)).toEqual({ undo: 0, hand: 1 });

    const m = s.memberships[0]!;
    await typed.recordPayment({ memberId: m.memberId, membershipId: m.id, amountP: 100000, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null });
    expect(await otherOf(typed, ravi('6000', '0'))).toMatchObject([{ fileP: 0, nowP: 300000, byHand: true }]);
  });
});

describe('money an import records is history, never "collected"', () => {
  const day = '2026-10-05';
  const desk = makePayment({ amountP: 50000, paidOn: day, method: 'cash' });
  const imported: Payment = makePayment({ amountP: 900000, paidOn: day, method: 'other', importId: 'imp' });
  const both = [desk, imported];
  const month = { from: '2026-10-01', to: '2026-10-31' };

  it('today, the period, the month profit, the week and a branch', () => {
    expect(collectedOn(both, day)).toBe(50000);
    expect(collectionSummary(both, month)).toMatchObject({ netP: 50000, receiptsN: 1, largestP: 50000 });
    expect(monthSummary(both, [], '2026-10')).toMatchObject({ feesP: 50000, profitP: 50000 });
    const snap = { ...emptySnapshot(1, 'Gym'), payments: both };
    expect(weekNumbers(snap, [], '2026-10-12').collectedP).toBe(50000);
    expect(branchSummary('g', 'Gym', snap, day)).toMatchObject({ collectedTodayP: 50000, collectedMonthP: 50000 });
  });

  it('the AI assistant, in total and by plan', () => {
    const snapshot = fixtureGym();
    const ask = (s: typeof snapshot, breakdown: 'total' | 'by_plan') =>
      answerAsk('money_summary', { period: 'this_month', from: '', to: '', breakdown }, answerData({ snapshot: s }));
    const live = snapshot.payments.find((p) => !p.voided)!;
    const more = { ...snapshot, payments: [...snapshot.payments, { ...live, id: 'imported', amountP: 900000, importId: 'imp' }] };
    for (const b of ['total', 'by_plan'] as const) expect(ask(more, b)).toEqual(ask(snapshot, b));
  });

  it("the export's Amount column still adds up to Collected, and the imported money has its own column", () => {
    const m = makeMember({ id: 'mem_1' });
    const rows = buildLedger(both, [m], [makeMembership({ id: 'ms_1' })]).map(receiptExportRow);
    const col = (name: string) => (RECEIPT_EXPORT_HEADERS as readonly string[]).indexOf(name);
    const sum = (name: string) => rows.reduce((t, r) => t + Number(r[col(name)]), 0);
    expect([sum('Amount (INR)'), sum('Imported amount (INR)')]).toEqual([500, 9000]);
    expect(rows.map((r) => r[col('Status')]).sort()).toEqual(['Imported', 'Received']);
    expect(rows.every((r) => r.length === RECEIPT_EXPORT_HEADERS.length)).toBe(true);
  });

  it('a cancelled imported receipt is in no total', () => {
    const gone = { ...imported, voided: true, voidReason: 'Typo' };
    expect(collectionSummary([desk, gone], month)).toMatchObject({ netP: 50000, voidedP: 0, voidedN: 0 });
    const row = receiptExportRow(buildLedger([gone], [], [])[0]!);
    expect(row.filter((c) => typeof c === 'number')).toEqual([0, 0, 0]);
    expect(row).toContain('Imported, cancelled: Typo');
  });

  it('"Your growth" keeps it only for the months before the gym started here', () => {
    const snap = { ...emptySnapshot(1, 'Gym'), payments: both };
    const terms = countedTerms(snap.memberships);
    const at = (start: string) => monthRow(snap, terms, '2026-10', start, '2026-12-20').moneyP;
    expect([at('2026-11-10'), at('2026-10-10'), at('2026-09-10')]).toEqual([950000, 50000, 50000]);
  });
});
