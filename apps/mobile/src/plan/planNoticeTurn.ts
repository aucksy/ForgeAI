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

/** The part of React Native's `AppState` that `openAfterQuiet` needs. */
export interface AppFront {
  currentState: string | null | undefined;
  addEventListener(type: 'change', listener: (state: string) => void): { remove: () => void };
}

/**
 * Runs `open` after 4 seconds in a row with the app in front. Returns the stop.
 * Android keeps a timer while the app is away and fires it at the return, before the page of a gym's QR or of a
 * notification is there. So the wait ends when the app leaves, and starts from zero when it is back.
 */
export function openAfterQuiet(front: AppFront, open: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };
  const start = () => {
    stop();
    timer = setTimeout(open, PLAN_NOTICE_WAIT_MS);
  };
  const sub = front.addEventListener('change', (state) => (state === 'active' ? start() : stop()));
  if (front.currentState !== 'background') start();
  return () => {
    stop();
    sub.remove();
  };
}
