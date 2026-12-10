/**
 * R-917 (design sections 4, 15, 16): after a "found" WhatsApp verify, the Gym tab shows the member's plan, never
 * "Verify your membership" again. The server half is proven in supabase/tests/0917_claim_any_plan.sql (checks 20-23:
 * NO_PHONE before member_claim_phone, the running plan after it, same app key). This file proves the app half:
 *  - a NO_PHONE kept from before (on the phone or on screen) never stays up after the verify, nor offline;
 *  - QA builds only: the made-up "found" (no server) shows a stand-in plan, marked as test data on screen.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

// The server calls are not used here; the real module loads the network client, which needs a phone.
vi.mock('@/shop/gymApi', () => ({ apiClaimPhone: async () => null, apiFindGyms: async () => null }));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
}));

import { noteQaFound, qaFoundStandIn, setQaFind } from '@/shop/findGymApi';
import {
  membershipFromRow,
  membershipView,
  QA_FOUND_PLAN_NAME,
  QA_FOUND_STAND_IN_NOTE,
  staleAfterVerify,
  withQaFoundStandIn,
  type MembershipAnswer,
} from '@/shop/membership';

const SRC = join(__dirname, '../../src');
const read = (rel: string): string => readFileSync(join(SRC, rel), 'utf8');
const today = '2026-12-06';
const noPhone: MembershipAnswer = { ok: false, problem: 'NO_PHONE', gymName: 'Rams Gym' };
// The answer member_membership gives the same key after the claim (0917 test check 22).
const afterClaim = membershipFromRow({
  ok: true,
  gymName: 'Rams Gym',
  memberName: 'Neha',
  day: today,
  current: { planName: 'Gold 3 months', startsOn: '2026-11-16', endsOn: '2027-02-14' },
  next: null,
  lastEndedOn: null,
  visitsThisMonth: 0,
})!;

describe('R-917 a found member sees the plan, not "Verify your membership"', () => {
  it('the server answer after the claim reads as the plan, with no verify button', () => {
    const v = membershipView(afterClaim);
    expect(v.title).toBe('Gold 3 months');
    expect(v.action).toBeUndefined();
    expect(v.title).not.toBe('Verify your membership');
  });
  it('only NO_PHONE is dropped when kept from before; a real plan or another problem is kept', () => {
    expect(staleAfterVerify(noPhone)).toBe(true);
    expect(staleAfterVerify(afterClaim)).toBe(false);
    expect(staleAfterVerify({ ok: false, problem: 'NOT_ON_ROSTER', gymName: 'Rams Gym' })).toBe(false);
  });
  it('the card drops an on-screen NO_PHONE on every visit, and never shows a kept one (also offline)', () => {
    const card = read('shop/MembershipCard.tsx');
    expect(card).toMatch(/setShown\(\(s\) => \(s && staleAfterVerify\(s\.answer\) \? null : s\)\)/);
    expect(card).toMatch(/const keptOk = kept && !staleAfterVerify\(kept\.answer\) \? kept : null;/);
    // The offline fallback uses the filtered answer, never the raw kept one.
    expect(card).toMatch(/keptOk && \(r\.error\.kind === 'offline'/);
    expect(card).not.toMatch(/setShown\(\{ answer: kept\.answer/);
    // The card is read again on every focus (back from /verify-gym), from the server.
    expect(card).toMatch(/useFocusEffect\(/);
    expect(card).toMatch(/readMembership\(link\.memberKey\)/);
    expect(card).toMatch(/const r = await apiMembership\(key\);/);
  });
  it('the in-app verify leaves to the Gym tab on found (a new focus, so a fresh read)', () => {
    const screen = read('app/verify-gym.tsx');
    expect(screen).toMatch(/host === 'app' && step === 'found'\) leave\(true\)/);
    expect(screen).toMatch(/router\.replace\(to as never\)/);
  });
});

describe('R-917 QA builds only: the made-up "found" shows a stand-in plan', () => {
  it('no made-up found: the answer is unchanged', () => {
    expect(withQaFoundStandIn(noPhone, null, 'Riya QA', today)).toBe(noPhone);
  });
  it('a made-up found turns NO_PHONE into a running stand-in plan that says it is test data', () => {
    const a = withQaFoundStandIn(noPhone, { endsOn: null }, 'Riya QA', today);
    expect(a.ok).toBe(true);
    const v = membershipView(a);
    expect(v.title).toBe(QA_FOUND_PLAN_NAME);
    expect(v.action).toBeUndefined();
    expect(v.tone).toBe('good');
    expect(v.lines).toContain(QA_FOUND_STAND_IN_NOTE);
    expect(QA_FOUND_STAND_IN_NOTE.startsWith('Test build:')).toBe(true);
  });
  it('the stand-in uses the made-up end day when it is later than today', () => {
    const a = withQaFoundStandIn(noPhone, { endsOn: '2027-01-31' }, 'Riya QA', today);
    expect(a.ok && a.current?.endsOn).toBe('2027-01-31');
  });
  it('a real plan from the server always wins over the stand-in', () => {
    expect(withQaFoundStandIn(afterClaim, { endsOn: null }, 'Riya QA', today)).toBe(afterClaim);
    expect(membershipView(afterClaim).lines).not.toContain(QA_FOUND_STAND_IN_NOTE);
  });
  it('the stand-in starts only after a verify took the made-up found, and a new QA link clears it', () => {
    setQaFind({ find: 'found', findGym: 'QA', findCode: 'QAGYM1' });
    expect(qaFoundStandIn()).toBeNull();
    noteQaFound();
    expect(qaFoundStandIn()?.gymName).toBe('QA');
    // The app opening after the welcome reads the same link again: the stand-in stays (cloud run 47579886852).
    setQaFind({ find: 'found', findGym: 'QA', findCode: 'QAGYM1' });
    expect(qaFoundStandIn()?.gymName).toBe('QA');
    setQaFind({ find: 'found', findGym: 'Other', findCode: 'QAGYM1' });
    expect(qaFoundStandIn()).toBeNull();
    noteQaFound();
    setQaFind({ find: 'off' });
    expect(qaFoundStandIn()).toBeNull();
    setQaFind({ find: 'none' });
    noteQaFound();
    expect(qaFoundStandIn()).toBeNull();
  });
  it('the verify notes the made-up found before it opens the gym', () => {
    expect(read('onboarding/gymFirstApi.ts')).toMatch(/noteQaFound\(\);\s*await onFound\(\);/);
  });
});
