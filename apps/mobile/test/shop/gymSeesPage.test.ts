/**
 * F153 Gym feed, task 3.3: "What my gym can see", the row in Settings and the page, drawn for real. The one switch in all
 * its states; the machine and trainer switches as before; nothing of the old leaderboard. What a tap on the switch does
 * at the server is in feedSwitch.test.ts. Serves "the switch in Settings", 'still works: the page "What my gym can see"'.
 */
import { createElement as el } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ machines: null as null | { on: boolean }, trainer: null as null | { trainer: string | null }, calls: [] as string[], prefs: {} as Record<string, unknown> }));

vi.mock('react-native', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('expo-router', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@react-native-async-storage/async-storage', async () => (await import('../helpers/feedParts')).feedPhonePart());
vi.mock('@/components/ui', async () => (await import('../helpers/feedParts')).feedKit());
vi.mock('@/components/ui/InlineError', async () => (await import('../helpers/feedParts')).inlineError);
vi.mock('@/components/settings/SettingRow', async () => (await import('../helpers/feedParts')).settingRows);
vi.mock('@/components/settings/SettingsPage', () => ({ SettingsPage: (p: { children: unknown }) => p.children }));
vi.mock('@/components/settings/AlertKindRow', () => ({ AlertKindRow: () => null }));
vi.mock('@/components/stats/parts', async () => {
  const { createElement } = await import('react');
  return { LinkRow: (p: { title: string; sub?: string; onPress: () => void }) => createElement('Pressable', { testID: `row:${p.title}`, onPress: p.onPress } as object, createElement('Text', null, p.title), p.sub ? createElement('Text', null, p.sub) : null) };
});
vi.mock('@/shop/feed/ShareSwitchCard', async () => {
  const { createElement: el } = await import('react');
  return { ShareTerms: () => el('Text', null, 'the line of the papers'), OffWaiting: () => null };
});
vi.mock('@/shop/feed/feedLive', () => ({ askFeed: async () => undefined }));
vi.mock('@/shop/feed/useFeedAsk', () => ({ useFeedShown: () => true }));
vi.mock('@/shop/feed/feedSwitch', () => ({ turnFeedOn: async () => void h.calls.push('on'), turnFeedOff: async () => void h.calls.push('off'), offNoteRead: () => undefined }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachines: async () => h.machines }));
vi.mock('@/shop/trainerSync', () => ({ readTrainerStatus: async () => h.trainer, readAskChoices: async () => null, askServerKnownMissing: () => false, shareWithTrainers: async () => void h.calls.push('trainers') }));
vi.mock('@/shop/askAccessRead', () => ({ readAskAccess: async () => null }));
vi.mock('@/shop/gymReminders', () => ({ cancelGymReminders: async () => undefined, refreshGymReminders: async () => undefined }));
vi.mock('@/shop/gymShortcut', () => ({ canAddGymShortcut: () => false, addGymShortcut: async () => 'asked', confirmPinAsked: async () => 'ok', gymShortcutWords: () => '', markShortcutOffered: async () => undefined }));
vi.mock('@/shop/leaveFlow', () => ({ askAndLeaveGym: async () => undefined }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async () => false }));
vi.mock('@/theme/gymTheme', () => ({ useGymTheme: (f: (s: object) => unknown) => f({ look: null }) }));
vi.mock('@/tracker/services/workoutAlerts', () => ({}));
vi.mock('@/tracker/phone/phonePrefs', () => {
  const state = () => ({ ...h.prefs, setShareMachineUse: (v: boolean) => void h.calls.push(`machines ${v}`), setShareWithTrainers: () => undefined, setTrainerSharePending: () => undefined });
  return { usePhonePrefs: Object.assign((f: (s: object) => unknown) => f(state()), { getState: state }) };
});

import GymSeesPage from '@/app/settings/gym-sees';
import { JoinedGymRows } from '@/components/settings/GymSettings';
import { BOARD_WORDS } from '@/shop/boardWords';
import { NO_FEED, useFeedNow } from '@/shop/feed/feedNow';
import { closedWords, FEED_WORDS } from '@/shop/feed/feedWords';
import { useGymShop } from '@/shop/gymStore';
import { TRAINER_WORDS } from '@/shop/trainerShare';

import { draw, type Drawn } from '../helpers/draw';
import { went } from '../helpers/feedParts';

const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Iron House', joinCode: 'ABC123', name: 'Arjun', brand: null } as never;
const TITLE = 'Share my workouts with gym mates';
const SWITCH = `switch:${TITLE}`;
const MACHINES = `switch:${BOARD_WORDS.machinesSwitch}`;
const TRAINERS = `switch:${TRAINER_WORDS.shareSwitch}`;
const OFF = { kind: 'off', busy: false, failed: false, waiting: false, photo: null };
let page: Drawn | null = null;
async function open(view: unknown): Promise<Drawn> {
  useFeedNow.setState({ ...NO_FEED, view: view as never });
  page = draw(el(GymSeesPage));
  for (let i = 0; i < 3; i += 1) {
    await vi.dynamicImportSettled();
    await page.settle();
  }
  return page;
}
const checked = (id: string): unknown => (page!.byId(id).accessibilityState as { checked: boolean }).checked;

beforeEach(() => {
  // Busy machines is off at this gym, and the member never shared with trainers: only Feed has a row. No answer: seesAlwaysThere.test.ts.
  Object.assign(h, { machines: { on: false }, trainer: null, calls: [], prefs: { showNameOnBoard: true, shareWorkoutsWithGym: true, shareMachineUse: true, shareWithTrainers: false } });
  went.length = 0;
  useGymShop.setState({ link: LINK });
});
afterEach(() => {
  // Nothing of the old leaderboard, in any state, also with both old switches on.
  expect(page?.text() ?? '').not.toMatch(/leaderboard|A member|Let my gym mates/i);
  page?.unmount();
  page = null;
});

describe('the row in Settings', () => {
  it('is there without any answer of the gym, and opens the page', async () => {
    page = draw(el(JoinedGymRows, { link: LINK } as never));
    await page.settle();
    expect(page.words()).toEqual(['What my gym can see', "What your gym's team and gym mates see", 'Leave Iron House', BOARD_WORDS.leaveSub]);
    await page.tap('row:What my gym can see');
    expect(went).toEqual(['/settings/gym-sees']);
  });
});

describe('the switch on the page', () => {
  it('off: the switch with its line; a tap turns it on', async () => {
    const p = await open(OFF);
    expect(p.words()).toEqual([BOARD_WORDS.seesIntro, TITLE, 'the line of the papers']);
    expect(checked(SWITCH)).toBe(false);
    await p.tap(SWITCH);
    expect(h.calls).toEqual(['on']);
  });

  it('on: the switch and "Gym feed settings"; a tap asks before it goes off', async () => {
    const p = await open({ kind: 'on', list: { me: { photoV: null } } });
    expect(checked(SWITCH)).toBe(true);
    await p.tap('feed-settings-open');
    expect(went).toEqual(['/shop/feed/settings']);
    await p.tap(SWITCH);
    expect(h.calls).toEqual([]);
    expect(p.text()).toContain(FEED_WORDS.off.title);
    await p.tap(FEED_WORDS.off.yes);
    expect(h.calls).toEqual(['off']);
  });

  it.each(['verify', 'not_on_list', 'shared', 'no_plan', 'ended', 'stopped', 'hold'] as const)('closed "%s": a row with the reason, and a tap opens Feed', async (state) => {
    const p = await open({ kind: 'closed', state, wasOn: false });
    expect(p.has(SWITCH)).toBe(false);
    expect(p.words()).toEqual([BOARD_WORDS.seesIntro, TITLE, closedWords(state, false)!.title]);
    await p.tap('share-closed');
    expect(went).toEqual(['/shop/feed']);
  });

  it.each([
    ['the gym has no Feed', { kind: 'closed', state: 'gym_off', wasOn: false }],
    ['the gym has no list', { kind: 'closed', state: 'no_list', wasOn: false }],
    ['under 18', { kind: 'closed', state: 'minor', wasOn: false }],
    ['no answer yet', null],
    ['it still loads', { kind: 'loading' }],
  ])('%s: the paragraph and no row', async (_, view) => {
    expect((await open(view)).words()).toEqual([BOARD_WORDS.seesIntro]);
  });

  it('no gym: the page leaves to the Gym tab', async () => {
    useGymShop.setState({ link: null });
    expect((await open(null)).has('redirect:/shop')).toBe(true);
  });
});

describe('the machine and trainer switches, as before', () => {
  it('each shows by its own condition, also with no Feed', async () => {
    h.machines = { on: true };
    h.trainer = { trainer: 'Ravi' };
    h.prefs.shareWithTrainers = true;
    const p = await open(null);
    expect([p.has(SWITCH), checked(MACHINES), checked(TRAINERS)]).toEqual([false, true, true]);
    expect(p.text()).toContain(BOARD_WORDS.machinesLine);
    expect(p.text()).toContain(TRAINER_WORDS.yourTrainer('Ravi'));
    await p.tap(MACHINES);
    await p.tap(TRAINERS);
    await vi.dynamicImportSettled();
    expect(h.calls).toEqual(['machines false', 'trainers']);
  });

  it('beside the switch of Feed', async () => {
    h.machines = { on: true };
    const p = await open(OFF);
    expect([p.has(SWITCH), p.has(MACHINES), p.has(TRAINERS)]).toEqual([true, true, false]);
  });
});
