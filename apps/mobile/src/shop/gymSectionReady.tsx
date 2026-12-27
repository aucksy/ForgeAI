/**
 * onboarding-signup-fixes D9 (F433, review A4, C2): the Gym part draws one "Loading your gym…" row until its parts
 * have their first answer, then shows them all at once, so "Check in" never shows alone before "Verify your
 * membership" pops in above it.
 * R-1287 (design 6.1): and nothing pushes "Check in" down after that. A card that comes after the page is shown waits
 * for the next visit: the tab gets the focus, the app was away for a minute, a pull to refresh, `newVisit()`. After a
 * tap on a gym notification a late card comes in for 4 seconds.
 *
 * - GymReadyGate: the state lives in the gate (no global store), one gate for each gym. Once ready it never hides again
 *   (a pull to refresh keeps everything on screen). ShopScreen keeps it while Shop or Leaderboard is open (`hidden`).
 * - useReportReady(key, ready): each part calls it with `true` after its answer (shown, hidden or failed) and `false`
 *   while it reads again. Outside a gate it does nothing (the cards are used on other screens too).
 * - useGateHeld(has): is this card there or not. A card whose content is gone goes at once.
 * - useMoneyPlace(has): "Renew my plan" and a fee never wait: a late one shows under "Check in" (gymLate.tsx).
 * The rules (the keys and the limits) are pure, in gymReady.ts. Shared code: Android and iPhone alike.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useVisit } from '@/lib/useVisit';
import { color, space, type } from '@/theme/tokens';

import { GymReadyContext, useGateHeld, type GymReadyApi } from './gymHeld';
import { GYM_READY_WORDS, gymGate, lateStore, onGymTap, takeGymTap, type GymGate, type GymGateState, type GymPartKey, type GymReadyKey } from './gymReady';

export { useGateHeld, useGateValue, useGymLook, useGymPageShown, useMoneyPlace } from './gymHeld';

interface GateProps {
  gymCode: string;
  /** +1 at each pull to refresh. */
  refreshKey?: number;
  /** Shop or Leaderboard is open: the Gym part stays, unseen. */
  hidden?: boolean;
  children: ReactNode;
}

/** Another gym starts again. */
export function GymReadyGate(props: GateProps) {
  return <GymGateView key={props.gymCode} {...props} />;
}

function GymGateView({ refreshKey = 0, hidden = false, children }: GateProps) {
  const gate = useRef<GymGate | null>(null);
  const [st, setSt] = useState<GymGateState>(() => {
    gate.current = gymGate((s) => setSt(s));
    return gate.current.state();
  });
  const [look, setLook] = useState(0);
  const visit = useVisit();

  // The wait starts when the Gym part draws (not when the Shop screen opened: the Shop part may show first).
  useEffect(() => {
    if (visit > 0) gate.current?.begin({ tap: takeGymTap() });
  }, [visit, refreshKey, look]);
  useEffect(() => () => gate.current?.stop(), []);

  const newVisit = useCallback(() => setLook((n) => n + 1), []);
  useEffect(() => onGymTap(newVisit), [newVisit]);
  // Back from Shop or Leaderboard: the page is there at once, and its parts read again.
  const wasHidden = useRef(hidden);
  useEffect(() => {
    if (wasHidden.current && !hidden) newVisit();
    wasHidden.current = hidden;
  }, [hidden, newVisit]);

  const report = useCallback((key: GymPartKey, answered: boolean) => gate.current?.report(key, answered), []);
  const forget = useCallback((key: GymPartKey) => gate.current?.forget(key), []);
  const { ready, loading, open } = st;
  const now = st.now || hidden;
  const [late] = useState(lateStore);
  const api = useMemo<GymReadyApi>(() => ({ report, forget, ready, open, now, newVisit, look, away: hidden, late }), [report, forget, ready, open, now, newVisit, look, hidden, late]);

  return (
    <GymReadyContext.Provider value={api}>
      {!ready && loading ? (
        <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.lg }} testID="gym-section-loading">
          <ActivityIndicator color={color.accent} />
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.inkSecondary }}>{GYM_READY_WORDS.loading}</Text>
        </View>
      ) : null}
      {/* Same View in both branches (no remount): hidden parts keep reading, and are hidden from screen readers too.
          collapsable={false}: a plain View is only layout, so React Native takes it off the screen and hangs its cards one
          level higher. A card that still fades in at that moment keeps its old place: "Bring a friend" lay on "Verify
          with WhatsApp" (iPhone run 51547634224). This View stays, so no card changes its parent. */}
      {ready ? (
        <View collapsable={false}>{children}</View>
      ) : (
        <View collapsable={false} style={{ opacity: 0 }} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {children}
        </View>
      )}
    </GymReadyContext.Provider>
  );
}

/** A part of the Gym part says it has its answer, or reads again. Does nothing outside a gate. */
export function useReportReady(key: GymPartKey, ready = true): void {
  const gate = useContext(GymReadyContext);
  const report = gate?.report;
  const forget = gate?.forget;
  useEffect(() => {
    if (report == null) return;
    report(key, ready);
  }, [report, key, ready]);
  useEffect(() => {
    if (forget == null) return;
    return () => forget(key);
  }, [forget, key]);
}

/** For a part drawn straight in ShopScreen (the opening hours, the Diet plan row): reports for it, draws nothing. */
export function ReportReady({ part, ready }: { part: GymReadyKey; ready: boolean }) {
  useReportReady(part, ready);
  return null;
}

/** The same for a row drawn straight in ShopScreen. */
export function GateHeld({ has, children }: { has: boolean; children: ReactNode }) {
  return useGateHeld(has) ? <>{children}</> : null;
}
