/**
 * R-845 (C-85): the "Book personal training" sheet offers days that can really be booked, whatever week the page
 * shows: never a day that is over (or today after its last start time), never more than 31 days ahead, never an
 * empty list. Far days read "More than 31 days ahead" in the week calendar.
 *
 * Written first (G3) as expected-to-fail; plain tests since the build (G4).
 */
import { describe, expect, it } from 'vitest';

import * as S from '../../src/crm/logic/trainerSchedule';
import { addDays, type DateISO } from '../../src/crm/logic/dates';
import type { TrainerProfile } from '../../src/crm/logic/trainerSchedule';

const { bookDays, sheetDay, startTimes } = S;

// Saturday 17 Oct 2026, 10:00 am. This week starts Monday 12 Oct; today + 31 is Tuesday 17 Nov.
const TODAY = '2026-10-17' as DateISO;
const THIS_WEEK = '2026-10-12' as DateISO;
const week = (monday: DateISO) => S.weekDays(monday);
const days = (from: DateISO, n: number) => Array.from({ length: n }, (_, i) => addDays(from, i));

const rohit: TrainerProfile = { id: 'st-rohit', name: 'Rohit Sharma', teaches: null, hours: {}, photo: null } as unknown as TrainerProfile;

describe('R-845 the days the Book sheet offers', () => {
  it('S1 past week: today and the next 6 days', () => {
    expect(bookDays(week(addDays(THIS_WEEK, -7)), TODAY, 600)).toEqual(days(TODAY, 7));
  });

  it('S2 past week from the calendar button: the same 7 days, not today alone', () => {
    const list = bookDays(week(addDays(THIS_WEEK, -21)), TODAY, 600);
    expect(list).toHaveLength(7);
    expect(list[0]).toBe(TODAY);
  });

  it('S3 this week keeps today..Sunday', () => {
    const wed = '2026-10-14' as DateISO;
    expect(bookDays(week(THIS_WEEK), wed, 600)).toEqual(days(wed, 5));
  });

  it('S4 straddling week is cut at 31 days', () => {
    expect(bookDays(week('2026-11-16' as DateISO), TODAY, 600)).toEqual(['2026-11-16', '2026-11-17']);
  });

  it('S5 far week: today and the next 6 days', () => {
    expect(bookDays(week(addDays(THIS_WEEK, 42)), TODAY, 600)).toEqual(days(TODAY, 7));
  });

  it('N2 late Sunday offers next week, never an empty list', () => {
    const sun = '2026-10-18' as DateISO;
    expect(bookDays(week(THIS_WEEK), sun, 1360)).toEqual(days('2026-10-19' as DateISO, 7));
    // 10:29 pm: the 10:30 pm start is still ahead, so Sunday stays.
    expect(bookDays(week(THIS_WEEK), sun, 1349)).toEqual([sun]);
  });

  it('N1 never empty, never a day that is over or past day 31 (10 weeks back to 10 ahead, several times of day)', () => {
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
  it('S7 sheetDay keeps a bookable chosen day', () => {
    const offered = days('2026-10-19' as DateISO, 7);
    expect(sheetDay(offered, '2026-10-22' as DateISO)).toBe('2026-10-22');
  });

  it('N5 sheetDay drops a day no longer offered (sheet left open past midnight)', () => {
    const offered = days('2026-10-18' as DateISO, 1);
    expect(sheetDay(offered, TODAY)).toBe('2026-10-18');
  });

  it('N6 startTimes on today leaves out the times already over; other days run 5:00 am to 10:30 pm', () => {
    const today = startTimes(TODAY, TODAY, 600);
    expect(today[0]).toBe(630);
    expect(today.every((m) => m > 600)).toBe(true);
    const other = startTimes('2026-10-19' as DateISO, TODAY, 600);
    expect(other[0]).toBe(300);
    expect(other[other.length - 1]).toBe(1350);
  });
});

describe('R-845 the week calendar past day 31', () => {
  it('S5 dayGrid far cells: a day past today + 31 has no free cell, the last bookable day keeps them', () => {
    const far = S.dayGrid('2026-11-18' as DateISO, [rohit], [], TODAY, 600);
    expect(far.length).toBeGreaterThan(0);
    expect(far.every((r) => r.cells[0]!.kind === 'far')).toBe(true);
    const last = S.dayGrid('2026-11-17' as DateISO, [rohit], [], TODAY, 600);
    expect(last.some((r) => r.cells[0]!.kind === 'far')).toBe(false);
  });
});

// R-845 G5 feel review (3 Dec 2026): the line above the grid said "Tap a free time to book." on a day past day 31,
// where no time can be tapped. The line now says why nothing can be booked: past day 31, over, or no free time.
describe('R-845 the line above the day grid', () => {
  const line = (day: string, nowMin = 600) => S.dayLine(day as DateISO, 0, S.dayGrid(day as DateISO, [rohit], [], TODAY, nowMin), TODAY);
  it('a day past day 31 says when booking opens, never "Tap a free time"', () => {
    expect(line('2026-11-18')).toBe('Wednesday: More than 31 days ahead. You can book up to 31 days ahead.');
  });
  it('a day that is over says so', () => {
    expect(line('2026-10-16')).toBe('Friday: No bookings. This day is over.');
  });
  it('today after the last time: no free time left', () => {
    expect(line(TODAY, 23 * 60)).toBe('Saturday: No bookings. No free times left today.');
  });
  // Code review (high), 3 Dec 2026: a later half hour the trainer does not work ('off') still means none left today.
  it.fails('today with only past and off times left: no free times left today', () => {
    const rows: S.GridRow[] = [{ min: 1260, cells: [{ kind: 'past' }] }, { min: 1290, cells: [{ kind: 'off' }] }];
    expect(S.dayLine(TODAY, 2, rows, TODAY)).toBe('Saturday: 2 bookings. No free times left today.');
  });
  it('a day with free times keeps "Tap a free time to book."', () => {
    expect(line('2026-11-17')).toBe('Tuesday: No bookings. Tap a free time to book.');
  });
});
