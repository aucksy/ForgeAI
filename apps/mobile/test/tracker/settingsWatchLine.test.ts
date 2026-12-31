/**
 * R-1277 (D-47): the row "Your watch" in Settings, drawn for real (test/helpers/draw.ts) with the app's own rules. What
 * the watch and Wear OS answer is made up: it comes in at the native call. Before, only the rule of the line was tested.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const wear = vi.hoisted(() => ({ state: 'none', versions: '' as string, went: [] as string[] }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('react-native-svg', () => ({ default: 'View', Circle: () => null, Path: () => null }));
vi.mock('expo-constants', () => ({ default: { expoConfig: { version: '0.89.0' } } }));
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  const router = { push: (to: string) => void wear.went.push(to), navigate: () => undefined, canGoBack: () => true, back: () => undefined };
  return { useRouter: () => router, useFocusEffect: (fn: () => (() => void) | undefined) => useEffect(fn, [fn]) };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/components/BubbleRoom', () => ({ BubbleRoom: () => null }));
vi.mock('@/components/settings/GymSettings', () => ({ JoinedGymRows: () => null }));
vi.mock('@/components/stats/parts', async () => {
  const { createElement: el } = await import('react');
  return {
    LinkRow: (p: { title: string; sub?: string; onPress: () => void }) =>
      el('Pressable', { testID: p.title, onPress: p.onPress } as object, el('Text', null, p.sub ? `${p.title}: ${p.sub}` : p.title)),
  };
});
// "The watch has MettleUp" is kept in the database.
vi.mock('@/db', () => ({ getMeta: async () => null, setMeta: async () => undefined }));
vi.mock('@/db/repos/userRepo', () => ({ getProfile: async () => null }));
vi.mock('@/lib/newDotsStore', () => ({ useLitSpots: () => new Set() }));
vi.mock('@/lib/helpVideosStore', () => ({ useHelpVideoLinks: () => ({ join: null, workout: null }) }));
vi.mock('@/lib/useUnits', () => ({ useUnits: () => 'metric' }));
vi.mock('@/shop/gymShortcut', () => ({ canAddGymShortcut: () => false }));
vi.mock('@/shop/gymStore', () => ({ useGymShop: (pick: (s: { link: null }) => unknown) => pick({ link: null }) }));
vi.mock('@/store/settingsStore', () => ({ useSettings: (pick: (s: object) => unknown) => pick({ unitSystem: 'metric' }) }));
vi.mock('@/plan/memberPlanStore', () => ({ planTodayNow: () => '2026-12-31', useMemberAccess: () => ({ why: 'off' }) }));
vi.mock('@/plan/memberPlan', () => ({ plusRowShown: () => false }));
vi.mock('@/plan/planWords', () => ({ planSubLine: () => null }));
vi.mock('@/theme/appearance', () => ({ useAppearance: (pick: (s: object) => unknown) => pick({ choice: 'phone' }) }));
vi.mock('@/tracker/phone/healthConnect', () => ({ healthState: async () => 'none' }));
vi.mock('@/tracker/phone/phonePrefs', () => ({ usePhonePrefs: (pick: (s: object) => unknown) => pick({ remindersOn: false, reminderMinutes: 0, gymMessagesOn: false }) }));
vi.mock('@/tracker/phone/reminders', () => ({ fmtReminderTime: () => '', remindersBlocked: async () => false }));
vi.mock('@/tracker/phone/widgets', () => ({ widgetsPlaced: () => 0 }));
vi.mock('@/tracker/services/planState', () => ({ readPlanGoal: async () => null }));
vi.mock('@/tracker/store/muscleTipsStore', () => ({ useMuscleTips: (pick: (s: object) => unknown) => pick({ on: true }) }));
vi.mock('@/tracker/store/plateSetupStore', () => ({ usePlateSetupFor: () => null }));
vi.mock('@/tracker/services/plateMath', () => ({ plateSetupLine: () => null }));
vi.mock('@/tracker/store/restTimerStore', () => ({ useRestTimer: (pick: (s: object) => unknown) => pick({ defaultSec: 90, loadDefault: async () => undefined }) }));
vi.mock('@/tracker/store/trackerPrefsStore', () => ({ useTrackerPrefs: (pick: (s: object) => unknown) => pick({ weeklyGoal: null, weightJump: null, repRange: null, previousFrom: 'any', advancedSets: false }) }));
// The two native calls are the edge: all rules above them are the app's own.
vi.mock('@/tracker/services/restCard', () => ({
  nativeWatchAppState: async () => wear.state,
  nativeWatchVersions: async () => wear.versions,
  nativeInstallOnWatch: async () => null,
  nativeUpdateOnWatch: async () => null,
}));

import SettingsScreen from '@/app/settings/index';

import { draw, phone, type Drawn } from '../helpers/draw';

interface Watch {
  version: string | null;
  hasApp?: boolean;
}
let page: Drawn | null = null;
/** The "Your watch" row of Settings; null when it is not there. `watches` null: Wear OS cannot say. */
async function row(state: string, watches: Watch[] | null): Promise<string | null> {
  wear.state = state;
  wear.versions = JSON.stringify(
    watches ? { ok: true, nodes: watches.map((w, i) => ({ nodeId: `w${i}`, displayName: `Watch ${i}`, hasApp: w.hasApp ?? true, connected: true, versionName: w.version })) } : { ok: false },
  );
  page = draw(createElement(SettingsScreen));
  await page.settle();
  return page.words().find((w) => w.startsWith('Your watch')) ?? null;
}
beforeEach(() => {
  phone.reset();
  wear.went = [];
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('the row "Your watch" in Settings', () => {
  it('the watch has an older MettleUp than the phone: the row says so, and opens the page', async () => {
    expect(await row('installed', [{ version: '0.87.0' }])).toBe('Your watch: Older version on your watch');
    await page?.tap('Your watch');
    expect(wear.went).toEqual(['/settings/watch']);
  });

  it('two watches, and one of them is older: the row says so', async () => {
    expect(await row('installed', [{ version: '0.89.0' }, { version: '0.87.0' }])).toBe('Your watch: Older version on your watch');
  });

  it('an older watch beside one with no MettleUp: "Install on watch" (the page has both rows)', async () => {
    expect(await row('missing', [{ version: '0.87.0' }, { version: null, hasApp: false }])).toBe('Your watch: Install on watch');
  });

  it.each([
    ['the version of the phone', [{ version: '0.89.0' }]],
    ['a newer version', [{ version: '0.90.0' }]],
    ['a version that nobody can read', [{ version: 'x' }]],
    ['no answer about versions', null],
  ])('still works: %s: "Installed"', async (_, watches) => {
    expect(await row('installed', watches)).toBe('Your watch: Installed');
  });

  it('no watch: no row', async () => {
    expect(await row('none', [])).toBeNull();
  });
});
