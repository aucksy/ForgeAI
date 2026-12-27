/** R-1291: the erase step "member-account" also clears the saved profile in memory: nothing stays behind for the next set-up. */
import { describe, expect, it, vi } from 'vitest';

const srv = vi.hoisted(() => ({
  account: { account: { userId: 'u1' }, status: 'x', note: 'x', welcomeProfile: { name: 'Asha', gymName: 'QA Test Gym' } } as Record<string, unknown>,
  steps: [] as string[],
}));
// The native packages are one stub file in this lane, so this one part carries the storage and the pop-ups too.
// The other steps are tested in their own files: the parts of them that load half of the app are made up.
vi.mock('react-native', async () => {
  const fake = (await import('./eraseFakes')).fakeNative as Record<string, unknown>;
  const stub: unknown = new Proxy({}, {
    has: () => true,
    get(_t, k) {
      if (k === '__esModule') return true;
      if (k === 'then' || typeof k === 'symbol') return undefined;
      return k in fake ? fake[k] : async () => null;
    },
  });
  return stub as Record<string, unknown>;
});
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@/shop/pendingInvite', () => ({ setPendingInvite: () => undefined, setPendingCheckIn: () => undefined, PENDING_LINK_STORAGE_KEY: 'link' }));
vi.mock('@/onboarding/gymFirstApi', () => ({ forgetGymFirst: () => undefined }));
vi.mock('@/onboarding/phoneSignInApi', () => ({ useStraightIn: { setState: () => undefined } }));
vi.mock('@/shop/gymStore', () => ({ GYM_SHOP_STORAGE_KEY: 'shop', useGymShop: { getState: () => ({ link: null, unlink: () => undefined }) } }));
vi.mock('@/lib/keys', () => ({ setOpenAiKey: async () => undefined, setAnthropicKey: async () => undefined, setGroqKey: async () => undefined }));
vi.mock('@/cloud/copySync', () => ({ stopWatchingCloudCopy: () => void srv.steps.push('watch') }));
vi.mock('@/cloud/copyLocal', () => ({ clearCopyTables: async () => void srv.steps.push('tables') }));
vi.mock('@/cloud/account', () => ({ isAccountConfigured: () => true, signOutAccount: async () => void srv.steps.push('out') }));
vi.mock('@/store/accountStore', () => ({ useAccount: { getState: () => srv.account, setState: (p: Record<string, unknown>) => void Object.assign(srv.account, p) } }));

import { resetFakes } from './eraseFakes';
import { eraseDeviceData } from '@/onboarding/eraseDevice';

describe('erase: the member account', () => {
  it('nothing stays behind for the next set-up', async () => {
    resetFakes();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const failed = await eraseDeviceData();
    expect(failed).not.toContain('member-account');
    expect(srv.steps).toEqual(['watch', 'tables', 'out']);
    expect(srv.account).toEqual({ account: null, status: null, note: null, welcomeProfile: null });
    vi.restoreAllMocks();
  });
});
