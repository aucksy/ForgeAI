/**
 * R-1405: made-up answers about MettleUp Plus for life, for the cloud phone tests (mettleup://qa-plan?life=...). A build
 * with the 'memberPlan' stand-in and the preview app never ask the live server (plusServer.askPlusLife), so no test takes
 * one of the 200 places. Without a link there is no answer, so every other phone test sees the app as before.
 */
import { QA_LIFE_SINCE } from './memberPlan';
import { LIFE_WORKOUTS, type LifeAnswer } from './plusForLife';

type QaLife = 'open' | 'given' | 'full' | 'off' | 'offline';
const VALUES: readonly QaLife[] = ['open', 'given', 'full', 'off', 'offline'];
let life: QaLife | null = null;

/** Set by the QA link only (memberPlanStore.applyQaPlan checks that this is a QA build). */
export function setQaLife(v: string | undefined): void {
  life = VALUES.find((x) => x === v) ?? null;
}

/** Is there a made-up server, so the made-up account counts as signed in? */
export function qaLifeSet(): boolean {
  return life !== null;
}

/** The made-up answer. `open` behaves like the server: 4 workouts give the gift. PURE but for the set value. */
export function qaLifeAnswer(sent: number, shown: boolean, today: string): LifeAnswer | null {
  if (life === null || life === 'offline') return null;
  if (life === 'given' || (life === 'open' && sent >= LIFE_WORKOUTS)) return { state: 'given', givenOn: today, show: !shown };
  return { state: life, since: QA_LIFE_SINCE, promise: life === 'open' };
}
