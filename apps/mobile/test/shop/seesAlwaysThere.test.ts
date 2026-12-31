/**
 * R-1302: the switches that stop the sharing with a gym are there for each member of a gym, also when the gym gives no
 * answer (no internet, a slow server). F153: gym mates are one of them, with the one switch of Feed; it is there also when the
 * posts on the phone are too old to show. The row in Settings and the page are drawn for real (test/helpers/draw.ts); the
 * questions to the gym are stand-ins. The switch of Feed in all its states: gymSeesPage.test.ts. Made-up gym and member.
 */
import { createElement as el } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** What the gym answers. A question named in `gates` waits until its gate opens. */
const h = vi.hoisted(() => ({
  gates: {} as Record<string, Promise<void> | undefined>,
  /** The view that the question about Feed brings. */
  feed: null as object | null,
  machines: null as { on: boolean } | null,
  trainer: null as { trainer: string | null } | null,
  choices: null as object | null,
  noAsk: false,
  did: [] as string[],
}));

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
  return { LinkRow: (p: { title: string; sub?: string; testID?: string; onPress: () => void }) => createElement('Pressable', { testID: p.testID ?? p.title, onPress: p.onPress } as object, createElement('Text', null, p.title), createElement('Text', null, p.sub ?? '')) };
});
vi.mock('@/shop/feed/ShareSwitchCard', () => ({ ShareTerms: () => null, OffWaiting: () => null }));
vi.mock('@/shop/feed/useFeedAsk', () => ({ useFeedShown: () => true }));
vi.mock('@/shop/feed/feedLive', () => ({
  askFeed: async () => {
    h.did.push('asks Feed');
    await h.gates.feed;
    (await import('@/shop/feed/feedNow')).useFeedNow.setState({ view: h.feed as never });
  },
}));
vi.mock('@/shop/feed/feedSwitch', () => ({ turnFeedOn: async () => undefined, turnFeedOff: async () => void h.did.push('stops Feed'), offNoteRead: () => undefined }));
vi.mock('@/shop/shopSource', () => ({ useGymHydrated: () => true }));
vi.mock('@/shop/machineBusySync', () => ({ syncMachines: async () => (await h.gates.machines, h.machines) }));
vi.mock('@/shop/trainerSync', () => ({
  readTrainerStatus: async () => (await h.gates.trainer, h.trainer),
  readAskChoices: async () => h.choices,
  askServerKnownMissing: () => h.noAsk,
  shareWithTrainers: async () => void h.did.push('trainers'),
  askTrainerForHelp: async () => 'sent',
}));
vi.mock('@/shop/askAccessRead', () => ({ readAskAccess: async () => null }));
vi.mock('@/shop/gymReminders', () => ({ cancelGymReminders: async () => undefined, refreshGymReminders: async () => undefined }));
vi.mock('@/shop/gymShortcut', () => ({ canAddGymShortcut: () => false, addGymShortcut: async () => 'asked', confirmPinAsked: async () => 'ok', gymShortcutWords: () => '', markShortcutOffered: async () => undefined }));
vi.mock('@/shop/leaveFlow', () => ({ askAndLeaveGym: async () => undefined }));
vi.mock('@/shop/gymMessagesAsk', () => ({ askGymMessages: async () => false }));
vi.mock('@/theme/gymTheme', () => ({ useGymTheme: (f: (s: object) => unknown) => f({ look: null }) }));
vi.mock('@/tracker/services/workoutAlerts', () => ({}));
vi.mock('@/tracker/phone/phonePrefs', async () => {
  const { create } = await import('zustand');
  return {
    usePhonePrefs: create<Record<string, unknown>>()((set) => {
      const to = (key: string) => (v: boolean) => set({ [key]: v });
      return { setShareMachineUse: to('shareMachineUse'), setShareWithTrainers: to('shareWithTrainers'), setTrainerSharePending: to('trainerSharePending') };
    }),
  };
});

import GymSeesPage from '@/app/settings/gym-sees';
import { JoinedGymRows } from '@/components/settings/GymSettings';
import { BOARD_WORDS } from '@/shop/boardWords';
import { NO_FEED, useFeedNow } from '@/shop/feed/feedNow';
import { useFeedStore } from '@/shop/feed/feedStore';
import { FEED_WORDS } from '@/shop/feed/feedWords';
import { useGymShop } from '@/shop/gymStore';
import { TRAINER_WORDS } from '@/shop/trainerShare';
import { usePhonePrefs } from '@/tracker/phone/phonePrefs';

import { draw, type Drawn } from '../helpers/draw';
import { went } from '../helpers/feedParts';

const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: 'Iron Den', joinCode: 'ABC123', name: 'Asha', brand: null } as never;
const MATES = 'switch:Share my workouts with gym mates';
const MACHINES = 'switch:Share which machines I use';
const TRAINERS = 'switch:Share my workouts with my trainers';
const COULD_NOT = "We could not load your gym's settings";
const ON = { kind: 'on', list: { me: { photoV: null } } };
const prefs = usePhonePrefs as never as { setState: (s: object) => void; getState: () => Record<string, unknown> };

let page: Drawn | null = null;
const rest = async (): Promise<void> => {
  // The page loads the parts that ask the gym while it stands there.
  for (let i = 0; i < 3; i += 1) {
    await vi.dynamicImportSettled();
    await page!.settle();
  }
};
/** "What my gym can see" for this member. `kept`: what the phone knows of Feed before any answer. */
async function sees(choices: object = {}, kept: { view?: object; on?: boolean; state?: string } = {}): Promise<Drawn> {
  prefs.setState(choices);
  useFeedNow.setState({ ...NO_FEED, view: (kept.view ?? null) as never });
  useFeedStore.setState({ on: (kept.on ?? null) as never, state: (kept.state ?? null) as never });
  page = draw(el(GymSeesPage));
  await rest();
  return page;
}
const checked = (id: string): unknown => (page!.byId(id).accessibilityState as { checked: boolean }).checked;
/** Which switches are on the page, from the top down. */
const switches = (): string[] => {
  const text = page!.text();
  return [MATES, MACHINES, TRAINERS].filter((s) => page!.has(s)).sort((a, b) => text.indexOf(a.slice(7)) - text.indexOf(b.slice(7)));
};

beforeEach(() => {
  went.length = 0;
  Object.assign(h, { gates: {}, feed: null, machines: null, trainer: null, choices: null, noAsk: false, did: [] });
  prefs.setState({ shareMachineUse: true, shareWithTrainers: false, trainerSharePending: false });
  useGymShop.setState({ link: LINK });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the row "What my gym can see" in Settings', () => {
  it('is there for a member of a gym with no answer from anywhere, and opens the page', async () => {
    page = draw(el(JoinedGymRows, { link: LINK } as never));
    await page.settle();
    expect(page.text()).toContain("What your gym's team and gym mates see");
    await page.tap('gym-sees-row');
    expect(went).toEqual(['/settings/gym-sees']);
    expect(page.has('Leave Iron Den')).toBe(true);
  });
});

describe('the page with no answer from the gym', () => {
  it('has the machine switch, and the line that says what the app does with a change', async () => {
    const p = await sees();
    expect(p.text()).toContain(BOARD_WORDS.notLive);
    // This member never shared with trainers or gym mates: nothing to stop.
    expect(switches()).toEqual([MACHINES]);
  });

  it('while a question still runs: no line that the gym could not be reached', async () => {
    h.gates.machines = new Promise(() => undefined);
    const p = await sees();
    expect(switches()).toEqual([]);
    expect(p.text()).not.toContain(COULD_NOT);
  });

  it('the trainers answered but the machines did not: the machine switch is there, and not the line', async () => {
    h.trainer = { trainer: null };
    const p = await sees();
    expect(p.has(MACHINES)).toBe(true);
    expect(p.text()).not.toContain(COULD_NOT);
  });

  it('Feed is closed for this member: no promise that the app sends a change', async () => {
    const p = await sees({}, { view: { kind: 'closed', state: 'verify', wasOn: false }, state: 'verify' });
    expect(p.has('share-closed')).toBe(true);
    expect(p.text()).not.toContain(COULD_NOT);
  });

  it.each(['offline', 'failed', 'loading'])('a member who shares with gym mates can stop it, also when the kept posts are too old to show (%s)', async (kind) => {
    const p = await sees({}, { view: { kind }, on: true, state: 'on' });
    expect(checked(MATES)).toBe(true);
    // The other settings of Feed need the feed: no way to a page that cannot show them.
    expect(p.has('feed-settings-open')).toBe(false);
    await p.tap(MATES);
    expect(h.did).toEqual([]);
    await p.tap(FEED_WORDS.off.yes);
    expect(h.did).toEqual(['stops Feed']);
  });

  it('a member who does not share: no switch while it is not known if this gym has a Feed', async () => {
    h.feed = { kind: 'offline' };
    await sees();
    expect(h.did).toEqual(['asks Feed']);
    expect(page!.has(MATES)).toBe(false);
  });

  it('a member who shares with trainers can stop it: the change is kept, and the switch stays under the finger', async () => {
    const p = await sees({ shareWithTrainers: true });
    expect(checked(TRAINERS)).toBe(true);
    // Not known which trainer, so no name and no button.
    expect(p.text()).not.toContain('Your trainer');
    expect(p.text()).not.toContain('Ask my trainer for help');
    await p.tap(TRAINERS);
    expect(prefs.getState()).toMatchObject({ shareWithTrainers: false, trainerSharePending: true });
    await rest();
    // The gym heard it: nothing waits any more, and the switch is still there until the page closes.
    prefs.setState({ trainerSharePending: false });
    await p.settle();
    expect(checked(TRAINERS)).toBe(false);
    expect(h.did).toContain('trainers');
  });

  it('a stop that the gym has not heard yet: the switch is there, and off', async () => {
    await sees({ trainerSharePending: true });
    expect(checked(TRAINERS)).toBe(false);
  });
});

describe('the answers come one after another', () => {
  const answers = { machines: { on: true }, trainer: { trainer: 'Ravi' } };
  for (const last of ['machines', 'trainer'] as const) {
    it(`no switch comes over another: the switch of Feed is first, the others come in one step after the slowest answer (${last})`, async () => {
      let open = (): void => undefined;
      h.gates[last] = new Promise<void>((done) => (open = done));
      Object.assign(h, answers);
      const p = await sees({ shareWithTrainers: true }, { view: ON, on: true, state: 'on' });
      expect(switches()).toEqual([MATES]);
      expect(p.text()).not.toContain('Busy machines');
      open();
      await rest();
      expect(switches()).toEqual([MATES, MACHINES, TRAINERS]);
      // The new line stands under the first card, so it pushes no switch of the first moment down.
      expect(p.text().indexOf(MATES.slice(7))).toBeLessThan(p.text().indexOf('If your gym turns on Busy machines'));
    });
  }

  it('Feed was never opened on this phone: nothing shows before its answer, then all in one step', async () => {
    let open = (): void => undefined;
    h.gates.feed = new Promise<void>((done) => (open = done));
    Object.assign(h, answers, { feed: { kind: 'off', busy: false, failed: false, waiting: false, photo: null } });
    await sees({ shareWithTrainers: true });
    expect(switches()).toEqual([]);
    open();
    await rest();
    expect(switches()).toEqual([MATES, MACHINES, TRAINERS]);
  });
});

describe('the line under the trainers switch says all that the phone sends (R-1277)', () => {
  const RECENT = TRAINER_WORDS.shareCaptionRecent;
  for (const [name, state, line] of [
    ['nobody could answer', { trainer: null }, RECENT],
    ['only the question about "Ask a trainer" failed', { trainer: { trainer: null } }, RECENT],
    ['the gym has "Ask a trainer"', { trainer: { trainer: null }, choices: { people: [] } }, RECENT],
    ['the server said that it takes no recent workouts', { trainer: { trainer: null }, noAsk: true }, TRAINER_WORDS.shareCaption],
  ] as const) {
    it(name, async () => {
      Object.assign(h, state);
      expect((await sees({ shareWithTrainers: true })).byId(TRAINERS).caption).toBe(line);
    });
  }
});

describe('still works: the page with an answer', () => {
  it('a gym with everything: all switches, the trainer, and no line about the gym', async () => {
    Object.assign(h, { machines: { on: true }, trainer: { trainer: 'Ravi' } });
    const p = await sees({ shareWithTrainers: true }, { view: ON, on: true, state: 'on' });
    expect(switches()).toEqual([MATES, MACHINES, TRAINERS]);
    expect(p.text()).toContain('Your trainer: Ravi');
    expect(p.text()).not.toContain(COULD_NOT);
    expect(h.did).toEqual([]);
  });

  it('a gym with no Busy machines: no machine switch and no machine line', async () => {
    h.machines = { on: false };
    const p = await sees();
    expect(p.has(MACHINES)).toBe(false);
    expect(p.text()).not.toContain('Busy machines');
  });

  it('a gym that has trainers but no Feed: the trainers switch is there, and a tap stops the sharing (R-1277)', async () => {
    Object.assign(h, { machines: { on: false }, trainer: { trainer: null } });
    const p = await sees({ shareWithTrainers: true });
    await p.tap(TRAINERS);
    await rest();
    expect(checked(TRAINERS)).toBe(false);
    expect(prefs.getState()).toMatchObject({ shareWithTrainers: false, trainerSharePending: true });
    expect(h.did).toContain('trainers');
  });
});
