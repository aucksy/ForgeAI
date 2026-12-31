/**
 * R-1330: the test-build link mettleup://qa-backup?count=1 (app/qa-backup.tsx), which the phone test
 * qa/uat-rel-r1330-counting.yaml opens: the made-up workout comes back and its card says 240 kg, as the member typed it,
 * and nothing of the stand-in account stays. Real database.
 */
import { describe, expect, it, vi } from 'vitest';

import { bootRealApp } from '../helpers/realDb';

vi.setConfig({ testTimeout: 30_000 });
vi.mock('expo-constants', () => ({
  default: { expoConfig: { extra: { supabaseUrl: 'https://test.supabase.co', supabasePublishableKey: 'k', googleWebClientId: '123.apps.googleusercontent.com' } } },
}));
vi.mock('@/cloud/client', () => ({ getSupabase: () => null, hasSupabase: () => false }));
vi.mock('expo-router', () => ({ useRouter: () => ({}), useLocalSearchParams: () => ({}) }));

describe('qa-backup?count=1', () => {
  it('shows 240 kg on the workout card (480 kg without the list), and leaves no account and no copy records', async () => {
    const db = await bootRealApp();
    await (await import('@/onboarding/db/dataActions')).completeOnboarding({
      name: 'QA Member', phoneE164: '+919876500000', goal: 'muscle', experience: 'intermediate', age: 30, heightCm: 175, gymName: '', bodyWeightKg: 78,
      targets: { calorieTarget: 2700, proteinTargetG: 135, carbsTargetG: 370, fatTargetG: 75 },
    });
    const { oldCopyOnNewPhone } = await import('@/app/qa-backup');
    const day = await oldCopyOnNewPhone();
    expect(day).toBe('2026-10-01');

    const { getHistoryBetween } = await import('@/tracker/services/historyFeed');
    const { historyCardFacts } = await import('@/tracker/services/historyCard');
    const cards = (await getHistoryBetween(day!, day!)).map((s) => historyCardFacts(s, { today: '2026-12-25' }));
    expect(cards.map((c) => [c.title, c.metric, c.top])).toEqual([['QA arm day', '240 kg', 'Dumbbell Curl']]);

    expect(await (await import('@/cloud/accountMeta')).getStoredAccount()).toBeNull();
    for (const t of ['cloud_copy_state', 'cloud_copy_queue']) expect(db.all(`SELECT * FROM ${t}`)).toEqual([]);

    // The same exercise counted the library's way: what the card said before the list came along.
    db.raw.run("UPDATE exercises SET load_mode = NULL WHERE catalog_key = 'dumbbell_curl'");
    expect((await getHistoryBetween(day!, day!)).map((s) => historyCardFacts(s).metric)).toEqual(['480 kg']);
  });

  it('a phone with an account is left alone', async () => {
    const db = await bootRealApp();
    const { setStoredAccount, getStoredAccount } = await import('@/cloud/accountMeta');
    await setStoredAccount({ userId: 'someone', email: null, name: 'Someone', since: 1 });
    const { oldCopyOnNewPhone } = await import('@/app/qa-backup');
    expect(await oldCopyOnNewPhone()).toBeNull();
    expect((await getStoredAccount())?.userId).toBe('someone');
    expect(db.all("SELECT id FROM workout_sessions WHERE id = 'qa-count-1'")).toEqual([]);
  });
});
