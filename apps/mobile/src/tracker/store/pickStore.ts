/**
 * F438 (part A): the body parts ticked on the Workout tab's card and the exercises picked on "Pick exercises".
 * In memory only (design D4): a closed app starts clean, and nothing is lost because no workout started. The
 * picks clear only after a workout started from them (the pick screen calls `clear()`); Back never clears.
 */
import { create } from 'zustand';

export type Part = 'chest' | 'back' | 'shoulder' | 'arm' | 'leg' | 'core';

/** Body order: the tiles, the chips and the sections all follow it. */
export const PART_ORDER: Part[] = ['chest', 'back', 'shoulder', 'arm', 'leg', 'core'];

/** The words on the tiles, the chips and the section headings. */
export const PART_LABEL: Record<Part, string> = {
  chest: 'Chest',
  back: 'Back',
  shoulder: 'Shoulders',
  arm: 'Arms',
  leg: 'Legs',
  core: 'Core',
};

interface PickState {
  /** Ticked body parts, always in PART_ORDER. */
  parts: Part[];
  /** Picked exercise ids, in pick order (the workout's order). */
  picks: string[];
  togglePart: (p: Part) => void;
  togglePick: (id: string) => void;
  /** F438 lab: the "All body parts" pill. The picks stay. */
  clearParts: () => void;
  clear: () => void;
}

export const usePickStore = create<PickState>((set) => ({
  parts: [],
  picks: [],
  togglePart: (p) =>
    set((s) => {
      const on = s.parts.includes(p) ? s.parts.filter((x) => x !== p) : [...s.parts, p];
      return { parts: PART_ORDER.filter((x) => on.includes(x)) };
    }),
  togglePick: (id) => set((s) => ({ picks: s.picks.includes(id) ? s.picks.filter((x) => x !== id) : [...s.picks, id] })),
  clearParts: () => set({ parts: [] }),
  clear: () => set({ parts: [], picks: [] }),
}));
