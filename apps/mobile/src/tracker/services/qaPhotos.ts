/**
 * R-1150 (photos-come-back, tasks 1.1 and 1.2), branch lab/r1150-design only: sample numbers and sample photos for the
 * owner's design pictures, on a QA build only (the 'readFail' stand-in, lib/qaFault.ts).
 *   mettleup://qa-photos?card=on|off|newest   the "Photos" card: 12 photos / switch off / "your newest 42 of 60 photos"
 *   mettleup://qa-photos?gone=1               a workout and "Progress photos" show one photo that is here, one that is not
 * What a link does not name goes back to the real thing. In memory only: a restart clears it. Store and GitHub release
 * builds carry no stand-in, so the link does nothing there.
 */
import { create } from 'zustand';

import { hasFaultStandIn } from '@/lib/qaFault';

import type { WorkoutPhoto } from '../db/workoutPhotoRepo';

import { MB } from './photoBackupPlan';
import type { ProgressPhoto } from './progressPhotos';

export type QaCard = 'on' | 'off' | 'newest';

/** null / false = the real thing. */
export const useQaPhotos = create<{ card: QaCard | null; gone: boolean }>(() => ({ card: null, gone: false }));

/** The link's values, in a QA build only. */
export function applyQaPhotos(p: { card?: string; gone?: string }): void {
  if (!hasFaultStandIn()) return;
  const card = p.card === 'on' || p.card === 'off' || p.card === 'newest' ? p.card : null;
  useQaPhotos.setState({ card, gone: p.gone === '1' });
}

/** What the card's status line counts, for each sample with the switch on. */
export const QA_CARD_COUNTS = {
  on: { kept: 12, total: 12, bytes: 1.8 * MB },
  newest: { kept: 42, total: 60, bytes: 15 * MB },
} as const;

const HERE = 'qa-photo-here';
const GONE = 'qa-photo-gone';
export const QA_MISSING: ReadonlySet<string> = new Set([GONE]);

export const QA_WORKOUT_PHOTOS: WorkoutPhoto[] = [
  { id: HERE, sessionId: 'qa', uri: '', position: 0, createdAt: 1 },
  { id: GONE, sessionId: 'qa', uri: '', position: 1, createdAt: 2 },
];

export const QA_PROGRESS_PHOTOS: ProgressPhoto[] = [
  { id: HERE, dateISO: '2026-12-01', uri: '', createdAt: 2 },
  { id: GONE, dateISO: '2026-09-01', uri: '', createdAt: 1 },
];

/** The picture of a photo: the sample's own, else the photo's file. */
export function photoSource(p: { id: string; uri: string }): number | { uri: string } {
  return p.id === HERE ? (require('../../../qa/fixtures/sample-progress-1.png') as number) : { uri: p.uri };
}
