/**
 * R-1400 (F646): the bell in the demo gym. The demo's pretend server answers the panel's alert calls (0098) from the
 * rows the demo already shows, so a job that is done on its own page leaves the bell. Read through the panel's own
 * calls and parsers: a shape the bell cannot read fails here, not at a gym visit.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { makeDemoServer } from '../../src/crm/demo/demoServer';
import { buildShowcase } from '../../src/crm/demo/showcase';
import type { AlertInbox, InboxAlert } from '../../src/crm/logic/alertInbox';
import type { DateISO } from '../../src/crm/logic/dates';
import { findRequest } from '../../src/crm/logic/openRequest';
import {
  alertsMissing,
  getAlertInbox,
  getAlerts,
  inboxMissingNow,
  markAlertOpenedOnServer,
  markAlertsReadOnServer,
  removeAlertOnServer,
} from '../../src/crm/shop/alertsApi';
import { listAppMembers, listOrders, setOrderStatus } from '../../src/crm/shop/api';
import { getTalkCount, getTalkList, replyTalk, setTalkDone } from '../../src/crm/shop/memberMessagesApi';
import { decidePlanRequest, listPlanRequests } from '../../src/crm/shop/planRequestApi';
import { answerQuestion, getQuestions } from '../../src/crm/shop/questionsApi';
import { lockForDemo } from '../../src/lib/demoLock';
import { serveDemo } from '../../src/lib/demoServerSlot';

// The demo is made from the day it is given. The clock stands still, so the real day can never change a result here.
vi.useFakeTimers({ toFake: ['Date'] });
afterAll(() => {
  serveDemo(null);
  vi.useRealTimers();
});

const TODAY = '2026-11-14' as DateISO;
const KEY = 'demo-session-key-owner-0001';
const DAY = 24 * 3600_000;
const clock = (hour: number, minute = 0) => new Date(2026, 10, 14, hour, minute).getTime();
const setClock = (hour: number, minute = 0) => vi.setSystemTime(clock(hour, minute));

/** A new demo, opened at this time. `gym`: the records as the page holds them (a copy, as LocalCrmData takes one). */
function openDemo(hour = 10, minute = 0) {
  setClock(hour, minute);
  const show = buildShowcase(TODAY);
  const box: { gym: CrmSnapshot } = { gym: show.snapshot };
  const server = makeDemoServer(show, TODAY, undefined, () => Promise.resolve(box.gym));
  box.gym = structuredClone(show.snapshot);
  serveDemo(server);
  return { show, server, box };
}

async function bell(): Promise<AlertInbox> {
  const inbox = await getAlertInbox(KEY);
  if (inbox === 'missing') throw new Error('the demo has no bell');
  return inbox;
}

const past = (inbox: AlertInbox, id: string): InboxAlert | undefined => inbox.history.find((a) => a.id === id);
const ofKind = (inbox: AlertInbox, kind: string): InboxAlert[] => inbox.open.filter((a) => a.kind === kind);

describe('the lock', () => {
  it('a real gym has its alerts; a demo has them only from its pretend server', () => {
    expect([alertsMissing(), inboxMissingNow()]).toEqual([false, false]);
    lockForDemo();
    serveDemo(null);
    expect([alertsMissing(), inboxMissingNow()]).toEqual([true, true]);
    openDemo();
    expect([alertsMissing(), inboxMissingNow()]).toEqual([false, false]);
  });
});

describe('the bell in the demo', () => {
  beforeAll(() => lockForDemo());

  it('the owner has 13: each kind of job, and one person who is new in the app', async () => {
    openDemo();
    const inbox = await bell();
    const kinds: Record<string, number> = {};
    for (const a of inbox.open) kinds[a.kind] = (kinds[a.kind] ?? 0) + 1;
    expect(kinds).toEqual({ member_complaint: 1, member_question: 1, member_feedback: 1, shop_order: 2, trainer_question: 2, plan_request: 2, online_join: 2, desk_ask: 1, member_joined: 1 });
    expect(inbox.count).toBe(13);
    const joined = ofKind(inbox, 'member_joined')[0]!;
    expect([joined.urgent, joined.needs]).toEqual([true, 'info']);
    const older = await getAlerts(KEY);
    expect(older === 'missing' ? older : older.map((a) => a.id)).toEqual(inbox.open.map((a) => a.id));
  });

  it('the front desk has 10: no complaint and no workout question, open or in History', async () => {
    const { server } = openDemo();
    server.setRole('staff');
    const inbox = await bell();
    expect(inbox.count).toBe(10);
    expect([...inbox.open, ...inbox.history].filter((a) => a.kind === 'member_complaint' || a.kind === 'trainer_question')).toEqual([]);
  });

  it('the panel can read every line, and no line has a hole in it', async () => {
    const { server } = openDemo();
    const raw = (await server.answer('owner_alert_list', {})) as { open: { line: string }[]; history: { line: string }[] };
    const inbox = await bell();
    expect([inbox.open.length, inbox.history.length]).toEqual([raw.open.length, raw.history.length]);
    expect(new Set([...inbox.open, ...inbox.history].map((a) => a.id)).size).toBe(raw.open.length + raw.history.length);
    for (const a of [...raw.open, ...raw.history]) expect(a.line).not.toMatch(/undefined|null|NaN|—|\(\)|  /);
    expect(ofKind(inbox, 'plan_request').map((a) => a.line).sort()).toEqual([
      expect.stringMatching(/^\S+ asked to pause their plan from 17 Nov to 26 Nov\. Approve or say no on Today\.$/),
      expect.stringMatching(/^\S+ asked to renew their plan \(Quarterly\)\. Approve or say no on Today\.$/),
    ]);
  });

  it('an order that is made ready leaves the list and stands in History', async () => {
    openDemo();
    const order = (await listOrders(KEY)).find((o) => o.status === 'ordered')!;
    setClock(10, 1);
    await setOrderStatus(KEY, order.orderId, 'ready');
    const inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, `al-${order.orderId}`)).toMatchObject({ left: 'done', done: true, doneHow: null, leftAt: clock(10, 1) });
  });

  it('a plan request that is decided', async () => {
    openDemo();
    await decidePlanRequest(KEY, 'req-demo-1', 'approved', null);
    const inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, 'al-req-demo-1')).toMatchObject({ left: 'done', doneHow: 'decided', doneBy: 'Vikram Rathore' });
  });

  it('a renewal that the visitor sold by hand is done in the bell too, with no other page opened', async () => {
    const { box } = openDemo();
    const plans = await listPlanRequests(KEY);
    if (plans === 'missing') throw new Error(plans);
    const asked = plans.find((r) => r.id === 'req-demo-1')!;
    const old = box.gym.memberships.find((m) => m.planId === asked.planId && !m.cancelled)!;
    setClock(10, 1);
    box.gym.memberships.push({ ...old, id: 'sold-by-hand', importId: null, memberId: asked.rosterId, startsOn: TODAY, endsOn: '2027-02-13' as DateISO, createdAt: clock(10, 1) });
    const inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, 'al-req-demo-1')).toMatchObject({ left: 'done', doneHow: 'decided' });
  });

  it('an answer, a reply and "Mark as done" each take one away', async () => {
    openDemo();
    const asked = await getQuestions(KEY);
    if (typeof asked === 'string') throw new Error(asked);
    const q = asked.questions.find((x) => x.open)!;
    await answerQuestion(KEY, q.id, 'Rest for a week, then start light.');
    let inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, `al-${q.id}`)).toMatchObject({ left: 'done', doneHow: 'answered' });

    const talk = await getTalkList(KEY);
    if (talk === 'missing') throw new Error(talk);
    const waits = talk.threads.filter((t) => t.waiting);
    expect(waits.length).toBe(3);
    await replyTalk(KEY, waits[0]!.id, 'We will look at it today.');
    inbox = await bell();
    expect(inbox.count).toBe(11);
    expect(past(inbox, `al-${waits[0]!.id}`)).toMatchObject({ left: 'done', doneHow: 'reply' });
    await setTalkDone(KEY, waits[1]!.id, true);
    inbox = await bell();
    expect(inbox.count).toBe(10);
    expect(past(inbox, `al-${waits[1]!.id}`)).toMatchObject({ left: 'done', doneHow: 'done' });
  });

  it('"Call later" finishes a request to join online, until that day comes; never a request to be added', async () => {
    const { box } = openDemo();
    const join = box.gym.enquiries.find((e) => e.selfJoin)!;
    setClock(10, 6);
    Object.assign(join, { followUpOn: '2026-11-16', updatedAt: clock(10, 5) });
    let inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, `al-${join.id}`)).toMatchObject({ left: 'done', doneHow: 'called', leftAt: clock(10, 5) });
    join.followUpOn = TODAY;
    expect((await bell()).count).toBe(13);

    const ask = box.gym.enquiries.find((e) => e.deskAsk)!;
    Object.assign(ask, { followUpOn: '2026-11-16', updatedAt: clock(10, 5) });
    inbox = await bell();
    expect(inbox.count).toBe(13);
    expect(ofKind(inbox, 'desk_ask').map((a) => a.id)).toEqual([`al-${ask.id}`]);
  });

  it('a join request that became a member, or did not join', async () => {
    const { box } = openDemo();
    const [one, two] = box.gym.enquiries.filter((e) => e.selfJoin);
    one!.status = 'joined';
    two!.status = 'lost';
    const inbox = await bell();
    expect(inbox.count).toBe(11);
    expect([past(inbox, `al-${one!.id}`)?.doneHow, past(inbox, `al-${two!.id}`)?.doneHow]).toEqual(['joined', 'not_interested']);
  });

  it('a deleted enquiry keeps its line in History, with one time; an added one makes no line', async () => {
    const { box } = openDemo();
    const join = box.gym.enquiries.find((e) => e.selfJoin)!;
    box.gym.enquiries = box.gym.enquiries.filter((e) => e.id !== join.id);
    setClock(10, 2);
    const first = await bell();
    expect(first.count).toBe(12);
    expect(past(first, `al-${join.id}`)).toMatchObject({ left: 'done', doneHow: 'gone', leftAt: clock(10, 2) });
    setClock(10, 3);
    expect(past(await bell(), `al-${join.id}`)?.leftAt).toBe(clock(10, 2));

    box.gym.enquiries.push({ ...join, id: 'added-by-the-visitor' });
    const after = await bell();
    expect(after.count).toBe(12);
    expect([...after.open, ...after.history].filter((a) => a.id.includes('added-by-the-visitor'))).toEqual([]);
  });

  it('the X and its Undo, for this person only', async () => {
    const { server } = openDemo();
    const id = ofKind(await bell(), 'shop_order')[0]!.id;
    await removeAlertOnServer(KEY, id, true);
    const inbox = await bell();
    expect(inbox.count).toBe(12);
    expect(past(inbox, id)).toMatchObject({ left: 'removed', done: false });
    server.setRole('staff');
    expect((await bell()).count).toBe(10);
    server.setRole('owner');
    await removeAlertOnServer(KEY, id, false);
    expect((await bell()).count).toBe(13);
  });

  it('news: seen, it does not count; opened, it goes to History', async () => {
    openDemo();
    let inbox = await bell();
    await markAlertsReadOnServer(KEY, inbox.open.map((a) => a.id));
    inbox = await bell();
    expect([inbox.count, inbox.open.length, inbox.newCount]).toEqual([12, 13, 0]);
    const order = (await listOrders(KEY)).find((o) => o.status === 'ordered')!;
    await setOrderStatus(KEY, order.orderId, 'ready');
    expect((await bell()).count).toBe(11);

    const news = ofKind(await bell(), 'member_joined')[0]!.id;
    await markAlertOpenedOnServer(KEY, news);
    inbox = await bell();
    expect(ofKind(inbox, 'member_joined')).toEqual([]);
    expect(past(inbox, news)).toMatchObject({ left: 'opened', done: true });
  });

  it('opening a job is not doing it', async () => {
    openDemo();
    const id = ofKind(await bell(), 'plan_request')[0]!.id;
    await markAlertOpenedOnServer(KEY, id);
    const inbox = await bell();
    expect(inbox.count).toBe(13);
    expect(inbox.open.find((a) => a.id === id)?.read).toBe(true);
  });

  it('History has the last 7 days only', async () => {
    openDemo();
    const inbox = await bell();
    expect(inbox.history.length).toBeGreaterThan(0);
    expect(inbox.history.filter((a) => (a.leftAt ?? 0) < clock(10) - 7 * DAY || (a.leftAt ?? 0) > clock(10)).map((a) => a.id)).toEqual([]);
  });

  it('the bell and "Members in the app" say the same time for a person who joined', async () => {
    openDemo();
    const inbox = await bell();
    const lines = [...inbox.open, ...inbox.history].filter((a) => a.kind === 'member_joined');
    expect(lines.length).toBe(2);
    const { server } = openDemo();
    const rows = (await server.answer('owner_app_members', {})) as { name: string; joined_at: string; last_seen: string }[];
    expect((await listAppMembers(KEY)).length).toBe(rows.length);
    for (const a of lines) {
      const row = rows.filter((r) => r.name.split(' ')[0] === a.line.split(' ')[0] && Date.parse(r.joined_at) === a.at);
      expect(row.length, a.line).toBe(1);
      expect(Date.parse(row[0]!.last_seen)).toBe(a.at + 10 * 60_000);
    }
  });

  it('Member messages: one number for the menu and the page, for the owner and for the desk', async () => {
    const { server } = openDemo();
    for (const [role, n] of [['owner', 3], ['staff', 2]] as const) {
      server.setRole(role);
      expect(await getTalkCount(KEY), role).toBe(n);
      const talk = await getTalkList(KEY);
      expect(talk === 'missing' ? talk : talk.threads.filter((t) => t.waiting).length, role).toBe(n);
    }
  });

  it('a card opens its own row on Today', async () => {
    const { box } = openDemo();
    const inbox = await bell();
    const plans = await listPlanRequests(KEY);
    if (plans === 'missing') throw new Error(plans);
    const cards = inbox.open.filter((a) => ['plan_request', 'online_join', 'desk_ask'].includes(a.kind));
    expect(cards.length).toBe(5);
    for (const a of cards) {
      const found = findRequest(a.id, { alerts: [...inbox.open, ...inbox.history], enquiries: box.gym.enquiries, links: [], plans });
      expect(found, a.line).toMatchObject({ state: 'open', rowId: a.id.slice('al-'.length) });
    }
  });
});

describe('opened early in the morning', () => {
  beforeAll(() => lockForDemo());

  it('at 5 nothing has a time that is still to come', async () => {
    const { show, server } = openDemo(5);
    const five = clock(5);
    const late: string[] = [];
    const see = (what: string, ms: unknown) => {
      if (ms === null || ms === undefined) return;
      const n = typeof ms === 'string' ? Date.parse(ms) : Number(ms);
      if (!(n <= five)) late.push(`${what}: ${new Date(n).toString()}`);
    };
    type Rows = Record<string, unknown>[];
    for (const q of ((await server.answer('owner_questions', {})) as { questions: Rows }).questions) for (const k of ['askedAt', 'answeredAt']) see(`question ${k}`, q[k]);
    for (const t of ((await server.answer('owner_talk_list', {})) as { threads: Rows }).threads) {
      for (const k of ['createdAt', 'lastAt', 'doneAt']) see(`thread ${k}`, t[k]);
      for (const l of t.messages as Rows) see('thread line', l.at);
    }
    for (const o of (await server.answer('owner_orders', {})) as Rows) for (const k of ['created_at', 'updated_at']) see(`order ${k}`, o[k]);
    for (const r of (await server.answer('owner_plan_requests', {})) as Rows) see('request', r.createdAt);
    const inbox = await bell();
    for (const a of [...inbox.open, ...inbox.history]) {
      see(`alert ${a.id} at`, a.at);
      see(`alert ${a.id} leftAt`, a.leftAt);
    }
    for (const e of show.snapshot.enquiries) {
      const times = { createdAt: e.createdAt, updatedAt: e.updatedAt, selfJoin: e.selfJoin?.at, adultAt: e.selfJoin?.consents.adultAt, healthAt: e.selfJoin?.consents.healthAt, deskAsk: e.deskAsk?.at, pageAsk: e.pageAsk?.at };
      for (const [k, ms] of Object.entries(times)) see(`enquiry ${e.id} ${k}`, ms);
    }
    expect(late).toEqual([]);
    expect(inbox.count).toBe(13);
  });

  it('at 10 the enquiries of earlier days keep their times', () => {
    const { show } = openDemo();
    const start = new Date(2026, 10, 14).getTime();
    const times = (list: CrmSnapshot['enquiries']) => list.filter((e) => e.createdAt < start).map((e) => [e.id, e.createdAt, e.updatedAt, e.selfJoin?.at, e.pageAsk?.at]);
    const fresh = times(buildShowcase(TODAY).snapshot.enquiries);
    expect(fresh.length).toBeGreaterThan(10);
    expect(times(show.snapshot.enquiries)).toEqual(fresh);
  });
});
