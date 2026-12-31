/**
 * F153 Gym feed: the workout of the preview in the switch card. It is the first post when the switch goes on, so it follows the
 * rules of a post: of the past 7 days, with a done set, never sample data, an imported one or one that the member keeps private.
 */
import { getDb } from '@/db';
import { addDays } from '@/lib/date';

import { isImported, ownCard, readOwnWorkout } from './feedSync';
import { feedItemFrom } from './feedText';
import type { FeedPost } from './feedTypes';

export interface FeedPreview {
  /** The own workout. */
  id: string;
  post: FeedPost;
}

/** No gym mate has this number: the member is not in the feed yet. */
export const NOT_IN_FEED = -1;

/** The profile photo for the switch card; null = none, and no switch for it. Never throws. */
export async function previewPhoto(): Promise<string | null> {
  try {
    return (await ownCard()).photoUri;
  } catch (e) {
    console.warn('[feed] the own photo was not read', e);
    return null;
  }
}

/** The newest workout that may be the first post; null = none. */
export async function readPreview(today: string, kept: readonly string[]): Promise<FeedPreview | null> {
  const rows = await getDb().getAllAsync<{ id: string }>(
    "SELECT id FROM workout_sessions WHERE date_iso >= ? AND date_iso <= ? AND source <> 'seed' ORDER BY date_iso DESC, started_at DESC",
    [addDays(today, -7), today],
  );
  for (const { id } of rows) {
    if (kept.includes(id) || (await isImported(id))) continue;
    const w = await readOwnWorkout(id);
    const item = w && feedItemFrom(w.post);
    if (!item) continue;
    const { day, name, min: minutes, kg, rec: records, mus: muscles, ex: body } = item;
    return { id, post: { id: 0, person: NOT_IN_FEED, v: 0, day, name, minutes, kg, records, muscles, body, showAt: null, likes: 0, likers: [] } };
  }
  return null;
}
