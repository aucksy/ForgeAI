/**
 * U1014 (change gym-card-offline-line): in a test build the gym reminders' read keeps the same "My membership" answer
 * the Gym tab card shows (the made-up answer, else the found or pass stand-in), so the offline card always has a usable
 * kept copy and shows "No internet. As of ...". Store builds keep the server answer unchanged.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

const api = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => api.plan,
}));

import { noteQaFound, setQaFind } from '@/shop/findGymApi';
import { useGymShop } from '@/shop/gymStore';
import { setGymNotificationsForTest, syncGymReminders } from '@/shop/gymReminders';
import { isJoinDeclined, membershipFromRow, membershipThisBuildShows, QA_FOUND_PLAN_NAME, staleAfterVerify, type MembershipAnswer } from '@/shop/membership';
import { keepMembership, readKeptMembership } from '@/shop/membershipKept';
import { qaMembershipAnswer, setQaMembership, setQaPassStandInBuild } from '@/shop/membershipQa';

const GYM = 'QA UAT Gym';
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: GYM, joinCode: 'QAGYM1', name: 'Asha Rao', brand: null };
// The test member's real server answer on the U1014 run (qa/uat-rel-r917-found.yaml lines 48 and 58).
const noPhone = (): MembershipAnswer => membershipFromRow({ error: 'NO_PHONE', gymName: GYM })!;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 23, 8, 0));
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  mem.clear();
  api.plan = { ok: true, data: noPhone() };
  setGymNotificationsForTest(null);
  useGymShop.setState({ link: LINK });
});
afterEach(() => {
  setQaMembership({ mship: 'off' }, true);
  setQaFind({ find: 'off' });
  setQaPassStandInBuild(false);
});

describe('U1014 his case: the reminders read keeps what this build shows', () => {
  it('made-up "declined" in a test build, the server says NO_PHONE: the kept copy is "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await syncGymReminders();
    const kept = await readKeptMembership('m1');
    expect(kept).not.toBeNull();
    expect(isJoinDeclined(kept!.answer)).toBe(true);
    // A kept NO_PHONE is thrown away offline (R-917), which is what hid "No internet. As of ...".
    expect(staleAfterVerify(kept!.answer)).toBe(false);
  });

  it('the race: the card keeps "declined", then the reminders read lands last: still "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await keepMembership('m1', qaMembershipAnswer(GYM)!);
    await syncGymReminders();
    expect(isJoinDeclined((await readKeptMembership('m1'))!.answer)).toBe(true);
  });
});

const passPlan = (): MembershipAnswer =>
  membershipFromRow({
    ok: true,
    gymName: GYM,
    memberName: 'Asha',
    day: '2026-10-23',
    current: { planName: 'QA pass stand-in: FITPASS', startsOn: '2026-10-01', endsOn: '2026-12-31' },
    next: null,
    lastEndedOn: null,
    visitsThisMonth: 3,
  })!;

describe('U1014 family: the stand-ins are kept as shown', () => {
  it('after the made-up "found" verify: the stand-in plan is kept, not NO_PHONE', async () => {
    setQaFind({ find: 'found', findGym: GYM, findCode: 'QAGYM1' });
    noteQaFound();
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(kept.ok && kept.current?.planName).toBe(QA_FOUND_PLAN_NAME);
  });

  it('pass stand-in build: the stand-in plan is kept as the pass', async () => {
    setQaPassStandInBuild(true);
    api.plan = { ok: true, data: passPlan() };
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(kept.ok && kept.pass).toBe('FITPASS');
    expect(kept.ok && kept.current).toBeNull();
  });

  it('offline: the reminders read saves nothing over the card copy', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await keepMembership('m1', qaMembershipAnswer(GYM)!);
    api.plan = { ok: false, error: { kind: 'offline' } };
    await syncGymReminders();
    expect(isJoinDeclined((await readKeptMembership('m1'))!.answer)).toBe(true);
  });
});

describe('U1014 negative: nothing made up keeps the server answer, unchanged', () => {
  it('no made-up answer: NO_PHONE is kept as NO_PHONE', async () => {
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(staleAfterVerify(kept)).toBe(true);
    expect(isJoinDeclined(kept)).toBe(false);
  });

  it('not a test build: the "declined" link is ignored and the server answer is kept', async () => {
    setQaMembership({ mship: 'declined' }, false);
    await syncGymReminders();
    expect(staleAfterVerify((await readKeptMembership('m1'))!.answer)).toBe(true);
  });

  it('store-build inputs return the very same answer', () => {
    const a = passPlan();
    expect(membershipThisBuildShows(a, { madeUp: null, passStandIn: false, found: null, memberName: 'Asha', today: '2026-10-23' })).toBe(a);
  });

  it('the made-up answer wins over the stand-ins', () => {
    setQaMembership({ mship: 'declined' }, true);
    const made = qaMembershipAnswer(GYM)!;
    const out = membershipThisBuildShows(noPhone(), { madeUp: made, passStandIn: true, found: { endsOn: null }, memberName: 'Asha', today: '2026-10-23' });
    expect(out).toBe(made);
  });

  it('store builds can never set a made-up answer: the only caller sits behind the test-build check', () => {
    const src = join(__dirname, '..', '..', 'src');
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []));
    const callers = files(src).filter((f) => !f.endsWith('membershipQa.ts') && readFileSync(f, 'utf8').includes('setQaMembership('));
    expect(callers.map((f) => f.slice(src.length + 1).replace(/\\/g, '/'))).toEqual(['app/qa-plan.tsx']);
    const qaPlan = readFileSync(join(src, 'app', 'qa-plan.tsx'), 'utf8');
    const gate = qaPlan.indexOf('if (applyQaPlan(p)) {');
    const call = qaPlan.indexOf('if (p.mship) setQaMembership(p, true);');
    const after = qaPlan.indexOf('} else if', gate);
    expect(gate).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(gate);
    expect(call).toBeLessThan(after);
    expect(qaPlan.split('setQaMembership(').length - 1).toBe(1);
  });
});
