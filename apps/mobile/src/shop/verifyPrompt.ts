/**
 * R-782 item 7 (owner, 2 Dec 2026): the verify-membership pop-up after a join. Android only. It shows when the gym
 * has not linked this member yet, and it opens the existing Find my gym page (the route the privacy notice already
 * names; the phone number is not kept). Joining a gym with its own colours rebuilds the app screen, so the offer
 * waits here, in a shared store, and the host is drawn outside the rebuilt screen (app/_layout.tsx).
 * "Verify", never "check", with WhatsApp (owner, 2 Dec 2026). Never "paid features".
 */
import { create } from 'zustand';

import type { MemberAccess } from '@forgeai/theme';

export const VERIFY_PROMPT = {
  title: 'Verify your gym membership',
  body: 'Use the phone number you gave your gym. It takes one WhatsApp message.',
  go: 'Verify with WhatsApp',
  later: 'Later',
  // G5 feel review (3 Dec 2026): the member has just joined this gym, so the heading never says it was not found.
  notOnListTitle: "Not on your gym's list yet",
  notOnList: 'Your gym does not have this number yet. Ask the front desk to add it, then tap Try again.',
  tryAgain: 'Try again',
} as const;

/** Does the pop-up show after this join? PURE. */
export function verifyPromptShows(i: {
  platform: string;
  findGymOpen: boolean;
  why: MemberAccess['why'];
  proofWaiting: boolean;
}): boolean {
  if (i.platform !== 'android' || !i.findGymOpen || i.proofWaiting) return false;
  // R-1405: also with Plus for life: the gym still needs the member linked, and these words do not name Plus.
  return i.why === 'trial' || i.why === 'free' || i.why === 'bought' || i.why === 'gift';
}

/** The Find my gym page, marked as opened from the pop-up. PURE. */
export function verifyPath(gymName: string): string {
  return `/find-gym?from=verify&gym=${encodeURIComponent(gymName)}`;
}

interface VerifyPromptState {
  /** The gym just joined, while the offer waits; null = nothing to offer. */
  gymName: string | null;
  /** Another pop-up (the gym icon offer) is up: wait for it. */
  held: boolean;
  offer: (gymName: string) => void;
  clear: () => void;
  hold: (held: boolean) => void;
}

export const useVerifyPrompt = create<VerifyPromptState>((set) => ({
  gymName: null,
  held: false,
  offer: (gymName) => set({ gymName }),
  clear: () => set({ gymName: null }),
  hold: (held) => set({ held }),
}));
