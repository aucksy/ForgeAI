/**
 * R-1136 (24 Dec 2026): under a switch on the Reminders page, the line about THIS kind of alert when the phone blocks
 * it or takes its sound ("Workout reminders are off in your phone's settings"); a tap opens the phone's page of this
 * kind. Nothing shows when the member's own switch is off, when all notifications are off (the lines for that stay as
 * they were), or on an iPhone. The rules and the words: tracker/services/alertKind.ts.
 */
import { useEffect, useState } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { LinkRow } from '@/components/stats/parts';
import { color, space, type } from '@/theme/tokens';
import { alertKindNote, readAlertKind, type AlertKind, type AlertKindState } from '@/tracker/services/alertKind';
import { openChannelSettings } from '@/tracker/services/restCard';

function openKind(kind: AlertKind): void {
  if (openChannelSettings(kind)) return;
  void Linking.openSettings().catch((e: unknown) => console.warn('[ForgeErr] one kind of alert: the phone settings did not open', e));
}

export function AlertKindRow({ kind, on }: { kind: AlertKind; on: boolean }) {
  const [state, setState] = useState<AlertKindState>(null);
  useEffect(() => {
    if (!on) return;
    let alive = true;
    const read = (): void => {
      // Only the gym's messages are rung by the app itself (ringGymMessage).
      void readAlertKind(kind, kind === 'gym-messages').then((s) => {
        if (alive) setState(s);
      });
    };
    read();
    // Back from the phone's settings: read it again, so a line that is done goes with no tap.
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') read();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [kind, on]);

  const note = alertKindNote(kind, on, state);
  if (!note) return null;
  if ('text' in note) {
    return (
      <Text testID="alert-kind-app-rings" style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, lineHeight: 15 }}>
        {note.text}
      </Text>
    );
  }
  const row = <LinkRow title={note.row.title} sub={note.row.sub} testID={`alert-kind-${kind}`} onPress={() => openKind(kind)} />;
  // The workout reminders stand inside a card, with the same room under each part; the gym's switches are apart.
  return kind === 'workout-reminders' ? <View style={{ paddingBottom: space.md }}>{row}</View> : row;
}
