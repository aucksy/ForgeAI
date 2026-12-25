/**
 * R-801 (C-69): when the free month's pop-up may open: on a main tab, with nothing else up at that moment. PURE.
 * It is not always the last one. The watch update's pop-up also starts at 4 seconds; it then waits for the answer
 * here. A phone update that is found later still opens on top, and this pop-up is there again after "Later".
 */
export const PLAN_NOTICE_WAIT_MS = 4000;

export interface PlanNoticeMoment {
  onTabs: boolean;
  workoutOpen: boolean;
  welcomeOpening: boolean;
  phoneUpdateUp: boolean;
  watchUpdateUp: boolean;
  gymPopupUp: boolean;
  questionOpen: boolean;
}

export function planNoticeFree(m: PlanNoticeMoment): boolean {
  return m.onTabs && !m.workoutOpen && !m.welcomeOpening && !m.phoneUpdateUp && !m.watchUpdateUp && !m.gymPopupUp && !m.questionOpen;
}
