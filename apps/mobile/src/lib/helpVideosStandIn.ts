/**
 * R-1334, QA builds only: the 'helpVideos' stand-in that the four test-build workflows write into app.json. Such a build
 * never asks the live address, so a new link never moves a page of a phone test; mettleup://qa-videos?join=1&workout=1
 * sets made-up links in its place. Store, GitHub and Preview builds have no stand-in.
 */
import Constants from 'expo-constants';

import type { HelpVideoLinks } from './helpVideos';

export function hasHelpVideosStandIn(): boolean {
  const list = (Constants.expoConfig?.extra as { qaStandIns?: unknown } | undefined)?.qaStandIns;
  return Array.isArray(list) && list.includes('helpVideos');
}

const JOIN: Record<string, string> = { '1': 'https://youtu.be/qaJoinVideo', b: 'https://youtu.be/qaJoinVideB', old: 'https://youtu.be/qaJoinVideZ' };
const WORKOUT: Record<string, string> = { '1': 'https://youtu.be/qaWorkoutVid', b: 'https://youtu.be/qaWorkoutViB', old: 'https://youtu.be/qaWorkoutViZ' };

/** The made-up links: one for each value '1'. Lab only: 'b' = the round button, 'old' = the bar of 0.89.0. PURE. */
export function qaHelpVideos(p: { join?: string; workout?: string }): HelpVideoLinks {
  return { join: JOIN[p.join ?? ''] ?? '', workout: WORKOUT[p.workout ?? ''] ?? '' };
}

/** LAB ONLY (R-1428): the look that a made-up link asks for. It is in the link, so it is kept over a restart. PURE. */
export function helpLookOf(url: string): 'a' | 'b' | 'before' {
  if (url === JOIN.old || url === WORKOUT.old) return 'before';
  return url === JOIN.b || url === WORKOUT.b ? 'b' : 'a';
}

/** mettleup://qa-videos?join=1&workout=0 as it reaches the welcome (two or three slashes); null = another link. PURE. */
export function qaHelpVideosFromUrl(url: string | null | undefined): HelpVideoLinks | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/\/?qa-videos\/?(?:\?(.*))?$/i.exec(String(url ?? '').trim());
  if (!m) return null;
  const words = (m[1] ?? '').split('&');
  const at = (k: string): string | undefined => words.find((w) => w.startsWith(`${k}=`))?.slice(k.length + 1);
  return qaHelpVideos({ join: at('join'), workout: at('workout') });
}
