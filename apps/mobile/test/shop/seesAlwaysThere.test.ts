/**
 * R-1302: the switches that stop the sharing with a gym are there for each member of a gym, also when the gym gives no
 * answer (no internet, a slow server). Before, the row "What my gym can see" and the switches on its page came only
 * after the gym's leaderboard had answered. Both parts are drawn for real (test/helpers/draw.ts); the questions to the
 * gym are stand-ins. Made-up gym and member.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { TRAINER_WORDS } from '@/shop/trainerShare';

import { draw, phone, type Drawn } from '../helpers/draw';

const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Iron Den', joinCode: 'ABC123', name: 'Asha', brand: null };
const NO_ANSWER = "We could not load your gym's settings. The app keeps what you change here and sends it when it reaches your gym.";
const NAME = "Show my name on my gym's leaderboard";
const MATES = 'Let my gym mates see my workouts';
const MACHINES = 'Share which machines I use';
const TRAINERS = 'Share my workouts with my trainers';

/** What the gym answers. 'waits' = its first question has not ended yet. */
const h = vi.hoisted(() => ({
  link: null as object | null,
  board: 'keep' as 'waits' | 'keep' | 'gone' | 'hidden' | 'board',
  matesLive: null as boolean | null,
  machines: null as { on: boolean; keys: string[] } | null,
  /** A question named here waits until its gate opens. */
  gates: {} as Record<string, Promise<void> | undefined>,
  trainer: null as { trainer: string | null } | null,
  /** The people of "Ask a trainer" (null: no answer), and whether the gym's server said that it has no such thing. */
  choices: null as object | null,
  noAsk: false,
  went: [] as string[],
  pushed: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => {
  const router = { push: (to: string) => void h.went.push(to), replace: () => undefined, back: () => undefined, canGoBack: () => true };
  return { router, useRouter: () => router, Redirect: () => null };
});
vi.mock('@/components/ui', async () => {
  const kit = (await import('../helpers/draw')).kitPart();
  return { ...kit, GlassCard: kit.Card };
});
vi.mock('@/components/settings/SettingsPage', async () => ({ SettingsPage: (await import('../helpers/draw')).kitPart().Screen }));
vi.mock('@/components/settings/SettingRow', async () => {
  const react = await import('react');
  type Row = { title: string; caption?: string; value: boolean; onChange: (v: boolean) => void };
  return {
    ToggleRow: (p: Row) =>
      react.createElement('Pressable', { testID: p.title, accessibilityLabel: p.title, value: p.value, caption: p.caption, onPress: () => p.onChange(!p.value) } as object, react.createElement('Text', null, p.title)),
  };
});
vi.mock('@/components/stats/parts', async () => {
  const react = await import('react');
  return { LinkRow: (p: { title: string; sub?: string; testID?: string; onPress: () => void }) => react.createElement('Pressable', { testID: p.testID ?? p.title, onPress: p.onPress } as object, react.createElement('Text', null, p.title), react.createElement('Text', null, p.sub)) };
});
vi.mock('@/components/settings/AlertKindRow', () => ({ AlertKindRow: () => null }));
vi.mock('@/components/ui/InlineError', () => ({ InlineError: () => null }));
vi.mock('@/lib/onIphone', () => ({ onIphone: () => false }));
vi.mock('@/shop/gymReminders', () => ({ cancelGymReminders: async () => undefined, refreshGymReminders: async () => undefined }));
vi.mock('@/shop/gymShortcut', () => ({ canAddGymShortcut: () => false, addGymShortcut: async () => 'asked', confirmPinAsked: async () => 'ok', gymShortcutWords: () => '', markShortcutOffered: async () => undefined }));
vi.mock('@/shop/leaveFlow', () => ({ askAndLeaveGym: async () => undefined }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async () => undefined }));
vi.mock('@/theme/gymTheme', () => ({ useGymTheme: (pick: (s: { look: null }) => unknown) => pick({ look: null }) }));
vi.mock('@/tracker/services/workoutAlerts', () => ({
  canAskForGymNotices: async () => false,
  ensureAlertPermission: async () => true,
  ensureGymNoticePermission: async () => true,
  gymNoticesBlocked: async () => false,
  notificationsGranted: async () => true,
}));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: (pick: (s: { link: object | null }) => unknown) => pick({ link: h.link }) }));
vi.mock('@/tracker/phone/phonePrefs', async () => {
  const { create } = await import('zustand');
  return {
    usePhonePrefs: create<Record<string, unknown>>()((set) => {
      const to = (key: string) => (v: boolean) => set({ [key]: v });
      return {
        showNameOnBoard: false,
        setShowNameOnBoard: to('showNameOnBoard'),
        setBoardNamePending: to('boardNamePending'),
        shareWorkoutsWithGym: false,
        setShareWorkoutsWithGym: to('shareWorkoutsWithGym'),
        setMateSharePending: to('mateSharePending'),
        shareMachineUse: true,
        setShareMachineUse: to('shareMachineUse'),
        shareWithTrainers: false,
        setShareWithTrainers: to('shareWithTrainers'),
        trainerSharePending: false,
        setTrainerSharePending: to('trainerSharePending'),
      };
    }),
  };
});
vi.mock('@/shop/leaderboardSync', () => ({
  boardIsLive: () => h.board === 'board',
  onBoardLiveChange: () => () => undefined,
  ensureBoardRead: (): Promise<{ kind: string }> => (h.board === 'waits' ? new Promise(() => undefined) : Promise.resolve(h.board === 'gone' ? { kind: 'keep', keyGone: true } : { kind: h.board })),
  pushBoard: async () => void h.pushed.push('name'),
}));
vi.mock('@/shop/mateSync', () => ({
  matesAreLive: () => h.matesLive ?? h.board === 'board',
  onMatesLiveChange: () => () => undefined,
  readMateBoard: async () => (await h.gates.mates, null),
  shareWithMates: async () => void h.pushed.push('mates'),
}));
vi.mock('@/shop/machineBusySync', () => ({ syncMachines: async () => (await h.gates.machines, h.machines) }));
vi.mock('@/shop/trainerSync', () => ({
  readTrainerStatus: async () => (await h.gates.trainer, h.trainer),
  readAskChoices: async () => h.choices,
  askServerKnownMissing: () => h.noAsk,
  shareWithTrainers: async () => void h.pushed.push('trainers'),
  askTrainerForHelp: async () => 'sent',
}));
vi.mock('@/shop/askAccessRead', () => ({ readAskAccess: async () => null }));

let page: Drawn | null = null;
const prefs = async (): Promise<{ setState: (s: Record<string, unknown>) => void; getState: () => Record<string, unknown> }> =>
  (await import('@/tracker/phone/phonePrefs')).usePhonePrefs as never;

/** "What my gym can see", drawn for this member, after every answer that is ready has come. */
async function sees(choices: Record<string, unknown> = {}): Promise<Drawn> {
  (await prefs()).setState(choices);
  const { default: GymSeesPage } = await import('@/app/settings/gym-sees');
  const drawn = draw(createElement(GymSeesPage));
  page = drawn;
  await drawn.settle();
  // The page loads the parts that ask the gym while it stands there.
  await vi.dynamicImportSettled();
  await drawn.settle();
  return drawn;
}

beforeEach(async () => {
  phone.reset();
  Object.assign(h, { link: LINK, board: 'keep', matesLive: null, gates: {}, machines: null, trainer: null, choices: null, noAsk: false, went: [], pushed: [] });
  (await prefs()).setState({
    showNameOnBoard: false, boardNamePending: false, shareWorkoutsWithGym: false, mateSharePending: false,
    shareMachineUse: true, shareWithTrainers: false, trainerSharePending: false,
  });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the row "What my gym can see" in Settings', () => {
  for (const board of ['waits', 'keep', 'hidden', 'board'] as const) {
    it(`is there for a member of a gym and opens the page (the gym: ${board})`, async () => {
      h.board = board;
      const { JoinedGymRows } = await import('@/components/settings/GymSettings');
      const drawn = draw(createElement(JoinedGymRows, { link: LINK as never }));
      page = drawn;
      await drawn.settle();
      // R-1277: the row speaks of the leaderboard only once the leaderboard answered.
      expect(drawn.text().includes('Your name on the leaderboard')).toBe(board === 'board');
      expect(drawn.text().includes('What you share with your gym')).toBe(board !== 'board');
      await drawn.tap('gym-sees-row');
      expect(h.went).toEqual(['/settings/gym-sees']);
      expect(drawn.has('Leave Iron Den')).toBe(true);
    });
  }
});

describe('the page with no answer from the gym', () => {
  it('has the name switch, the machine switch, and the line that says what the app does with a change', async () => {
    const p = await sees();
    expect(p.text()).toContain("Your gym's staff always see your name");
    expect(p.text()).toContain(NO_ANSWER);
    expect(p.has(NAME)).toBe(true);
    expect(p.has(MACHINES)).toBe(true);
    // This member never shared with trainers or gym mates: nothing to stop.
    expect(p.has(TRAINERS)).toBe(false);
    expect(p.has(MATES)).toBe(false);
  });

  it('while the first question still runs, no line says that the gym could not be reached', async () => {
    h.board = 'waits';
    const p = await sees();
    expect(p.has(NAME)).toBe(true);
    expect(p.has(MACHINES)).toBe(false);
    expect(p.text()).not.toContain("We could not load your gym's settings");
  });

  it('a gym that does not know this member any more: no promise that the app sends a change', async () => {
    h.board = 'gone';
    const p = await sees();
    expect(p.has(NAME)).toBe(true);
    expect(p.text()).not.toContain("We could not load your gym's settings");
  });

  it('the leaderboard answered but the machines did not: the machine switch is there', async () => {
    h.board = 'board';
    const p = await sees();
    expect(p.has(MACHINES)).toBe(true);
    expect(p.text()).not.toContain("We could not load your gym's settings");
  });

  it('a member who shares with trainers can stop it: the change is kept, and the switch stays under the finger', async () => {
    const p = await sees({ shareWithTrainers: true });
    expect(p.byId(TRAINERS).value).toBe(true);
    // Not known which trainer, so no name and no button.
    expect(p.text()).not.toContain('Your trainer');
    expect(p.text()).not.toContain('Ask my trainer for help');
    await p.tap(TRAINERS);
    expect((await prefs()).getState()).toMatchObject({ shareWithTrainers: false, trainerSharePending: true });
    await vi.dynamicImportSettled();
    // The gym heard it: nothing waits any more, and the switch is still there until the page closes.
    (await prefs()).setState({ trainerSharePending: false });
    await p.settle();
    expect(p.byId(TRAINERS).value).toBe(false);
    expect(h.pushed).toEqual(['trainers']);
  });

  it('a member whose name is on can switch it off, and the change waits for the gym (R-1277)', async () => {
    const p = await sees({ showNameOnBoard: true });
    expect(p.byId(NAME).value).toBe(true);
    await p.tap(NAME);
    expect(p.byId(NAME).value).toBe(false);
    expect((await prefs()).getState()).toMatchObject({ showNameOnBoard: false, boardNamePending: true });
  });

  it('a stop that the gym has not heard yet: the switch is there, and off', async () => {
    const p = await sees({ trainerSharePending: true });
    expect(p.byId(TRAINERS).value).toBe(false);
  });

  it('a stop for gym mates that the gym has not heard yet: the switch is there, and stays after the gym heard it', async () => {
    const p = await sees({ mateSharePending: true });
    expect(p.byId(MATES).value).toBe(false);
    (await prefs()).setState({ mateSharePending: false });
    await p.settle();
    expect(p.has(MATES)).toBe(true);
  });

  it('a member who shares with gym mates can stop it, and the switch stays', async () => {
    const p = await sees({ shareWorkoutsWithGym: true });
    await p.tap(MATES);
    expect(p.byId(MATES).value).toBe(false);
    expect((await prefs()).getState()).toMatchObject({ shareWorkoutsWithGym: false, mateSharePending: true });
  });
});

describe('the answers come one after another', () => {
  const ALL = [NAME, MATES, MACHINES, TRAINERS];
  /** Which switches are on the page, from the top down. */
  const switches = (p: Drawn): string[] => ALL.filter((s) => p.has(s)).sort((a, b) => p.text().indexOf(a) - p.text().indexOf(b));

  for (const last of ['mates', 'machines', 'trainer'] as const) {
    it(`no switch comes between two others: all come in one step, after the slowest answer (${last})`, async () => {
      let open = (): void => undefined;
      h.gates[last] = new Promise<void>((done) => (open = done));
      Object.assign(h, { board: 'keep', matesLive: false, machines: { on: true, keys: ['smith'] }, trainer: { trainer: 'Ravi' } });
      const p = await sees({ shareWorkoutsWithGym: true, shareWithTrainers: true });
      // The rows of the first moment keep their places: the name, and gym mates right under it.
      expect(switches(p)).toEqual([NAME, MATES]);
      expect(p.text()).not.toContain("We could not load your gym's settings");
      expect(p.text()).not.toContain('Busy machines');
      open();
      await vi.dynamicImportSettled();
      await p.settle();
      expect(switches(p)).toEqual(ALL);
      // Each new line stands under the first card, so it pushes no switch of the first moment down.
      const text = p.text();
      expect(text.indexOf(MATES)).toBeLessThan(text.indexOf('If your gym turns on Busy machines'));
      expect(text.indexOf(MATES)).toBeLessThan(text.indexOf(NO_ANSWER));
    });
  }
});

describe('the line under the trainers switch says all that the phone sends (R-1277)', () => {
  const RECENT = TRAINER_WORDS.shareCaptionRecent;
  for (const [name, state, line] of [
    ['nobody could answer', { trainer: null }, RECENT],
    ['only the question about "Ask a trainer" failed', { board: 'board', trainer: { trainer: null } }, RECENT],
    ['the gym has "Ask a trainer"', { board: 'board', trainer: { trainer: null }, choices: { people: [] } }, RECENT],
    ['the server said that it takes no recent workouts', { board: 'board', trainer: { trainer: null }, noAsk: true }, TRAINER_WORDS.shareCaption],
  ] as const) {
    it(name, async () => {
      Object.assign(h, state);
      const p = await sees({ shareWithTrainers: true });
      expect(p.byId(TRAINERS).caption).toBe(line);
    });
  }
});

describe('still works: the page with an answer', () => {
  it('a gym with everything: all switches, the trainer, and no line about the gym', async () => {
    Object.assign(h, { board: 'board', machines: { on: true, keys: ['smith'] }, trainer: { trainer: 'Ravi' } });
    const p = await sees({ shareWithTrainers: true });
    for (const s of [NAME, MATES, MACHINES, TRAINERS]) expect(p.has(s), s).toBe(true);
    expect(p.text()).toContain('Your trainer: Ravi');
    expect(p.text()).not.toContain("We could not load your gym's settings");
    await p.tap(NAME);
    expect(p.byId(NAME).value).toBe(true);
  });

  it('a gym with no Busy machines: no machine switch and no machine line', async () => {
    Object.assign(h, { board: 'board', machines: { on: false, keys: [] } });
    const p = await sees();
    expect(p.has(MACHINES)).toBe(false);
    expect(p.text()).not.toContain('Busy machines');
  });

  it('a gym that answered that it has no leaderboard: the name switch, and no line that it could not be reached', async () => {
    h.board = 'hidden';
    const p = await sees();
    expect(p.has(NAME)).toBe(true);
    expect(p.text()).not.toContain("We could not load your gym's settings");
  });

  it('a gym that has trainers but no leaderboard: the trainers switch is there, and a tap stops the sharing (R-1277)', async () => {
    Object.assign(h, { board: 'hidden', trainer: { trainer: null } });
    const p = await sees({ shareWithTrainers: true });
    expect(p.byId(TRAINERS).value).toBe(true);
    await p.tap(TRAINERS);
    await vi.dynamicImportSettled();
    expect(p.byId(TRAINERS).value).toBe(false);
    expect((await prefs()).getState()).toMatchObject({ shareWithTrainers: false, trainerSharePending: true });
    expect(h.pushed).toEqual(['trainers']);
  });
});
