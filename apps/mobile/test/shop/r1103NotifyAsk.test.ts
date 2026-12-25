import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: vi.fn(), setItem: vi.fn() } }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: { getState: () => ({ gymMessagesOn: true }) } }));
vi.mock('@/tracker/services/workoutAlerts', () => ({ ensureAlertPermission: vi.fn(), ensureGymNoticePermission: vi.fn() }));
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
    // F450 (design P9): each sent-request moment asks only after its view has drawn (askWhenDrawn, the next frame).
    expect(api).toMatch(/useGymFirst\.setState\(\{ comeBack: 'asked', requestSent: true \}\);[\s\S]{0,200}askWhenDrawn\(\);/);
    expect(api).toMatch(/if \(r\.joinWaiting\) \{\s*useGymFirst\.setState\(\{ comeBack: 'sent' \}\);\s*return askWhenDrawn\(\);/);
    expect(api).toContain("if (view === 'sent') askWhenDrawn();");
    const offer = src('shop/GymIconOffer.tsx');
    expect(offer).toContain("if (await shortcutOffered(linkCode)) return void askGymMessages('workout');");
    expect(offer).toMatch(/const done = \(\): void => \{\s*setShown\(null\);\s*void askGymMessages\('workout'\);/);
  });

  it('the Settings switch still asks when she turns "Messages from my gym" on (her own choice; negative)', () => {
    // F444 (D6, R5): the messages switch asks through ensureGymNoticePermission (Apple's pop-up on iPhone, Android's
    // as before); the reminders switch keeps ensureAlertPermission.
    const settings = src('components/settings/GymSettings.tsx');
    const sw = settings.slice(settings.indexOf('export function GymMessagesSwitch('), settings.indexOf('export function GymRemindersSwitch('));
    expect(sw).toContain('void ensureGymNoticePermission()');
    expect(settings.slice(settings.indexOf('export function GymRemindersSwitch('))).toContain('void ensureAlertPermission()');
  });
});

describe('F450 gaps (design P9)', () => {
  it('the reason shows before the question: the request ask waits one frame after the "Request sent" view', async () => {
    const api = src('onboarding/gymFirstApi.ts');
    const helper = api.slice(api.indexOf('function askWhenDrawn(): void {'), api.indexOf('export async function askDesk('));
    expect(helper).toContain("const ask = (): void => void askGymMessages('request');");
    expect(helper).toContain("if (typeof requestAnimationFrame === 'function') requestAnimationFrame(ask);");
    // Old code (negative): the question was asked in the same tick as the view's setState.
    expect(api).not.toMatch(/setState\(\{ comeBack: '(asked|sent)' \}\);\s*(return )?void askGymMessages/);
  });

  it('a member who never asks the desk and never works out: the "Notifications are off" row asks while Android can still ask', () => {
    const settings = src('components/settings/GymSettings.tsx');
    const sw = settings.slice(settings.indexOf('export function GymMessagesSwitch('), settings.indexOf('export function GymRemindersSwitch('));
    expect(sw).toMatch(/if \(\(await canAskForGymNotices\(\)\) && \(await askGymMessages\('request'\)\)\) \{/);
    // Android can no longer ask (or she is not in a gym): the phone's settings open, as before.
    expect(sw).toMatch(/return;\s*\}\s*await Linking\.openSettings\(\);/);
    expect(sw).toContain('testID="gym-messages-blocked"');
    expect(sw).toContain("onPress={() => void turnOn().catch((e: unknown) => console.warn('[ForgeErr] gym notices: turning notifications on', e))}");
  });

  it('canAskForAlerts only reads: not asked this run, not granted, and Android will still show the question', () => {
    const alerts = src('tracker/services/workoutAlerts.ts');
    const fn = alerts.slice(alerts.indexOf('export async function canAskForAlerts('), alerts.indexOf('export async function notificationsGranted('));
    expect(fn).toContain('if (!n || askedThisRun) return false;');
    expect(fn).toContain('return !cur.granted && cur.canAskAgain === true;');
    expect(fn).not.toContain('requestPermissionsAsync');
  });

  it('askGymMessages says whether it asked, so the row never taps into nothing', async () => {
    const { askGymMessages } = await import('../../src/shop/gymMessagesAsk');
    // Not in a gym (the mocked store has no link): nothing asked, so the row opens the phone's settings.
    await expect(askGymMessages('request')).resolves.toBe(false);
  });
});
