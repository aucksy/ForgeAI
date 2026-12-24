/**
 * R-1099 F445 (design W6, task 7.6): the next open after the desk added her. The card follows the kept answer: any
 * reader that saves a membership over a kept `deskAsk` answer shows "Your {gym} membership is verified." (the
 * background refresh, PlanEndsCard), except the Gym tab's own MembershipCard (quiet). Plus one front read when the
 * kept answer still has `deskAsk` (at most once a minute).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  deskRead: 'in' as 'in' | 'waiting' | 'declined' | 'notSent' | 'offline',
  deskReads: 0,
  membership: null as unknown,
}));
// react-native and AsyncStorage resolve to ONE stub file in this lane (vitest.config.ts): one mock for both.
vi.mock('@react-native-async-storage/async-storage', () => {
  const storage = {
    getItem: async (k: string) => h.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  };
  return { default: storage, ...storage, AppState: { addEventListener: () => ({ remove: () => undefined }) } };
});
vi.mock('@/onboarding/store/onboardingStore', () => ({ useOnboarding: { getState: () => ({ demo: false }) } }));
vi.mock('@/plan/memberPlanStore', () => ({ noteMembership: () => undefined }));
vi.mock('@/shop/gymStore', () => ({
  useGymShop: { getState: () => ({ link: { memberKey: 'mk-1', memberId: 'm-1', gymName: 'Iron Paradise', joinCode: 'ABC123', gymId: 'g-1', name: 'Asha' } }) },
}));
vi.mock('@/shop/gymApi', () => ({
  apiDeskRead: async () => {
    h.deskReads += 1;
    return h.deskRead;
  },
  apiMembership: async () => (h.membership ? { ok: true, data: h.membership } : { ok: false, error: { kind: 'offline' } }),
}));

import type { MembershipAnswer } from '@/shop/membership';
import { DESK_ASK_FRONT_EVERY_MS, deskAskFrontOnce, resetDeskAskFrontForTests } from '@/shop/deskAskFront';
import { deskAddedHer, keepMembership, readKeptMembership } from '@/shop/membershipKept';
import { resetVerifiedNoteForTests, useVerifiedNote } from '@/shop/verifiedNote';

const SRC = join(__dirname, '..', '..', 'src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');

const ASKED: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Paradise', deskAsk: { at: 1_766_000_000_000 } };
const MEMBER: MembershipAnswer = {
  ok: true,
  gymName: 'Iron Paradise',
  memberName: 'Asha',
  day: '2026-12-18',
  current: null,
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 0,
};
const NOT_ON_LIST: MembershipAnswer = { ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Iron Paradise' };
const shown = (): string | null => useVerifiedNote.getState().gymName;

beforeEach(async () => {
  h.mem.clear();
  h.deskRead = 'in';
  h.deskReads = 0;
  h.membership = MEMBER;
  resetVerifiedNoteForTests();
  resetDeskAskFrontForTests();
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  await keepMembership('m-1', ASKED, { quiet: true });
});

describe('the card follows the kept answer (keepMembership)', () => {
  it('the kept answer round-trips its deskAsk', async () => {
    const kept = await readKeptMembership('m-1');
    expect(kept?.answer).toMatchObject({ ok: false, deskAsk: { at: 1_766_000_000_000 } });
  });
  it('kept deskAsk + the background refresh (syncGymReminders) saves a membership first -> the card shows', async () => {
    await keepMembership('m-1', MEMBER);
    expect(shown()).toBe('Iron Paradise');
    // syncGymReminders saves without quiet.
    // TF-121 (208068f51): it keeps the answer the card shows (membershipShown keeps deskAsk), still without quiet.
    expect(read('shop/gymReminders.ts')).toContain('await keepMembership(link.memberId, shown, { stillMine });');
  });
  it("PlanEndsCard's save first -> the card shows (it saves without quiet)", async () => {
    expect(read('shop/PlanEndsCard.tsx')).toContain('void keepMembership(memberId, answer, { stillMine }).then(() => refreshGymReminders());');
    await keepMembership('m-1', MEMBER);
    expect(shown()).toBe('Iron Paradise');
  });
  it("MembershipCard's save (the Gym tab itself) -> no card", async () => {
    await keepMembership('m-1', MEMBER, { quiet: true });
    expect(shown()).toBeNull();
    const card = read('shop/MembershipCard.tsx');
    expect(card).toContain('void keepMembership(link.memberId, answer, { quiet: true, stillMine })');
    expect(card).toContain('void keepMembership(link.memberId, qaAnswer, { quiet: true, stillMine })');
    expect(card).not.toMatch(/keepMembership\(link\.memberId, (answer|qaAnswer)\)/);
  });
  it('no card when nothing was asked of the desk, or the new answer is not a membership', async () => {
    expect(deskAddedHer(null, MEMBER)).toBe(false);
    expect(deskAddedHer(NOT_ON_LIST, MEMBER)).toBe(false);
    expect(deskAddedHer(ASKED, NOT_ON_LIST)).toBe(false);
    expect(deskAddedHer(ASKED, MEMBER)).toBe(true);
    await keepMembership('m-1', NOT_ON_LIST);
    expect(shown()).toBeNull();
  });
});

describe('the front read (deskAskFront)', () => {
  it("'in' -> the card shows, once; the new answer is kept (no deskAsk left)", async () => {
    expect(await deskAskFrontOnce(1_000_000)).toBe('in');
    expect(shown()).toBe('Iron Paradise');
    const kept = await readKeptMembership('m-1');
    expect(kept?.answer.ok).toBe(true);
    // A later front reads nothing: the kept answer has no deskAsk now.
    expect(await deskAskFrontOnce(1_000_000 + 2 * DESK_ASK_FRONT_EVERY_MS)).toBe('noAsk');
    expect(h.deskReads).toBe(1);
  });
  it("'waiting' or offline -> nothing; the next front tries again", async () => {
    h.deskRead = 'waiting';
    expect(await deskAskFrontOnce(1_000_000)).toBe('waiting');
    expect(shown()).toBeNull();
    h.deskRead = 'offline';
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS)).toBe('waiting');
    expect(shown()).toBeNull();
    expect((await readKeptMembership('m-1'))?.answer).toMatchObject({ deskAsk: { at: 1_766_000_000_000 } });
  });
  it('no deskAsk kept -> no read', async () => {
    await keepMembership('m-1', NOT_ON_LIST, { quiet: true });
    expect(await deskAskFrontOnce(1_000_000)).toBe('noAsk');
    expect(h.deskReads).toBe(0);
  });
  it('two fronts within a minute -> one read', async () => {
    h.deskRead = 'waiting';
    await deskAskFrontOnce(1_000_000);
    expect(await deskAskFrontOnce(1_000_000 + DESK_ASK_FRONT_EVERY_MS - 1)).toBe('tooSoon');
    expect(h.deskReads).toBe(1);
  });
  it('is started from app/_layout.tsx when the app is ready', () => {
    expect(read('app/_layout.tsx')).toMatch(/if \(!\(ready && status === 'ready'\) \|\| useOnboarding\.getState\(\)\.demo\) return;[\s\S]{0,200}import\('@\/shop\/deskAskFront'\)/);
  });
});
