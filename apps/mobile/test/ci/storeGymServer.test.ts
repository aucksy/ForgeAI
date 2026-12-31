/**
 * R-1283 (F672): the made-up gym of the App Store pictures (scripts/ci/store_gym_server.mjs). The app's own readers must
 * take each of its answers, and the words on the pictures must be true: the numbers agree with each other, the member is
 * in place 3, no price, no real person. A wrong answer would cost a whole iPhone build before anybody sees it.
 */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

import { openStatus } from '@forgeai/theme';
import { checkInFromRow, doneHeadline } from '@/shop/checkIn';
import { claimAnswerFrom } from '@/shop/findGym';
import { gymNowFromMe, linkFromJoin, previewFromRow, productsFromRows } from '@/shop/gym';
import { aboutLine, busyFromRow, indiaDayHour, levelLine, levelNow, quietestLine } from '@/shop/gymBusy';
import { gymPlansFromRow } from '@/shop/gymPlans';
import { gymHoursFromRow } from '@/shop/gymTimings';
import { inboxFromRows } from '@/shop/inbox';
import { boardFromRow } from '@/shop/leaderboard';
import { membershipFromRow, membershipView } from '@/shop/membership';
import { autoAnswerFromRow } from '@/shop/autoReminders';
import { offersFromRow } from '@/shop/offer';

interface StoreGym {
  CODE: string;
  answer: (fn: string, now: number) => unknown;
  at941: (now: number) => number;
}
let gym: StoreGym;
beforeAll(async () => {
  const file = pathToFileURL(resolve(__dirname, '../../../../scripts/ci/store_gym_server.mjs')).href;
  gym = (await import(/* @vite-ignore */ file)) as StoreGym;
});

/** The clock of the picture run: 9:41 am in India on a day after the 8th. */
const NOW = Date.parse('2026-12-31T09:41:00+05:30');
const CALLS = ['gym_preview', 'member_join', 'member_me', 'member_claim_phone', 'member_membership', 'member_board', 'member_gym_busy', 'member_gym_timings', 'member_messages', 'member_gym_plans', 'member_check_in'];

describe('the made-up gym of the store pictures', () => {
  it('the join, the gym and the link are read', () => {
    expect(previewFromRow(gym.answer('gym_preview', NOW))).toMatchObject({ gymName: 'Example Gym', joinCode: gym.CODE });
    expect(linkFromJoin(gym.answer('member_join', NOW))).toMatchObject({ gymName: 'Example Gym', name: 'Arjun M', joinCode: gym.CODE });
    expect(gymNowFromMe(gym.answer('member_me', NOW))).toMatchObject({ gymName: 'Example Gym' });
    expect(claimAnswerFrom(gym.answer('member_claim_phone', NOW))).toEqual({ ok: true, gymName: 'Example Gym' });
  });

  it('s1: the plan "12 months" runs, with 62 days left and gym days that fit the month', () => {
    const a = membershipFromRow(gym.answer('member_membership', NOW));
    if (!a?.ok) throw new Error('the app cannot read the membership');
    expect(a.current?.planName).toBe('12 months');
    expect(a.visitsThisMonth).toBe(17);
    const v = membershipView(a);
    expect(JSON.stringify(v)).toContain('62 days left');
    const tenth = membershipFromRow(gym.answer('member_membership', Date.parse('2027-01-10T09:41:00+05:30')));
    expect(tenth?.ok && tenth.visitsThisMonth).toBe(6);
  });

  it('s2: the trainer Ravi sent Push, Pull and Legs, and every exercise is known', () => {
    const p = gymPlansFromRow(gym.answer('member_gym_plans', NOW));
    if (!p?.ok) throw new Error('the app cannot read the plans');
    expect(p.plans).toHaveLength(1);
    expect(p.plans[0]!.byName).toBe('Ravi');
    expect(p.plans[0]!.file.routines.map((r) => r.name)).toEqual(['Push', 'Pull', 'Legs']);
    expect(p.plans[0]!.file.routines.map((r) => r.exercises.length)).toEqual([5, 5, 5]);
  });

  it('s3: the member is in place 3, and the ranking, the challenge and the places agree', () => {
    const b = boardFromRow(gym.answer('member_board', NOW));
    if (!b) throw new Error('the app cannot read the ranking');
    for (const list of [b.workouts, b.kg]) {
      const me = list.top.find((r) => r.me)!;
      expect(list.me).toEqual({ rank: 3, value: me.value });
      expect(me.rank).toBe(3);
      list.top.forEach((r, i) => {
        expect(r.rank).toBe(i + 1);
        if (i > 0) expect(r.value).toBeLessThan(list.top[i - 1]!.value);
      });
    }
    expect(b.challenge).toMatchObject({ measure: 'workouts', goal: 20, myValue: 14, hit: false, startsOn: '2026-12-11', endsOn: '2027-01-09' });
    expect(b.challenge!.myValue).toBeLessThanOrEqual(b.workouts.me!.value);
  });

  it('no shop, no offer and no reminders, but each is a true answer (else "Couldn\'t reach your gym" is on the pictures)', () => {
    expect(gym.answer('member_products', NOW)).toEqual([]);
    expect(productsFromRows(gym.answer('member_products', NOW))).toEqual([]);
    expect(gym.answer('member_orders', NOW)).toEqual([]);
    expect(offersFromRow(gym.answer('member_offers', NOW))).toMatchObject({ gymName: 'Example Gym', offer: null, me: null, canJoin: 'NONE' });
    expect(autoAnswerFromRow(gym.answer('member_auto_reminders', NOW))).toMatchObject({ saved: false });
  });

  it('s4: the check-in says 9:41 am', () => {
    const c = checkInFromRow(gym.answer('member_check_in', NOW + 7 * 60000));
    if (!c?.ok) throw new Error('the app cannot read the check-in');
    // The phone writes its own clock: 9:41 on the Mac of the picture run (India), another hour on a test computer.
    const here = new Date(NOW);
    expect(doneHeadline(c)).toBe(`You're checked in at ${here.getHours() % 12 || 12}:${String(here.getMinutes()).padStart(2, '0')} ${here.getHours() < 12 ? 'am' : 'pm'}`);
    expect(c.planOk).toBe(true);
  });

  it('s5: open and quiet at 9:41 am on every day of the week, and the bar of that hour is low', () => {
    const h = gymHoursFromRow(gym.answer('member_gym_timings', NOW));
    const b = busyFromRow(gym.answer('member_gym_busy', NOW));
    if (!h?.hours || !b) throw new Error('the app cannot read the hours or the bars');
    for (let d = 0; d < 7; d++) {
      const now = NOW + d * 86400000;
      expect(openStatus(h.hours, now).state).toBe('open');
      expect(levelLine(levelNow(b, h.hours, now))).toBe('Quiet right now');
      const at = indiaDayHour(now);
      expect(b.week[at.day][at.hour], at.day).toBe(1);
    }
    const { day, hour } = indiaDayHour(NOW);
    expect(day).toBe('thu');
    expect(b.week[day][hour]).toBe(1);
    expect(aboutLine(b, 'quiet')).toBe('About 8 people checked in during the last 90 minutes');
    expect(quietestLine(b, day, NOW, h.hours)).toMatch(/2 pm/);
  });

  it('s6: one message and one offer, both seen', () => {
    const m = inboxFromRows(gym.answer('member_messages', NOW));
    expect(m.map((x) => x.kind)).toEqual(['offer', 'announcement']);
    expect(m.every((x) => x.seen)).toBe(true);
    expect(m.map((x) => x.title)).toEqual(['Bring a friend on Saturday', 'We open at 5:30 am from Monday']);
  });

  it('no price, no phone number, no e-mail and no banned word in any answer; an unknown call is not answered', () => {
    for (const fn of CALLS) {
      const text = JSON.stringify(gym.answer(fn, NOW));
      expect(text, fn).not.toMatch(/₹|\bRs\b|rupee|@|\bLast\b|\bToday\b|\b[6-9]\d{9}\b/);
    }
    expect(gym.answer('member_diet_plans', NOW)).toBeUndefined();
  });
});
