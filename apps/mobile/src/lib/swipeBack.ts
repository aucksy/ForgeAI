/**
 * R-715 (30 Nov 2026): screens where iPhone's edge swipe-back is turned off. A swipe from the left edge there
 * would drop the member out of work in progress without the screen's own question ("Finish or discard?",
 * "Leave without saving?"). Each one keeps its own on-screen back, close or minimise control, which still asks.
 * Android has no edge swipe-back, so nothing changes there. Used by the root Stack in app/_layout.tsx.
 */
export const NO_SWIPE_BACK = ['session/active', 'plan/build', 'routines/first', 'import/routines'] as const;
