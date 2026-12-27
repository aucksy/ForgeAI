/**
 * R-1277 (D-32): the page "What my gym can see", drawn for real (test/helpers/draw.ts). The gym's answers and the member's
 * switches are made up. A switch that is on shows with no internet too, and it stays on the page after the tap.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Status = { trainer: string | null };
const gym = vi.hoisted(() => ({
  live: false,
  /** What the question about the leaderboard ends with, and what it waits for. */
  board: 'none' as 'live' | 'hidden' | 'none',
  wait: null as Promise<void> | null,
  machines: null as { on: boolean } | null,
  trainer: null as { trainer: string | null } | null,
  heard: new Set<() => void>(),
  sent: [] as string[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ Redirect: () => null, useRouter: () => ({ push: () => undefined }) }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), GlassCard: 'View' }));
vi.mock('@/components/settings/SettingsPage', async () => {
  const { createElement: el } = await import('react');
  return { SettingsPage: (p: { title: string; children: never }) => el('View', null, el('Text', null, p.title), p.children) };
});
vi.mock('@/components/settings/SettingRow', async () => {
  const { createElement: el } = await import('react');
  return {
    ToggleRow: (p: { title: string; value: boolean; onChange: (v: boolean) => void }) =>
      el('Pressable', { testID: p.title, onPress: () => p.onChange(!p.value) } as object, el('Text', null, `${p.title}: ${p.value ? 'on' : 'off'}`)),
  };
});
vi.mock('@/shop/gymStore', async () => ({ useGymShop: await (await import('../helpers/draw')).storePart({ link: { memberKey: 'k1', gymId: 'g1', gymName: 'QA UAT Gym', joinCode: 'ABC123' } }) }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/leaderboardSync', () => ({
  boardIsLive: () => gym.live,
  onBoardLiveChange: (f: () => void) => {
    gym.heard.add(f);
    return () => void gym.heard.delete(f);
  },
  ensureBoardRead: async () => {
    if (gym.wait) await gym.wait;
    if (gym.board === 'live') {
      gym.live = true;
      for (const f of [...gym.heard]) f();
    }
    return gym.board;
  },
  pushBoard: async () => void gym.sent.push('name'),
}));
vi.mock('@/shop/mateSync', () => ({ matesAreLive: () => false, onMatesLiveChange: () => () => undefined, readMateBoard: async () => undefined, shareWithMates: async () => void gym.sent.push('mates') }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachines: async () => gym.machines }));
vi.mock('@/shop/trainerSync', () => ({
  readTrainerStatus: async (): Promise<Status | null> => gym.trainer,
  readAskChoices: async () => null,
  shareWithTrainers: async () => void gym.sent.push('trainers'),
  askTrainerForHelp: async () => 'sent',
}));
vi.mock('@/shop/askAccessRead', () => ({ readAskAccess: async () => null }));
vi.mock('@/tracker/phone/phonePrefs', async () => {
  const { create } = await import('zustand');
  return {
    usePhonePrefs: create<Record<string, unknown>>()((set) => ({
      showNameOnBoard: false, shareWorkoutsWithGym: false, shareWithTrainers: false, shareMachineUse: false,
      setShowNameOnBoard: (v: boolean) => set({ showNameOnBoard: v }),
      setBoardNamePending: (v: boolean) => set({ boardNamePending: v }),
      setShareWorkoutsWithGym: (v: boolean) => set({ shareWorkoutsWithGym: v }),
      setMateSharePending: (v: boolean) => set({ mateSharePending: v }),
      setShareWithTrainers: (v: boolean) => set({ shareWithTrainers: v }),
      setTrainerSharePending: (v: boolean) => set({ trainerSharePending: v }),
      setShareMachineUse: (v: boolean) => set({ shareMachineUse: v }),
    })),
  };
});

import GymSeesPage from '@/app/settings/gym-sees';
import { BOARD_WORDS as B } from '@/shop/boardWords';
import { MATE_WORDS } from '@/shop/mateProfile';
import { TRAINER_WORDS } from '@/shop/trainerShare';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { draw, type Drawn } from '../helpers/draw';

const prefs = usePhonePrefs as unknown as { setState: (s: Record<string, unknown>) => void; getState: () => Record<string, unknown> };
const TRAINERS = TRAINER_WORDS.shareSwitch;

let page: Drawn | null = null;
async function open(on: Record<string, boolean> = {}): Promise<Drawn> {
  prefs.setState({ showNameOnBoard: false, shareWorkoutsWithGym: false, shareWithTrainers: false, shareMachineUse: false, trainerSharePending: false, boardNamePending: false, ...on });
  page = draw(createElement(GymSeesPage as () => null));
  await page.settle();
  return page;
}
beforeEach(() => {
  Object.assign(gym, { live: false, board: 'none', wait: null, machines: null, trainer: null, sent: [] });
  gym.heard.clear();
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('no internet since the app opened', () => {
  it('trainer sharing is on: the switch shows, stays after the tap, and the gym is told later', async () => {
    const p = await open({ shareWithTrainers: true });
    await p.until(() => p.words().includes(`${TRAINERS}: on`));
    expect(p.words()).not.toContain(B.nothingToSwitch);
    expect(p.words()).not.toContain(B.notLive);
    await p.tap(TRAINERS);
    await p.settle();
    expect(p.words()).toContain(`${TRAINERS}: off`);
    expect(prefs.getState()).toMatchObject({ shareWithTrainers: false, trainerSharePending: true });
    // Nobody can answer now: no help button.
    expect(p.words()).not.toContain(TRAINER_WORDS.helpButton);
  });

  it('the name is on: the switch shows, and stays after the tap', async () => {
    const p = await open({ showNameOnBoard: true });
    await p.until(() => p.words().includes(`${B.nameSwitch}: on`));
    await p.tap(B.nameSwitch);
    await p.settle();
    expect(p.words()).toContain(`${B.nameSwitch}: off`);
    expect(prefs.getState()).toMatchObject({ showNameOnBoard: false, boardNamePending: true });
  });

  it('gym mates is on: both its switch and the name switch show', async () => {
    const p = await open({ shareWorkoutsWithGym: true });
    await p.until(() => p.words().includes(`${MATE_WORDS.shareSwitch}: on`));
    expect(p.words()).toContain(`${B.nameSwitch}: off`);
    expect(p.words()).toContain(MATE_WORDS.needsName);
  });

  it('nothing is on: the page says what to do', async () => {
    const p = await open();
    await p.until(() => p.words().includes(B.nothingToSwitch));
    expect(p.words()).toEqual([B.seesTitle, B.nothingToSwitch]);
  });
});

it('the gym has not answered yet: the page says that it asks, and then what it heard', async () => {
  let go: () => void = () => undefined;
  gym.wait = new Promise<void>((done) => (go = done));
  gym.board = 'live';
  const p = await open();
  expect(p.words()).toEqual([B.seesTitle, B.asking]);
  go();
  await p.until(() => p.words().includes(`${B.nameSwitch}: off`));
  expect(p.words()).not.toContain(B.asking);
});

it('a gym with no leaderboard that has the trainer view: the switch, and that the leaderboard is not on', async () => {
  gym.board = 'hidden';
  gym.machines = { on: false };
  gym.trainer = { trainer: 'Ravi' };
  const p = await open({ shareWithTrainers: true });
  await p.until(() => p.words().includes(TRAINER_WORDS.yourTrainer('Ravi')));
  expect(p.words()).toContain(B.notLive);
  expect(p.words()).toContain(`${TRAINERS}: on`);
});

it('a gym with a leaderboard, Busy machines and trainers: every switch, as before', async () => {
  gym.board = 'live';
  gym.live = true;
  gym.machines = { on: true };
  gym.trainer = { trainer: null };
  const p = await open({ shareMachineUse: true });
  await p.until(() => p.words().includes(`${TRAINERS}: off`) && p.words().includes(`${B.machinesSwitch}: on`));
  expect(p.words()).toEqual([B.seesTitle, B.seesIntro, B.machinesLine, `${B.nameSwitch}: off`, `${B.machinesSwitch}: on`, `${TRAINERS}: off`]);
});
