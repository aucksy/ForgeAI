/**
 * R-1132 (D7b) device UAT, QA builds only (the 'readFail' stand-in in app.json's extra.qaStandIns): a cloud phone's
 * database never misbehaves, so mettleup://qa-draft?reads=fail makes the next `n` reads of the running workout fail
 * (default 3 = every read of one try; n=6 = the start and the first "Try again"), and the phone test can show the card
 * "Your earlier workout is saved". The count is kept in the database: the reads that matter come at the NEXT start, so
 * open the link, close the app, open it. Store and GitHub release builds carry no stand-in: the link does nothing there.
 */
import Constants from 'expo-constants';

import { getMeta, setMeta } from '@/db';
import { enqueueWrite } from '@/db/writeQueue';

export const QA_DRAFT_READS_KEY = 'qa_draft_reads';
/** One try reads 3 times (activeWorkoutStore.ts). */
const DEFAULT_READS = 3;
const MAX_READS = 20;

/** Does this build carry the stand-in? PURE. */
export function hasDraftStandIn(extra: unknown): boolean {
  const list = extra && typeof extra === 'object' ? (extra as { qaStandIns?: unknown }).qaStandIns : undefined;
  return Array.isArray(list) && list.includes('readFail');
}

/** How many reads a qa-draft link asks to fail; anything but reads=fail = 0 (reads work again). PURE. */
export function qaDraftCount(p: { reads?: string; n?: string }): number {
  if (p.reads !== 'fail') return 0;
  const n = /^\d+$/.test(p.n ?? '') ? Number(p.n) : DEFAULT_READS;
  return Math.min(MAX_READS, n);
}

function qaBuild(): boolean {
  try {
    return hasDraftStandIn(Constants.expoConfig?.extra);
  } catch {
    return false; // quiet: no app.json to read (unit tests), so no stand-in.
  }
}

/** The link: the next `count` reads fail (0 = none). True when applied; false in a build without the stand-in. */
export async function armQaDraft(count: number): Promise<boolean> {
  if (!qaBuild()) return false;
  await enqueueWrite(() => setMeta(QA_DRAFT_READS_KEY, count > 0 ? String(count) : ''));
  return true;
}

/** Before each read of the running workout: fails on purpose while the link's count lasts. Nothing in a store build. */
export async function qaDraftRead(): Promise<void> {
  if (!qaBuild()) return;
  const left = Number(await getMeta(QA_DRAFT_READS_KEY)) || 0;
  if (left <= 0) return;
  // No enqueueWrite: this also runs inside a queued job.
  await setMeta(QA_DRAFT_READS_KEY, left > 1 ? String(left - 1) : '');
  throw new Error('QA stand-in: this read of the running workout failed on purpose');
}
