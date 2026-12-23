/**
 * F476 (join-answer-fixes, design D4): the two test buttons send `p_sure` only after REMOVE is typed, so the panel also
 * works with a gym server from before migration 0175 (its functions take 4 values).
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../../src/lib/supabase', () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));
vi.mock('../../src/lib/demoLock', () => ({ isDemoLocked: () => false }));
// call() times out with window.setTimeout; this lane runs in Node.
vi.stubGlobal('window', globalThis);

import { removeTestMember, startTestMemberFresh } from '../../src/crm/shop/api';

afterEach(() => rpc.mockReset());

const four = { p_key: 'k', p_member: null, p_app_member: 'app-1', p_enquiry: null };

describe('F476: p_sure', () => {
  it('is left out until the owner typed REMOVE', async () => {
    rpc.mockResolvedValue({ data: { ok: true, version: 1 }, error: null });
    await removeTestMember('k', { appMemberId: 'app-1' });
    expect(rpc).toHaveBeenLastCalledWith('owner_remove_test_member', four);
    await startTestMemberFresh('k', { appMemberId: 'app-1' });
    expect(rpc).toHaveBeenLastCalledWith('owner_start_test_member_fresh', four);
    await removeTestMember('k', { appMemberId: 'app-1' }, false);
    expect(rpc).toHaveBeenLastCalledWith('owner_remove_test_member', four);
  });

  it('is true after it, for both buttons', async () => {
    rpc.mockResolvedValue({ data: { ok: true, version: 1 }, error: null });
    await removeTestMember('k', { appMemberId: 'app-1' }, true);
    expect(rpc).toHaveBeenLastCalledWith('owner_remove_test_member', { ...four, p_sure: true });
    await startTestMemberFresh('k', { appMemberId: 'app-1' }, true);
    expect(rpc).toHaveBeenLastCalledWith('owner_start_test_member_fresh', { ...four, p_sure: true });
  });
});
