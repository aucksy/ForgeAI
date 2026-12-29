/**
 * R-1156: room for the iPhone keyboard on a page that scrolls and holds a text box, and the box with the cursor stays above
 * the keyboard. The one home of this rule: ui/Screen.tsx and the 4 pages with their own ScrollView use it. iPhone only: on
 * Android KeyboardRoom makes the room for the whole app. Never inside a KeyboardAvoidingView (two rooms for one keyboard).
 *
 * React Native's automaticallyAdjustKeyboardInsets does the first move, when the keyboard opens. Two things it does not do:
 * 1. Every open page hears every keyboard. When the box is on ANOTHER page and has a "Done" bar (the number pad of a set),
 *    React Native moves the page behind by the height of the keyboard (RCTScrollViewComponentView.mm 221-244). So only the
 *    page in front has it on. It stays on until an open keyboard has closed, or the room would stay at the end of the page.
 * 2. iOS says nothing when the page changes under an open keyboard (a card comes in above the box, a message grows by a
 *    line). So the box is looked for again at each new page length, and once the keyboard has opened.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, Platform, TextInput, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView, type View } from 'react-native';

import { typingBoxTargetY, typingRoomOn } from '@/lib/screenBottom';

import { useReduceMotion } from './useReduceMotion';

/** Is this page the one in front? The two navigators say so (PageFront.tsx). Outside them (welcome, restore) always true. */
export const PageInFront = createContext(true);

/** ScrollView gives back its native part with these on it; React Native's types leave them out (as in Screen.tsx). */
type ScrollPart = { getInnerViewRef?: () => unknown; measureInWindow?: View['measureInWindow'] };

export interface TypingRoom {
  automaticallyAdjustKeyboardInsets: boolean;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  onContentSizeChange?: () => void;
  scrollEventThrottle?: number;
}

/** Spread the answer on the ScrollView that has `scrollRef`. `topCover`: what lies over the top of that ScrollView. */
export function useTypingRoom(scrollRef: RefObject<ScrollView | null>, topCover = 0): TypingRoom {
  const ios = Platform.OS === 'ios';
  const front = useContext(PageInFront);
  const reduced = useReduceMotion();
  const [on, setOn] = useState(front);
  const inFront = useRef(front);
  const keyboardUp = useRef(false);
  const offsetY = useRef(0);

  const show = useCallback(
    (grew: boolean) => {
      if (!ios || !inFront.current) return;
      const keyboard = Keyboard.isVisible() ? Keyboard.metrics() : undefined;
      const box = TextInput.State.currentlyFocusedInput();
      const page = scrollRef.current as (ScrollView & ScrollPart) | null;
      const inner = page?.getInnerViewRef?.();
      if (!keyboard || !box || !inner) return;
      page?.measureInWindow?.((_x, y, _w, h) => {
        const covered = Math.max(0, y + h - keyboard.screenY);
        (box as unknown as View).measureLayout(
          inner as Parameters<View['measureLayout']>[0],
          (_bx, by, _bw, bh) => {
            const to = typingBoxTargetY({ boxTop: by, boxBottom: by + bh, viewHeight: h - covered, topCover, current: offsetY.current, grew });
            if (to != null) scrollRef.current?.scrollTo({ y: to, animated: !reduced });
          },
          () => undefined, // the box is not on this page
        );
      });
    },
    [ios, reduced, scrollRef, topCover],
  );

  useEffect(() => {
    inFront.current = front;
    setOn((was) => typingRoomOn({ was, front, keyboardUp: keyboardUp.current }));
  }, [front]);

  useEffect(() => {
    if (!ios) return;
    keyboardUp.current = Keyboard.isVisible();
    const subs = [
      Keyboard.addListener('keyboardWillShow', () => {
        keyboardUp.current = true;
      }),
      Keyboard.addListener('keyboardDidShow', () => {
        keyboardUp.current = true;
        show(false);
      }),
      Keyboard.addListener('keyboardDidHide', () => {
        keyboardUp.current = false;
        setOn((was) => typingRoomOn({ was, front: inFront.current, keyboardUp: false }));
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [ios, show]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    offsetY.current = e.nativeEvent.contentOffset.y;
  }, []);
  const onContentSizeChange = useCallback(() => show(true), [show]);

  if (!ios) return { automaticallyAdjustKeyboardInsets: false };
  return { automaticallyAdjustKeyboardInsets: front || on, onScroll, onContentSizeChange, scrollEventThrottle: 32 };
}
