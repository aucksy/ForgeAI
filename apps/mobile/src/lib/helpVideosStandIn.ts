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

/** The made-up links: one for each value '1'. PURE. */
export function qaHelpVideos(p: { join?: string; workout?: string }): HelpVideoLinks {
  return { join: p.join === '1' ? 'https://youtu.be/qaJoinVideo' : '', workout: p.workout === '1' ? 'https://youtu.be/qaWorkoutVid' : '' };
}

/** mettleup://qa-videos?join=1&workout=0 as it reaches the welcome (two or three slashes); null = another link. PURE. */
export function qaHelpVideosFromUrl(url: string | null | undefined): HelpVideoLinks | null {
  const m = /^[a-z][a-z0-9+.-]*:\/\/\/?qa-videos\/?(?:\?(.*))?$/i.exec(String(url ?? '').trim());
  if (!m) return null;
  const words = (m[1] ?? '').split('&');
  return qaHelpVideos({ join: words.includes('join=1') ? '1' : undefined, workout: words.includes('workout=1') ? '1' : undefined });
}
