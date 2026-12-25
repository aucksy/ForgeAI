/**
 * R-1208 (F221): what the parts of check-in by location on the screen read (NearCheckInHost, NearLine, NearSavedLine,
 * NearCheckInRow). The rules are in nearCheckIn.ts and nearWords.ts, the values in nearCheckInRun.ts.
 */
import { useEffect, useState } from 'react';

import { todayISO } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';
import { isCorrecting, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { deskOnlyLine, type AskState } from './nearCheckIn';
import { useNearCheckIn, type NearState } from './nearCheckInRun';
import { readConsent, readKeptOffer } from './offerActions';

/** Everything the rules read. The workout store ticks with every set, so only its start and its kind are followed. */
export function useNearState(): NearState & AskState {
  const near = useNearCheckIn();
  const startedAt = useActiveWorkout((s) => (s.active ? s.startedAt : null));
  const correcting = useActiveWorkout((s) => isCorrecting(s));
  return { ...near, workout: startedAt == null ? null : { startedAt, correcting } };
}

/**
 * "For your workout offer, check in at the desk." for this member, from the kept offer; null = no such line,
 * undefined = not read yet. An offer read more than 48 hours ago gives no line, as on the offer card (R-763). Read
 * again when `again` changes.
 */
export function useNearDeskLine(memberId: string, again?: unknown): string | null | undefined {
  const [read, setRead] = useState<{ memberId: string; desk: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    const job = async (): Promise<string | null> => {
      if (!memberId) return null;
      const [kept, consent] = [await readKeptOffer(memberId), await readConsent()];
      return deskOnlyLine(kept && isFresh(kept.at, Date.now(), FRESH.gymFacts) ? kept.answer : null, consent, todayISO(), memberId);
    };
    const show = (desk: string | null): void => {
      if (live) setRead({ memberId, desk });
    };
    job()
      .then(show)
      .catch((e: unknown) => {
        console.warn('[ForgeErr] near check-in: could not read the kept offer', e);
        show(null);
      });
    return () => {
      live = false;
    };
  }, [memberId, again]);
  return read?.memberId === memberId ? read.desk : undefined;
}
