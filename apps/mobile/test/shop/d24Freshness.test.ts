/**
 * R-763 (fix queue D-24): gym reminders and gym cards act only on a fresh copy of what the gym said.
 * One rule (src/lib/freshness.ts) for every reader of a kept gym copy:
 *  - a reminder about the plan, a visit, personal training or the offer is set only for a morning
 *    the last read can vouch for (48 hours); birthday, one year and welcome are calendar facts;
 *  - the background check reads the gym again when the copy is old (6 hours, or before the 9:30
 *    reminders), waits 3 hours after any try, and only once the stores have loaded;
 *  - the background job runs while either gym switch is on, and never shows a message with
 *    messages off;
 *  - the busy card's copy is too old after 30 minutes and is asked again at most every 5 minutes;
 *  - the plan-ends and offer cards show a kept copy only under 48 hours old;
 *  - FAMILY GUARD: every source file that reads a kept gym copy goes through the rule, or is on
 *    the allow-list below with its reason.
 * Design: docs/designs/R-763.md.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// react-native and async-storage are ONE file in vitest.config.ts (the native stub), so both stand-ins must be the
// same object: two different ones replace each other, and the stores then load without their phone storage.
// Platform sides: the reminders and the background job are Android only (docs/ios/PARITY.yaml).
const { mem, fakeRN } = vi.hoisted(() => {
  const mem = new Map<string, string>();
  const fakeRN = {
    default: {
      getItem: async (k: string) => mem.get(k) ?? null,
      setItem: async (k: string, v: string) => void mem.set(k, v),
      removeItem: async (k: string) => void mem.delete(k),
    },
    Platform: { OS: 'android' as string, select: (o: Record<string, unknown>) => o.android ?? o.default },
    AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
  };
  return { mem, fakeRN };
});
vi.mock('@react-native-async-storage/async-storage', () => fakeRN);
vi.mock('react-native', () => fakeRN);

const api = vi.hoisted(() => ({ calls: [] as string[], offer: null as unknown }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => {
    api.calls.push('member_auto_reminders');
    return { ok: false, error: { kind: 'offline' } };
  },
  apiMembership: async () => {
    api.calls.push('member_membership');
    return { ok: false, error: { kind: 'offline' } };
  },
  apiOffers: async () => {
    api.calls.push('member_offers');
    return api.offer ?? { ok: false, error: { kind: 'offline' } };
  },
}));

import { autoAnswerFromRow, planGymReminders, type PlanInput } from '@/shop/autoReminders';
import { useGymShop } from '@/shop/gymStore';
import { GYM_REMINDERS_KEY, GYM_REMINDERS_TRIED_KEY, setGymNotificationsForTest } from '@/shop/gymReminders';
import type { GymBusy } from '@/shop/gymBusy';
import { OFFER_KEPT_KEY, offersFromRow } from '@/shop/offer';
import { MEMBERSHIP_STORAGE_KEY, membershipFromRow, type MembershipAnswer } from '@/shop/membership';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

// The rule's own module and the new exports arrive with the build; loaded by name so this file
// runs (as expected-to-fail) before they exist.
const FRESHNESS = '@/lib/freshness';
const AUTO = '@/shop/autoReminders';
const REM = '@/shop/gymReminders';
const NOTICES = '@/shop/noticeAlerts';
const BUSY = '@/shop/gymBusySync';
type Fresh = {
  FRESH: { busyNow: number; gymFacts: number };
  REFRESH_GYM_FACTS_MS: number;
  RETRY_GYM_FACTS_MS: number;
  isFresh: (readAt: number | null | undefined, now: number, maxAgeMs: number) => boolean;
};
const fresh = async (): Promise<Fresh> => (await import(/* @vite-ignore */ FRESHNESS)) as Fresh;

const H = 3_600_000;
const NOW = new Date(2026, 9, 23, 8, 0);
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: "RAM'S FITNESS", joinCode: 'ABC123', name: 'Asha', brand: null };
const planRow = {
  ok: true,
  gymName: "RAM'S FITNESS",
  memberName: 'Asha',
  day: '2026-10-23',
  current: { planName: 'Monthly', startsOn: '2026-09-25', endsOn: '2026-10-24', ptSessions: null, ptUsed: 0, trainer: null },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 2,
};
const autoRow = {
  ok: true,
  settings: {
    plan_ends_soon: { on: true, days: [7, 3] },
    plan_ends_today: { on: true },
    plan_ended: { on: true, days: [1, 7] },
    miss_you: { on: true, days: [14] },
    birthday: { on: true },
  },
  birthday: '11-10',
  joinedOn: null,
  lastVisitOn: '2026-10-05',
};
const auto = autoAnswerFromRow(autoRow)!;
const plan = membershipFromRow(planRow) as MembershipAnswer;
type ReadAt = { plan: number | null; dates: number | null; offer: number | null };
const input = (readAt?: ReadAt): PlanInput =>
  ({ now: NOW, memberId: 'm1', gymName: "RAM'S FITNESS", settings: auto.settings, membership: plan, dates: auto.dates, offer: null, sent: {}, readAt }) as PlanInput;
const kinds = (o: PlanInput) => planGymReminders(o).reminders.map((r) => `${r.day} ${r.kase}`);

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterAll(() => vi.useRealTimers());

describe('R-763 the one freshness rule', () => {
  it('isFresh: missing is old; inside the age is fresh; past it is old; far in the future is old', async () => {
    const { isFresh, FRESH } = await fresh();
    const now = NOW.getTime();
    expect(isFresh(null, now, H)).toBe(false);
    expect(isFresh(undefined, now, H)).toBe(false);
    expect(isFresh(now - 59 * 60_000, now, H)).toBe(true);
    expect(isFresh(now - H, now, H)).toBe(true);
    expect(isFresh(now - H - 1, now, H)).toBe(false);
    expect(isFresh(now + 60_000, now, H)).toBe(true);
    expect(isFresh(now + 10 * 60_000, now, H)).toBe(false);
    expect(FRESH.busyNow).toBe(30 * 60_000);
    expect(FRESH.gymFacts).toBe(48 * H);
  });
});

describe('R-763 gym reminders follow the age of what the gym said', () => {
  it('with no read times given (the old whole-horizon plan), the later "plan ended" is set', () => {
    expect(kinds(input())).toContain('2026-10-25 plan_ended');
  });

  it('read an hour ago: tomorrow\'s "ends today" and today\'s "we miss you" are set; mornings past 48 hours are not', () => {
    const t = NOW.getTime() - H;
    expect(kinds(input({ plan: t, dates: t, offer: t }))).toEqual(['2026-10-23 miss_you', '2026-10-24 plan_ends_today', '2026-11-10 birthday']);
  });

  it('the plan read 3 days ago: no plan, visit or training reminder at all; the birthday stays', () => {
    const t = NOW.getTime();
    const out = planGymReminders(input({ plan: t - 72 * H, dates: t - H, offer: t - H }));
    expect(out.reminders.map((r) => `${r.day} ${r.kase}`)).toEqual(['2026-11-10 birthday']);
    // Not written as sent: a fresh read can still set it.
    expect(out.sent['away:2026-10-05:m1']).toBeUndefined();
  });

  it('the last visit read 3 days ago: "we miss you" waits for a fresh read; the plan reminders stand', () => {
    const t = NOW.getTime();
    expect(kinds(input({ plan: t - H, dates: t - 72 * H, offer: t - H }))).toEqual(['2026-10-24 plan_ends_today', '2026-11-10 birthday']);
  });

  it('which kept fact each reminder depends on (offer reminders follow the offer copy)', async () => {
    const { FACTS_OF } = (await import(/* @vite-ignore */ AUTO)) as { FACTS_OF: Record<string, readonly string[]> };
    expect(FACTS_OF).toEqual({
      plan_ends_today: ['plan'],
      plan_ends_soon: ['plan'],
      plan_ended: ['plan'],
      pt_low: ['plan'],
      miss_you: ['plan', 'dates'],
      offer_reward: ['offer'],
      offer_ending: ['offer'],
      offer_near: ['offer'],
    });
  });

  it('when the background reads the gym again', async () => {
    const { gymFactsNeedRefresh } = (await import(/* @vite-ignore */ AUTO)) as {
      gymFactsNeedRefresh: (readAt: number | null, now: Date, triedAt: number | null) => boolean;
    };
    const at = (h: number, m = 0) => new Date(2026, 9, 23, h, m);
    // Never read, or read 7 hours ago: yes. Read 2 hours ago at noon: no.
    expect(gymFactsNeedRefresh(null, at(12), null)).toBe(true);
    expect(gymFactsNeedRefresh(at(5).getTime(), at(12), null)).toBe(true);
    expect(gymFactsNeedRefresh(at(10).getTime(), at(12), null)).toBe(false);
    // Before the 9:30 reminders: a copy from before 6:30 is read again; one from 6:45 is not.
    expect(gymFactsNeedRefresh(at(5).getTime(), at(7), null)).toBe(true);
    expect(gymFactsNeedRefresh(at(6, 45).getTime(), at(7), null)).toBe(false);
    // A read time in the future (the clock moved back): read again.
    expect(gymFactsNeedRefresh(at(14).getTime(), at(12), null)).toBe(true);
    // Tried an hour ago (it failed): wait 3 hours after any try.
    expect(gymFactsNeedRefresh(at(1).getTime(), at(12), at(11).getTime())).toBe(false);
    expect(gymFactsNeedRefresh(at(1).getTime(), at(12), at(8, 59).getTime())).toBe(true);
  });
});

describe('R-763 the background check reads the gym for the reminders', () => {
  const fake = {
    AndroidImportance: { DEFAULT: 3 },
    SchedulableTriggerInputTypes: { DATE: 'date' },
    getAllScheduledNotificationsAsync: async () => [],
    cancelScheduledNotificationAsync: async () => undefined,
    scheduleNotificationAsync: async () => undefined,
    setNotificationChannelAsync: async () => undefined,
  };
  const keep = (ageH: number) => {
    const at = Date.now() - ageH * H;
    mem.set(MEMBERSHIP_STORAGE_KEY, JSON.stringify({ memberId: 'm1', answer: planRow, at }));
    mem.set(GYM_REMINDERS_KEY, JSON.stringify({ memberId: 'm1', answer: autoRow, at }));
  };
  const run = async () => ((await import(/* @vite-ignore */ REM)) as { refreshGymRemindersIfOld: () => Promise<void> }).refreshGymRemindersIfOld();

  beforeEach(() => {
    mem.clear();
    api.calls = [];
    vi.setSystemTime(new Date(2026, 9, 23, 12, 0));
    setGymNotificationsForTest(fake);
    usePhonePrefs.setState({ gymRemindersOn: true });
    useGymShop.setState({ link: LINK });
  });
  afterAll(() => vi.setSystemTime(NOW));

  it('a copy 7 hours old is read again; one an hour old is not', async () => {
    keep(7);
    await run();
    expect(api.calls).toEqual(['member_auto_reminders', 'member_membership']);
    api.calls = [];
    mem.clear();
    keep(1);
    await run();
    expect(api.calls).toEqual([]);
  });

  it('review fix: a kept offer is read again with the rest, and kept fresh, so "offer ending" keeps coming', async () => {
    const offerRow = { ok: true, gymName: "RAM'S FITNESS", offer: null, me: null, canJoin: 'NONE' };
    keep(1);
    mem.set(OFFER_KEPT_KEY, JSON.stringify({ memberId: 'm1', answer: offerRow, at: Date.now() - 7 * H }));
    api.offer = { ok: true, data: offersFromRow(offerRow) };
    await run();
    expect(api.calls).toEqual(['member_offers', 'member_auto_reminders', 'member_membership']);
    expect((JSON.parse(mem.get(OFFER_KEPT_KEY)!) as { at: number }).at).toBe(Date.now());
    // Fresh offer, fresh plan: nothing is asked.
    api.calls = [];
    mem.delete(GYM_REMINDERS_TRIED_KEY);
    await run();
    expect(api.calls).toEqual([]);
    api.offer = null;
  });

  it('a failed read waits 3 hours before the next try', async () => {
    keep(7);
    await run();
    expect(api.calls).toHaveLength(2);
    api.calls = [];
    vi.setSystemTime(new Date(2026, 9, 23, 13, 0));
    await run();
    expect(api.calls).toEqual([]);
    vi.setSystemTime(new Date(2026, 9, 23, 15, 1));
    await run();
    expect(api.calls).toHaveLength(2);
  });

  it('nothing is asked with the reminders switch off, with no gym, or with no notifications (iPhone)', async () => {
    keep(7);
    usePhonePrefs.setState({ gymRemindersOn: false });
    await run();
    useGymShop.setState({ link: null });
    usePhonePrefs.setState({ gymRemindersOn: true });
    await run();
    useGymShop.setState({ link: LINK });
    setGymNotificationsForTest(null);
    await run();
    expect(api.calls).toEqual([]);
  });

  it('platform sides: on iPhone nothing is read or set; on Android the old copy is read again', async () => {
    keep(7);
    fakeRN.Platform.OS = 'ios';
    setGymNotificationsForTest(undefined);
    await run();
    expect(api.calls).toEqual([]);
    fakeRN.Platform.OS = 'android';
    setGymNotificationsForTest(fake);
    await run();
    expect(api.calls).toEqual(['member_auto_reminders', 'member_membership']);
  });

  it('the background job runs while either gym switch is on', async () => {
    const { noticeTaskWanted } = (await import(/* @vite-ignore */ NOTICES)) as { noticeTaskWanted: (g: boolean, m: boolean, r?: boolean) => boolean };
    expect(noticeTaskWanted(true, false, true)).toBe(true);
    expect(noticeTaskWanted(true, true, false)).toBe(true);
    expect(noticeTaskWanted(true, false, false)).toBe(false);
    expect(noticeTaskWanted(false, true, true)).toBe(false);
  });
});

describe('R-763 the busy card', () => {
  it('a copy older than 30 minutes is asked again, at most every 5 minutes', async () => {
    const { gymBusyAskAgain } = (await import(/* @vite-ignore */ BUSY)) as {
      gymBusyAskAgain: (keptAt: number | null, lastAskAt: number, now: number) => boolean;
    };
    const now = NOW.getTime();
    expect(gymBusyAskAgain(now - 10 * 60_000, 0, now)).toBe(false);
    expect(gymBusyAskAgain(now - 31 * 60_000, 0, now)).toBe(true);
    expect(gymBusyAskAgain(now - 31 * 60_000, now - 2 * 60_000, now)).toBe(false);
    expect(gymBusyAskAgain(now - 31 * 60_000, now - 5 * 60_000, now)).toBe(true);
    expect(gymBusyAskAgain(null, 0, now)).toBe(false);
  });

  it('review fix: after asking again, a new level shows, "hidden" hides, no answer keeps the old one (never drawn)', async () => {
    const { afterAskAgain } = await import('@/shop/gymBusySync');
    const old = { level: 'quiet' } as unknown as GymBusy;
    const fresh = { level: 'busy' } as unknown as GymBusy;
    expect(afterAskAgain({ kind: 'busy', busy: fresh }, old)).toBe(fresh);
    expect(afterAskAgain({ kind: 'hidden' }, old)).toBeNull();
    expect(afterAskAgain({ kind: 'keep' }, old)).toBe(old);
    // The card: one ask at a time, its answer is not dropped by the next tick, and the old level is not drawn.
    const card = readFileSync(join(SRC, 'shop', 'GymBusyCard.tsx'), 'utf8');
    expect(card).toMatch(/afterAskAgain\(r, shown\)/);
    expect(card).toMatch(/asking\.current/);
    expect(card).not.toMatch(/setCrowd\(peekGymBusy\(link\)\)/);
    expect(card).toMatch(/if \(!crowd \|\| stale\) return null;/);
  });
});

// ---------------------------------------------------------------- the family guard
const SRC = join(__dirname, '..', '..', 'src');
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return files(p);
    return /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
/** Reading a kept gym copy: the plan, the reminder settings and dates, the offer, how busy. */
const READS = /readKeptMembership\(|readKeptOffer\(|OFFER_KEPT_KEY|GYM_REMINDERS_KEY\b|MEMBERSHIP_STORAGE_KEY|peekGymBusy\(|lastGymBusy\(/;
/** Allowed without the rule, each with its reason. */
const ALLOWED: Record<string, string> = {
  'shop/membershipKept.ts': 'the kept plan reader itself (returns the read time)',
  'shop/offerActions.ts': 'the kept offer reader itself (returns the read time)',
  'shop/offer.ts': 'names the offer key',
  'shop/membership.ts': 'names the plan key',
  'shop/gymActions.ts': 'deletes the kept plan when the member leaves the gym',
  'shop/MembershipCard.tsx': 'labels a kept copy "as of" and hides its panels',
  'shop/BringFriendCard.tsx': 'reward line from the same copy My membership refreshes on the same tab',
  'plan/planSync.ts': 'uses the kept plan only with no gym copy; stale is never in the member\'s favour',
  'tracker/phone/widgets.ts': 'the "Gym right now" widget labels the age of what it shows',
  'onboarding/eraseDevice.ts': 'deletes the copies',
  'shop/deskAskFront.ts': 'R-1082: the kept copy only says a desk request waits; the answer it acts on is a fresh server read',
  'shop/InviteScreen.tsx': 'R-1131 F477: the kept copy only says a desk request waits; the answer it acts on is a fresh server read',
  'onboarding/gymFirstApi.ts': 'R-1131 F477: replaces a kept "your request waits" with a fresh server read; nothing is shown from it',
};

describe('R-763 family guard: every reader of a kept gym copy uses the one rule', () => {
  it('each file that reads a kept gym copy imports lib/freshness, or is allowed with a reason', () => {
    const bad: string[] = [];
    for (const f of files(SRC)) {
      const rel = relative(SRC, f).split(sep).join('/');
      if (rel === 'lib/freshness.ts') continue;
      const text = readFileSync(f, 'utf8');
      if (!READS.test(text)) continue;
      if (ALLOWED[rel]) continue;
      if (!/from '@\/lib\/freshness'/.test(text)) bad.push(rel);
    }
    expect(bad).toEqual([]);
  });

  it('the reminders are planned with each kept copy\'s read time', () => {
    const text = readFileSync(join(SRC, 'shop', 'gymReminders.ts'), 'utf8');
    const call = text.slice(text.indexOf('planGymReminders({'), text.indexOf('});', text.indexOf('planGymReminders({')));
    expect(call).toMatch(/readAt:/);
  });

  it('the plan-ends and offer cards check the kept copy against FRESH.gymFacts; the busy card against FRESH.busyNow', () => {
    for (const f of ['PlanEndsCard.tsx', 'OfferCard.tsx']) expect(readFileSync(join(SRC, 'shop', f), 'utf8')).toMatch(/FRESH\.gymFacts/);
    expect(readFileSync(join(SRC, 'shop', 'gymBusySync.ts'), 'utf8')).toMatch(/FRESH\.busyNow/);
  });
});
