/**
 * R-1136 (D14): the test-build page mettleup://qa-gym-note, steps 2 on an iPhone and 3 (a gym message and a trainer's
 * reply). Steps 1 and 4, and a build without the stand-in, are in r1136GymChange.test.ts.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => ({ getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined }));
const phone = vi.hoisted(() => ({ OS: 'android' }));
// vitest aliases react-native and async-storage to ONE stub file: this one stand-in carries both.
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: store,
  Platform: phone,
  AppState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
}));
vi.mock('@/db', () => ({ initDb: async () => undefined, getDb: () => ({}) }));
vi.mock('@/onboarding/db/dataActions', () => ({ isDemoData: async () => false }));
// The server's client brings a web address package that needs a real phone; no test here asks a server.
vi.mock('@/cloud/client', () => ({ getSupabase: () => { throw new Error('no server in this test'); }, hasSupabase: () => false }));
const gym = vi.hoisted(() => ({ questions: [] as unknown[] }));
vi.mock('@/shop/gymApi', async (orig) => ({ ...((await orig()) as object), apiAskQuestions: async () => ({ ok: true, data: gym.questions }) }));

import { freshNumber, planTapGym, resetGymFreshForTests } from '@/shop/gymFresh';
import { useGymShop } from '@/shop/gymStore';
import { useGymInbox } from '@/shop/inboxStore';
import { setNoticeNotificationsForTest } from '@/shop/noticeAlertsRun';
import { readAskQuestions, setAskQuestionForQa } from '@/shop/trainerSync';
import type { GymLink } from '@/shop/types';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';
import { applyQaGymNote } from '@/tracker/services/qaGymNote';

const QA = { qaStandIns: ['gymNote'] };
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'QA UAT Gym', joinCode: 'ABC123', name: 'Asha', brand: null } as unknown as GymLink;
const posted: { id: string; route: unknown }[] = [];
const fake = {
  AndroidImportance: { HIGH: 4 },
  setNotificationChannelAsync: async () => undefined,
  scheduleNotificationAsync: async (r: { identifier: string; content: { data: { route?: unknown } } }) => void posted.push({ id: r.identifier, route: r.content.data.route }),
};
const real = { id: 'aaaaaaaa-0000-0000-0000-000000000001', kind: 'announcement' as const, title: 'Real news', body: '', createdAt: '2026-12-01T10:00:00.000Z', seen: true };

beforeEach(() => {
  phone.OS = 'android';
  posted.length = 0;
  gym.questions = [];
  resetGymFreshForTests();
  setNoticeNotificationsForTest(fake);
  usePhonePrefs.setState({ gymMessagesOn: true });
  useGymShop.setState({ link: LINK });
  useGymInbox.getState().clear();
});

describe('step 3: a message and a trainer\'s reply', () => {
  it('a build without the stand-in gets no message, no question and no pop-up', async () => {
    expect(applyQaGymNote('3', { qaStandIns: ['gymTalk'] })).toBe('back');
    expect(setAskQuestionForQa({ id: 'x' } as never, {})).toBe(false);
    expect(useGymInbox.getState().messages).toEqual([]);
    expect(await readAskQuestions(LINK)).toEqual([]);
    expect(posted).toEqual([]);
  });

  it('one unread message that a later answer of the gym does not take away, and the gym never hears "seen" of it', async () => {
    applyQaGymNote('3', QA);
    const box = () => useGymInbox.getState();
    expect(box().messages.map((m) => [m.id, m.seen])).toEqual([['qa', false]]);
    box().setList('m1', [real]);
    expect(box().messages.map((m) => m.id)).toEqual(['qa', real.id]);
    box().markSeen('m1', ['qa']);
    box().setList('m1', [real]);
    expect(box().messages.map((m) => [m.id, m.seen])).toEqual([['qa', true], [real.id, true]]);
    expect(box().unsent).toEqual([]);
    // Its two pop-ups land in this test, not in the next one.
    await vi.waitFor(() => expect(posted).toHaveLength(2));
  });

  it('both pop-ups with the ids and the pages of the real ones, and the answered question beside the gym\'s own', async () => {
    gym.questions = [{ id: 'server' }];
    applyQaGymNote('3', QA);
    await vi.waitFor(() => expect(posted).toHaveLength(2));
    expect(posted).toEqual([
      { id: 'gym-notice-qa', route: '/shop/inbox' },
      { id: 'trainer-reply-qa', route: '/shop/ask' },
    ]);
    await vi.waitFor(async () => expect((await readAskQuestions(LINK))?.map((q) => q.id)).toEqual(['qa', 'server']));
  });
});

describe('step 2', () => {
  it('Android: only the pop-up of the changed plan, no number and no tap', async () => {
    expect(applyQaGymNote('2', QA)).toBe('back');
    await vi.waitFor(() => expect(posted).toEqual([{ id: 'gym-workout_plan-qa', route: '/workout' }]));
    expect(freshNumber('workout_plan')).toBe(0);
  });

  it('iPhone: what a tap does, and the Workout tab', () => {
    phone.OS = 'ios';
    expect(applyQaGymNote('2', QA)).toBe('workout');
    expect(freshNumber('workout_plan')).toBe(1);
    expect(planTapGym()).toBe('g1');
  });
});
