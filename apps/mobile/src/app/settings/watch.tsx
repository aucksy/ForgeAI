/**
 * Settings → Phone and watch → "Your watch" (R-284, 2 Nov 2026 UAT: the watch settings were in two
 * places). Installing the watch app (F67: Installed / Install on watch, which opens the watch's Play
 * Store on MettleUp) and "Open MettleUp on my watch" (it was inside Rest timer and sounds).
 * R-1277: while a connected watch has an older MettleUp than this phone, a row says so and opens Play Store on that watch.
 * The pop-up about it (WatchUpdatePrompt.tsx) asks at most once for each version; this row stays.
 */
import Constants from 'expo-constants';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';

import { SettingsPage } from '@/components/settings/SettingsPage';
import { LinkRow } from '@/components/stats/parts';
import { tell } from '@/lib/tell';
import { WatchOpenSwitch } from '@/tracker/components/WorkoutPrefsCard';
import { WATCH_WORDS, installNote, installOnWatch, readWatchState, watchRowLine, type WatchState } from '@/tracker/services/watchInstall';
import { readWatchUpdate, updateOnWatch, type WatchNode } from '@/tracker/services/watchUpdate';
import { stepAfter, stepWords, targetNode } from '@/tracker/services/watchUpdateCard';
import { useRestAlertPrefs } from '@/tracker/store/restAlertPrefsStore';

export default function WatchPage() {
  const [watch, setWatch] = useState<WatchState>('unknown');
  /** The connected watches with an older MettleUp than this phone. */
  const [stale, setStale] = useState<WatchNode[]>([]);
  const opensByItself = useRestAlertPrefs((s) => s.watchOpen);
  /** One question to the watch at a time. */
  const asking = useRef(false);
  useFocusEffect(
    useCallback(() => {
      void readWatchState().then(setWatch);
      void readWatchUpdate(Constants.expoConfig?.version).then((r) => setStale(r.state === 'update-ready' ? r.stale : []));
    }, []),
  );
  const line = watchRowLine(watch);

  // F67: missing = open the watch's Play Store on MettleUp, then say what happened.
  const onInstall = (): void => {
    if (watch === 'installed') {
      void tell(installNote('installed', opensByItself));
      return;
    }
    if (asking.current) return;
    asking.current = true;
    void installOnWatch()
      .then((r) => {
        if (r === 'installed') setWatch('installed');
        return tell(installNote(r, opensByItself));
      })
      .finally(() => {
        asking.current = false;
      });
  };

  const onOlder = (): void => {
    if (asking.current) return;
    asking.current = true;
    void updateOnWatch(targetNode(stale))
      .then((r) => {
        // The pop-up's words for a watch that went away name its "Try again" button, which is not here.
        if (r === 'none') return tell(WATCH_WORDS.noWatch);
        const w = stepWords(stepAfter(r));
        return tell(w.title, w.body);
      })
      .finally(() => {
        asking.current = false;
      });
  };

  return (
    <SettingsPage title="Your watch">
      {line ? <LinkRow title={WATCH_WORDS.cardTitle} sub={line} onPress={onInstall} /> : null}
      {/* Also beside a watch that has no MettleUp yet: then the row above says "Install on watch". */}
      {stale.length > 0 ? <LinkRow title={WATCH_WORDS.olderTitle} sub={WATCH_WORDS.olderTap} onPress={onOlder} testID="watch-older" /> : null}
      <WatchOpenSwitch />
    </SettingsPage>
  );
}
