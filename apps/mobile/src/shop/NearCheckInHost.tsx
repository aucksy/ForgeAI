/**
 * R-1208 (F221) task 3.15, design D7: our small sheet before the phone's own question about location. Drawn once, in
 * app/_layout.tsx. It comes by itself 2 seconds after a workout is on the screen.
 *
 *  - One button on both phones and no way past it; the member can say no in the phone's own question. Apple wants a page
 *    before its question to lead only to that question.
 *  - Nothing may lie under or over it, and it never comes in the middle of a workout: sheetMay in nearWords.ts says when.
 *  - A question of the app that comes while it is open wins, and so does another page: our sheet goes, for this workout.
 *    ConfirmHost then waits until it has slid away.
 *  - The sheet is gone before the phone asks. It never writes to the workout store: the workout runs on.
 *
 * test/shop/drawnNearSheet.test.ts holds it.
 */
import { useNavigationContainerRef } from 'expo-router';
import { useEffect } from 'react';
import { AppState, Keyboard, Text, View } from 'react-native';
import { create } from 'zustand';

import { PrimaryButton, Sheet, useConfirmStore } from '@/components/ui';
import { SHEET_CLOSE_MS, sheetOpenNow, sheetWaitNow } from '@/components/ui/sheetClock';
import { useGymTheme } from '@/theme/gymTheme';
import { color, space, type } from '@/theme/tokens';
import { frontScreen } from '@/tracker/phone/widgetLink';

import { askState, nearIsFor, nearSheet } from './nearCheckIn';
import { nearSheetAnswered } from './nearCheckInRun';
import { useNearState } from './nearHooks';
import { sheetMay } from './nearWords';
import { useVerifyPrompt } from './verifyPrompt';

const FIRST_MS = 2_000;
const AGAIN_MS = 1_000;

/**
 * Each value is the start time of a workout. `open` = the sheet shows in it; `over` = no sheet in it any more: another
 * pop-up was open, it was too late, or the member has answered. Kept outside the part, so new gym colours (the screens
 * are drawn again) neither lose an open sheet nor bring it a second time.
 */
interface NearSheetState {
  open: number | null;
  over: number | null;
}
const CLOSED: NearSheetState = { open: null, over: null };
const useNearSheet = create<NearSheetState>(() => CLOSED);

/** Tests only. */
export function resetNearSheetForTests(): void {
  useNearSheet.setState(CLOSED);
}

async function goOn(): Promise<void> {
  const { open } = useNearSheet.getState();
  if (open == null) return; // a second tap while it slides away
  useNearSheet.setState({ open: null, over: open });
  await new Promise((done) => setTimeout(done, SHEET_CLOSE_MS));
  await askPhone();
  await nearSheetAnswered();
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

function onWorkoutPage(nav: ReturnType<typeof useNavigationContainerRef>): boolean {
  return nav.isReady() && frontScreen(nav.getRootState() as Parameters<typeof frontScreen>[0]) === 'session/active';
}

/** Since when the app is in front (0 = since it opened); null = it is not. */
let activeSince: number | null = 0;

export function NearCheckInHost() {
  const nav = useNavigationContainerRef();
  const open = useNearSheet((s) => s.open);
  const over = useNearSheet((s) => s.over);
  const state = useNearState();
  const startedAt = state.workout?.startedAt ?? null;
  // Before the phone was read, "it said yes for one time only" is a guess.
  const due = (state.ask == null || state.phoneRead) && askState(state).sheet;
  const mayWait = due && open == null && over !== startedAt;
  const asked = useConfirmStore((s) => s.request != null);
  // Only over the workout it came for, only while it is for this person, and never under a question of the app.
  const mayStay = open === startedAt && nearIsFor(state) && !asked;

  useEffect(() => {
    activeSince = AppState.currentState === 'active' ? 0 : null;
    const sub = AppState.addEventListener('change', (s) => {
      activeSince = s === 'active' ? Date.now() : null;
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (!mayWait || startedAt == null) return undefined;
    let timer: ReturnType<typeof setTimeout>;
    const look = (): void => {
      const may = sheetMay(
        {
          startedAt,
          sheetOpen: sheetOpenNow(),
          sheetWait: sheetWaitNow(),
          question: useConfirmStore.getState().request != null,
          verify: useVerifyPrompt.getState().gymName != null,
          opening: useGymTheme.getState().opening != null,
          activeSince,
          onWorkout: onWorkoutPage(nav),
          keyboard: Keyboard.isVisible(),
        },
        Date.now(),
      );
      if (may === 'open') useNearSheet.setState({ open: startedAt });
      else if (may === 'skip') useNearSheet.setState({ over: startedAt });
      else timer = setTimeout(look, AGAIN_MS);
    };
    timer = setTimeout(look, FIRST_MS);
    return () => clearTimeout(timer);
  }, [mayWait, startedAt, nav]);

  // Another page came in front (the changed terms, a tapped notification): never over it.
  useEffect(() => {
    if (open == null) return undefined;
    return nav.addListener('state', () => {
      if (!onWorkoutPage(nav)) useNearSheet.setState({ open: null, over: open });
    });
  }, [open, nav]);

  useEffect(() => {
    if (open != null && !mayStay) useNearSheet.setState({ open: null, over: open });
  }, [open, mayStay]);

  const words = nearSheet(state.spots[0]?.gymName ?? 'your gym');
  return (
    <Sheet
      visible={open != null && mayStay}
      title={words.title}
      onClose={() => undefined}
      mustAnswer
      footer={<PrimaryButton label={words.button} onPress={() => void goOn()} testID="near-continue" />}
    >
      <View testID="near-sheet" style={{ paddingBottom: space.sm }}>
        <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{words.text}</Text>
      </View>
    </Sheet>
  );
}
