import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ gymMessagesOn: true }) } }));
vi.mock('@/tracker/services/workoutAlerts', () => ({ ensureAlertPermission: vi.fn() }));
vi.mock('../../src/shop/gymStore', () => ({ useGymShop: { getState: () => ({ link: null }) } }));
vi.mock('../../src/shop/pushToken', () => ({ syncPushToken: vi.fn() }));

import { gymMessagesAskNow } from '../../src/shop/gymMessagesAsk';

/**
 * F450 / R-1103 #4 (owner, 19 Dec 2026): "I got the default Android system allow notifications pop up right after my
 * Whats App verification was complete." The question waits for a sent request (the app says it will tell her) or the
 * first finished workout; never straight after a join.
 */
const src = (rel: string): string => readFileSync(path.resolve(__dirname, '../../src', rel), 'utf8');

describe('F450: when the phone asks for notifications', () => {
  it('a sent request asks; the first finished workout asks once; never outside a gym or with messages off', () => {
    const base = { inGym: true, messagesOn: true, askedAfterWorkout: false };
    expect(gymMessagesAskNow({ ...base, moment: 'request' })).toBe(true);
    expect(gymMessagesAskNow({ ...base, moment: 'workout' })).toBe(true);
    expect(gymMessagesAskNow({ ...base, moment: 'workout', askedAfterWorkout: true })).toBe(false);
    expect(gymMessagesAskNow({ ...base, moment: 'request', askedAfterWorkout: true })).toBe(true);
    expect(gymMessagesAskNow({ ...base, moment: 'request', messagesOn: false })).toBe(false);
    expect(gymMessagesAskNow({ ...base, moment: 'workout', inGym: false })).toBe(false);
  });

  it('his case: no join path asks any more (old code: ensureAlertPermission right after the join, i.e. after the verify)', () => {
    for (const f of ['onboarding/gymFirstApi.ts', 'onboarding/components/GymFirstJoin.tsx', 'shop/InviteScreen.tsx']) {
      expect(src(f), f).not.toContain('ensureAlertPermission');
    }
  });

  it('the moments that help ask: the desk request sent, a join request found sent, the first workout', () => {
    const api = src('onboarding/gymFirstApi.ts');
    expect(api).toMatch(/useGymFirst\.setState\(\{ comeBack: 'asked' \}\);[\s\S]{0,200}void askGymMessages\('request'\);/);
    expect(api).toMatch(/if \(r\.joinWaiting\) \{\s*useGymFirst\.setState\(\{ comeBack: 'sent' \}\);\s*return void askGymMessages\('request'\);/);
    expect(api).toContain("if (view === 'sent') void askGymMessages('request');");
    const offer = src('shop/GymIconOffer.tsx');
    expect(offer).toContain("if (await shortcutOffered(linkCode)) return void askGymMessages('workout');");
    expect(offer).toMatch(/const done = \(\): void => \{\s*setShown\(null\);\s*void askGymMessages\('workout'\);/);
  });

  it('the Settings switch still asks when she turns "Messages from my gym" on (her own choice; negative)', () => {
    expect(src('components/settings/GymSettings.tsx')).toContain('void ensureAlertPermission()');
  });
});
