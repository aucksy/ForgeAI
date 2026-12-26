/**
 * R-1264 (task 1.3 g): a payment on the day our free Cloudflare requests are used up. The real desk (CloudCrmData) with the
 * panel's real way to the gym server (lib/serverAddress.ts) and a pretend gym server that keeps push ids, as 0024 does.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { MemberDraft, Payment } from '../../src/crm/types';
import { CloudCrmData, type CrmCloudApi, type CrmRecord, type PullResult } from '../../src/crm/data/cloud';
import { newRequestId } from '../../src/crm/data/local';
import { memoryOutbox } from '../../src/crm/data/outbox';
import { FALLBACK_MS, routedFetch, STAMP } from '../../src/lib/serverAddress';

const TODAY = '2026-12-23';
const NOW = Date.parse('2026-12-23T12:00:00+05:30');
const OURS = 'https://app.mettleup.fit/sb';
const DIRECT = 'https://gym-server.example';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterAll(() => {
  vi.useRealTimers();
});

/** The gym server: records, one version number, and the push ids that it has done. */
class GymServer {
  version = 0;
  rows = new Map<string, { r: CrmRecord; ver: number }>();
  done = new Map<string, number>();
  pull(since: number): PullResult {
    const records = [...this.rows.values()].filter((x) => x.ver > since).map((x) => x.r);
    return JSON.parse(JSON.stringify({ version: this.version, gym: { gymId: 'g1', name: 'Iron Temple', joinCode: 'ABC123', createdAt: 1 }, records })) as PullResult;
  }
  push(base: number, records: CrmRecord[], pushId: string): number {
    const was = this.done.get(pushId);
    if (was !== undefined) return was;
    if (base !== this.version) throw new Error('STALE');
    this.version += 1;
    for (const r of records) this.rows.set(`${r.k}:${r.id}`, { r, ver: this.version });
    this.done.set(pushId, this.version);
    return this.version;
  }
  payments(): Payment[] {
    return [...this.rows.values()].filter((x) => x.r.k === 'payment' && !x.r.x).map((x) => x.r.d as Payment);
  }
}

interface Asked {
  p_since: number;
  p_base: number;
  p_records: CrmRecord[];
  p_push_id: string;
}

async function desk() {
  const server = new GymServer();
  const way = { limitDay: false, blocked: false, loseNextAnswer: false };
  const sent: string[] = [];
  /** How often the desk had to wait before it sent a save again. */
  const waits: number[] = [];
  const base = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    const direct = url.startsWith(DIRECT);
    const fn = url.split('/').pop() ?? '';
    sent.push(`${direct ? 'direct' : 'ours'} ${fn}`);
    if (!direct && way.limitDay) return new Response('error code: 1027', { status: 429 });
    if (direct && way.blocked) throw new TypeError('Failed to fetch');
    const a = JSON.parse(String(init?.body)) as Asked;
    const headers = { 'Content-Type': 'application/json', ...(direct ? {} : { [STAMP]: '1' }) };
    try {
      const body = fn === 'crm_push' ? server.push(a.p_base, a.p_records, a.p_push_id) : server.pull(a.p_since);
      if (fn === 'crm_push' && way.loseNextAnswer) {
        way.loseNextAnswer = false;
        throw new TypeError('Failed to fetch');
      }
      return new Response(JSON.stringify(body), { status: 200, headers });
    } catch (e) {
      if (e instanceof TypeError) throw e;
      return new Response(JSON.stringify({ message: (e as Error).message }), { status: 400, headers });
    }
  };
  const f = routedFetch(OURS, DIRECT, base as unknown as typeof fetch);
  const call = async (fn: string, args: Record<string, unknown>): Promise<unknown> => {
    const res = await f(`${OURS}/rest/v1/rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
    if (res.ok) return res.json();
    const text = await res.text();
    throw new Error(text.startsWith('{') ? (JSON.parse(text) as { message: string }).message : `HTTP ${res.status}`);
  };
  const api: CrmCloudApi = {
    pull: async (key, since) => (await call('crm_pull', { p_key: key, p_since: since })) as PullResult,
    push: async (key, b, records, pushId) => Number(await call('crm_push', { p_key: key, p_base: b, p_records: records, p_push_id: pushId })),
  };
  const crm = new CloudCrmData('k', api, {
    outbox: memoryOutbox(),
    now: () => NOW,
    today: () => TODAY,
    wait: async (ms) => void waits.push(ms),
    person: { staffId: 's-owner', name: 'Ramesh', role: 'owner' },
  });
  await crm.load();
  await crm.prepareOfflinePayments();
  await crm.createPlan({ name: 'Monthly', durationUnit: 'month', durationCount: 1, priceP: 500_000, joiningFeeP: 0, description: null, active: true, sortOrder: 1 });
  const plan = (await crm.load()).plans[0];
  const asha = await crm.createMember({
    fullName: 'Asha Verma', phone: '+919829011111', email: null, gender: 'female', dateOfBirth: null, address: null, emergencyName: null,
    emergencyPhone: null, joinedOn: TODAY, photoUri: null, notes: null, archived: false,
  } as MemberDraft);
  const { membership } = await crm.sellMembership({
    memberId: asha.id, planId: plan.id, startsOn: TODAY, priceP: 500_000, joiningFeeP: 0, notes: null, collectNowP: 0, method: 'cash', reference: null,
    paidOn: TODAY, soldBy: null, requestId: newRequestId(),
  });
  const pay = () =>
    crm.recordPayment({ memberId: asha.id, membershipId: membership.id, amountP: 200_000, method: 'cash', paidOn: TODAY, reference: null, note: null, collectedBy: null, requestId: newRequestId() });
  sent.length = 0;
  waits.length = 0;
  /** One of the other looks (they run beside the desk's queue). */
  const look = () => f(`${OURS}/rest/v1/rpc/owner_orders`, { method: 'POST', body: '{"p_key":"k"}' });
  return { server, way, sent, waits, crm, pay, look };
}

const pushes = (sent: string[]) => sent.filter((s) => s.endsWith('crm_push'));

describe('R-1264: a payment on a limit day', () => {
  it('Cloudflare refuses it: saved one time by the direct way, and the desk sees no error', async () => {
    const d = await desk();
    d.way.limitDay = true;
    expect((await d.pay()).receiptNo).toBeTruthy();
    expect(d.server.payments().map((p) => p.amountP)).toEqual([200_000]);
    expect(pushes(d.sent)).toEqual(['ours crm_push', 'direct crm_push']);
    expect(d.waits).toEqual([]); // at once; before R-1264 the desk waited 1.5 seconds
  });

  it('and the answer of the direct way is lost: the same push id goes again, and there is ONE receipt', async () => {
    const d = await desk();
    d.way.limitDay = true;
    d.way.loseNextAnswer = true;
    expect((await d.pay()).receiptNo).toBeTruthy();
    expect(d.server.payments()).toHaveLength(1);
    expect((await d.crm.load()).payments).toHaveLength(1);
    expect(pushes(d.sent)).toEqual(['ours crm_push', 'direct crm_push', 'direct crm_push']);
  });

  it('the limit comes while the direct way rests: the payment goes there all the same, one receipt', async () => {
    const d = await desk();
    d.way.blocked = true;
    await d.look();
    vi.setSystemTime(NOW + FALLBACK_MS);
    await d.look(); // two failures: the direct way would rest for an hour
    d.way.blocked = false;
    d.way.limitDay = true;
    d.sent.length = 0;
    expect((await d.pay()).receiptNo).toBeTruthy();
    expect(d.server.payments()).toHaveLength(1);
    expect(pushes(d.sent)).toEqual(['ours crm_push', 'direct crm_push']);
    vi.setSystemTime(NOW);
  });

  it('no way works: the payment waits on this device and is sent one time when a way works', async () => {
    const d = await desk();
    d.way.limitDay = true;
    d.way.blocked = true;
    await expect(d.pay()).rejects.toThrow();
    expect(d.server.payments()).toHaveLength(0);
    d.way.limitDay = false;
    d.way.blocked = false;
    await d.crm.refresh();
    await d.crm.refresh();
    expect(d.server.payments().map((p) => p.amountP)).toEqual([200_000]);
  });
});
