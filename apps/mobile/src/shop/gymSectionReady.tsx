/**
 * onboarding-signup-fixes D9 (F433, review A4, C2): the Gym part draws one "Loading your gym…" row until its parts
 * have their first answer, then shows them all at once, so "Check in" never shows alone before "Verify your
 * membership" pops in above it.
 *
 * - GymReadyGate: the state lives in the gate (no global store), so it starts fresh each time the Gym part draws and
 *   for each gym (ShopScreen renders it with key={joinCode}). Once ready it never hides again (a pull to refresh
 *   keeps everything on screen).
 * - useReportReady(key, ready): each part calls it with `true` after its first answer (shown, hidden or failed); a
 *   part with no read or a switched-off part reports on its first draw. Outside a gate it does nothing (the cards are
 *   used on other screens too).
 * The rule itself (10 keys, 4,000 ms cap) is pure, in gymReady.ts. Shared code: Android and iPhone alike.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { color, space, type } from '@/theme/tokens';

import { GYM_READY_CAP_MS, GYM_READY_WORDS, gymReady, type GymReadyKey } from './gymReady';

interface GymReadyApi {
  report: (key: GymReadyKey) => void;
}

export const GymReadyContext = createContext<GymReadyApi | null>(null);

export function GymReadyGate({ gymCode, children }: { gymCode: string; children: ReactNode }) {
  // The wait starts when the Gym part draws (not when the Shop screen opened: the Shop part may show first).
  const drawnAt = useRef(Date.now());
  const reported = useRef(new Set<string>());
  const readyRef = useRef(false);
  const [ready, setReady] = useState(false);
  // Another gym on a gate that stayed drawn (the key normally starts a new gate): start again for it.
  const [forCode, setForCode] = useState(gymCode);
  if (forCode !== gymCode) {
    setForCode(gymCode);
    drawnAt.current = Date.now();
    reported.current = new Set<string>();
    readyRef.current = false;
    setReady(false);
  }

  const done = useCallback(() => {
    if (readyRef.current) return;
    readyRef.current = true;
    setReady(true);
  }, []);

  const report = useCallback(
    (key: GymReadyKey) => {
      if (readyRef.current) return;
      reported.current.add(key);
      if (gymReady(reported.current, drawnAt.current, Date.now())) done();
    },
    [done],
  );

  // The cap: 4 seconds after the gate drew, whatever answered shows; late parts appear in their own place.
  useEffect(() => {
    if (ready) return;
    const left = Math.max(0, GYM_READY_CAP_MS - (Date.now() - drawnAt.current));
    const t = setTimeout(done, left);
    return () => clearTimeout(t);
  }, [ready, forCode, done]);

  const api = useMemo<GymReadyApi>(() => ({ report }), [report]);

  return (
    <GymReadyContext.Provider value={api}>
      {!ready ? (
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

/** A part of the Gym part says it has its first answer. Does nothing outside a gate. */
export function useReportReady(key: GymReadyKey, ready = true): void {
  const gate = useContext(GymReadyContext);
  useEffect(() => {
    if (gate == null) return;
    if (ready) gate.report(key);
  }, [gate, key, ready]);
}

/** For a part drawn straight in ShopScreen (the opening hours, the Diet plan row): reports for it, draws nothing. */
export function ReportReady({ part, ready }: { part: GymReadyKey; ready: boolean }) {
  useReportReady(part, ready);
  return null;
}
