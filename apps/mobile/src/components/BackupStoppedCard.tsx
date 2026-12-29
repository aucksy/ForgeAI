/**
 * R-942 (owner, 9 Dec 2026: "Yes, build it"; board https://claude.ai/artifact/2m9Rd7TTM1BBzsrk97MEBq):
 * the Workout tab's "Your workouts are not being backed up" card. Shown when the account sign-in on this
 * phone was lost (cloud/backupStopped.ts), first in the one-notice order after a tapped link. "Sign in
 * again" opens Settings -> Backup and restore (the one sign-in); "Not now" hides it for 3 days. Read again
 * on every visit, so it goes by itself once the member signs in. F490: while the page is open it also reads again in the
 * moment the app learns that the sign-in was lost or works again (cloud/accountMeta.ts, onSignInMark).
 */
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { onSignInMark } from '@/cloud/accountMeta';
import { BACKUP_STOPPED_WORDS, hideBackupStopped, readBackupStopped } from '@/cloud/backupStopped';
import { Card, PrimaryButton } from '@/components/ui';
import { navigateOnce } from '@/lib/guardedAction';
import { color, space, type } from '@/theme/tokens';
import { tint } from '@/theme/tint';

import { useReportWant, type NoticeSlotProps } from './noticeSlot';

export function BackupStoppedCard({ hidden = false, onWant, onDone }: NoticeSlotProps = {}) {
  const router = useRouter();
  const busy = useRef(false);
  const [due, setDue] = useState(false);
  /** The newest read, or "Not now": the answer of an older read sets nothing. */
  const asked = useRef(0);
  /** The save of "Not now": a read waits for it. */
  const hiding = useRef<Promise<void>>(Promise.resolve());

  useFocusEffect(
    useCallback(() => {
      let live = true;
      const read = async (): Promise<void> => {
        const mine = ++asked.current;
        await hiding.current;
        const d = await readBackupStopped();
        if (live && mine === asked.current) setDue(d);
      };
      void read();
      const stop = onSignInMark(() => void read());
      return () => {
        live = false;
        stop();
      };
    }, []),
  );

  useReportWant(due, onWant);
  if (!due || hidden) return null;

  const open = () => navigateOnce(busy, () => router.push('/settings/backup' as Href));
  const notNow = () => {
    asked.current++;
    setDue(false);
    onDone?.();
    hiding.current = hideBackupStopped().catch((e: unknown) => console.warn('[backup] could not save Not now on the backup card', e));
  };
  return (
    // A solid card with the warm tint drawn inside it: a see-through card background lets the Android shadow
    // show through as a grey frame (R-942 G5 picture, 9 Dec).
    <Card style={{ padding: 0, overflow: 'hidden', borderColor: tint(color.warning, 0.35) }}>
      <View style={{ gap: space.md, padding: space.lg, backgroundColor: tint(color.warning, 0.1) }}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }} accessible accessibilityRole="alert">
        <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={color.warning} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ marginTop: 2 }}>
          <Path d="M17.5 19a4.5 4.5 0 0 0 0-9h-1.3A7 7 0 1 0 4 15.3" />
          <Path d="M12 13v4" />
          <Path d="M12 20.5h.01" />
        </Svg>
        <View style={{ flex: 1, gap: space.xs }}>
          <Text style={{ fontFamily: type.bodyBold, fontSize: type.size.h3, lineHeight: 22, color: color.ink }}>{BACKUP_STOPPED_WORDS.title}</Text>
          <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{BACKUP_STOPPED_WORDS.body}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.md, rowGap: space.xs, paddingLeft: 36 }}>
        <PrimaryButton label={BACKUP_STOPPED_WORDS.signIn} onPress={open} testID="backup-stopped-sign-in" />
        <Pressable onPress={notNow} accessibilityRole="button" style={{ minHeight: 48, minWidth: 48, justifyContent: 'center', paddingHorizontal: space.sm }} testID="backup-stopped-not-now">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.inkSecondary }}>{BACKUP_STOPPED_WORDS.notNow}</Text>
        </Pressable>
      </View>
      </View>
    </Card>
  );
}
