/**
 * R-1277 (D-47): the page "Your watch", drawn for real (test/helpers/draw.ts). What Wear OS says is made up. A connected
 * watch with an older MettleUp than the phone always has its row, also beside a watch that has no MettleUp yet.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { WatchState } from '@/tracker/services/watchInstall';
import type { UpdateResult, WatchNode } from '@/tracker/services/watchUpdate';

const wear = vi.hoisted(() => ({
  state: 'installed' as WatchState,
  nodes: [] as WatchNode[],
  result: 'opened' as UpdateResult,
  asked: [] as (string | null)[],
  installs: 0,
  said: [] as string[],
  /** "Open MettleUp on my watch". */
  opens: true,
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.89.0' } } }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useFocusEffect: (fn: () => (() => void) | undefined) => useEffect(fn, [fn]) };
});
vi.mock('@/components/settings/SettingsPage', async () => {
  const { createElement: el } = await import('react');
  return { SettingsPage: (p: { title: string; children: never }) => el('View', null, el('Text', null, p.title), p.children) };
});
vi.mock('@/components/stats/parts', async () => {
  const { createElement: el } = await import('react');
  return {
    LinkRow: (p: { title: string; sub: string; onPress: () => void; testID?: string }) =>
      el('Pressable', { testID: p.testID ?? p.title, onPress: p.onPress } as object, el('Text', null, `${p.title}: ${p.sub}`)),
  };
});
vi.mock('@/tracker/components/WorkoutPrefsCard', () => ({ WatchOpenSwitch: () => null }));
vi.mock('@/tracker/store/restAlertPrefsStore', () => ({ useRestAlertPrefs: (pick: (s: { watchOpen: boolean }) => unknown) => pick({ watchOpen: wear.opens }) }));
vi.mock('@/lib/tell', () => ({ tell: async (title: string) => void wear.said.push(title) }));
vi.mock('@/tracker/services/watchInstall', async (real) => ({
  ...(await real<typeof import('@/tracker/services/watchInstall')>()),
  readWatchState: async () => wear.state,
  installOnWatch: async () => {
    wear.installs += 1;
    return 'opened';
  },
}));
vi.mock('@/tracker/services/watchUpdate', async (real) => {
  const m = await real<typeof import('@/tracker/services/watchUpdate')>();
  return {
    ...m,
    readWatchUpdate: async (version: string) => {
      const read = { ok: true, nodes: wear.nodes, why: '' };
      return { state: m.watchUpdateState(version, read), stale: m.watchesNeedingUpdate(version, read) };
    },
    updateOnWatch: async (node: string | null) => {
      wear.asked.push(node);
      return wear.result;
    },
  };
});

import WatchPage from '@/app/settings/watch';
import { WATCH_WORDS as W } from '@/tracker/services/watchInstall';
import { stepWords } from '@/tracker/services/watchUpdateCard';

import { draw, type Drawn } from '../helpers/draw';

const watch = (nodeId: string, versionName: string | null, hasApp = true): WatchNode => ({ nodeId, displayName: nodeId, hasApp, connected: true, versionName, versionCode: null });
const OLDER = `${W.olderTitle}: ${W.olderTap}`;
const row = (line: string): string => `${W.cardTitle}: ${line}`;

let page: Drawn | null = null;
async function open(state: WatchState, nodes: WatchNode[]): Promise<Drawn> {
  Object.assign(wear, { state, nodes });
  page = draw(createElement(WatchPage));
  await page.settle();
  return page;
}
beforeEach(() => {
  Object.assign(wear, { result: 'opened', asked: [], installs: 0, said: [], opens: true });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('a watch with an older MettleUp than the phone', () => {
  it('has its row; the tap opens Play Store on that watch and says what to do there', async () => {
    const p = await open('installed', [watch('a', '0.87.0')]);
    expect(p.words()).toEqual(['Your watch', row(W.installed), OLDER]);
    await p.tap('watch-older');
    await p.until(() => wear.said.length === 1);
    expect(wear.asked).toEqual(['a']);
    expect(wear.said).toEqual([stepWords('opened').title]);
  });

  it('beside a watch that has no MettleUp yet: both rows, and each tap does its own work', async () => {
    const p = await open('missing', [watch('a', '0.87.0'), watch('b', null, false)]);
    expect(p.words()).toEqual(['Your watch', row(W.install), OLDER]);
    await p.tap('watch-older');
    await p.until(() => wear.said.length === 1);
    expect([wear.asked, wear.installs]).toEqual([['a'], 0]);
    await p.tap(W.cardTitle);
    await p.until(() => wear.said.length === 2);
    expect([wear.asked, wear.installs]).toEqual([['a'], 1]);
  });

  it('went away before the tap: the words of a watch that is not connected', async () => {
    wear.result = 'none';
    const p = await open('installed', [watch('a', null)]);
    await p.tap('watch-older');
    await p.until(() => wear.said.length === 1);
    expect(wear.said).toEqual([W.noWatch]);
  });
});

it('every watch has the version of the phone: "Installed", and no row about a version', async () => {
  const p = await open('installed', [watch('a', '0.89.0')]);
  expect(p.words()).toEqual(['Your watch', row(W.installed)]);
});

it('Wear OS cannot say the version of the watch: "Installed", and no row about a version', async () => {
  const p = await open('installed', [watch('a', 'not a version')]);
  expect(p.words()).toEqual(['Your watch', row(W.installed)]);
});

describe('a tap on "Installed" says what happens at the next workout', () => {
  it.each([
    [true, 'MettleUp is already on your watch. When you start a workout, it opens on your watch too.'],
    [false, 'MettleUp is already on your watch. Open it there when you start a workout.'],
  ])('"Open MettleUp on my watch" is %s', async (opens, line) => {
    wear.opens = opens;
    const p = await open('installed', [watch('a', '0.89.0')]);
    await p.tap(W.cardTitle);
    await p.until(() => wear.said.length === 1);
    expect([wear.said, wear.installs]).toEqual([[line], 0]);
  });
});

it('no watch: neither row', async () => {
  const p = await open('none', []);
  expect(p.words()).toEqual(['Your watch']);
});
