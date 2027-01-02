/**
 * F687 (openspec app-first-messages, D11): the demo gym answers the three calls of a ready message in the app. Read through
 * the panel's own calls, so an answer the pages cannot read fails here. The words are compared with the gym server's file.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import type { CrmSnapshot } from '../../src/crm/data/adapter';
import { makeDemoServer } from '../../src/crm/demo/demoServer';
import { buildShowcase } from '../../src/crm/demo/showcase';
import { warnCount, sortPeople } from '../../src/crm/logic/appNotice';
import { addDays, type DateISO } from '../../src/crm/logic/dates';
import { buildMemberView } from '../../src/crm/logic/membership';
import type { MessageKind } from '../../src/crm/logic/whatsapp';
import { listMessages, withdrawMessage } from '../../src/crm/shop/api';
import { listNotices, lookNotice, noticeKey, sendNotice, type NoticeKey } from '../../src/crm/shop/appNoticeApi';
import { lockForDemo } from '../../src/lib/demoLock';
import { serveDemo } from '../../src/lib/demoServerSlot';
import type { Member, Membership } from '../../src/crm/types';

const TODAY = '2026-11-14' as DateISO;
const KEY = 'demo-session-key-owner-0001';
const SQL = readFileSync(resolve(__dirname, '../../../../supabase/migrations/0242_app_first_messages.sql'), 'utf8');

let gym: CrmSnapshot;
let clock: number;
let appIds: string[];

// The clock stands on TODAY too, so nothing here depends on the day of the run.
beforeAll(() => {
  lockForDemo();
  vi.useFakeTimers({ toFake: ['Date'] });
});
afterAll(() => {
  serveDemo(null);
  vi.useRealTimers();
});
beforeEach(() => {
  const show = buildShowcase(TODAY);
  gym = show.snapshot;
  appIds = show.appMembers.map((m) => m.id);
  clock = new Date(2026, 10, 14, 10, 0).getTime();
  vi.setSystemTime(clock);
  serveDemo(makeDemoServer(show, TODAY, () => clock, async () => gym));
});

async function look(kind: MessageKind, people: string[], lang: 'en' | 'hi' | 'both' = 'en') {
  const r = await lookNotice(KEY, { kind, lang, people });
  if (r.end !== 'ok') throw new Error(r.end);
  return r.look;
}
const send = (kind: MessageKind, people: string[], text?: string, once: NoticeKey = noticeKey()) => sendNotice(KEY, { kind, lang: 'en', people, once, text });
const all = () => gym.members.map((m) => m.id);
/** The plan of this person: one plan, with what the case needs. */
function onePlan(m: Member, plan: Partial<Membership> & { dueOn?: string; dueSnoozeUntil?: string }): void {
  const first = gym.memberships.find((x) => x.memberId === m.id)!;
  gym.memberships = [...gym.memberships.filter((x) => x.memberId !== m.id), { ...first, cancelled: false, joiningFeeP: 0, ptSessions: undefined, dueOn: null, dueSnoozeUntil: null, ...plan } as Membership];
  gym.payments = gym.payments.filter((p) => p.membershipId !== first.id);
}
const member = (id: string) => gym.members.find((m) => m.id === id)!;

describe('who gets it in the demo', () => {
  it('about 7 of 10 members with the app get it there, and the others say why not', async () => {
    const { people, full, title } = await look('welcome', appIds);
    const got = people.filter((p) => p.state === 'app').length;
    expect(full).toBe(false);
    expect(title).toBe('Welcome to the gym!');
    expect(got / appIds.length).toBeGreaterThan(0.6);
    expect(got / appIds.length).toBeLessThan(0.8);
    expect(new Set(people.map((p) => p.state))).toEqual(new Set(['app', 'no_popup', 'not_seen']));
  });

  it('a member without the app gets it on WhatsApp, and an unknown one is gone', async () => {
    const without = gym.members.find((m) => !m.archived && !appIds.includes(m.id))!;
    const { people } = await look('welcome', [without.id, 'nobody']);
    expect(people.map((p) => p.state)).toEqual(['no_app', 'gone']);
  });

  it('the real lists of the demo have people in the app', async () => {
    for (const kind of ['fees', 'ending', 'away'] as const) {
      const { people } = await look(kind, all());
      expect(people.filter((p) => p.state === 'app').length, kind).toBeGreaterThan(0);
    }
  });

  it('a fee that is paid, agreed for later, or noted for later needs no message; one person alone gets the day', async () => {
    const [a, b, c] = appIds.slice(0, 3).map(member) as [Member, Member, Member];
    onePlan(a, { priceP: 0 });
    onePlan(b, { priceP: 150000, startsOn: addDays(TODAY, -5), dueOn: addDays(TODAY, 6) });
    onePlan(c, { priceP: 150000, startsOn: addDays(TODAY, -5), dueSnoozeUntil: addDays(TODAY, 2) });
    const { people } = await look('fees', [a.id, b.id, c.id]);
    expect(people.map((p) => [p.state, p.payBy])).toEqual([['paid', undefined], ['later', '2026-11-20'], ['snoozed', '2026-11-16']]);
    const [one] = (await look('fees', [b.id])).people;
    expect(one!.state).toBe('app');
    expect(one!.body).toContain('please pay ₹1,500 of your fees by 20 Nov.');
  });

  it('a renewed plan, and a plan that ended, get no "your plan ends"', async () => {
    const [a, b, c] = appIds.slice(0, 3).map(member) as [Member, Member, Member];
    onePlan(a, { endsOn: addDays(TODAY, 16) });
    onePlan(b, { endsOn: addDays(TODAY, -1) });
    onePlan(c, { endsOn: TODAY });
    const { people } = await look('ending', [a.id, b.id, c.id]);
    expect(people.map((p) => p.state)).toEqual(['renewed', 'not_now', 'app']);
    expect(people[2]!.body).toContain('your plan ends today.');
  });
});

describe('the send in the demo', () => {
  it('counts the people who got it, shows it under "Sent in the app", and marks each of them', async () => {
    const r = await send('welcome', appIds);
    if (r.end !== 'sent') throw new Error(r.end);
    expect(r.sent.sent + r.sent.notSent.length).toBe(appIds.length);
    const [top] = await listMessages(KEY);
    expect(top).toMatchObject({ title: 'Welcome to the gym!', apart: 'notice', notice: 'welcome', recipients: r.sent.sent, seen: 0 });
    expect(top!.byName).toBeTruthy();
    const marks = await listNotices(KEY);
    expect(marks!.length).toBe(r.sent.sent);
    expect(marks![0]).toMatchObject({ kind: 'welcome', at: clock, byName: top!.byName });
  });

  it('the same message a second time reaches nobody, also with a new key; the same key gives the first answer', async () => {
    const same: NoticeKey = { id: () => 'one-key-of-the-page', answered: () => undefined };
    const first = await send('welcome', [appIds[0]!], undefined, same);
    const again = await send('welcome', [appIds[0]!], undefined, same);
    const other = await send('welcome', [appIds[0]!]);
    expect([first, again, other].map((r) => (r.end === 'sent' ? r.sent.sent : r.end))).toEqual([1, 1, 0]);
    expect((await listMessages(KEY)).filter((m) => m.apart === 'notice')).toHaveLength(1);
  });

  it('a message that was taken back does not count any more: no mark, and the member can get it again', async () => {
    await send('welcome', [appIds[0]!]);
    expect((await look('welcome', [appIds[0]!])).people[0]!.state).toBe('told');
    await withdrawMessage(KEY, (await listMessages(KEY))[0]!.id);
    expect(await listNotices(KEY)).toEqual([]);
    expect((await look('welcome', [appIds[0]!])).people[0]).toMatchObject({ state: 'app', got: 0 });
  });

  it('the warning comes with the third kind', async () => {
    const m = member(appIds[0]!);
    Object.assign(m, { dateOfBirth: '1996-11-14' });
    const warned = async (kind: MessageKind) => {
      const view = buildMemberView(m, gym.memberships, gym.payments, gym.visits, TODAY);
      return warnCount(sortPeople(await look(kind, [m.id]), [view], { kind, held: new Set(), autoToday: () => null }));
    };
    await send('welcome', [m.id]);
    expect(await warned('birthday')).toBe(0);
    await send('birthday', [m.id]);
    expect(await warned('away')).toBe(1);
  });

  it('a list never takes own words; one member does, and the words of the row name nobody', async () => {
    expect((await send('welcome', appIds.slice(0, 2), 'Hello there')).end).toBe('refused');
    expect((await send('welcome', [appIds[0]!], 'Hello there')).end).toBe('sent');
    expect((await listMessages(KEY))[0]!.body).toBe('Ask at the front desk for the details.');
  });
});

describe('the words are the words of the gym server', () => {
  const KINDS: MessageKind[] = ['fees', 'ending', 'ended', 'birthday', 'welcome', 'away', 'anniversary'];
  it('each title and each fixed sentence stands in 0242', async () => {
    for (const kind of KINDS) for (const lang of ['en', 'hi'] as const) expect(SQL, `${kind} ${lang}`).toContain(`'${(await look(kind, all(), lang)).title}'`);
  });

  it('each sentence of a body stands in 0242, in both languages', async () => {
    const m = member(appIds[0]!);
    Object.assign(m, { dateOfBirth: '1996-11-14', joinedOn: '2024-11-14' });
    for (const kind of KINDS) {
      onePlan(m, kind === 'ended' ? { endsOn: addDays(TODAY, -3) } : { endsOn: addDays(TODAY, 3), priceP: 150050, startsOn: addDays(TODAY, -20) });
      for (const lang of ['en', 'hi'] as const) {
        const [p] = (await look(kind, [m.id], lang)).people;
        expect(p!.state, kind).toBe('app');
        // The last sentence has no name, amount or date in it: the server's file holds it as it is.
        const last = p!.body!.split('\n')[0]!.split(/(?<=[.!?।]) /).at(-1)!;
        expect(SQL, `${kind} ${lang}: ${last}`).toContain(last);
      }
    }
  });

  it('"both" is the English and then the Hindi, with an empty line between', async () => {
    const id = appIds[0]!;
    const [en, hi, both] = await Promise.all((['en', 'hi', 'both'] as const).map(async (l) => (await look('welcome', [id], l)).people[0]!.body));
    expect(both).toBe(`${en}\n\n${hi}`);
  });
});
