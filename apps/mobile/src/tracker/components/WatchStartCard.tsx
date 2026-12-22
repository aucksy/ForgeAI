/**
 * R-248: the one-time "Install MettleUp on your watch" card at the top of the workout screen, the first
 * time the member STARTS a workout with a Wear OS watch connected that lacks the MettleUp watch app
 * (rule: tracker/services/watchInstall.ts watchStartCardShows). F446: drawn by WatchOfferCard ("design B,
 * short"); the first set row still shows without a scroll at 360 dp. "Install MettleUp on your watch" opens the
 * watch's Play Store on MettleUp; "Not now" (or "Got it" after a tap) closes it. It is marked shown the moment it
 * appears: it never comes back on a later start.
 */
import { useEffect, useState } from 'react';

import { WatchOfferCard } from '@/components/WatchOfferCard';
import { useOnboarding } from '@/onboarding/store/onboardingStore';
import { START_WINDOW_MS } from '@/tracker/services/watchOpen';
import {
  installNote,
  installOnWatch,
  markStartCardDone,
  readStartCardMark,
  readWatchCardMark,
  readWatchStateQuick,
  watchStartCardShows,
} from '@/tracker/services/watchInstall';

const START_CARD_WAIT_MS = 2000;

export interface WatchStartCardProps {
  /** The workout's start time (null = no workout). */
  startedAt: number | null;
  /** A correction of a saved workout or a past log: never a start. */
  editing: boolean;
}

export function WatchStartCard({ startedAt, editing }: WatchStartCardProps) {
  const [shows, setShows] = useState(false);
  const [busy, setBusy] = useState(false);
  // The line after "Install on watch"; the card stays until "Got it".
  const [note, setNote] = useState<string | null>(null);

  // Decided once, when the workout screen opens: a start is a start only at that moment.
  useEffect(() => {
    const freshStart = !editing && startedAt != null && Math.abs(Date.now() - startedAt) <= START_WINDOW_MS;
    const demo = useOnboarding.getState().demo;
    if (!freshStart || demo) return undefined;
    let live = true;
    void (async () => {
      const [startStored, cardStored] = await Promise.all([readStartCardMark(), readWatchCardMark()]);
      if (!live || startStored === 'done' || cardStored === 'done') return;
      // At most 2 s: a later card would push the set rows down after the member has started.
      const state = await readWatchStateQuick(START_CARD_WAIT_MS);
      if (!live || !watchStartCardShows({ state, freshStart, demo, startStored, cardStored })) return;
      setShows(true);
      markStartCardDone().catch((e: unknown) => console.warn('[watch install] could not save the start card mark', e));
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per screen: a later change is not a start
  }, []);

  if (!shows) return null;

  const install = () => {
    if (busy) return;
    setBusy(true);
    void installOnWatch()
      .then((r) => setNote(installNote(r)))
      .finally(() => setBusy(false));
  };
  // "Not now" or "Got it": closed at once; the start mark was stored when the card first showed.
  const close = () => setShows(false);
  return <WatchOfferCard busy={busy} note={note} onInstall={install} onClose={close} />;
}
