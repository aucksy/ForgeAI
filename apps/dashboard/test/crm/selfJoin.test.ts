/**
 * R-513 Join online, phase 1: the "Become a member" request on an enquiry (supabase 0077 writes it), Today's
 * "Joined online" list, what "Make member" opens with, the join link and message, the alert kind, and the
 * public page's guards (the offline worker skips it; its words; no price field is ever sent).
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { GYM_ALERT_KINDS, gymAlertsFrom } from '../../src/crm/logic/gymAlerts';
import { memberPrefill, onListAlready, selfJoinOf, sellPlanFor, sellStartFor, waitingOnlineJoins, waitsOnToday } from '../../src/crm/logic/selfJoin';
import { inviteLink, joinOnlineLink, joinOnlineMessage } from '../../src/crm/shop/invite';
import { JOIN_ONLINE_POSTER } from '../../src/crm/shop/InviteScreen';
import { selfJoinOpen } from '../../src/crm/shop/selfJoinReady';
import type { Enquiry, Plan } from '../../src/crm/types';
import { makeMember, makeMembership } from './fixtures';

const TODAY = '2026-11-14';

const BLOCK = {
  v: 1,
  name: 'Ravi Kumar',
  gender: 'male',
  planId: 'plan-month',
  planName: 'Monthly',
  durationUnit: 'month',
  durationCount: 1,
  priceP: 150000,
  joiningFeeP: 50000,
  totalP: 200000,
  startsOn: '2026-11-20',
  pay: 'desk',
  paid: false,
  phoneChecked: true,
  lang: 'hi',
  consents: { adultAt: 1, healthAt: 1, wording: '2026-11-14' },
  at: 1000,
};

const enquiry = (over: Partial<Enquiry> = {}): Enquiry =>
  ({
    id: 'join-1',
    gymId: 'g',
    name: 'Ravi Kumar',
    phone: '+919000077001',
    interest: 'Joined online: Monthly, starts 20 Nov. Pays at the desk.',
    followUpOn: TODAY,
    status: 'open',
    memberId: null,
    source: null,
    selfJoin: BLOCK as never,
    createdAt: 1,
    updatedAt: 2,
    ...over,
  }) as Enquiry;

const plan = (id: string, active = true): Plan => ({ id, name: id, active }) as Plan;

describe('F592: which requests stand on Today', () => {
  const stands = (followUpOn: string | null, block: Record<string, unknown> = {}, moneyIn = false) => {
    const e = enquiry({ followUpOn, selfJoin: { ...BLOCK, ...block } as never } as Partial<Enquiry>);
    return waitsOnToday({ enquiry: e, join: selfJoinOf(e)! }, TODAY, moneyIn);
  };
  it('its day is today, past or empty; a later day is away until then', () => {
    expect([stands(TODAY), stands('2026-11-01'), stands(null), stands('2026-11-15')]).toEqual([true, true, true, false]);
  });
  it('a later day never hides money that came in, or a free trial that has not ended', () => {
    expect(stands('2026-11-20', { paid: true })).toBe(true);
    expect(stands('2026-11-20', {}, true)).toBe(true);
    const trial = (startsOn: string, endsOn: string) => stands('2026-11-20', { startsOn, planId: '', planName: '', trial: { days: 3, endsOn, feeP: 0 } });
    expect([trial('2026-11-13', '2026-11-15'), trial('2026-11-16', '2026-11-18'), trial('2026-11-10', '2026-11-12')]).toEqual([true, true, false]);
  });
});

describe('the request on an enquiry', () => {
  it('reads what the gym server wrote', () => {
    const j = selfJoinOf(enquiry());
    expect(j).toMatchObject({ planId: 'plan-month', planName: 'Monthly', totalP: 200000, startsOn: '2026-11-20', gender: 'male', pay: 'desk', paid: false, lang: 'hi' });
  });
  it('a desk-typed enquiry, or a damaged block, has none', () => {
    expect(selfJoinOf(enquiry({ selfJoin: undefined }))).toBeNull();
    expect(selfJoinOf(enquiry({ selfJoin: 'yes' as never }))).toBeNull();
    expect(selfJoinOf(enquiry({ selfJoin: { ...BLOCK, planId: '' } as never }))).toBeNull();
    expect(selfJoinOf(enquiry({ selfJoin: { ...BLOCK, startsOn: '20 Nov' } as never }))).toBeNull();
    expect(selfJoinOf(enquiry({ selfJoin: { ...BLOCK, priceP: -5 } as never }))).toBeNull();
    expect(selfJoinOf(null)).toBeNull();
  });
  it('a missing total is the price plus the fee; an odd gender is dropped', () => {
    const j = selfJoinOf(enquiry({ selfJoin: { ...BLOCK, totalP: undefined, gender: 'x' } as never }));
    expect(j?.totalP).toBe(200000);
    expect(j?.gender).toBeNull();
  });
});

describe('Today’s "Joined online"', () => {
  it('only open requests, newest first; joined, lost and desk-typed enquiries are not in it', () => {
    const list = waitingOnlineJoins([
      enquiry({ id: 'a', selfJoin: { ...BLOCK, at: 100 } as never }),
      enquiry({ id: 'b', selfJoin: { ...BLOCK, at: 300 } as never }),
      enquiry({ id: 'c', status: 'joined', memberId: 'm' }),
      enquiry({ id: 'd', status: 'lost' }),
      enquiry({ id: 'e', selfJoin: undefined }),
    ]);
    expect(list.map((x) => x.enquiry.id)).toEqual(['b', 'a']);
    expect(waitingOnlineJoins(undefined)).toEqual([]);
  });
});

describe('what "Make member" opens with', () => {
  it('Add member: the name, the number and the gender they gave', () => {
    expect(memberPrefill(enquiry())).toEqual({ fullName: 'Ravi Kumar', phone: '+919000077001', gender: 'male' });
    expect(memberPrefill(enquiry({ selfJoin: { ...BLOCK, gender: null } as never }))).toEqual({ fullName: 'Ravi Kumar', phone: '+919000077001' });
    expect(memberPrefill(enquiry({ selfJoin: undefined }))).toEqual({ fullName: 'Ravi Kumar', phone: '+919000077001' });
  });
  it('Sell membership: the plan they picked while it is on sale, and their day unless it has passed', () => {
    const j = selfJoinOf(enquiry());
    expect(sellPlanFor(j, [plan('other'), plan('plan-month')])).toBe('plan-month');
    expect(sellPlanFor(j, [plan('plan-month', false)])).toBeUndefined();
    expect(sellPlanFor(null, [plan('plan-month')])).toBeUndefined();
    expect(sellStartFor(j, TODAY)).toBe('2026-11-20');
    expect(sellStartFor(j, '2026-11-20')).toBe('2026-11-20');
    expect(sellStartFor(j, '2026-11-21')).toBeUndefined();
  });
});

describe('the join link and message', () => {
  it('is the gym code under /m/ (the app claims /j/ and /c/)', () => {
    expect(joinOnlineLink(' rams01 ')).toBe('https://app.mettleup.fit/m/RAMS01');
    expect(inviteLink('RAMS01')).toBe('https://app.mettleup.fit/j/RAMS01');
  });
  it('says what happens and where they pay; the link on its own line; no name or number', () => {
    const msg = joinOnlineMessage('Shakti Gym', 'RAMS01');
    // R-563: a phone or a computer, so no "from your phone".
    expect(msg).toContain('Become a member of Shakti Gym online. Pick a plan and send your details. You pay at the gym desk.');
    expect(msg).not.toMatch(/your phone/);
    expect(msg.split('\n')).toContain('https://app.mettleup.fit/m/RAMS01');
    expect(msg).not.toMatch(/\+91|\d{10}/);
  });
  it('the poster says no app is needed', () => {
    expect(JOIN_ONLINE_POSTER.lead).toBe('Become a member');
    expect(JOIN_ONLINE_POSTER.codeLine('RAMS01')).toBe('No app needed. On a computer, type the link below. Ask at the desk if you need help.');
  });
});

describe('the ways in stay hidden until the page works', () => {
  it('only an open gym with a plan, as the server answers it (0077)', () => {
    expect(selfJoinOpen({ gymName: 'Shakti Gym', closed: false, plans: [{ id: 'p' }] })).toBe(true);
    expect(selfJoinOpen({ gymName: 'Shakti Gym', closed: false, plans: [] })).toBe(false);
    expect(selfJoinOpen({ gymName: 'Shakti Gym', closed: true })).toBe(false);
    expect(selfJoinOpen(null)).toBe(false);
    expect(selfJoinOpen('x')).toBe(false);
  });
  it('the invite page starts with the card hidden and asks the server', () => {
    const invite = readFileSync(new URL('../../public/join.html', import.meta.url), 'utf8');
    expect(invite).toContain('<p class="become hide" id="become-wrap">');
    expect(invite).toContain("'self_join_preview'");
  });
});

describe('the alert', () => {
  it('online_join is a kind the panel shows', () => {
    expect(GYM_ALERT_KINDS).toContain('online_join');
    const got = gymAlertsFrom({ ok: true, alerts: [{ id: 'x', kind: 'online_join', line: 'Ravi asked to join your gym online (Monthly, from 20 Nov). Make them a member on Today.', route: '/', urgent: true, at: 5 }] });
    expect(got?.[0]).toMatchObject({ kind: 'online_join', urgent: true, route: '/' });
  });
});

describe('the public page', () => {
  const page = readFileSync(new URL('../../public/join-online.html', import.meta.url), 'utf8');
  it('never sends a price: the body names no price, fee or total', () => {
    const send = /fetch\('\/api\/self-join'[\s\S]*?body: JSON\.stringify\(([^\n]+)\)/.exec(page)?.[1] ?? '';
    expect(send).toContain('plan: S.plan');
    expect(send).not.toMatch(/price|total|fee/i);
  });
  it('both boxes start unticked, with the draft words', () => {
    expect(page).toMatch(/<input type="checkbox" id="adult">/);
    expect(page).toMatch(/<input type="checkbox" id="health">/);
    expect(page).not.toMatch(/id="(adult|health)"[^>]*checked/);
    expect(page).toContain('I have no medical condition that stops me exercising, or I will tell the trainer.');
    expect(page).toContain('If you are under 18, please join at the gym desk with a parent or guardian.');
  });
  it('the WhatsApp check is for this page (purpose join) and the hidden box is there', () => {
    expect(page).toContain("purpose: 'join'");
    expect(page).toMatch(/class="trap"[\s\S]*id="website"/);
  });
  it('the language switch is the member site’s (same saved key, Hindi in Devanagari)', () => {
    expect(page).toContain("'mettleup.site.lang'");
    expect(page).toContain('हिंदी');
  });
});

describe('R-1369: the person of a request stands on the list already', () => {
  const ravi = makeMember({ id: 'm-ravi', fullName: 'Ravi K', phone: '+919000077001' });
  const sita = makeMember({ id: 'm-sita', fullName: 'Sita Kumar', phone: '+919000077001' });
  const plan = (over = {}) => makeMembership({ memberId: 'm-ravi', startsOn: '2026-11-01', endsOn: '2026-11-30', ...over });

  it('one person has the number: that person, with the plan that ends latest', () => {
    const long = plan({ startsOn: '2026-12-01', endsOn: '2026-12-31' });
    expect(onListAlready(enquiry(), [ravi], [plan(), long], TODAY)).toEqual({ member: ravi, plan: long, named: true });
    // Also with another name (the desk typed it in another way, or a son on his mother's number): the row then says only "this number".
    expect(onListAlready(enquiry({ name: 'R. Kumar' }), [ravi], [plan()], TODAY)).toMatchObject({ member: ravi, named: false });
  });

  it('an ended, a cancelled or a trainer plan is no plan', () => {
    for (const p of [plan({ endsOn: '2026-11-13' }), plan({ cancelled: true }), plan({ ptSessions: 10 })]) expect(onListAlready(enquiry(), [ravi], [p], TODAY)).toEqual({ member: ravi, plan: null, named: true });
  });

  it('a family number: only the one with the same first name; else nobody', () => {
    expect(onListAlready(enquiry(), [sita, ravi], [plan()], TODAY)?.member.id).toBe('m-ravi');
    expect(onListAlready(enquiry({ name: 'Meena Kumar' }), [sita, ravi], [plan()], TODAY)).toBeNull();
    expect(onListAlready(enquiry(), [ravi, { ...ravi, id: 'm-ravi-2' }], [plan()], TODAY)).toBeNull();
  });

  it('nobody with this number, or only a removed member: nothing is said', () => {
    expect(onListAlready(enquiry(), [], [], TODAY)).toBeNull();
    expect(onListAlready(enquiry(), [{ ...ravi, archived: true }], [plan()], TODAY)).toBeNull();
    expect(onListAlready(enquiry(), [{ ...ravi, phone: '+919000077002' }], [plan()], TODAY)).toBeNull();
  });
});
