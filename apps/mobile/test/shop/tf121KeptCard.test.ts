/**
 * TF-121 (20 Dec 2026): the phone keeps the answer the Gym tab's "My membership" card shows, whichever read keeps it.
 *
 * The phone test U1014 (offline stage) went red on some runs: with the internet off, the declined card never showed
 * "No internet. As of ...". The card kept the QA build's made-up "declined" answer, but the gym reminders' read
 * (syncGymReminders, run on every Gym tab visit) kept the server's own answer (NO_PHONE for the QA member) over it.
 * Offline, a kept NO_PHONE is dropped as stale (R-917), so the card left the online card up with no kept line.
 * The syncGymReminders cases below use only files that exist before the fix, so they fail on the bug itself.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
const api = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => api.plan,
  apiClaimPhone: async () => null,
  apiFindGyms: async () => null,
}));

import { clockTime } from '@/lib/date';
import { setQaFind } from '@/shop/findGymApi';
import { setGymNotificationsForTest, syncGymReminders } from '@/shop/gymReminders';
import { useGymShop } from '@/shop/gymStore';
import * as membership from '@/shop/membership';
import { keptLine, membershipFromRow, membershipView, staleAfterVerify, type MembershipAnswer } from '@/shop/membership';
import { readKeptMembership } from '@/shop/membershipKept';
import { setQaMembership } from '@/shop/membershipQa';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

const GYM = 'QA Test Gym';
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: GYM, joinCode: 'ABC123', name: 'Riya QA', brand: null };
// What the gym's server says for the QA member after the made-up "found" verify (it never heard of the verify).
const NO_PHONE: MembershipAnswer = { ok: false, problem: 'NO_PHONE', gymName: GYM };
const RUNNING = membershipFromRow({
  ok: true,
  gymName: GYM,
  memberName: 'Riya',
  day: '2026-12-20',
  current: { planName: 'Monthly', startsOn: '2026-12-01', endsOn: '2027-01-15', ptSessions: null, ptUsed: 0, trainer: null },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 3,
})!;
const quietNotifications = {
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: async () => [],
  cancelScheduledNotificationAsync: async () => undefined,
  scheduleNotificationAsync: async () => undefined,
  setNotificationChannelAsync: async () => undefined,
};
const SRC = join(__dirname, '../../src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

/** The card's offline rule: a kept copy it may show (not a stale NO_PHONE), and its line. */
async function offlineCard(): Promise<{ title: string; line: string } | null> {
  const kept = await readKeptMembership(LINK.memberId);
  if (!kept || staleAfterVerify(kept.answer)) return null;
  return { title: membershipView(kept.answer).title, line: keptLine(kept.at, kept.at, clockTime) };
}

beforeEach(() => {
  mem.clear();
  setQaMembership({ mship: 'off' }, true);
  setQaFind({ find: 'off' });
  setGymNotificationsForTest(quietNotifications);
  usePhonePrefs.setState({ gymRemindersOn: true });
  useGymShop.setState({ link: LINK });
  api.plan = { ok: true, data: NO_PHONE };
});
afterEach(() => {
  setQaMembership({ mship: 'off' }, true);
  setQaFind({ find: 'off' });
});

describe('TF-121 the gym reminders read keeps what the card shows', () => {
  it('QA declined, server NO_PHONE: the phone keeps the declined card, so offline it shows with "No internet. As of"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await syncGymReminders();
    const card = await offlineCard();
    expect(card).not.toBeNull();
    expect(card!.title).toBe(`${GYM} could not accept your request`);
    expect(card!.line).toMatch(/^No internet\. As of .+ today\.$/);
  });

  it('QA waiting and no plan are kept the same way (the same cause, the same fix)', async () => {
    setQaMembership({ mship: 'waiting' }, true);
    await syncGymReminders();
    expect((await offlineCard())?.title).toBe(`Waiting for ${GYM} to confirm`);
    setQaMembership({ mship: 'noplan' }, true);
    await syncGymReminders();
    expect((await offlineCard())?.title).toBe('No plan yet');
  });

  it('NEGATIVE: no made-up answer (a store build): the server answer is kept unchanged', async () => {
    api.plan = { ok: true, data: RUNNING };
    await syncGymReminders();
    const kept = await readKeptMembership(LINK.memberId);
    expect(kept?.answer.ok && kept.answer.current?.planName).toBe('Monthly');
    expect(kept?.answer.ok && kept.answer.current?.endsOn).toBe('2027-01-15');
    // And a real NO_PHONE stays a NO_PHONE (never shown offline), as before.
    api.plan = { ok: true, data: NO_PHONE };
    await syncGymReminders();
    expect(staleAfterVerify((await readKeptMembership(LINK.memberId))!.answer)).toBe(true);
  });

  it('NEGATIVE: offline (no answer) keeps what the phone had', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await syncGymReminders();
    const before = mem.get(membership.MEMBERSHIP_STORAGE_KEY);
    api.plan = { ok: false, error: { kind: 'offline' } };
    await syncGymReminders();
    expect(mem.get(membership.MEMBERSHIP_STORAGE_KEY)).toBe(before);
  });
});

describe('TF-121 one rule for the answer shown and kept (membershipShownFrom)', () => {
  const base = { qa: null, passStandIn: false, found: null, memberName: 'Riya QA', today: '2026-12-20' };
  it('a made-up answer wins over the server', () => {
    const qa: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM, joinDeclined: { at: null } };
    expect(membership.membershipShownFrom(NO_PHONE, { ...base, qa })).toBe(qa);
  });
  it('the "found" stand-in turns NO_PHONE into the stand-in plan', () => {
    const a = membership.membershipShownFrom(NO_PHONE, { ...base, found: { endsOn: null } });
    expect(a.ok && a.current?.planName).toBe(membership.QA_FOUND_PLAN_NAME);
  });
  it('NEGATIVE: nothing set (a store build): the server answer comes back as it is', () => {
    expect(membership.membershipShownFrom(RUNNING, base)).toBe(RUNNING);
    expect(membership.membershipShownFrom(NO_PHONE, base)).toBe(NO_PHONE);
  });
});

describe('TF-121 every writer uses the rule; online shows no "No internet" line', () => {
  it('the card, the reminders and the plan-ends card keep membershipShown', () => {
    expect(read('shop/MembershipCard.tsx')).toContain('const answer = membershipShown(r.data, link);');
    expect(read('shop/gymReminders.ts')).toContain("(await import('./membershipShown')).membershipShown(plan.data, link)");
    expect(read('shop/PlanEndsCard.tsx')).toContain('membershipShown(r.data, link)');
  });
  it('NEGATIVE (online): a fresh answer is drawn with keptAt null, and the line needs a kept copy', () => {
    const card = read('shop/MembershipCard.tsx');
    expect(card).toContain('setShown({ answer, keptAt: null });');
    // R-1287: the words come from a kept copy only (membershipPlace.ts; its empty place may stay).
    expect(card).toContain('const ageWords = shown?.keptAt != null ? keptLine(shown.keptAt, Date.now(), clockTime) : null;');
    expect(card).toContain("const age = place.ageLine === 'words' ? ageWords : null;");
    // The declined card's own words never say "No internet".
    const declined: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: GYM, joinDeclined: { at: null } };
    const v = membershipView(declined);
    expect([v.title, v.when ?? '', ...v.lines].join(' ')).not.toMatch(/No internet/);
  });
  it('the offline branches say which one ran, with no member data', () => {
    const card = read('shop/MembershipCard.tsx');
    expect(card).toContain('[gym] membership offline: kept line shown');
    expect(card).toContain('[gym] membership offline: left as it is');
  });
});
