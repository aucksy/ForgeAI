/**
 * R-1301, rows 8 and 9: "Save as routine" from the menu of a workout. The menu, the folder list, the message and the
 * routine limit are drawn for real (test/helpers/draw.ts) and tapped. Before, no test read the message after a save,
 * picked a folder, met the limit from here, or tapped "Open routine".
 * Stand-ins: the database, the member's plan, the number of routines, the router and the native parts.
 */
import { createElement, Fragment } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  folders: [] as { id: string; name: string; following: boolean; source: null; settings: object; routines: unknown[] }[],
  basic: false,
  own: 0,
  storeRefuses: false,
  saved: [] as { name: string; folderId: string | null }[],
  went: [] as unknown[],
}));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ useRouter: () => ({ push: (to: unknown) => void h.went.push(to) }) }));
vi.mock('@/components/ui', async () => ({ ...(await import('../helpers/draw')).kitPart(), askConfirm: (await import('@/components/ui/confirmStore')).askConfirm }));
vi.mock('@/components/ui/Sheet', async () => {
  const { createElement: el } = await import('react');
  return {
    Sheet: (await import('../helpers/draw')).kitPart().Sheet,
    SheetRow: (p: { label: string; onPress: () => void }) => el('Pressable', { onPress: p.onPress, accessibilityLabel: p.label } as object, el('Text', null, p.label)),
  };
});
vi.mock('@/components/ui/GhostButton', async () => ({ GhostButton: (await import('../helpers/draw')).kitPart().GhostButton }));
vi.mock('@/components/ui/PrimaryButton', async () => ({ PrimaryButton: (await import('../helpers/draw')).kitPart().PrimaryButton }));
vi.mock('@/tracker/components/DoneSheet', () => ({ DoneSheet: () => null }));
vi.mock('@/tracker/components/TrackerGlyph', () => ({ Glyph: () => null }));
vi.mock('@/tracker/components/ShareSheet', () => ({ ShareSheet: () => null }));
vi.mock('@/tracker/components/ShareTextRow', () => ({ shareTextNow: async () => undefined }));
vi.mock('@/tracker/services/shareText', () => ({ workoutText: () => '' }));
vi.mock('@/tracker/share/workoutCard', () => ({ workoutShareScene: () => null }));
vi.mock('@/tracker/share/workoutInput', () => ({ workoutShareInput: () => ({}) }));
vi.mock('@/tracker/store/trackerPrefsStore', async () => ({ useTrackerPrefs: await (await import('../helpers/draw')).storePart({ bodyFigure: 'male' }) }));
vi.mock('@/tracker/store/activeWorkoutStore', async () => ({
  useActiveWorkout: await (await import('../helpers/draw')).storePart({ startFromSession: async () => undefined, startEditingSession: async () => undefined, hydrate: async () => undefined }),
}));
vi.mock('@/store/dashboardStore', () => ({ useDashboard: { getState: () => ({ refresh: async () => undefined }) } }));
vi.mock('@/tracker/db/trackerSets', () => ({ getSessionSetMeta: async () => new Map() }));
vi.mock('@/tracker/services/editDraft', () => ({ uneditableReason: () => null }));
vi.mock('@/tracker/services/workoutDelete', () => ({ deleteWorkout: async () => ({ deleted: true }) }));
vi.mock('@/tracker/services/workoutStart', () => ({ askAboutOpenWorkout: async () => 'none', showActiveWorkout: () => undefined, openActiveWorkout: async () => undefined }));
vi.mock('@/tracker/services/finishSummary', () => ({
  sessionTitle: () => 'Push day',
  getSessionSummary: async () => ({ session: { id: 's1', title: 'Push day', dateISO: '2026-12-24', dayType: 'push', exercises: [] } }),
}));
vi.mock('@/tracker/db/folderRepo', () => ({ listFolders: async () => h.folders, MY_ROUTINES: 'My routines', OTHER_ROUTINES: 'Other routines' }));
vi.mock('@/plan/memberPlanStore', () => ({ memberAccessNow: () => (h.basic ? { all: false, why: 'basic' } : { all: true, why: 'off' }) }));
vi.mock('@/plan/routineLimit', async (real) => ({ ...(await real<typeof import('@/plan/routineLimit')>()), countOwnRoutines: async () => h.own }));
vi.mock('@/tracker/db/routineRepo', () => ({
  createRoutineFromWorkout: async (r: { name: string; folderId: string | null }) => {
    if (h.storeRefuses) throw new (await import('@/plan/routineLimit')).RoutineLimitError(4, 1);
    h.saved.push({ name: r.name, folderId: r.folderId });
    return 'routine-7';
  },
}));

import { useConfirmStore } from '@/components/ui/confirmStore';
import { ConfirmHost } from '@/components/ui/ConfirmSheet';
import { FeedMenu } from '@/tracker/components/profile/FeedMenu';

import { draw, phone, type Drawn } from '../helpers/draw';

const folder = (id: string, name: string, following: boolean) => ({ id, name, following, source: null, settings: {}, routines: [] });
const LIMIT_TITLE = 'You have 4 routines of your own';
const LIMIT_BODY =
  "On Basic you can make up to 4 routines of your own. Routines from your gym or your trainer don't count. Nothing you made is deleted. MettleUp Plus has no limit, and it is free through a gym that uses MettleUp.";

let page: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  // The question box is one for the whole app: no message of an earlier test stays in it.
  useConfirmStore.setState({ request: null });
  Object.assign(h, { folders: [], basic: false, own: 0, storeRefuses: false, saved: [], went: [] });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

/** Opens the menu of the workout, taps "Save as routine" and waits for the list of folders. */
async function openPicker(): Promise<Drawn> {
  const none = (): void => undefined;
  const menu = createElement(FeedMenu, { request: { id: 's1', mode: 'menu' }, onClose: none, onDeleted: none });
  const p = draw(createElement(Fragment, null, menu, createElement(ConfirmHost)));
  page = p;
  await p.until(() => p.words().includes('Save as routine'));
  await p.tap('Save as routine');
  await p.until(() => p.words().includes('Where should the routine go?'));
  return p;
}
/** Picks a folder and waits for the message with this title. */
async function pick(p: Drawn, row: string, title: string): Promise<void> {
  await p.tap(row);
  await p.until(() => p.words().includes(title));
}

describe('R-1301 row 8: the plan is called "My routines"', () => {
  it('the first choice and the message both name "Other routines"', async () => {
    h.folders = [folder('plan', 'My routines', true)];
    const p = await openPicker();
    await pick(p, 'Other routines, Not in your plan', 'Saved as a routine');
    expect(h.saved).toEqual([{ name: 'Push day', folderId: null }]);
    expect(p.words()).toContain('It is in Other routines. Your plan has not changed.');
  });
});

describe('R-1301 row 9: still works', () => {
  beforeEach(() => {
    h.folders = [folder('plan', 'Strong start', true), folder('hotel', 'Hotel gym', false)];
  });

  it('a picked folder: saved there, and the message names it; "Done" opens nothing', async () => {
    const p = await openPicker();
    await pick(p, 'Hotel gym, 0 routines', 'Saved as a routine');
    expect(h.saved).toEqual([{ name: 'Push day', folderId: 'hotel' }]);
    expect(p.words()).toContain('It is in Hotel gym. Your plan has not changed.');
    await p.tap('Done');
    expect(p.words()).not.toContain('Saved as a routine');
    expect(h.went).toEqual([]);
  });

  it('the plan picked: the message says that Up next will include it', async () => {
    const p = await openPicker();
    await pick(p, 'Strong start, Your plan · Up next will include it', 'Saved as a routine');
    expect(h.saved).toEqual([{ name: 'Push day', folderId: 'plan' }]);
    expect(p.words()).toContain('It is in Strong start, your plan — Up next will include it.');
  });

  it('"Open routine" opens the routine that was saved', async () => {
    const p = await openPicker();
    await pick(p, 'My routines, Not in your plan', 'Saved as a routine');
    expect(p.words()).toContain('It is in My routines. Your plan has not changed.');
    await p.tap('Open routine');
    expect(h.went).toEqual([{ pathname: '/routines/[id]', params: { id: 'routine-7' } }]);
  });

  it('Basic with 4 routines: the limit question, nothing saved, and "See your plan" opens the plan page', async () => {
    Object.assign(h, { basic: true, own: 4 });
    const p = await openPicker();
    await pick(p, 'Hotel gym, 0 routines', LIMIT_TITLE);
    expect(p.words()).toEqual(expect.arrayContaining([LIMIT_BODY, 'See your plan', 'Not now']));
    expect(p.words()).not.toContain('Saved as a routine');
    expect(h.saved).toEqual([]);
    await p.tap('See your plan');
    expect(h.went).toEqual(['/plus']);
  });

  it('Basic with 3 routines: there is room, so it is saved', async () => {
    Object.assign(h, { basic: true, own: 3 });
    const p = await openPicker();
    await pick(p, 'Hotel gym, 0 routines', 'Saved as a routine');
    expect(h.saved).toHaveLength(1);
  });

  it('the store itself refuses: the same limit question, and "Not now" stays here', async () => {
    h.storeRefuses = true;
    const p = await openPicker();
    await pick(p, 'Hotel gym, 0 routines', LIMIT_TITLE);
    expect(p.words()).toContain(LIMIT_BODY);
    await p.tap('Not now');
    expect(p.words()).not.toContain(LIMIT_TITLE);
    expect(h.went).toEqual([]);
  });
});
