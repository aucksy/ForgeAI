/**
 * R-1208 (F221) task 3.3: the two server calls of check-in by location, with a faked server. What leaves the phone is
 * checked name by name: the member's key, the gym's code and the minutes since the look, and never a place.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  answers: [] as { data: unknown; error: unknown; status: number }[],
}));

vi.mock('@/cloud/client', () => ({
  getSupabase: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => ({
      abortSignal: async () => {
        h.calls.push({ fn, args });
        return h.answers.shift() ?? { data: null, error: { message: 'Failed to fetch' }, status: 0 };
      },
    }),
  }),
}));

import { apiCheckInNear, apiCheckinSpots } from '@/shop/gymApi';
import { nearVisitFromRow, spotsFromRow } from '@/shop/nearCheckIn';

const ok = (data: unknown) => ({ data, error: null, status: 200 });
const raised = (message: string) => ({ data: null, error: { message, code: 'P0001' }, status: 400 });
const lost = { data: null, error: { message: 'Failed to fetch' }, status: 0 };
const stopped = { data: null, error: { message: 'AbortError: Aborted' }, status: 0 };
const noFunction = { data: null, error: { message: 'Could not find the function', code: 'PGRST202' }, status: 404 };
const broken = { data: null, error: { message: 'something else', code: 'XX000' }, status: 500 };
const SPOT = { code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 };
const VISIT = { ok: true, alreadyIn: false, gymName: 'Iron Temple', day: '2026-12-28', planOk: true };

beforeEach(() => {
  h.calls.length = 0;
  h.answers.length = 0;
});

describe('apiCheckinSpots: the spot of the member\'s own gym', () => {
  it('asks with the key alone and reads the spot', async () => {
    h.answers.push(ok({ spots: [SPOT] }));
    expect(await apiCheckinSpots('key-a')).toEqual({ ok: true, data: [SPOT] });
    expect(h.calls).toEqual([{ fn: 'member_checkin_spots', args: { p_key: 'key-a' } }]);
  });

  it('no spot for this member is an answer, not an error', async () => {
    h.answers.push(ok({ spots: [] }));
    expect(await apiCheckinSpots('key-a')).toEqual({ ok: true, data: [] });
  });

  it('a server without the function: missing', async () => {
    h.answers.push(noFunction);
    expect(await apiCheckinSpots('key-a')).toEqual({ ok: false, missing: true });
  });

  it('a removed key, no internet, an unknown error and an answer that cannot be read are never "no spot"', async () => {
    h.answers.push(raised('BAD_KEY'), lost, broken, ok(null), ok({ spots: 'x' }));
    expect(await apiCheckinSpots('key-a')).toMatchObject({ ok: false, error: { kind: 'BAD_KEY' } });
    expect(await apiCheckinSpots('key-a')).toMatchObject({ ok: false, error: { kind: 'offline' } });
    for (let i = 0; i < 3; i++) expect(await apiCheckinSpots('key-a')).toMatchObject({ ok: false, error: { kind: 'other' } });
  });
});

describe('apiCheckInNear: the visit', () => {
  it('the call holds exactly the key, the code and the minutes', async () => {
    h.answers.push(ok(VISIT));
    expect(await apiCheckInNear('key-a', 'AB23CD', 47)).toEqual({ ok: true, data: VISIT });
    expect(h.calls).toEqual([{ fn: 'member_check_in_near', args: { p_key: 'key-a', p_code: 'AB23CD', p_minutes_ago: 47 } }]);
  });

  it('the server takes whole minutes only', async () => {
    h.answers.push(ok(VISIT), ok(VISIT));
    await apiCheckInNear('key-a', 'AB23CD', 5.4);
    await apiCheckInNear('key-a', 'AB23CD', 5.6);
    expect(h.calls.map((c) => c.args.p_minutes_ago)).toEqual([5, 6]);
  });

  it.each(['TOO_MANY', 'TOO_OLD', 'OTHER_GYM', 'SPOT_OFF', 'NOT_SURE'] as const)('the server says no: %s', async (problem) => {
    h.answers.push(ok({ error: problem }));
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toEqual({ ok: true, data: { ok: false, problem } });
  });

  it('a removed key and a paused gym are raised', async () => {
    h.answers.push(raised('BAD_KEY'), raised('SUSPENDED'));
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toMatchObject({ ok: false, error: { kind: 'BAD_KEY' } });
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toMatchObject({ ok: false, error: { kind: 'SUSPENDED' } });
  });

  it('no internet, no answer in time, no function, an answer that cannot be read: never a visit', async () => {
    h.answers.push(lost, stopped, noFunction, broken, ok(null), ok({ error: 'SOMETHING_NEW' }), ok({ ...VISIT, day: 'x' }));
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toMatchObject({ ok: false, error: { kind: 'offline' } });
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toMatchObject({ ok: false, error: { kind: 'timeout' } });
    expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toEqual({ ok: false, missing: true });
    for (let i = 0; i < 4; i++) expect(await apiCheckInNear('key-a', 'AB23CD', 1)).toMatchObject({ ok: false, error: { kind: 'other' } });
  });
});

describe('the two answers, read', () => {
  it('a spot with no code or no numbers is left out; a gym with no name still gets words', () => {
    const rows = [SPOT, { ...SPOT, code: ' ' }, { ...SPOT, lat: '19.076' }, { ...SPOT, lng: Number.NaN }, null, { ...SPOT, gymName: null }];
    expect(spotsFromRow({ spots: rows })).toEqual([SPOT, { ...SPOT, gymName: 'your gym' }]);
    for (const raw of [null, [], 'x', {}, { spots: null }]) expect(spotsFromRow(raw)).toBeNull();
  });

  it('a visit: already in, plan ended, and a plan answer that is not there', () => {
    expect(nearVisitFromRow({ ...VISIT, alreadyIn: true, planOk: false })).toEqual({ ...VISIT, alreadyIn: true, planOk: false });
    expect(nearVisitFromRow({ ok: true, day: '2026-12-28' })).toEqual({ ok: true, alreadyIn: false, gymName: '', day: '2026-12-28', planOk: null });
    for (const raw of [null, [], {}, { ok: false }, { ok: 'true', day: '2026-12-28' }]) expect(nearVisitFromRow(raw)).toBeNull();
  });
});
