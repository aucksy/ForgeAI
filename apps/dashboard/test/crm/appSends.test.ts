/** R-1392 (openspec not-twice-in-sight, D1): does the member's own app send the same message by itself? Each row of the table. */
import { describe, expect, it } from 'vitest';

import { appSends } from '../../src/crm/logic/appSends';
import { defaultReminderSettings, type ReminderSettings } from '../../src/crm/logic/autoReminders';
import type { MemberView } from '../../src/crm/types';

const TODAY = '2026-10-17';
const REACH = new Set(['m1']);
const rules = (over: Partial<ReminderSettings> = {}): ReminderSettings => ({
  ...defaultReminderSettings(),
  plan_ends_soon: { on: true, days: [3, 1] },
  plan_ends_today: { on: true, days: [] },
  plan_ended: { on: true, days: [7, 1] },
  birthday: { on: true, days: [] },
  ...over,
});
const off = { on: false, days: [] };
/** A running plan with `left` days to go. */
const running = (left: number, over: Partial<MemberView> = {}): MemberView =>
  ({
    member: { id: 'm1' },
    current: { endsOn: `2026-10-${17 + left}` },
    coversUntil: `2026-10-${17 + left}`,
    state: 'expiring',
    daysRemaining: left,
    renewsOn: null,
    bookedUntil: null,
    ...over,
  }) as unknown as MemberView;
/** A plan that ended `since` days ago. */
const ended = (since: number): MemberView => running(-since, { coversUntil: null, state: 'expired' });

describe('appSends', () => {
  it('a plan that ends: a reminder day is still to come, or the last day itself', () => {
    expect(appSends('ending', running(3), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ending', running(0), rules(), REACH, TODAY)).toBe(true);
    const soonOnly = rules({ plan_ends_today: off });
    expect(appSends('ending', running(1), soonOnly, REACH, TODAY)).toBe(true);
    expect(appSends('ending', running(0), soonOnly, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules({ plan_ends_today: off, plan_ends_soon: off }), REACH, TODAY)).toBe(false);
    // Only the last day is on.
    expect(appSends('ending', running(5), rules({ plan_ends_soon: off }), REACH, TODAY)).toBe(true);
  });

  it('a later plan is booked: the phone sends none', () => {
    expect(appSends('ending', running(3, { bookedUntil: '2026-11-30' }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { renewsOn: '2026-10-21' }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { coversUntil: '2026-11-20', daysRemaining: 34 }), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3, { current: null }), rules(), REACH, TODAY)).toBe(false);
  });

  it('a plan that ended: a reminder day is today or still to come', () => {
    expect(appSends('ended', ended(1), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ended', ended(7), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('ended', ended(8), rules(), REACH, TODAY)).toBe(false);
    expect(appSends('ended', ended(1), rules({ plan_ended: off }), REACH, TODAY)).toBe(false);
    expect(appSends('ended', running(3), rules(), REACH, TODAY)).toBe(false);
  });

  it('a birthday follows its own switch', () => {
    expect(appSends('birthday', running(10), rules(), REACH, TODAY)).toBe(true);
    expect(appSends('birthday', running(10), rules({ birthday: off }), REACH, TODAY)).toBe(false);
  });

  it('every other message: never, because the panel cannot know it', () => {
    for (const kind of ['fees', 'away', 'welcome', 'anniversary'] as const) expect(appSends(kind, running(3), rules(), REACH, TODAY), kind).toBe(false);
  });

  it('not known, or the app does not reach this person: false', () => {
    expect(appSends('ending', running(3), null, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), undefined, REACH, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules(), null, TODAY)).toBe(false);
    expect(appSends('ending', running(3), rules(), new Set(['other']), TODAY)).toBe(false);
  });
});
