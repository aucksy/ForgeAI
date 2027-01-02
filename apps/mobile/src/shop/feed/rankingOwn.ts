/** F153: the member's own workouts and kg of the past 30 days, from this phone, by the rule of the day totals (`boardDays`). */
import { todayISO } from '@/lib/date';
import { getLiftedTotalsBetween } from '@/tracker/services/volumeService';

import { boardDays, boardFromDay } from '../leaderboard';
import { ownNumbers, type OwnNumbers } from './ranking';

export async function readOwnNumbers(today = todayISO()): Promise<OwnNumbers> {
  return ownNumbers(boardDays(await getLiftedTotalsBetween(boardFromDay(today), today), today), today);
}
