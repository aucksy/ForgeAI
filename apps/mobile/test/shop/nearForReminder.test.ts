/**
 * R-1208 task 3.19: does this gym check this member in by location? The gym reminders ask it (gymReminders.ts), also in the
 * background, where no page of the app has filled the store yet. Made-up gym, made-up place.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const p = vi.hoisted(() => ({
  meta: new Map<string, string>(),
  account: 'acc-1' as string | null,
  under18: false,
  demo: false,
  broken: false,
  permission: { granted: true, android: { accuracy: 'fine' } } as object,
  services: true,
  link: null as null | { memberKey: string; memberId: string; gymName: string; joinCode: string },
}));
const store = vi.hoisted(() => (s: () => object) => ({ getState: s, subscribe: () => () => undefined }));

/** react-native and expo-location are ONE stand-in file here (vitest.config.ts): one part carries the calls of both. */
const phonePart = vi.hoisted(() => () => ({
  AppState: { currentState: 'background', addEventListener: () => ({ remove: () => undefined }) },
  Linking: {},
  getForegroundPermissionsAsync: async () => p.permission,
  hasServicesEnabledAsync: async () => p.services,
}));
vi.mock('react-native', () => phonePart());
vi.mock('expo-location', () => phonePart());
vi.mock('@/db', () => ({
  getMeta: async (k: string) => {
    if (p.broken) throw new Error('disk');
    return p.meta.get(k) ?? null;
  },
  setMeta: async (k: string, v: string) => void p.meta.set(k, v),
  getDb: () => ({ withTransactionAsync: (job: () => Promise<void>) => job() }),
}));
vi.mock('@/db/eraseMark', () => ({ eraseMark: () => 0 }));
vi.mock('@/cloud/accountMeta', () => ({ getStoredAccount: async () => (p.account ? { userId: p.account } : null) }));
vi.mock('@/cloud/copySync', () => ({ profileUnder18: async () => p.under18 }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => p.demo }));
vi.mock('@/plan/memberPlanStore', () => ({ isQaPlanBuild: () => false }));
vi.mock('@/store/accountStore', () => ({ useAccount: store(() => ({ account: null })) }));
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: store(() => ({ active: false, startedAt: null })), isCorrecting: () => false }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: store(() => ({ link: p.link })) }));
vi.mock('@/shop/gymApi', () => ({}));
vi.mock('@/shop/gymActions', () => ({}));
vi.mock('@/shop/membershipKept', () => ({ onGymKnowsMember: () => undefined }));
vi.mock('@/shop/offerActions', () => ({}));

const LINK = { memberKey: 'key-1', memberId: 'mem-1', gymName: 'Iron Temple', joinCode: 'AB23CD' };
const SPOT = { code: 'AB23CD', gymName: 'Iron Temple', lat: 19.076, lng: 72.8777 };

/** A new start of the app over what the phone kept. */
async function ask(): Promise<'save' | 'scan' | null> {
  vi.resetModules();
  return (await import('@/shop/nearCheckInRun')).nearForReminder();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true });
  vi.setSystemTime(new Date('2026-12-21T06:30:00Z'));
  Object.assign(p, { account: 'acc-1', under18: false, demo: false, broken: false, link: LINK, permission: { granted: true, android: { accuracy: 'fine' } }, services: true });
  p.meta = new Map([
    ['near_spots', JSON.stringify({ at: Date.now(), spots: [SPOT] })],
    ['near_ask', JSON.stringify({ day: '2026-12-20', yesDay: '2026-12-20', again: false })],
    ['near_owner', JSON.stringify({ memberId: 'mem-1', account: 'acc-1' })],
  ]);
});

describe('nearForReminder', () => {
  it('a saved workout does it: a gym with a spot, and a phone that shares its exact place', async () => {
    expect(await ask()).toBe('save');
  });
  it('by hand: never asked, refused, a rough place, or location off for the whole phone', async () => {
    p.meta.delete('near_ask');
    expect(await ask()).toBe('scan');
    p.meta.set('near_ask', JSON.stringify({ day: '2026-12-20', yesDay: null, again: false }));
    p.permission = { granted: false };
    expect(await ask()).toBe('scan');
    p.permission = { granted: true, android: { accuracy: 'coarse' } };
    expect(await ask()).toBe('scan');
    p.permission = { granted: true, android: { accuracy: 'fine' } };
    p.services = false;
    expect(await ask()).toBe('scan');
  });
  it('null: no gym, no spot, another person, signed out, under 18, the sample data', async () => {
    p.link = null;
    expect(await ask()).toBeNull();
    p.link = LINK;
    p.account = 'acc-2';
    expect(await ask()).toBeNull();
    p.account = null;
    expect(await ask()).toBeNull();
    p.account = 'acc-1';
    p.under18 = true;
    expect(await ask()).toBeNull();
    p.under18 = false;
    p.demo = true;
    expect(await ask()).toBeNull();
    p.demo = false;
    p.meta.set('near_spots', JSON.stringify({ at: Date.now(), spots: [] }));
    expect(await ask()).toBeNull();
  });
  it('a phone that cannot read its storage says so to the caller, which then keeps the old words', async () => {
    p.broken = true;
    await expect(ask()).rejects.toThrow(/disk/);
  });
});
