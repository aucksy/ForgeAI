/**
 * R-1208 (F221) task 3.9: every way in which a gym link ends or changes also clears what check-in by location kept for
 * it. The clearing itself is tested in nearCheckInRun.test.ts; here only that each way calls it, and after which step.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mem: new Map<string, string>(),
  meta: new Map<string, string>(),
  calls: [] as { how: unknown; key: string | null; account: string | null }[],
  link: () => null as string | null,
  join: null as object | null,
  me: { ok: false, error: { kind: 'BAD_KEY' } } as object,
  deleted: { ok: true, data: 'deleted' } as object,
  breaks: false,
}));
vi.mock('@/shop/nearCheckInRun', () => ({
  forgetNearCheckIn: async (how?: unknown) => {
    h.calls.push({ how, key: h.link(), account: h.meta.get('member_account') || null });
    if (h.breaks) throw new Error('made-up');
  },
  nearGymAsked: async () => undefined,
  nearGymScanned: () => undefined,
}));
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => h.mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void h.mem.set(k, v),
    removeItem: async (k: string) => void h.mem.delete(k),
  },
}));
vi.mock('@/theme/logoPrefetch', () => ({ prefetchGymLogo: () => undefined }));
vi.mock('@/shop/gymApi', () => ({
  apiJoin: async () => h.join,
  apiProducts: async () => ({ ok: false, error: { kind: 'offline' } }),
  apiOrders: async () => ({ ok: false, error: { kind: 'offline' } }),
  apiMembership: async () => ({ ok: false, error: { kind: 'offline' } }),
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiLeaveQuietly: async () => true,
  apiMe: async () => h.me,
}));
vi.mock('@/lib/keys', () => ({ setOpenAiKey: async () => {}, setAnthropicKey: async () => {}, setGroqKey: async () => {} }));
vi.mock('@/cloud/session', () => ({ signOutCloud: async () => {} }));
vi.mock('@/store/backupStore', () => ({ useBackup: { getState: () => ({ unlinkGoogle: async () => {} }) } }));
vi.mock('@/db', () => ({
  getMeta: async (k: string) => h.meta.get(k) ?? null,
  setMeta: async (k: string, v: string) => void h.meta.set(k, v),
  getDb: () => {
    throw new Error('no table in this test');
  },
}));
vi.mock('@/cloud/client', () => ({ getSupabase: () => ({ auth: { getSession: async () => ({ data: { session: null }, error: null }) } }) }));
vi.mock('@/cloud/forgetSession', () => ({ forgetSession: async (alsoHere?: () => Promise<void>) => void (await alsoHere?.()) }));
vi.mock('@/cloud/copyLocal', () => ({ clearCopyTables: async () => undefined, wakeWaitingCopies: async () => undefined }));
vi.mock('@/cloud/copySync', () => ({ copySitting: async () => null, haltCopyAndWait: async () => true, setCopyPaused: () => undefined, stopWatchingCloudCopy: () => undefined, watchCloudCopy: () => undefined }));
vi.mock('@/cloud/copyApi', () => ({ apiAccountDelete: async () => h.deleted, apiAccountState: async () => ({ ok: false }) }));
vi.mock('@/cloud/config', () => ({ isAccountBuild: () => true, isCloudConfigured: () => true }));
vi.mock('@/cloud/drive', () => ({ forgetDriveConfigure: () => undefined }));
vi.mock('@supabase/supabase-js', () => ({ isAuthRetryableFetchError: () => false }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { extra: {} } } }));
vi.mock('@react-native-google-signin/google-signin', () => ({ GoogleSignin: { signOut: async () => undefined }, isErrorWithCode: () => false, statusCodes: {} }));

import { deleteAccount } from '@/cloud/account';
import { setStoredAccount } from '@/cloud/accountMeta';
import { eraseDeviceData } from '@/onboarding/eraseDevice';
import { gymLetGo, joinFromInvite, joinGym, leaveGym, refreshGymNow } from '@/shop/gymActions';
import { useGymShop } from '@/shop/gymStore';

const LINK = { memberKey: 'key-1', memberId: 'mem-1', gymId: 'g1', gymName: 'Iron Temple', joinCode: 'IRON23', name: 'Asha', brand: null };
const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 0));
};
/** What was called, with the key of the gym link at that moment. */
const keys = () => h.calls.map((c) => c.key);

h.link = () => useGymShop.getState().link?.memberKey ?? null;

beforeEach(() => {
  h.mem.clear();
  h.meta.clear();
  h.breaks = false;
  h.me = { ok: false, error: { kind: 'BAD_KEY' } };
  h.deleted = { ok: true, data: 'deleted' };
  h.join = { ok: true, data: { ...LINK, memberKey: 'key-2', memberId: 'mem-2' } };
  useGymShop.getState().setLink(LINK);
  h.calls = [];
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('what check-in by location kept goes with the gym link (3.9)', () => {
  it('"Leave the gym"', async () => {
    await leaveGym();
    await settle();
    expect(keys()).toEqual([null]);
  });
  it('the gym let the member go: found by the gym check, or by the send of a visit', async () => {
    await refreshGymNow();
    await settle();
    expect(keys()).toEqual([null]);
    useGymShop.getState().setLink(LINK);
    gymLetGo('key-1');
    await settle();
    expect(keys()).toEqual([null, null]);
  });
  it('a late answer about an old gym clears nothing', async () => {
    gymLetGo('key-0');
    await settle();
    expect(keys()).toEqual([]);
  });
  it('an invite of another gym, and a join from any other page: once, after the new gym is on the phone', async () => {
    expect(await joinFromInvite('GYMB23', 'Asha')).toBeNull();
    await settle();
    expect(keys()).toEqual(['key-2']);
    useGymShop.getState().setLink(LINK);
    expect(await joinGym('GYMB23', 'Asha')).toBeNull();
    await settle();
    expect(keys()).toEqual(['key-2', 'key-2']);
  });
  it('the same key again, or a join that failed: nothing is cleared', async () => {
    h.join = { ok: true, data: LINK };
    await joinFromInvite('IRON23', 'Asha');
    h.join = { ok: false, error: { kind: 'offline' } };
    expect(await joinFromInvite('GYMB23', 'Asha')).not.toBeNull();
    await settle();
    expect(keys()).toEqual([]);
  });
  it('"Erase all data"', async () => {
    expect(await eraseDeviceData()).not.toContain('gym-shop');
    await settle();
    expect(keys()).toEqual([null]);
  });
  it('"Delete my account": after the sign-out, and nobody owns the gym link that stays', async () => {
    await setStoredAccount({ userId: 'acc-1' } as never);
    expect(await deleteAccount()).toEqual({ what: 'deleted', appleLeft: false });
    expect(h.calls).toEqual([{ how: { nobody: true }, key: 'key-1', account: null }]);
  });
  it('the server did not delete the account: nothing is cleared', async () => {
    h.deleted = { ok: false, failure: 'offline' };
    await expect(deleteAccount()).rejects.toThrow();
    expect(h.calls).toEqual([]);
  });
  it('a clearing that breaks stops none of them', async () => {
    h.breaks = true;
    expect(await deleteAccount()).toEqual({ what: 'deleted', appleLeft: false });
    expect(await eraseDeviceData()).not.toContain('gym-shop');
    useGymShop.getState().setLink(LINK);
    await leaveGym();
    await settle();
    expect(useGymShop.getState().link).toBeNull();
    expect(h.calls).toHaveLength(3);
  });
});
