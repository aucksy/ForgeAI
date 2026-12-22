/**
 * F67: the Workout tab's one-time watch card (tracker/services/watchInstall.ts), drawn by WatchOfferCard (F446,
 * "design B, short"). After the member's first finished workout, with a Wear OS watch connected that lacks the
 * MettleUp watch app. "Install MettleUp on your watch" opens the watch's Play Store on MettleUp; "Not now", or
 * "Got it" after a tap, hides it for good.
 * No watch (or Wear OS cannot say), no card.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { WatchOfferCard } from '@/components/WatchOfferCard';
import {
  installNote,
  installOnWatch,
  markWatchCardDone,
  readWatchCardMark,
  readWatchState,
  watchCardShows,
  type WatchState,
} from '@/tracker/services/watchInstall';

import { useReportWant, type NoticeSlotProps } from './noticeSlot';

export interface WatchInstallCardProps extends NoticeSlotProps {
  /** The member has a saved workout (null = not read yet). */
  hasWorkouts: boolean | null;
  /** The welcome demo's sample workouts are loaded. */
  demo: boolean;
}

export function WatchInstallCard({ hidden = false, onWant, onDone, hasWorkouts, demo }: WatchInstallCardProps) {
  const [state, setState] = useState<WatchState>('unknown');
  const [stored, setStored] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // The line after "Install on watch"; the card stays until "Got it".
  const [note, setNote] = useState<string | null>(null);
  const eligible = hasWorkouts === true && !demo;

  // Each visit: Wear OS is asked again (a watch paired or the app installed meanwhile). Only once a
  // workout of the member's own is saved: no question to Wear OS before then.
  useFocusEffect(
    useCallback(() => {
      if (!eligible) return undefined;
      let live = true;
      void readWatchCardMark().then((m) => {
        if (!live) return;
        setStored(m);
        if (m === 'done') return;
        void readWatchState().then((s) => {
          if (live) setState(s);
        });
      });
      return () => {
        live = false;
      };
    }, [eligible]),
  );

  const shows = watchCardShows({ state, hasWorkouts, demo, stored }) || note != null;
  useReportWant(shows, onWant);
  if (!shows || hidden) return null;

  const install = () => {
    if (busy) return;
    setBusy(true);
    void installOnWatch()
      .then((r) => setNote(installNote(r)))
      .finally(() => setBusy(false));
  };
  const close = () => {
    setNote(null);
    setStored('done');
    onDone?.();
    markWatchCardDone().catch((e: unknown) => console.warn('[watch install] could not save Not now', e));
  };
  return <WatchOfferCard busy={busy} note={note} onInstall={install} onClose={close} />;
}
