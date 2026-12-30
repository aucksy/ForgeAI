/**
 * Settings → Your gym → the row "What my gym can see" (R-1277, audit D-32). The row is there for each member of a gym, also
 * with no internet and at a gym with no leaderboard. PURE.
 */
import { BOARD_WORDS } from './boardWords';

/** The line under the row: the leaderboard's words only once the leaderboard answered. PURE. */
export function gymSeesSub(boardLive: boolean, showName: boolean): string {
  if (!boardLive) return BOARD_WORDS.seesRowSubShare;
  return showName ? BOARD_WORDS.seesRowSubOn : BOARD_WORDS.seesRowSub;
}
