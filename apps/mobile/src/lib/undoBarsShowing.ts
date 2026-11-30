/**
 * How many Undo bars are on screen right now (R-704 escape, 30 Nov 2026). The round feedback button hides while
 * this is above 0 (lib/feedbackButton.ts showsFloatingButton), because it sat on top of the bar's "Undo" word and a
 * member's tap on Undo opened "Help and feedback" instead (phone run 46401901623).
 *
 * A count, not a yes/no: two bars (say an Undo on a screen and another on the screen under it) can never clear
 * each other. Every Undo bar is drawn through components/UndoBarSpot.tsx, which holds one count while it is on
 * screen (test/lib/undoBarHidesBubble.test.ts guards that no screen draws an UndoBar directly).
 * Kept apart from the feedback button's own store so it has no database or device imports.
 */
import { create } from 'zustand';

interface UndoBarsShowingState {
  count: number;
  /** One Undo bar is on screen. Call the returned release once when it goes; a second call does nothing. */
  hold: () => () => void;
}

export const useUndoBarsShowing = create<UndoBarsShowingState>((set) => ({
  count: 0,
  hold: () => {
    set((s) => ({ count: s.count + 1 }));
    let held = true;
    return () => {
      if (!held) return;
      held = false;
      set((s) => ({ count: Math.max(0, s.count - 1) }));
    };
  },
}));
