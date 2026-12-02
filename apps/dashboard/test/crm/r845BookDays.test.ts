/**
 * R-845 (C-85): the "Book personal training" sheet offers days that can really be booked, whatever week the page
 * shows: never a day that is over (or today after its last start time), never more than 31 days ahead, never an
 * empty list. Far days read "More than 31 days ahead" in the week calendar.
 *
 * Tests first (G3): written before the build as expected-to-fail; the build turns them into plain tests.
 */
import { describe, expect, it } from 'vitest';

import * as S from '../../src/crm/logic/trainerSchedule';
import { addDays, type DateISO } from '../../src/crm/logic/dates';
import type { TrainerProfile } from '../../src/crm/logic/trainerSchedule';

// Built by R-845; read loosely so this file type-checks before the build.
const L = S as unknown as {
  bookDays: (week: readonly DateISO[], today: DateISO, nowMin: number) => DateISO[];
  sheetDay: (offered: readonly DateISO[], wanted: DateISO) => DateISO;
  startTimes: (day: DateISO, today: DateISO, nowMin: number) => number[];
};
const bookDays = (w: readonly DateISO[], t: DateISO, n: number) => L.bookDays(w, t, n);
const sheetDay = (o: readonly DateISO[], w: DateISO) => L.sheetDay(o, w);
const startTimes = (d: DateISO, t: DateISO, n: number) => L.startTimes(d, t, n);

// Saturday 17 Oct 2026, 10:00 am. This week starts Monday 12 Oct; today + 31 is Tuesday 17 Nov.
const TODAY = '2026-10-17' as DateISO;
const THIS_WEEK = '2026-10-12' as DateISO;
const week = (monday: DateISO) => S.weekDays(monday);
const days = (from: DateISO, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

const rohit: TrainerProfile = { id: 'st-rohit', name: 'Rohit Sharma', teaches: null, hours: {}, photo: null } as unknown as TrainerProfile;

describe('R-845 the days the Book sheet offers', () => {
  it.fails('S1 past week: today and the next 6 days', () => {
    expect(bookDays(week(addDays(THIS_WEEK, -7)), TODAY, 600)).toEqual(days(TODAY, 7));
  });

  it.fails('S2 past week from the calendar button: the same 7 days, not today alone', () => {
    const list = bookDays(week(addDays(THIS_WEEK, -21)), TODAY, 600);
    expect(list).toHaveLength(7);
    expect(list[0]).toBe(TODAY);
  });

  it.fails('S3 this week keeps today..Sunday', () => {
    const wed = '2026-10-14' as DateISO;
    expect(bookDays(week(THIS_WEEK), wed, 600)).toEqual(days(wed, 5));
  });

  it.fails('S4 straddling week is cut at 31 days', () => {
    expect(bookDays(week('2026-11-16' as DateISO), TODAY, 600)).toEqual(['2026-11-16', '2026-11-17']);
  });

  it.fails('S5 far week: today and the next 6 days', () => {
    expect(bookDays(week(addDays(THIS_WEEK, 42)), TODAY, 600)).toEqual(days(TODAY, 7));
  });

  it.fails('N2 late Sunday offers next week, never an empty list', () => {
    const sun = '2026-10-18' as DateISO;
    expect(bookDays(week(THIS_WEEK), sun, 1360)).toEqual(days('2026-10-19' as DateISO, 7));
    // 10:29 pm: the 10:30 pm start is still ahead, so Sunday stays.
    expect(bookDays(week(THIS_WEEK), sun, 1349)).toEqual([sun]);
  });

  it.fails('N1 never empty, never a day that is over or past day 31 (10 weeks back to 10 ahead, several times of day)', () => {
    for (let w = -10; w <= 10; w++) {
      for (const nowMin of [0, 600, 1349, 1350, 1439]) {
        const list = bookDays(week(addDays(THIS_WEEK, w * 7)), TODAY, nowMin);
        expect(list.length, `week ${w} at ${nowMin}`).toBeGreaterThan(0);
        for (const day of list) {
          const c = S.checkBooking(
            { trainer: rohit, memberId: 'm1', memberName: 'Asha', day, start: 1350, length: 30, left: 1, booked: 0 },
            [],
            () => 'x',
            TODAY,
            nowMin,
          );
          expect(c.ok, `week ${w} at ${nowMin}: ${day}`).toBe(true);
        }
      }
    }
  });
});

describe('R-845 the day and time the sheet uses', () => {
  it.fails('S7 sheetDay keeps a bookable chosen day', () => {
    const offered = days('2026-10-19' as DateISO, 7);
    expect(sheetDay(offered, '2026-10-22' as DateISO)).toBe('2026-10-22');
  });

  it.fails('N5 sheetDay drops a day no longer offered (sheet left open past midnight)', () => {
    const offered = days('2026-10-18' as DateISO, 1);
    expect(sheetDay(offered, TODAY)).toBe('2026-10-18');
  });

  it.fails('N6 startTimes on today leaves out the times already over; other days run 5:00 am to 10:30 pm', () => {
    const today = startTimes(TODAY, TODAY, 600);
    expect(today[0]).toBe(630);
    expect(today.every((m) => m > 600)).toBe(true);
    const other = startTimes('2026-10-19' as DateISO, TODAY, 600);
    expect(other[0]).toBe(300);
    expect(other[other.length - 1]).toBe(1350);
  });
});

describe('R-845 the week calendar past day 31', () => {
  it.fails('S5 dayGrid far cells: a day past today + 31 has no free cell, the last bookable day keeps them', () => {
    const far = S.dayGrid('2026-11-18' as DateISO, [rohit], [], TODAY, 600);
    expect(far.length).toBeGreaterThan(0);
    expect(far.every((r) => (r.cells[0]!.kind as string) === 'far')).toBe(true);
    const last = S.dayGrid('2026-11-17' as DateISO, [rohit], [], TODAY, 600);
    expect(last.some((r) => (r.cells[0]!.kind as string) === 'far')).toBe(false);
  });
});
