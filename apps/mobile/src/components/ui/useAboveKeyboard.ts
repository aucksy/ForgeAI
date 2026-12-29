/**
 * R-1156: a text box and the button under it stay above the keyboard together. Spread the answer on the part that holds both
 * and on its box; the page (ui/Screen.tsx) then scrolls just enough, on Android and iPhone. The part must stand in a Screen
 * that scrolls; on any other page nothing happens.
 */
import { useCallback, useContext, useEffect, useRef, type RefObject } from 'react';
import { Keyboard, type View } from 'react-native';

import { ScreenTypingReveal } from './Screen';

export interface AboveKeyboard {
  partRef: RefObject<View | null>;
  /** On the part's onLayout too: an error line that comes in makes the part longer. */
  look: () => void;
  onFocus: () => void;
  onBlur: () => void;
}

export function useAboveKeyboard(): AboveKeyboard {
  const reveal = useContext(ScreenTypingReveal);
  const partRef = useRef<View>(null);
  const typing = useRef(false);
  const look = useCallback(() => {
    if (typing.current && Keyboard.isVisible()) reveal?.(partRef.current);
  }, [reveal]);
  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', look);
    return () => {
      sub.remove();
      if (typing.current) reveal?.(null); // the part went away with the cursor in its box
    };
  }, [look, reveal]);
  const onFocus = useCallback(() => {
    typing.current = true;
    look();
  }, [look]);
  const onBlur = useCallback(() => {
    typing.current = false;
    reveal?.(null);
  }, [reveal]);
  return { partRef, look, onFocus, onBlur };
}
