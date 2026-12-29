/**
 * The floating feedback button's state (R-149): on or off (Settings → Send feedback; on by default on
 * every copy in the early days, owner 4 Nov 2026: feedbackButtonOn),
 * where the member left it, and which screen the sheet is open for. Kept in the app's own meta table.
 */
import Constants from 'expo-constants';
import { create } from 'zustand';

import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

import { phoneNative } from '@/tracker/phone/native';

import { DEFAULT_SPOT, feedbackButtonOn, parseSpot, type ButtonSpot } from './feedbackButton';
import { distributionFrom, readInstaller } from './installSource';

const ON_KEY = 'feedback_button';
/**
 * R-704: a new key, so every phone starts once in the new bottom-right corner (a spot saved for the old edge
 * tab could sit over row arrows now that the whole button shows). The old key is simply no longer read.
 */
const SPOT_KEY = 'feedback_button_spot_v3';
// R-872 (6 Dec 2026): v3, so every phone starts once in the new resting spot inside the bottom strip (a spot dragged
// up before could sit over content).

interface FeedbackButtonState {
  loaded: boolean;
  enabled: boolean;
  spot: ButtonSpot;
  /** The screen the sheet is open for; null = closed. */
  sheetFor: string | null;
  /** R-872: the tab bar's measured height without its spacer (dp); null until it has drawn. Not saved. */
  tabBarHeight: number | null;
  setTabBarHeight: (h: number) => void;
  /** R-1410: the round button has stepped aside (the member scrolls down). Not saved; every page starts with false. */
  aside: boolean;
  setAside: (aside: boolean) => void;
  load: () => Promise<void>;
  setEnabled: (on: boolean) => void;
  setSpot: (spot: ButtonSpot) => void;
  open: (screen: string) => void;
  close: () => void;
}

/** Where this copy came from (Play or GitHub); GitHub when the phone cannot say. */
function thisCopy(): 'play' | 'github' {
  try {
    return distributionFrom(readInstaller(phoneNative()), Constants.expoConfig?.extra?.distribution);
  } catch {
    return 'github';
  }
}

export const useFeedbackButton = create<FeedbackButtonState>((set, get) => ({
  loaded: false,
  enabled: false,
  spot: DEFAULT_SPOT,
  sheetFor: null,
  tabBarHeight: null,
  setTabBarHeight: (h) => {
    if (h > 0 && Math.round(h) !== get().tabBarHeight) set({ tabBarHeight: Math.round(h) });
  },
  aside: false,
  setAside: (aside) => {
    if (aside !== get().aside) set({ aside });
  },
  load: async () => {
    if (get().loaded) return;
    try {
      const [on, spot] = await Promise.all([getMeta(ON_KEY), getMeta(SPOT_KEY)]);
      set({ loaded: true, enabled: feedbackButtonOn(on, thisCopy()), spot: parseSpot(spot) });
    } catch (e) {
      console.warn('[feedback] button settings not read; using defaults', e);
      set({ loaded: true, enabled: feedbackButtonOn(null, thisCopy()) });
    }
  },
  setEnabled: (on) => {
    set({ enabled: on });
    void enqueueWrite(() => setMeta(ON_KEY, on ? '1' : '0')).catch((e: unknown) => console.warn('[feedback] button on/off not saved', e));
  },
  setSpot: (spot) => {
    set({ spot });
    void enqueueWrite(() => setMeta(SPOT_KEY, JSON.stringify(spot))).catch((e: unknown) => console.warn('[feedback] button spot not saved', e));
  },
  open: (screen) => set({ sheetFor: screen }),
  close: () => set({ sheetFor: null }),
}));
