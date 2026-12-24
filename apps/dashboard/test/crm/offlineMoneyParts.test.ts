/**
 * R-1183 (openspec offline-money-said): the parts of verify.md that no test looked at: the export files, the bar with
 * and without "Save as cancelled receipt", a payment that only waits, and the words of the help page and What's new.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const who = vi.hoisted(() => ({ role: 'owner' as 'owner' | 'staff' }));
vi.mock('../../src/crm/auth/AuthProvider', async (original) => ({ ...(await original<Record<string, unknown>>()), useRole: () => who.role }));

import type { RecordPaymentInput, SellMembershipInput } from '../../src/crm/data/adapter';
import { CloudCrmData, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { memoryOutbox } from '../../src/crm/data/outbox';
import { gymExportSheets } from '../../src/crm/logic/gymExport';
import { owedListOn } from '../../src/crm/logic/ownerNumbers';
import { ADMIN_NEWS } from '../../src/crm/logic/whatsNew';
import type { MemberDraft, Payment } from '../../src/crm/types';
import { DeskBar, HeldMoneyLine, HeldMoneyMark } from '../../src/crm/ui/offline';
import { OfflineContext, offlineInfoOf } from '../../src/crm/ui/offlineContext';

const TODAY = '2026-12-23';
const NOW = Date.parse('2026-12-23T12:00:00+05:30');

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterAll(() => {
  vi.useRealTimers();
});
beforeEach(() => {
  who.role = 'owner';
});

class Server implements CrmCloudApi {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  log = new Map<string, number>();
  down = false;
  refuse: ((records: CrmRecord[]) => string | null) | null = null;
  gym = { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 };
  async pull(_key: string, since: number): Promise<PullResult> {
    if (this.down) throw new TypeError('Failed to fetch');
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => JSON.parse(JSON.stringify(x.r)) as CrmRecord);
    return { version: this.version, gym: { ...this.gym }, records };
  }
  async push(_key: string, base: number, records: CrmRecord[], pushId: string): Promise<number> {
    if (this.down) throw new TypeError('Failed to fetch');
    const done = this.log.get(pushId);
    if (done !== undefined) return done;
    if (base !== this.version) throw new Error('STALE');
    const why = this.refuse?.(records);
    if (why) throw new Error(why);
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r: JSON.parse(JSON.stringify(r)) as CrmRecord, ver: this.version });
    this.log.set(pushId, this.version);
    return this.version;
  }
}

const draft = (fullName: string, phone: string) =>
  ({ fullName, phone, email: null, gender: 'female', dateOfBirth: null, address: null, emergencyName: null, emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false }) as MemberDraft;
const pay = (memberId: string, membershipId: string, amountP: number): RecordPaymentInput => ({
  memberId, membershipId, amountP, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId(),
});
const sale = (memberId: string, planId: string, collectNowP: number): SellMembershipInput => ({
  memberId, planId, startsOn: TODAY, priceP: 500_000, joiningFeeP: 0, notes: null, collectNowP, method: 'cash', reference: null, paidOn: TODAY, soldBy: null, requestId: newRequestId(),
});
const hasPayment = (records: CrmRecord[]) => records.some((r) => r.k === 'payment' && !(r.d as Payment).voided);

/** Asha and Meena, each with a plan of Rs 5,000 and nothing paid. */
async function gym() {
  const server = new Server();
  const outbox = memoryOutbox();
  const desk = new CloudCrmData('k', server, {
    outbox, now: () => NOW, today: () => TODAY, wait: async () => undefined, person: { staffId: 's-owner', name: 'Ramesh', role: 'owner' as const },
  });
  await desk.load();
  await desk.prepareOfflinePayments();
  await desk.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 500_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const plan = (await desk.load()).plans[0];
  const asha = await desk.createMember(draft('Asha Verma', '+919829011111'));
  const meena = await desk.createMember(draft('Meena Rao', '+919829033333'));
  const { membership } = await desk.sellMembership(sale(asha.id, plan.id, 0));
  await desk.sellMembership(sale(meena.id, plan.id, 0));
  await desk.load();
  return { server, desk, outbox, asha, meena, membership, plan };
}

async function offline(server: Server, desk: CloudCrmData) {
  server.down = true;
  await desk.refresh().catch(() => undefined);
}

/** Asha's Rs 2,000 is taken offline (it waits), and the server will refuse it. */
async function waitingPayment() {
  const g = await gym();
  await offline(g.server, g.desk);
  await g.desk.recordPayment(pay(g.asha.id, g.membership.id, 200_000));
  g.server.refuse = (r) => (hasPayment(r) ? 'TOO_OLD' : null);
  return g;
}

const bar = (desk: CloudCrmData) =>
  renderToStaticMarkup(
    createElement(DeskBar, {
      state: desk.deskState(), allSent: false, names: () => 'A member', onSendAgain: () => undefined, onDismiss: () => undefined, onAction: async () => undefined,
    }),
  );
const drawn = (desk: CloudCrmData, part: typeof HeldMoneyLine | typeof HeldMoneyMark, memberId: string) =>
  renderToStaticMarkup(createElement(OfflineContext.Provider, { value: offlineInfoOf(desk.deskState()) }, createElement(part, { memberId })));

describe('R-1183 part: export files', () => {
  it('R-1183 part: "Download a backup" and the full copy leave a refused payment out, and what is owed is as before; sent later, it is in both', async () => {
    const { server, desk, asha } = await waitingPayment();
    const receipt = (await desk.load()).payments[0].receiptNo;
    server.down = false;
    await desk.refresh();
    expect(desk.deskState().heldMoney).toHaveLength(1);

    const sheet = async (name: string) => gymExportSheets(await desk.load(), new Date(NOW)).find((s) => s.name === name)!.rows;
    const owes = async () => {
      const s = await desk.load();
      return owedListOn(s.members, s.memberships, s.payments, TODAY).find((r) => r.member.id === asha.id)?.totalP;
    };
    expect(await sheet('Payments')).toHaveLength(1); // the header only
    expect(await sheet('About')).toContainEqual(['Payments', 0]);
    // The .json file next to the Excel file is the snapshot itself.
    expect(JSON.stringify(await desk.load())).not.toContain(receipt);
    expect(await owes()).toBe(500_000);

    server.refuse = null;
    expect(await desk.sendAgain()).toBe(true);
    const rows = await sheet('Payments');
    expect(rows).toHaveLength(2);
    expect(rows[1].slice(0, 5)).toEqual([receipt, 'Asha Verma', asha.id, TODAY, 2000]);
    expect(await sheet('About')).toContainEqual(['Payments', 1]);
    expect(await owes()).toBe(300_000);
  });
});

describe('R-1183 part: who has the line', () => {
  it('R-1183 part: nobody while the payment only waits; after the refusal the member of the payment, never another one', async () => {
    const { server, desk, asha, meena } = await waitingPayment();
    expect(desk.deskState().waiting).toBe(1);
    for (const id of [asha.id, meena.id]) {
      expect(drawn(desk, HeldMoneyLine, id)).toBe('');
      expect(drawn(desk, HeldMoneyMark, id)).toBe('');
    }
    server.down = false;
    await desk.refresh();
    expect(drawn(desk, HeldMoneyLine, asha.id)).toContain('₹2,000 was taken on 23 Dec 2026 on this device, but it is not saved.');
    expect(drawn(desk, HeldMoneyMark, asha.id)).toContain('A payment or plan of this member is not saved. Open their page first.');
    expect(drawn(desk, HeldMoneyLine, meena.id)).toBe('');
    expect(drawn(desk, HeldMoneyMark, meena.id)).toBe('');
  });
});

describe('R-1183 part: the buttons of the bar', () => {
  it('R-1183 part: a refused payment: the owner has the three buttons, the front desk has only "Try sending again"', async () => {
    const { server, desk } = await waitingPayment();
    server.down = false;
    await desk.refresh();
    for (const words of ['Save as cancelled receipt', 'Remove from this device', 'Try sending again']) expect(bar(desk)).toContain(words);
    who.role = 'staff';
    expect(bar(desk)).toContain('Try sending again');
    expect(bar(desk)).not.toContain('Save as cancelled receipt');
    expect(bar(desk)).not.toContain('Remove from this device');
  });

  it('R-1183 part: the member is gone from the device: the bar has the money and the day, and no "Save as cancelled receipt"', async () => {
    const { server, desk, outbox, plan } = await gym();
    await offline(server, desk);
    const ravi = await desk.createMember(draft('Ravi Kumar', '+919829022222'));
    await desk.sellMembership(sale(ravi.id, plan.id, 200_000));
    // An older panel took the refused member off this device and left the sale.
    const doc = outbox.docs.get('g1')!;
    outbox.docs.set('g1', { ...doc, items: doc.items.filter((i) => i.kind !== 'member') });
    server.down = false;
    await desk.refresh();
    // There is a receipt in it, so only the missing member takes the button away.
    expect(desk.deskState().held).toEqual([expect.objectContaining({ memberMissing: true, hasReceipt: true })]);
    const html = bar(desk);
    expect(html).toContain('Not saved: Ravi Kumar is not on your member list. ₹2,000 from 23 Dec 2026 is kept on this device.');
    expect(html).toContain('Remove from this device');
    expect(html).not.toContain('Save as cancelled receipt');
  });
});

describe('R-1183 part: the help page and What’s new', () => {
  it('R-1183 part: both say it in the words of the plan, beside the older words', () => {
    const help = readFileSync(join(process.cwd(), '../../deploy/panel/helpArticles.js'), 'utf8').replaceAll("\\'", "'");
    expect(help).toContain(
      'If a payment taken without internet could not be saved, the member\'s page, Dues and "Collect payment" say so. The line shows only on the device that took the money.',
    );
    expect(help).toContain('To see who owes money, open Money, then Dues. Never enter a payment twice to test it.');
    const texts = ADMIN_NEWS.flatMap((e) => e.lines.map((l) => l.text));
    expect(texts).toContain('If a payment taken without internet could not be saved, the member\'s page, Dues and "Collect payment" now say so on that device.');
    expect(texts).toContain('Members whose number is not on your list can now ask you from the app. Add them or fix their number from “Today”.');
  });
});
