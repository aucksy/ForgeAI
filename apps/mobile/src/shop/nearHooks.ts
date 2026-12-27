/**
 * R-1208 (F221): what the parts of check-in by location on the screen read (NearCheckInHost, NearSavedLine,
 * NearScanOffer). The rules are in nearCheckIn.ts and nearWords.ts, the values in nearCheckInRun.ts.
 */
import { useEffect, useState } from 'react';

import { todayISO } from '@/lib/date';
import { FRESH, isFresh } from '@/lib/freshness';
import { isCorrecting, useActiveWorkout } from '@/tracker/store/activeWorkoutStore';

import { useGymShop } from './gymStore';
import { peekChallenge, readBoard } from './leaderboardSync';
import { deskOnlyLine, handReason, type AskState, type HandReason } from './nearCheckIn';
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

/** The gym's answer about its challenge may take this long; after it the card says what is known. */
const BOARD_MS = 1_500;

/** Asks the gym for its challenge when this phone has no fresh answer in memory. Never throws, never longer than BOARD_MS. */
async function boardOnce(): Promise<void> {
  const { link } = useGymShop.getState();
  if (!link || isFresh(peekChallenge(link)?.at, Date.now(), FRESH.gymFacts)) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([readBoard(link), new Promise<void>((done) => (timer = setTimeout(done, BOARD_MS)))]);
  clearTimeout(timer);
}

/**
 * Why this member has to check in by hand (handReason); undefined = not read yet. `challenge` = the words can name the
 * gym's challenge, so it is read too. Once read, an answer stays until a newer one is there, so no word goes away.
 */
export function useHandReason(memberId: string, challenge: boolean): HandReason | undefined {
  const [read, setRead] = useState<{ memberId: string; why: HandReason } | null>(null);
  useEffect(() => {
    let live = true;
    const job = async (): Promise<HandReason> => {
      if (!memberId) return 'plain';
      if (challenge) await boardOnce();
      const [offer, consent] = [await readKeptOffer(memberId), await readConsent()];
      const { link } = useGymShop.getState();
      return handReason({ board: peekChallenge(link), offer, consent, memberKey: link?.memberKey ?? '', memberId, today: todayISO(), now: Date.now() });
    };
    const show = (why: HandReason): void => {
      if (live) setRead({ memberId, why: why === 'plain' ? 'challenge' : why }); // LAB ONLY: the picture of the challenge words
    };
    job().then(show, (e: unknown) => {
      console.warn('[ForgeErr] near check-in: could not read why to check in by hand', e);
      show('plain');
    });
    return () => {
      live = false;
    };
  }, [memberId, challenge]);
  return read?.memberId === memberId ? read.why : undefined;
}
