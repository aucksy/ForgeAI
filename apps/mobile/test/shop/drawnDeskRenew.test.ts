/**
 * R-1301 (rows 1 and 4): "Renew my plan" of a member WITH a plan at a gym that takes money at the desk, "Pause my plan",
 * and "Take back my request", drawn for real (test/helpers/draw.ts). Before, only the list of a first plan was drawn: no
 * test opened the list of a member with a plan, the pause page, or took a request back.
 * The panel, its rules and its calls are the app's own; the gym's server is a stand-in. Made-up gym and member.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Row = Record<string, unknown>;
const srv = vi.hoisted(() => ({
  plans: [] as Record<string, unknown>[],
  requests: [] as Record<string, unknown>[],
  /** The answer of the pay server about renewals; null = a server that has no such part. */
  renewInfo: null as Record<string, unknown> | null,
  /** Every call that changes something, in order. */
  sent: [] as unknown[][],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
// The kit's sheet with its line under the title, and its rows with the value on the right.
vi.mock('@/components/ui', async () => {
  const { createElement: el } = await import('react');
  const { kitPart } = await import('../helpers/draw');
  return {
    ...kitPart(),
    Sheet: (p: { visible: boolean; title: string; subtitle?: string; children?: never; footer?: never }) =>
      p.visible ? el('View', { testID: 'sheet' } as object, el('Text', null, p.title), el('Text', null, p.subtitle), p.children, p.footer) : null,
    SheetRow: (p: { label: string; value?: string; onPress: () => void }) =>
      el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label), el('Text', null, p.value ?? '')),
  };
});
vi.mock('@/cloud/client', () => {
  const handle = (fn: string, a: Row): Row => {
    if (fn === 'member_plan_requests') return { ok: true, day: '2026-12-10', plans: srv.plans, requests: srv.requests };
    if (fn === 'member_ask_plan_change') {
      srv.sent.push(['ask', a.p_kind, a.p_plan ?? null, a.p_from ?? null, a.p_to ?? null]);
      const plan = srv.plans.find((p) => p.id === a.p_plan);
      const request = { id: 'r1', kind: a.p_kind, from: a.p_from, to: a.p_to, planId: a.p_plan, planName: plan?.name ?? null, status: 'pending', startsOn: null, endsOn: null };
      srv.requests = [request];
      return { ok: true, request };
    }
    if (fn === 'member_cancel_plan_request') {
      srv.sent.push(['take back', a.p_request]);
      const before = srv.requests.length;
      srv.requests = srv.requests.filter((r) => r.id !== a.p_request);
      return { ok: true, cancelled: srv.requests.length < before };
    }
    throw new Error(`no answer for ${fn}`);
  };
  return {
    getSupabase: () => ({
      auth: { getSession: async () => ({ data: { session: null }, error: null }) },
      rpc: (fn: string, args: Row) => ({ abortSignal: async () => ({ data: handle(fn, args), error: null, status: 200 }) }),
    }),
  };
});

import { PlanRequestPanel } from '@/shop/PlanRequestPanel';
import type { GymLink } from '@/shop/types';

import { draw, phone, type Drawn } from '../helpers/draw';

const LINK = { gymId: 'g1', gymName: 'Iron Den', joinCode: 'IRONDE', memberId: 'm1', memberKey: 'k1', name: 'Asha', brand: null } as unknown as GymLink;
const GOLD = { id: 'gold', name: 'Gold', priceP: 450000, durationUnit: 'month', durationCount: 3 };
const SILVER = { id: 'silver', name: 'Silver', priceP: null, durationUnit: 'month', durationCount: 1 };
const DESK_GYM = { on: true, online: false, how: null, pays: [] };
const ONLINE_GYM = { on: true, online: true, how: 'link', pays: [] };
const PRICED_HELP = 'Pick a plan. The desk sets it up and tells you the total. You pay at the desk.';
const PAUSE_HELP = 'Tap the first day you will be away, then the last day. The desk adds those days to the end of your plan.';
const RENEW_SENT = 'Renew: Gold. Request sent. The desk will confirm.';
const PAUSE_SENT = 'Pause 12 Dec to 18 Dec (7 days). Request sent. The desk will confirm.';

let page: Drawn | null = null;
/** The two buttons of a member who has a plan now. */
async function open(): Promise<Drawn> {
  page = draw(createElement(PlanRequestPanel, { link: LINK, hasCurrentPlan: true, feeDone: true }));
  await page.settle();
  return page;
}
/** The words of the open sheet: everything after the two buttons of the card. */
const sheetWords = (p: Drawn): string[] => {
  expect(p.has('sheet')).toBe(true);
  return p.words().slice(2);
};

beforeEach(() => {
  phone.reset();
  Object.assign(srv, { plans: [GOLD, SILVER], requests: [], renewInfo: DESK_GYM, sent: [] });
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    const path = url.split('/').pop();
    if (path === 'renew-info') return srv.renewInfo ? new Response(JSON.stringify(srv.renewInfo)) : new Response('{}', { status: 404 });
    if (path === 'renew-cancel') {
      srv.sent.push(['close the payment', (JSON.parse(init.body) as Row).requestId]);
      return new Response('{"ok":true}');
    }
    throw new Error(`no answer for ${url}`);
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
  vi.unstubAllGlobals();
});

describe('row 1: a member with a plan renews at a gym that takes money at the desk', () => {
  it.each([
    ['the server says "nothing online"', DESK_GYM],
    ['an old server has no part for online pay', null],
  ])('the list has the price, and the words say that she pays at the desk: %s', async (_name, info) => {
    srv.renewInfo = info;
    const p = await open();
    expect(p.words()).toEqual(['Pause my plan', 'Renew my plan']);
    await p.tap('Renew my plan');
    expect(sheetWords(p)).toEqual(['Renew my plan', PRICED_HELP, 'Gold', '3 months · ₹4,500', 'Silver', '1 month', 'Send to the desk']);
  });

  it('the button is off until she picks a plan; then it sends her pick to the desk, and the card says so', async () => {
    const p = await open();
    await p.tap('Renew my plan');
    await expect(p.tap('Send to the desk')).rejects.toThrow('is off');
    await p.tap('Gold');
    expect(sheetWords(p)).toEqual(['Renew my plan', PRICED_HELP, 'Gold', '3 months · ₹4,500', 'Silver', '1 month', 'Send to the desk']);
    expect(srv.sent).toEqual([]);
    await p.tap('Send to the desk');
    expect(srv.sent).toEqual([['ask', 'renew', 'gold', null, null]]);
    expect(p.has('sheet')).toBe(false);
    expect(p.words()).toEqual([RENEW_SENT, 'Take back my request', 'Pause my plan']);
  });

  it('no plan has a price: the line of before, and only the lengths', async () => {
    srv.plans = [{ ...GOLD, priceP: 0 }, SILVER];
    const p = await open();
    await p.tap('Renew my plan');
    expect(sheetWords(p)).toEqual(['Renew my plan', 'Pick a plan. The desk sets it up, and you pay at the desk.', 'Gold', '3 months', 'Silver', '1 month', 'Send to the desk']);
  });
});

describe('row 4: the pause page works as before', () => {
  it('she taps the first and the last day, reads the days, and sends them', async () => {
    const p = await open();
    await p.tap('Pause my plan');
    const first = sheetWords(p);
    expect(first.slice(0, 3)).toEqual(['Pause my plan', PAUSE_HELP, 'December 2026']);
    expect(first.slice(-2)).toEqual(['Tap the first day of your pause.', 'Send to the desk']);
    // A day that is over can not be picked, and with no days the button is off.
    await expect(p.tap('2026-12-09')).rejects.toThrow('is off');
    await expect(p.tap('Send to the desk')).rejects.toThrow('is off');

    await p.tap('2026-12-12');
    expect(sheetWords(p).slice(-2)).toEqual(['Now tap the last day of your pause.', 'Send to the desk']);
    await p.tap('2026-12-18');
    expect(sheetWords(p).slice(-2)).toEqual(['Pause 12 Dec to 18 Dec (7 days)', 'Send to the desk']);

    await p.tap('Send to the desk');
    expect(srv.sent).toEqual([['ask', 'freeze', null, '2026-12-12', '2026-12-18']]);
    expect(p.has('sheet')).toBe(false);
    expect(p.words()).toEqual([PAUSE_SENT, 'Take back my request', 'Renew my plan']);
  });

  it('the arrow opens the next month', async () => {
    const p = await open();
    await p.tap('Pause my plan');
    await expect(p.tap('Previous month')).rejects.toThrow('is off');
    await p.tap('Next month');
    expect(sheetWords(p)[2]).toBe('January 2027');
  });
});

describe('row 4: "Take back my request" works as before', () => {
  const RENEW = { id: 'r7', kind: 'renew', planId: 'gold', planName: 'Gold', status: 'pending' };
  const PAUSE = { id: 'r8', kind: 'freeze', from: '2026-12-12', to: '2026-12-18', status: 'pending' };

  it('a pause: the desk loses the request, and the button "Pause my plan" is back', async () => {
    srv.requests = [PAUSE];
    const p = await open();
    expect(p.words()).toEqual([PAUSE_SENT, 'Take back my request', 'Renew my plan']);
    await p.tap('Take back my request');
    expect(srv.sent).toEqual([['take back', 'r8']]);
    expect(p.words()).toEqual(['Pause my plan', 'Renew my plan']);
  });

  it('a renewal at a gym with online pay: its payment is closed first, then the request goes', async () => {
    srv.requests = [RENEW];
    srv.renewInfo = ONLINE_GYM;
    const p = await open();
    expect(p.words()).toEqual([RENEW_SENT, 'Pay ₹4,500 online', 'Take back my request', 'Pause my plan']);
    await p.tap('Take back my request');
    expect(srv.sent).toEqual([['close the payment', 'r7'], ['take back', 'r7']]);
    expect(p.words()).toEqual(['Pause my plan', 'Renew my plan']);
  });
});
