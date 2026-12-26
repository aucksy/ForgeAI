/**
 * Join before release, row 8: has the WhatsApp check that a page shows ended for good? Then its code is dead: no code
 * and no "Open WhatsApp" any more, only "Start again". Read from the line on the page, because every page that runs the
 * check shows the words of stateWords. A message from a wrong number, or one without its code, is not the end: the
 * server still takes the code. PURE.
 */
import { stateWords } from './findGym';

const ENDED: readonly (string | null)[] = [stateWords('expired'), stateWords('too_many')];

export function checkEnded(shown: string | null): boolean {
  return shown !== null && ENDED.includes(shown);
}
