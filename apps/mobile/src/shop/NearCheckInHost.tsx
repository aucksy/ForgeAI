/**
 * R-1208 (F221) task 3.6, design D7: our sheet before the phone's own question about location. Drawn once, in
 * app/_layout.tsx. It comes by itself 2 seconds after a workout is on the screen, and "Set up" in the Gym tab opens it.
 *
 *  - Nothing may lie under or over it: it opens only when the workout is the screen in front, no other sheet or question
 *    is open and the keyboard is closed. Else it tries again each second, for 60 seconds, then at the next workout start.
 *  - iPhone: one button and no way past it, because Apple wants a page before its question to lead only to that question.
 *  - Android: the ×, the back key and a tap beside it all mean "Not now".
 *  - The sheet is gone before the phone asks. It never writes to the workout store: the workout runs on.
 */
import { useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Keyboard, Platform, Text, View } from 'react-native';
import { create } from 'zustand';

import { GhostButton, PrimaryButton, Sheet, useConfirmStore } from '@/components/ui';
import { SHEET_CLOSE_MS, sheetOpenNow, sheetWaitNow } from '@/components/ui/sheetClock';
import { useGymTheme } from '@/theme/gymTheme';
import { color, space, type } from '@/theme/tokens';
import { frontScreen } from '@/tracker/phone/widgetLink';

import { askState, nearIsFor, nearSheet } from './nearCheckIn';
import { nearSheetAnswered } from './nearCheckInRun';
import { useNearState } from './nearHooks';
import { useVerifyPrompt } from './verifyPrompt';

const FIRST_MS = 2_000;
const AGAIN_MS = 1_000;
const MOST_TRIES = 60;

/** Kept outside the part, so new gym colours (the screens are drawn again) do not lose an open sheet. */
const useNearSheet = create<{ open: { fromRow: boolean } | null; asking: boolean }>(() => ({ open: null, asking: false }));

/** "Set up" in the Gym tab. */
export function openNearSheet(): void {
  const s = useNearSheet.getState();
  if (!s.open && !s.asking && !sheetOpenNow()) useNearSheet.setState({ open: { fromRow: true } });
}

async function answer(go: boolean): Promise<void> {
  const open = useNearSheet.getState().open;
  if (!open) return; // a second tap while it slides away
  useNearSheet.setState({ open: null, asking: true });
  try {
    if (go) {
      await new Promise((done) => setTimeout(done, SHEET_CLOSE_MS));
      await askPhone();
    }
    await nearSheetAnswered({ go, fromRow: open.fromRow });
  } finally {
    useNearSheet.setState({ asking: false });
  }
}

/** The phone's own question; it does not show when the phone has its answer already. */
async function askPhone(): Promise<void> {
  try {
    const L = await import('expo-location');
    await L.requestForegroundPermissionsAsync();
  } catch {
    console.warn('[ForgeErr] near check-in: the phone could not ask about location');
  }
}

const iphone = Platform.OS === 'ios';

export function NearCheckInHost() {
  const nav = useNavigationContainerRef();
  const open = useNearSheet((s) => s.open);
  const asking = useNearSheet((s) => s.asking);
  const state = useNearState();
  // Before the phone was read, "it said yes for one time only" is a guess.
  const due = (state.ask == null || state.phoneRead) && askState(state, Date.now(), iphone ? 'ios' : 'android').sheet;
  const startedAt = state.workout?.startedAt ?? null;
  const mayWait = due && !open && !asking;

  useEffect(() => {
    if (!mayWait) return undefined;
    let tries = 0;
    let timer: ReturnType<typeof setTimeout>;
    const clear = (): boolean =>
      nav.isReady() &&
      frontScreen(nav.getRootState() as Parameters<typeof frontScreen>[0]) === 'session/active' &&
      AppState.currentState === 'active' &&
      !Keyboard.isVisible() &&
      !sheetOpenNow() &&
      sheetWaitNow() === 0 &&
      useConfirmStore.getState().request == null &&
      useVerifyPrompt.getState().gymName == null &&
      useGymTheme.getState().opening == null;
    const look = (): void => {
      if (clear()) {
        useNearSheet.setState({ open: { fromRow: false } });
        return;
      }
      tries += 1;
      if (tries < MOST_TRIES) timer = setTimeout(look, AGAIN_MS);
    };
    timer = setTimeout(look, FIRST_MS);
    return () => clearTimeout(timer);
  }, [mayWait, startedAt, nav]);

  const words = nearSheet(state.spots[0]?.gymName ?? 'your gym', iphone ? 'ios' : 'android');
  const [go, notNow] = words.buttons;
  const no = (): void => void answer(false);
  const body = { fontFamily: type.body, fontSize: type.size.body, lineHeight: 22 } as const;
  return (
    <Sheet
      visible={open != null && nearIsFor(state)}
      title={words.title}
      onClose={no}
      closeLabel={notNow}
      mustAnswer={iphone}
      footer={
        <View style={{ gap: space.sm }}>
          <PrimaryButton label={go} onPress={() => void answer(true)} testID="near-continue" />
          {notNow ? <GhostButton label={notNow} onPress={no} testID="near-not-now" /> : null}
        </View>
      }
    >
      <View testID="near-sheet" style={{ gap: space.lg, paddingBottom: space.sm }}>
        <Text style={{ ...body, color: color.ink }}>{words.text}</Text>
        <View style={{ gap: space.md }}>
          {words.points.map((point) => (
            <View key={point} style={{ flexDirection: 'row', gap: space.md }}>
              <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: color.accent }} />
              <Text style={{ ...body, flex: 1, color: color.inkSecondary }}>{point}</Text>
            </View>
          ))}
        </View>
      </View>
    </Sheet>
  );
}
