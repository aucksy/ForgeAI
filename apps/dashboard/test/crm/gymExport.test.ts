/** Launch D8: "Download all your gym's data" — every record, readable, money in rupees. */
import { describe, expect, it } from 'vitest';

import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { exportFileBase, gymExportSheets } from '../../src/crm/logic/gymExport';

const snap = {
  gym: { gymId: 'g1', name: 'Shakti Gym', joinCode: 'SHAK01', phone: '9829012345', address: null, gstin: null, createdAt: Date.UTC(2026, 9, 1) },
  members: [{ id: 'm1', fullName: 'Asha Verma', phone: '9829011111', email: null, gender: null, dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: '2026-10-01', photoUri: null, notes: null, archived: false, appUserId: 'u1', createdAt: 0 }],
  plans: [{ id: 'p1', name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 150000, joiningFeeP: 50000, description: null, active: true, sortOrder: 0, createdAt: 0, updatedAt: 0 }],
  memberships: [{ id: 'ms1', memberId: 'm1', planId: 'p1', planName: 'Monthly', priceP: 150000, joiningFeeP: 50000, listPriceP: 150000, startsOn: '2026-10-01', endsOn: '2026-10-31', cancelled: false, notes: null, soldBy: null }],
  payments: [
    { id: 'pay1', memberId: 'm1', membershipId: 'ms1', amountP: 200000, method: 'upi', paidOn: '2026-10-01', receiptNo: 'R-2026-27/1', reference: null, note: null, voided: false, voidReason: null, collectedBy: null },
    { id: 'pay2', memberId: 'gone', membershipId: null, amountP: 5050, method: 'cash', paidOn: '2026-10-02', receiptNo: 'R-2026-27/2', reference: null, note: null, voided: true, voidReason: 'typo', collectedBy: null },
  ],
  visits: [{ id: 'v1', memberId: 'm1', visitedOn: '2026-10-02', checkedInAt: Date.UTC(2026, 9, 2, 1, 30), source: 'desk' }],
  enquiries: [],
  expenses: [{ id: 'e1', spentOn: '2026-10-03', amountP: 99900, category: 'rent', note: null, createdAt: 0 }],
  workoutPlans: [],
} as unknown as CrmSnapshot;

describe('gym export (D8)', () => {
  const sheets = gymExportSheets(snap, new Date('2026-10-21T10:00:00Z'));
  const sheet = (n: string) => sheets.find((s) => s.name === n)!.rows;

  it('one sheet per kind of record, each with a header and every row', () => {
    expect(sheets.map((s) => s.name)).toEqual(['About', 'Members', 'Plans', 'Memberships', 'Payments', 'Check-ins', 'Enquiries', 'Expenses']);
    expect(sheet('Members')).toHaveLength(2);
    expect(sheet('Payments')).toHaveLength(3);
    expect(sheet('Enquiries')).toHaveLength(1);
  });

  it('F221: a visit by location says "location" in the column "How"; the other ways and the columns stay', () => {
    const v = snap.visits[0]!;
    const visits = [v, { ...v, id: 'm1:near:2026-10-03', visitedOn: '2026-10-03', source: 'app' as const, how: 'near' as const }, { ...v, id: 'v3', visitedOn: '2026-10-04', source: 'app' as const }];
    const rows = gymExportSheets({ ...snap, visits }, new Date('2026-10-21T10:00:00Z')).find((s) => s.name === 'Check-ins')!.rows;
    expect(rows[0]).toEqual(['Member', 'Member id', 'Date', 'Time', 'How']);
    expect(rows.slice(1).map((r) => r[4])).toEqual(['desk', 'location', 'app']);
  });

  it('R-1207: a friend’s free days keep the name, without the mark of the panel', () => {
    const notes = 'Paid cash\n+7 days (Reward - Bring a friend: Ravi Kumar #a1b2c3): 2026-10-31 -> 2026-11-07';
    const withNote = { ...snap, memberships: [{ ...snap.memberships[0]!, notes }] };
    const rows = gymExportSheets(withNote, new Date('2026-10-21T10:00:00Z')).find((s) => s.name === 'Memberships')!.rows;
    expect(rows[1]).toContain('Paid cash\n+7 days (Reward - Bring a friend: Ravi Kumar): 2026-10-31 -> 2026-11-07');
  });

  it('money in rupees, names next to their rows, voided payments kept and marked', () => {
    expect(sheet('Payments')[1].slice(0, 5)).toEqual(['R-2026-27/1', 'Asha Verma', 'm1', '2026-10-01', 2000]);
    expect(sheet('Payments')[2]).toContain('(removed member)');
    expect(sheet('Payments')[2]).toContain('typo');
    expect(sheet('Payments')[2][4]).toBe(50.5);
    expect(sheet('Expenses')[1][1]).toBe(999);
    const head = sheet('Members')[0];
    expect(sheet('Members')[1][head.indexOf('Uses the app')]).toBe(true);
  });

  it('R-1244: the parent or guardian who agreed, last of the fixed columns and before the gym’s own details; empty when nobody was asked', () => {
    const child = { ...snap.members[0], id: 'm2', dateOfBirth: '2010-01-05', extra: { Locker: '12' }, guardian: { name: 'Sunita Verma', on: '2026-10-20', by: 'Meera' } };
    const rows = gymExportSheets({ ...snap, members: [snap.members[0], child] } as unknown as CrmSnapshot).find((s) => s.name === 'Members')!.rows;
    expect(rows[0].slice(-4)).toEqual(['Uses the app', 'Guardian who agreed', 'Guardian agreed on', 'Locker']);
    expect(rows[1].slice(-3)).toEqual([null, null, null]);
    expect(rows[2].slice(-3)).toEqual(['Sunita Verma', '2026-10-20', '12']);
  });

  it('R-1202: clock times are India time, and the file says so', () => {
    expect(sheet('Check-ins')[1]).toEqual(['Asha Verma', 'm1', '2026-10-02', '2026-10-02 07:00', 'desk']);
    const about = Object.fromEntries(sheet('About') as [string, unknown][]);
    expect(about['Downloaded on']).toBe('2026-10-21 15:30');
    expect(about.Money).toBe('In rupees. Dates are year-month-day. Times are India time.');
  });

  it('a file name any phone or computer accepts', () => {
    expect(exportFileBase('Shakti Gym', new Date('2026-10-21T10:00:00Z'))).toBe('Shakti Gym data 2026-10-21');
    expect(exportFileBase('A/B: "Gym"*', new Date('2026-10-21T10:00:00Z'))).toBe('A B Gym data 2026-10-21');
    // R-1202: 1:00 am in India is still the day before in UTC.
    expect(exportFileBase('Shakti Gym', new Date('2026-10-20T19:30:00Z'))).toBe('Shakti Gym data 2026-10-21');
    expect(exportFileBase('???', new Date('2026-10-21T10:00:00Z'))).toBe('Gym data 2026-10-21');
  });
});
