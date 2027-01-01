import { LinearGradient } from 'expo-linear-gradient';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Keyboard, Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WholeWordsText } from '@/components/WholeWordsText';
import { fixedPageGaps, keyboardCover, pinnedBarEnd, revealTargetY, screenEndRoom } from '@/lib/screenBottom';
import { color, gradients, motion, space, type } from '@/theme/tokens';

import { IconButton } from './IconButton';
import { usePageFill } from './PageFill';
import { useReduceMotion } from './useReduceMotion';
import { useTypingRoom } from './useTypingRoom';

export interface ScreenProps {
  title?: string;
  subtitle?: string;
  /** Wrap content in a ScrollView (default true). */
  scroll?: boolean;
  /** Node rendered on the right of the header row. */
  right?: ReactNode;
  /**
   * Audit Phase 7 (one way to leave a page): a pushed page passes its "leave" here and gets the
   * one back arrow, top-left beside the title, spoken "Go back". × is only for sheets and create
   * forms (they pass their own × as `right`).
   */
  onBack?: () => void;
  /** Remove horizontal screen padding (edge-to-edge content). */
  noPad?: boolean;
  children?: ReactNode;
}

/**
 * R-934 (6 Dec 2026): true when something drawn under this screen already holds the phone's bottom bar (R-872's strip
 * around the round Help button, or the tab bar). The root navigator sets it for every Stack screen (app/_layout.tsx);
 * outside the navigator (the welcome flow) it stays false, so the page leaves the bar's room itself.
 */
export const ScreenBottomHeld = createContext(false);

/**
 * F438 (1b proof find, 20 Dec 2026): a part that opens inside a scrolling page calls this with its own View, and the
 * page scrolls down just enough that the whole opened part shows (lib/screenBottom.ts revealScrollBy). Null on a
 * page that does not scroll.
 */
/** F438: the longest a reveal waits for the page to take its new length. */
export const REVEAL_WAIT_MS = 300;
/** F438: how long after an opening every new page length checks again that the opened part shows. */
export const REVEAL_WINDOW_MS = 1000;
export const ScreenReveal = createContext<((node: View | null) => void) | null>(null);
/**
 * R-1156: the same for a part with a text box (useAboveKeyboard.ts): the page shows the whole part above the open keyboard.
 */
export const ScreenTypingReveal = createContext<((node: View | null) => void) | null>(null);

/**
 * R-934: the bottom bar's height this page must keep clear itself (Android navigation bar, iPhone home indicator):
 * 0 when something under the screen holds it, else the real safe-area bottom inset. Pages that pin their own bottom
 * bar (scroll={false}) and lists that scroll on their own use this, never the raw inset.
 */
export function useScreenBottomInset(): number {
  const insets = useSafeAreaInsets();
  const held = useContext(ScreenBottomHeld);
  return held ? 0 : Math.max(0, insets.bottom);
}

/** TF-030: the room under a page's own pinned bottom bar (lib/screenBottom.ts pinnedBarEnd). */
export function usePinnedBarEnd(): number {
  const insets = useSafeAreaInsets();
  const held = useContext(ScreenBottomHeld);
  return pinnedBarEnd({ insetBottom: insets.bottom, held });
}

/**
 * Page shell: backdrop gradient wash + ember glow, safe area, animated header, and a solid
 * strip behind the status bar so nothing scrolls under the clock.
 */
/**
 * R-985: page titles that could not keep a whole word beside the back arrow and the right-hand button, even at the
 * normal-text size (per title, window width and phone text size). Those draw on their own full-width line.
 */
const titleOwnLine = new Set<string>();

export function Screen({ title, subtitle, scroll = true, right, onBack, noPad, children }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const held = useContext(ScreenBottomHeld);
  const reduced = useReduceMotion();
  // TF-030: a page that does not scroll keeps small top gaps in a short window (lib/screenBottom.ts).
  const gaps = fixedPageGaps({ winH: useWindowDimensions().height, scroll });
  const win = useWindowDimensions();
  const hasHeader = Boolean(title || subtitle || right || onBack);
  // R-985: at large text, a title that would split a word beside the buttons ("Exerci / ses") moves under the
  // buttons, on its own line, at full size (the iOS large-title way); there it shrinks only if a word is still
  // wider than the page. Normal text never gets here.
  // Kept in React state, not only the module Set: the React Compiler memoizes what it reads from a plain Set, so a
  // Set change alone never redrew the header (run 48857866547: toOwnLine ran, "Exerci / ses" stayed).
  const sharesRow = Boolean(onBack || right);
  const lineKey = `${title ?? ''}|${Math.round(win.width)}|${win.fontScale}|${Boolean(onBack)}|${Boolean(right)}`;
  const [own, setOwn] = useState(() => ({ key: lineKey, on: titleOwnLine.has(lineKey) }));
  if (own.key !== lineKey) setOwn({ key: lineKey, on: titleOwnLine.has(lineKey) });
  const ownLine = Boolean(title) && sharesRow && own.key === lineKey && own.on;
  const toOwnLine = () => {
    if (titleOwnLine.size > 200) titleOwnLine.clear();
    titleOwnLine.add(lineKey);
    setOwn((o) => (o.key === lineKey && o.on ? o : { key: lineKey, on: true }));
  };
  const titleText = (where: 'row' | 'own') => (
    // Phase 7: the page title is the first heading a screen reader can jump to.
    <WholeWordsText
      accessibilityRole="header"
      wordsKey={where}
      onNoFit={where === 'row' && sharesRow ? toOwnLine : undefined}
      noFitAtOnce={where === 'row' && sharesRow}
      style={{
        fontFamily: type.display,
        fontSize: type.size.h1,
        color: color.ink,
        letterSpacing: -0.5,
      }}
    >
      {title}
    </WholeWordsText>
  );
  const subtitleText = subtitle ? (
    <Text
      style={{
        fontFamily: type.bodyMedium,
        fontSize: type.size.sub,
        color: color.inkSecondary,
        marginTop: 3,
      }}
    >
      {subtitle}
    </Text>
  ) : null;

  const header = !hasHeader ? null : ownLine ? (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(motion.slow)}
      style={{ marginBottom: gaps.underHeader, paddingHorizontal: noPad ? space.screenX : 0 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md }}>
        {onBack ? <IconButton icon="chevron-left" onPress={onBack} accessibilityLabel="Go back" testID="screen-go-back-own-line" /> : <View />}
        {right}
      </View>
      <View style={{ marginTop: space.sm }}>
        {titleText('own')}
        {subtitleText}
      </View>
    </Animated.View>
  ) : (
    <Animated.View
      entering={reduced ? undefined : FadeInDown.duration(motion.slow)}
      style={{
        flexDirection: 'row',
        // With a back arrow the row lines up on the title's first line (as the exercise page).
        alignItems: onBack ? 'flex-start' : 'flex-end',
        justifyContent: 'space-between',
        gap: onBack ? space.md : 0,
        marginBottom: gaps.underHeader,
        paddingHorizontal: noPad ? space.screenX : 0,
      }}
    >
      {onBack ? <IconButton icon="chevron-left" onPress={onBack} accessibilityLabel="Go back" /> : null}
      <View style={{ flex: 1, paddingRight: right ? space.md : 0, paddingTop: onBack ? 4 : 0 }}>
        {title ? titleText('row') : null}
        {subtitleText}
      </View>
      {right}
    </Animated.View>
  );

  const padTop = insets.top + gaps.top;
  const scrollRef = useRef<ScrollView>(null);
  const frameRef = useRef<View>(null);
  const offsetY = useRef(0);
  // The scrolling part's own height (its onLayout), for revealTargetY.
  const scrollH = useRef(0);
  // R-1156: how much of this page the open iPhone keyboard covers, only while a part asked for room (revealTyping).
  const keyboardOver = useRef(0);
  // F438 build find (21 Dec 2026, run 50686836291): the target is worked out in page terms (the box's place in the
  // page's content), so a check made while an earlier scroll is still moving asks for the same end point.
  const revealNow = useCallback((node: View) => {
    // React Native's ScrollView has getInnerViewRef at run time, but its TypeScript types leave it out (CI 50851719569
    // typecheck, TS2551); the call stays optional, so a build without it only skips the scroll.
    const inner = (scrollRef.current as (ScrollView & { getInnerViewRef?: () => unknown }) | null)?.getInnerViewRef?.();
    if (!inner) return;
    node.measureLayout(
      inner as unknown as Parameters<View['measureLayout']>[0],
      (_x, y, _w, h) => {
        const to = revealTargetY({ boxTop: y, boxBottom: y + h, viewHeight: scrollH.current - keyboardOver.current, topCover: insets.top, margin: space.md, current: offsetY.current });
        if (to != null) scrollRef.current?.scrollTo({ y: to, animated: !reduced });
      },
      () => undefined,
    );
  }, [insets.top, reduced]);
  // F438 build (20 Dec 2026, phone run 50578950882, 7 routines): the opened card was the page's last box, and a
  // scroll asked for at once was stopped at the page's OLD end (the page had not taken its new length yet), so the
  // 2 buttons stayed cut. The scroll now waits for the new length (onContentSizeChange), or 300 ms at most.
  // Owner phone, try-out 50607538547 (link-1.png, text 1.3): the card grows in more than one step (the hint wraps to a
  // 2nd line later), so a single scroll at the first new length still stopped short by about 20 dp. For
  // REVEAL_WINDOW_MS after the opening, every new length checks again; the check scrolls only by what is missing.
  const pendingReveal = useRef<{ node: View; until: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  const runPendingReveal = useCallback(() => {
    const p = pendingReveal.current;
    if (!p) return;
    if (Date.now() > p.until) {
      pendingReveal.current = null;
      return;
    }
    revealNow(p.node);
  }, [revealNow]);
  const reveal = useCallback((node: View | null) => {
    if (!node) return;
    if (pendingReveal.current) clearTimeout(pendingReveal.current.timer);
    pendingReveal.current = { node, until: Date.now() + REVEAL_WINDOW_MS, timer: setTimeout(runPendingReveal, REVEAL_WAIT_MS) };
  }, [runPendingReveal]);
  // R-1410: a page that scrolls runs down to the tab bar or the phone's edge; the round Help button steps aside for it.
  const fill = usePageFill(scroll);
  // R-1156: room for the iPhone keyboard; the box with the cursor stays above it. The clock strip covers the top.
  const typing = useTypingRoom(scrollRef, insets.top);
  // R-1156: a part with a text box AND its button (useAboveKeyboard.ts) shows whole above the keyboard. On Android the page
  // itself gets shorter (KeyboardRoom); on the iPhone useTypingRoom makes the room, and here only the covered part is measured.
  // While the box has the cursor, every new page length looks again (a card can come in above it when the server answers);
  // null ends that: the box let go of the cursor.
  const revealTyping = useCallback((node: View | null) => {
    if (!node) {
      if (pendingReveal.current) pendingReveal.current.until = 0;
      return;
    }
    const top = Platform.OS === 'ios' ? Keyboard.metrics()?.screenY : undefined;
    if (top != null) {
      frameRef.current?.measureInWindow((_x, y, _w, h) => {
        keyboardOver.current = Keyboard.isVisible() ? keyboardCover({ pageBottom: y + h, keyboardTop: top }) : 0;
      });
    }
    reveal(node);
    if (pendingReveal.current) pendingReveal.current.until = Number.POSITIVE_INFINITY;
  }, [reveal]);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidHide', () => {
      keyboardOver.current = 0;
    });
    return () => sub.remove();
  }, []);

  return (
    <View ref={frameRef} style={{ flex: 1, backgroundColor: color.bg }}>
      <Backdrop />
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          onLayout={(e) => {
            scrollH.current = e.nativeEvent.layout.height;
            runPendingReveal();
          }}
          onScroll={(e) => {
            offsetY.current = e.nativeEvent.contentOffset.y;
            typing.onScroll?.(e);
            fill.onScroll(e);
          }}
          scrollEventThrottle={fill.scrollEventThrottle}
          onContentSizeChange={() => {
            runPendingReveal();
            // R-1156: while a part with its button is kept in sight, the box alone must not pull the page back.
            if (pendingReveal.current?.until !== Number.POSITIVE_INFINITY) typing.onContentSizeChange?.();
          }}
          automaticallyAdjustKeyboardInsets={typing.automaticallyAdjustKeyboardInsets}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingTop: padTop,
            paddingHorizontal: noPad ? 0 : space.screenX,
            // R-934: the last row scrolls fully clear of the phone's bottom bar (lib/screenBottom.ts).
            paddingBottom: screenEndRoom({ insetBottom: insets.bottom, held }),
          }}
        >
          {header}
          {/* R-934: this scroll's own end room already clears the bar, so nothing inside adds it again (BubbleRoom). */}
          <ScreenBottomHeld.Provider value>
            <ScreenReveal.Provider value={reveal}>
              <ScreenTypingReveal.Provider value={revealTyping}>{children}</ScreenTypingReveal.Provider>
            </ScreenReveal.Provider>
          </ScreenBottomHeld.Provider>
        </ScrollView>
      ) : (
        <View
          style={{
            flex: 1,
            paddingTop: padTop,
            paddingHorizontal: noPad ? 0 : space.screenX,
          }}
        >
          {header}
          {children}
        </View>
      )}
      {/*
        SH-28 / PG-29: the status bar is see-through, so scrolled text used to slide under the
        clock. This strip covers the top inset with an exact copy of the backdrop behind it —
        invisible at rest, solid once content scrolls beneath it.
      */}
      {insets.top > 0 ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: insets.top, overflow: 'hidden', backgroundColor: color.bg }}
        >
          <Backdrop />
        </View>
      ) : null}
    </View>
  );
}

/** The page's own ground as it looks `y` below the top of the screen: under a row that stays while the page moves (F671). */
export function ScreenGround({ y }: { y: number }) {
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden', backgroundColor: color.bg }}
    >
      <View style={{ position: 'absolute', top: -y, left: 0, right: 0, height: 340 }}>
        <Backdrop />
      </View>
    </View>
  );
}

/** The page wash + ember glow, pinned to the top of the screen. */
function Backdrop() {
  return (
    <>
      <LinearGradient
        colors={gradients.backdrop}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 340 }}
      />
      <LinearGradient
        colors={gradients.emberSubtle}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{
          position: 'absolute',
          top: -70,
          right: -70,
          width: 220,
          height: 220,
          borderRadius: 110,
          opacity: 0.55,
        }}
      />
    </>
  );
}
