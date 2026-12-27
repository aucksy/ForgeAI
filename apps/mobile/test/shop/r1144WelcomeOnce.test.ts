/**
 * R-1144 (F599): his Preview phone showed "Welcome to Crispy Curves" again and again. The phone forgot that the welcome
 * came each time the member left the gym. One welcome for each gym on a phone; the other one-offs the same.
 * The phone's memory and the notifications module are stand-ins, as in gymReminders.test.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

const api = vi.hoisted(() => ({ auto: null as unknown, plan: null as unknown, /** While it is set, the gym's answer waits (a slow network). */ wait: null as Promise<void> | null, calls: [] as string[] }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => {
    api.calls.push('member_auto_reminders');
    await api.wait;
    return api.auto;
  },
  apiMembership: async () => {
    api.calls.push('member_membership');
    return api.plan;
  },
  // TF-121: the kept plan goes through membershipShown.ts, which loads findGymApi (it reads these at load).
  apiClaimPhone: async () => null,
  apiFindGyms: async () => null,
}));
// TF-121: membershipShown.ts reads the build's extra (the QA stand-ins); the unit lane has no native modules.
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));

// R-1132: the answers are kept for the account they were asked for (gymJob.ts); there is no database here: signed out.
// R-1208: the reminder of the workout offer asks it; not what this file is about.
vi.mock('@/shop/nearCheckInRun', () => ({ nearForReminder: async () => false }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => null }));

import { addDays, toISO } from '@/lib/date';
import { autoAnswerFromRow } from '@/shop/autoReminders';
import { useGymShop } from '@/shop/gymStore';
import {
  GYM_REMINDERS_SENT_KEY,
  GYM_REMINDER_STORAGE_KEYS,
  appJoinedOn,
  cancelGymReminders,
  forgetGymReminders,
  noteAppJoin,
  refreshGymReminders,
  setGymNotificationsForTest,
  syncGymReminders,
} from '@/shop/gymReminders';
import { membershipFromRow } from '@/shop/membership';
import { OFFER_KEPT_KEY } from '@/shop/offer';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

/** A stand-in for expo-notifications: what is set now. */
const set = new Map<string, { title: string; body: string; date: number; channelId: string; data: Record<string, unknown> }>();
const fake = {
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: async () => [...set.keys()].map((identifier) => ({ identifier })),
  cancelScheduledNotificationAsync: async (id: string) => {
    set.delete(id);
  },
  scheduleNotificationAsync: async (r: { identifier: string; content: { title: string; body: string; data: Record<string, unknown> }; trigger: { date: number; channelId: string } }) => {
    set.set(r.identifier, { title: r.content.title, body: r.content.body, date: r.trigger.date, channelId: r.trigger.channelId, data: r.content.data });
  },
  setNotificationChannelAsync: async () => undefined,
};

const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: "RAM'S FITNESS", joinCode: 'ABC123', name: 'Asha', brand: null };
const planRow = (over: Record<string, unknown> = {}) => ({
  ok: true,
  gymName: "RAM'S FITNESS",
  memberName: 'Asha',
  day: '2026-10-23',
  current: { planName: 'Monthly', startsOn: '2026-09-25', endsOn: '2026-10-24', ptSessions: null, ptUsed: 0, trainer: null },
  next: null,
  lastEndedOn: '2026-09-24',
  visitsThisMonth: 9,
  ...over,
});
const JOINED_ROW = { ok: true, settings: null, birthday: null, joinedOn: null, lastVisitOn: null };
const NO_PLAN = { ok: true, data: membershipFromRow({ error: 'NO_PHONE', gymName: "RAM'S FITNESS" }) };
const at = (day: number, hour: number) => vi.setSystemTime(new Date(2026, 9, day, hour, 0));
/** The mornings with a welcome set now. */
const welcomes = () => [...set].filter(([, v]) => v.body.startsWith('Welcome to ')).map(([id]) => id.replace('forgeai-gym-reminder-', '')).sort();
/** Android showed every alert whose time has passed: it holds it no more. */
const morningPassed = () => {
  for (const [id, v] of [...set]) if (v.date <= Date.now()) set.delete(id);
};
const join = async (over: Partial<typeof LINK> = {}) => {
  const link = { ...LINK, ...over };
  useGymShop.setState({ link });
  await noteAppJoin(link.memberId);
  await syncGymReminders();
};
const leave = async () => {
  useGymShop.setState({ link: null });
  await forgetGymReminders();
};

beforeAll(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  mem.clear();
  set.clear();
  at(20, 18);
  api.auto = { ok: true, data: autoAnswerFromRow(JOINED_ROW) };
  api.plan = NO_PLAN;
  api.wait = null;
  setGymNotificationsForTest(fake);
  usePhonePrefs.setState({ gymRemindersOn: true });
  useGymShop.setState({ link: null });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});

describe('R-1144: a gym welcomes a phone one time', () => {
  it('the first join: one welcome on the next free morning', async () => {
    await join();
    expect(welcomes()).toEqual(['2026-10-21']);
  });

  it('it came, then leave and join again: no second one', async () => {
    await join();
    at(21, 18);
    morningPassed();
    await leave();
    await join();
    expect(welcomes()).toEqual([]);
    // And not on the days after it.
    at(22, 18);
    await syncGymReminders();
    expect(welcomes()).toEqual([]);
  });

  it('it came, then a new member entry at the same gym: no second one', async () => {
    await join();
    at(21, 18);
    morningPassed();
    await leave();
    await join({ memberId: 'm2', memberKey: 'k2' });
    expect(welcomes()).toEqual([]);
  });

  it('leave before the morning: cancelled; the new join sets one', async () => {
    await join();
    await leave();
    expect(set.size).toBe(0);
    await join();
    expect(welcomes()).toEqual(['2026-10-21']);
  });

  // F599: at least 3 alerts, two of them on one day. One app may show one, whatever the hours of the joins are.
  it.each([
    ['early and in the evening, the same member entry', 6, 18, {}],
    ['early and in the evening, a new member entry', 6, 18, { memberId: 'm2', memberKey: 'k2' }],
    ['at noon and in the evening, the same member entry', 12, 18, {}],
    ['at noon and in the evening, a new member entry', 12, 18, { memberId: 'm2', memberKey: 'k2' }],
  ] as const)('two joins on one day, %s: one alert in all the days after it', async (_name, first, second, over) => {
    let shown = 0;
    const passed = () => {
      for (const [id, v] of [...set]) {
        if (v.date > Date.now()) continue;
        if (v.body.startsWith('Welcome to ')) shown++;
        set.delete(id);
      }
    };
    at(20, first);
    await join();
    at(20, second);
    passed();
    await leave();
    await join(over);
    for (const day of [21, 22, 23]) {
      at(day, 18);
      passed();
      await syncGymReminders();
    }
    expect(shown).toBe(1);
  });

  it('another gym welcomes the phone too, and the first gym never again', async () => {
    await join();
    at(21, 18);
    morningPassed();
    await leave();
    await join({ memberId: 'm9', memberKey: 'k9', gymId: 'g2', gymName: 'Gym Two' });
    expect(welcomes()).toEqual(['2026-10-22']);
    at(22, 18);
    morningPassed();
    await leave();
    await join();
    expect(welcomes()).toEqual([]);
  });

  it('a change of gym before the morning, then back: the first gym still gets its one welcome', async () => {
    await join();
    await join({ memberId: 'm9', memberKey: 'k9', gymId: 'g2', gymName: 'Gym Two' });
    expect(set.get('forgeai-gym-reminder-2026-10-21')!.body).toContain('Gym Two');
    at(22, 18);
    morningPassed();
    await join();
    expect(set.get('forgeai-gym-reminder-2026-10-23')!.body).toContain("RAM'S FITNESS");
  });

  it('leave, then join again before the forgetting is done: the new join day stays', async () => {
    await join();
    useGymShop.setState({ link: null });
    const forgetting = forgetGymReminders();
    await join();
    await forgetting;
    expect(welcomes()).toEqual(['2026-10-21']);
  });

  it('a slow read of the gym never holds the join day back (trainer sharing starts on it)', async () => {
    let answer = () => {};
    api.wait = new Promise<void>((done) => (answer = done));
    useGymShop.setState({ link: LINK });
    const reading = syncGymReminders();
    const noted = noteAppJoin('m1');
    for (let i = 0; i < 20; i++) await Promise.resolve();
    expect(await appJoinedOn('m1')).toBe('2026-10-20');
    answer();
    await Promise.all([reading, noted]);
    expect(await appJoinedOn('m1')).toBe('2026-10-20');
  });

  it('update from 0.86.0: what that app kept still counts, also after a leave and a new join', async () => {
    mem.set(GYM_REMINDERS_SENT_KEY, JSON.stringify({ memberId: 'm1', sent: { 'welcome:m1': '2026-10-20' } }));
    await join();
    expect(welcomes()).toEqual([]);
    await leave();
    await join({ memberId: 'm2', memberKey: 'k2' });
    expect(welcomes()).toEqual([]);
  });

  it('update from 0.86.0 and leave before the phone read the gym: the same member entry still counts', async () => {
    mem.set(GYM_REMINDERS_SENT_KEY, JSON.stringify({ memberId: 'm1', sent: { 'welcome:m1': '2026-10-20' } }));
    await leave();
    await join();
    expect(welcomes()).toEqual([]);
  });

  it('update from 0.86.0, leave, join as a new member entry, leave, and back as the first one: it still counts', async () => {
    mem.set(GYM_REMINDERS_SENT_KEY, JSON.stringify({ memberId: 'm1', sent: { 'welcome:m1': '2026-10-20' } }));
    await leave();
    await join({ memberId: 'm2', memberKey: 'k2' });
    await leave();
    await join();
    expect(welcomes()).toEqual([]);
  });

  it('a long-time member with a new phone gets no welcome', async () => {
    api.auto = { ok: true, data: autoAnswerFromRow({ ...JOINED_ROW, joinedOn: '2024-01-10' }) };
    await join();
    expect(welcomes()).toEqual([]);
  });
});

describe('R-1144: the other one-offs and the neighbours', () => {
  it('personal training running low: one time, also after a leave and a new join', async () => {
    api.auto = { ok: true, data: autoAnswerFromRow({ ...JOINED_ROW, settings: { pt_low: { on: true, days: [2] }, welcome: { on: false } } }) };
    const pt = { planName: 'Yearly', startsOn: '2026-08-01', endsOn: '2027-07-31', ptSessions: 10, ptUsed: 8, trainer: null };
    api.plan = { ok: true, data: membershipFromRow(planRow({ current: pt })) };
    const low = () => [...set.values()].filter((v) => v.body.startsWith('Personal training:')).length;
    await join();
    expect(low()).toBe(1);
    at(21, 18);
    morningPassed();
    await leave();
    await join();
    expect(low()).toBe(0);
  });

  it('extra days added: one time for a member entry; another person at the same gym gets their own', async () => {
    const today = toISO(new Date());
    const keepOffer = (memberId: string) =>
      mem.set(
        OFFER_KEPT_KEY,
        JSON.stringify({
          memberId,
          at: Date.now(),
          answer: {
            ok: true,
            gymName: "RAM'S FITNESS",
            canJoin: 'JOINED',
            offer: { id: 'o1', title: 'T', workouts: 10, windowDays: 30, rewardDays: 3, minMinutes: 20, minSets: 6, joinUntil: addDays(today, 30), countAppCheckins: true, open: true },
            me: { joinedOn: addDays(today, -20), windowEndsOn: addDays(today, 10), counted: 10, days: [], left: false, earned: true, given: true, givenDays: 3, newEnd: addDays(today, 60), undone: false },
          },
        }),
      );
    const added = () => [...set.values()].filter((v) => v.body.includes('extra days added')).length;
    api.auto = { ok: true, data: autoAnswerFromRow({ ...JOINED_ROW, settings: { welcome: { on: false } } }) };
    keepOffer('m1');
    await join();
    expect(added()).toBe(1);
    at(21, 18);
    morningPassed();
    await leave();
    keepOffer('m1');
    await join();
    expect(added()).toBe(0);
    await leave();
    keepOffer('m2');
    await join({ memberId: 'm2', memberKey: 'k2' });
    expect(added()).toBe(1);
  });

  it('the birthday comes back after a new join (it is not a one-off)', async () => {
    api.auto = { ok: true, data: autoAnswerFromRow({ ...JOINED_ROW, birthday: '11-10' }) };
    await join();
    await leave();
    expect(set.size).toBe(0);
    await join();
    expect(set.has('forgeai-gym-reminder-2026-11-10')).toBe(true);
  });

  it('leave keeps only the history; Erase all data removes every key', async () => {
    await join();
    at(21, 18);
    morningPassed();
    await leave();
    expect(GYM_REMINDER_STORAGE_KEYS.filter((k) => mem.has(k))).toEqual([GYM_REMINDERS_SENT_KEY]);
    // Nothing of the member is in it: the gym and the day.
    expect(JSON.parse(mem.get(GYM_REMINDERS_SENT_KEY)!)).toEqual({ gyms: { g1: { welcome: '2026-10-21' } } });
    await forgetGymReminders({ erase: true });
    expect(GYM_REMINDER_STORAGE_KEYS.filter((k) => mem.has(k))).toEqual([]);
  });

  it('the switch off before the morning, then on: it still comes', async () => {
    await join();
    usePhonePrefs.setState({ gymRemindersOn: false });
    await cancelGymReminders();
    expect(set.size).toBe(0);
    usePhonePrefs.setState({ gymRemindersOn: true });
    await refreshGymReminders();
    expect(welcomes()).toEqual(['2026-10-21']);
  });
});
