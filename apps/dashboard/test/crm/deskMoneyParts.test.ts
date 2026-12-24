/**
 * R-1186 (desk-money-true): the parts of the scenarios that deskMoneyTrue.test.ts did not try. Made-up people only.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { answerAsk, type AnswerData } from '../../src/crm/assistant/answer';
import { emptySnapshot } from '../../src/crm/data/local';
import { audienceMembers } from '../../src/crm/logic/audience';
import { addDays } from '../../src/crm/logic/dates';
import { tileCounts } from '../../src/crm/logic/homeTiles';
import { buildMemberView, daysLeftTile } from '../../src/crm/logic/membership';
import { messageKindsFor } from '../../src/crm/logic/whatsapp';
import type { Member, Membership } from '../../src/crm/types';
import { makeMember, makeMembership } from './fixtures';

const TODAY = '2026-12-23';

// The day of the code is the day of this test, whatever the real date is.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${TODAY}T12:00:00+05:30`));
});
afterAll(() => {
  vi.useRealTimers();
});

const gym = (members: Member[], memberships: Membership[]): AnswerData => {
  const snapshot = { ...emptySnapshot(0), members, memberships };
  const allViews = members.map((m) => buildMemberView(m, memberships.filter((x) => x.memberId === m.id), [], [], TODAY));
  return {
    snapshot,
    allViews,
    views: allViews.filter((v) => !v.member.archived),
    today: TODAY,
    now: Date.parse('2026-12-23T12:00:00+05:30'),
    appPhones: new Set(),
    seeTotals: true,
  };
};

/** The group "Plans ending within 7 days" on Messages. */
const messagesIds = (d: AnswerData) =>
  audienceMembers({ type: 'ending7' }, { views: d.views, members: d.snapshot.members, memberships: d.snapshot.memberships, visits: [], today: TODAY })
    .map((v) => v.member.id)
    .sort();

/** "Whose plan ends soon?", asked with no number of days. */
const assistantCard = (d: AnswerData) => {
  const r = answerAsk('list_members', { group: 'ending', days: 0, plan: '', batch: '', trainer: '', gender: '' }, d);
  if (r.kind !== 'card') throw new Error(`expected a card, got ${r.kind}`);
  return r.card;
};

/** The three "Ending" tiles of Today that cover 0 to 7 days. */
const todayCount = (d: AnswerData) => {
  const n = tileCounts(d.views, TODAY);
  return n['exp-today'] + n['exp-1-3'] + n['exp-4-7'];
};

const term = (memberId: string, endsOn: string, o: Partial<Membership> = {}) =>
  makeMembership({ memberId, startsOn: '2026-12-01', endsOn, ...o });

describe('R-1186 part: Messages, the assistant and Today hold the same plans that end', () => {
  it.each([
    [7, ['m1']],
    [8, []],
  ])('R-1186 part: a plan that ends in exactly %i days, on Messages and in the assistant', (days, ids) => {
    const d = gym([makeMember({ id: 'm1' })], [term('m1', addDays(TODAY, days))]);
    expect(messagesIds(d)).toEqual(ids);
    expect(assistantCard(d).rows.map((r) => r.memberId)).toEqual(ids);
    expect(assistantCard(d).total).toBe(ids.length);
    expect(todayCount(d)).toBe(ids.length);
  });

  it('R-1186 part: the same members as the count on Today, in a gym with every kind of member', () => {
    const d = gym(
      [
        makeMember({ id: 'today' }),
        makeMember({ id: 'two' }),
        makeMember({ id: 'seven' }),
        makeMember({ id: 'eight' }),
        makeMember({ id: 'ended' }),
        makeMember({ id: 'renewed' }),
        makeMember({ id: 'cancelled-renewal' }),
        makeMember({ id: 'pass', passCompany: 'FITPASS' } as Partial<Member>),
        makeMember({ id: 'archived', archived: true }),
      ],
      [
        term('today', TODAY),
        term('two', '2026-12-25'),
        term('seven', '2026-12-30'),
        term('eight', '2026-12-31'),
        term('ended', '2026-12-22'),
        term('renewed', '2026-12-25'),
        term('renewed', '2027-02-01', { startsOn: '2027-01-02' }),
        term('cancelled-renewal', '2026-12-25'),
        term('cancelled-renewal', '2027-02-01', { startsOn: '2027-01-02', cancelled: true }),
        term('pass', '2026-12-26'),
        term('archived', '2026-12-25'),
      ],
    );
    const ending = ['cancelled-renewal', 'seven', 'today', 'two'];
    expect(messagesIds(d)).toEqual(ending);
    expect(assistantCard(d).rows.map((r) => r.memberId).sort()).toEqual(ending);
    expect(todayCount(d)).toBe(ending.length);
  });
});

describe('R-1186 part: between two plans', () => {
  it('R-1186 part: in the gap the page says when the plan starts', () => {
    const d = gym([makeMember({ id: 'm1' })], [term('m1', '2026-12-20'), term('m1', '2027-02-01', { startsOn: '2027-01-02' })]);
    expect(d.views[0]!.state).toBe('upcoming');
    expect(daysLeftTile(d.views[0]!, TODAY)).toEqual({ label: 'Starts in', value: '10', sub: 'Starts in 10 days, on 2 Jan 2027' });
  });
});

describe('R-1186 part: the app reminds before the pay-by day of a plan that has not started', () => {
  it('R-1186 part: pay-by day in 3 days: no "Fees reminder" on WhatsApp in the panel', () => {
    const d = gym([makeMember({ id: 'm1' })], [term('m1', '2027-01-31', { startsOn: '2027-01-01', dueOn: '2026-12-26' })]);
    expect(messageKindsFor(d.views[0]!, false)).not.toContain('fees');
  });

  // The words of the newest server function only: this test does not run the database.
  it('R-1186 part: the server gives the app the pay-by day and never looks at the start day', () => {
    const dir = resolve(__dirname, '../../../../supabase/migrations');
    const bodies = readdirSync(dir)
      .filter((f) => f.endsWith('.sql'))
      .sort()
      .flatMap((f) => [...readFileSync(resolve(dir, f), 'utf8').matchAll(/create or replace function public\._fee_due_on\([\s\S]*?\$\$([\s\S]*?)\$\$/gi)].map((m) => m[1]!));
    expect(bodies.length).toBeGreaterThan(0);
    const newest = bodies.at(-1)!;
    expect(newest).toContain("min(public._iso_day(ms.data->>'dueOn'))");
    expect(newest).not.toMatch(/startsOn/i);
  });
});
