/**
 * F438 brainstorm (owner, 19 Dec 2026, on the board: "we are mixing two different journeys" and "unless the user sees
 * the saved routine, they will not understand the concept ... wana show me few options?"): QA builds only. The test
 * link qa-plan?layout=a|b|now picks which Routines-section option the Workout tab draws, so one build can show every
 * option on the cloud phone. Members never set it: 'now' is today's layout.
 *  - a: the body-part card first, then ONE whole Routines section (heading, routine rows with Start, "See all",
 *       New routine and Find a plan).
 *  - b: the same whole Routines section first, then "Train by body part" as its own closed card.
 */
import { create } from 'zustand';

export type LabLayout = 'now' | 'a' | 'b';

export const useLabLayout = create<{ layout: LabLayout; set: (layout: LabLayout) => void }>((set) => ({
  layout: 'now',
  set: (layout) => set({ layout }),
}));
