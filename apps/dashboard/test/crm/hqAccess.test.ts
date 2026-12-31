import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import {
  accessEntries,
  actionLine,
  clock,
  dayTime,
  grantLine,
  hqAccessFromRow,
  listIsFull,
  lookedWords,
  notLiveYet,
  openGrant,
  type HqGrant,
} from '../../src/crm/auth/hqAccess';
import { authErrorCode, authErrorWords, SUSPENDED_WORDS } from '../../src/crm/auth/signin';
import { errorWords } from '../../src/crm/shop/logic';

// The lines leave out the year only when it is this year.
beforeAll(() => { vi.useFakeTimers({ now: new Date('2026-12-24T10:00:00Z'), toFake: ['Date'] }); });
afterAll(() => { vi.useRealTimers(); });

// 23 Oct 2026, 14:05 India time = 08:35 UTC.
const at = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return new Date(Date.UTC(2026, 9, 23, h - 5, m - 30)).toISOString();
};

const grant = (extra: Partial<HqGrant> = {}): HqGrant => ({
  grantId: 'g1',
  openedBy: 'gym',
  openedByName: 'Ravi',
  reasonKind: 'gym_asked',
  reason: 'The gym asked MettleUp support to look',
  startsAt: at('14:05'),
  endsAt: at('15:05'),
  endedEarly: false,
  open: false,
  looked: [],
  ...extra,
});

describe('MettleUp access list (#51)', () => {
  it('reads the server answer field by field and drops anything odd', () => {
    const a = hqAccessFromRow({
      status: 'suspended',
      grants: [{ grantId: 'g1', openedBy: 'hq', startsAt: at('14:05'), endsAt: at('14:20'), open: true, looked: [{ at: at('14:06'), what: 'payment', rows: 12 }] }, { nonsense: true }, 'x'],
      actions: [{ at: at('10:00'), action: 'suspend_gym', reason: 'Unpaid' }, { at: '' }],
    });
    expect(a.status).toBe('suspended');
    expect(a.grants).toHaveLength(1);
    expect(a.grants[0].looked[0]).toEqual({ at: at('14:06'), what: 'payment', rows: 12 });
    expect(a.actions).toHaveLength(1);
    expect(hqAccessFromRow(null)).toEqual({ status: null, grants: [], actions: [], trial: null });
    expect(hqAccessFromRow([])).toEqual({ status: null, grants: [], actions: [], trial: null });
  });

  it('says what MettleUp looked at, when, who opened it and why', () => {
    const g = grant({ looked: [{ at: at('14:07'), what: 'member', rows: 200 }, { at: at('14:35'), what: 'payment', rows: 30 }] });
    expect(grantLine(g)).toBe('MettleUp support viewed your members and receipts on 23 Oct, 14:07-14:35 (you opened it). Reason: you asked MettleUp support to look.');
    const hq = grant({ openedBy: 'hq', reasonKind: 'locked_out', reason: 'Owner lost his phone', looked: [{ at: at('14:10'), what: 'staff', rows: 3 }] });
    expect(grantLine(hq)).toBe('MettleUp support viewed your staff list on 23 Oct, 14:10-14:10 (MettleUp opened it in an emergency). Reason: the owner was locked out: Owner lost his phone.');
    expect(grantLine(grant())).toBe('Support access was open 23 Oct, 14:05-15:05 (you opened it). Nothing was looked at.');
    // R-1224 (F552): MettleUp opened it and looked at nothing: the owner still reads why.
    expect(grantLine(grant({ openedBy: 'hq', reasonKind: 'leak', reason: 'A data leak was reported to us', startsAt: at('14:05'), endsAt: at('14:20') }))).toBe(
      'Support access was open 23 Oct, 14:05-14:20 (MettleUp opened it in an emergency). Nothing was looked at. Reason: a suspected data leak: A data leak was reported to us.');
    expect(grantLine(grant({ open: true }))).toBe('Support access is open until 15:05 (you opened it). Nothing looked at yet. Reason: you asked MettleUp support to look.');
    expect(lookedWords([{ at: '', what: 'member', rows: 1 }, { at: '', what: 'plan', rows: 1 }, { at: '', what: 'visit', rows: 1 }])).toBe('members, plans and check-ins');
  });

  it('other MettleUp actions in plain words', () => {
    expect(actionLine({ at: at('10:00'), action: 'suspend_gym', reason: 'Unpaid for 3 months' })).toBe('23 Oct, 10:00: MettleUp paused your gym. Reason: Unpaid for 3 months');
    // R-1265: a sign-in code that support made: what it is, how long it works, and what to do.
    expect(actionLine({ at: at('10:00'), action: 'support_signin_code', reason: null })).toBe('23 Oct, 10:00: MettleUp support made a new sign-in code for the owner. The code works once and ends after 30 minutes. If nobody at your gym asked for it, tell us in Help and feedback.');
    // R-1368: every change that the server (0221) names has its own words, never "made a change".
    for (const action of [
      'delete_request_added', 'delete_request_added_member', 'delete_request_called', 'delete_request_reminded', 'delete_request_cancel', 'delete_request_member_done',
      'confirm_payment', 'reject_payment', 'billing_refunded', 'billing_applied_by_hand', 'ai_credits_added', 'assist_limit_set',
      'hide_gym_page', 'show_gym_page', 'gym_page_on', 'gym_page_off',
    ]) {
      expect(actionLine({ at: at('10:00'), action, reason: null }), action).toMatch(/^23 Oct, 10:00: MettleUp .+\.$/);
      expect(actionLine({ at: at('10:00'), action, reason: null }), action).not.toContain('made a change to your gym');
    }
    // R-1368: a request about one member never reads as if the gym itself goes away.
    const one = actionLine({ at: at('10:00'), action: 'delete_request_added_member', reason: null });
    expect(one).toContain('delete the details of one member');
    expect(one).not.toContain('delete your gym');
    expect(actionLine({ at: at('10:00'), action: 'reject_payment', reason: 'No payment with this number arrived' })).toBe('23 Oct, 10:00: MettleUp did not confirm your payment to MettleUp. Reason: No payment with this number arrived');
    expect(actionLine({ at: at('10:00'), action: 'something_new', reason: null })).toBe('23 Oct, 10:00: MettleUp made a change to your gym.');
  });

  it('finds the open window; knows a server without the feature', () => {
    expect(openGrant({ status: 'active', grants: [grant(), grant({ grantId: 'g2', open: true })], actions: [], trial: null })?.grantId).toBe('g2');
    expect(openGrant({ status: 'active', grants: [grant()], actions: [], trial: null })).toBeNull();
    expect(notLiveYet({ code: 'PGRST202', message: 'Could not find the function public.owner_hq_access' })).toBe(true);
    expect(notLiveYet(new Error('OWNER_ONLY'))).toBe(false);
  });
});

describe('one list, newest first (R-1250)', () => {
  const none = hqAccessFromRow(null);

  it('support access and other actions stand in one list by time', () => {
    const a = {
      ...none,
      grants: [grant({ startsAt: at('10:00'), endsAt: at('11:00') }), grant({ grantId: 'g2', startsAt: at('07:00'), endsAt: at('08:00') })],
      actions: [{ at: at('11:30'), action: 'set_plan', reason: null }, { at: at('09:00'), action: 'create_gym', reason: null }],
    };
    expect(accessEntries(a).map((e) => e.at)).toEqual([at('11:30'), at('10:00'), at('09:00'), at('07:00')]);
    expect(new Set(accessEntries(a).map((e) => e.key)).size).toBe(4);
  });

  it('direct reads that a server sends make no line: the card says that they are not in this list', () => {
    const a = hqAccessFromRow({ status: 'active', grants: [], actions: [], direct: [{ at: at('14:05'), kind: 'read', tables: ['crm_records'], allGyms: true }], directSince: at('09:00') });
    expect(a).toEqual({ ...none, status: 'active' });
    expect(accessEntries(a)).toEqual([]);
  });

  it('older entries can exist only when the server sent as many as it can', () => {
    const grants = (n: number) => Array.from({ length: n }, () => grant());
    const actions = (n: number) => Array.from({ length: n }, () => ({ at: at('09:00'), action: 'set_plan', reason: null }));
    expect([listIsFull(none), listIsFull({ ...none, grants: grants(99), actions: actions(49) })]).toEqual([false, false]);
    expect([listIsFull({ ...none, grants: grants(100) }), listIsFull({ ...none, actions: actions(50) })]).toEqual([true, true]);
  });

  it('midnight reads 00:05, and another year is named', () => {
    expect(clock('2026-10-22T18:35:00Z')).toBe('00:05');
    expect(dayTime('2026-10-22T18:35:00Z')).toBe('23 Oct, 00:05');
    expect(dayTime('2025-10-22T08:35:00Z')).toBe('22 Oct 2025, 14:05');
    expect(dayTime('no date')).toBe('');
  });
});

describe('a paused gym (SUSPENDED, migration 0027)', () => {
  it('says so in plain words on every screen that saves', () => {
    expect(authErrorCode({ message: 'SUSPENDED' })).toBe('SUSPENDED');
    expect(authErrorWords(new Error('SUSPENDED'))).toBe(SUSPENDED_WORDS);
    expect(errorWords({ message: 'SUSPENDED' })).toBe(SUSPENDED_WORDS);
    expect(SUSPENDED_WORDS).toMatch(/the owner can download the data from Settings/);
  });
});
