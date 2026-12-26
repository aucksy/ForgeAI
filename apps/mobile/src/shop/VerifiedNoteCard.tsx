/**
 * R-1099 F445 (design W7): the Workout tab's one-time card after a verify that completed, or after the desk added the
 * member: "Your {gym} membership is verified." with "See your membership" (the Gym tab's "My gym") and "Got it". One
 * notice at a time (lib/workoutNotices.ts, kind 'verified'); the store is shop/verifiedNote.ts (memory only). The
 * look is StraightInNoteCard's: a Card with one line and two text links.
 */
import { useRouter, type Href } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useReportWant, type NoticeSlotProps } from '@/components/noticeSlot';
import { navigateOnce } from '@/lib/guardedAction';
import { color, space, type } from '@/theme/tokens';

import { VERIFIED_NOTE, closeVerifiedNote, readVerifiedUnsure, seeVerifiedMembership, useVerifiedNote, verifiedLine } from './verifiedNote';

export function VerifiedNoteCard({ hidden = false, onWant, onDone }: NoticeSlotProps = {}) {
  const router = useRouter();
  const busy = useRef(false);
  const gymName = useVerifiedNote((s) => s.gymName);
  const unsure = useVerifiedNote((s) => s.unsure);
  useEffect(() => {
    if (gymName !== null) void readVerifiedUnsure();
  }, [gymName]);

  useReportWant(gymName !== null, onWant);
  if (gymName === null || hidden) return null;

  const see = (): void => {
    navigateOnce(busy, () => seeVerifiedMembership((path) => router.navigate(path as Href)));
  };
  const close = (): void => closeVerifiedNote(onDone);
  const link = { minHeight: 48, minWidth: 48, justifyContent: 'center' as const };
  return (
    <Card style={{ gap: space.xs }}>
      <Text
        style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 20, color: color.ink }}
        accessibilityLiveRegion="polite"
        testID="workout-verified-note"
      >
        {verifiedLine(gymName, unsure)}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl }}>
        <Pressable onPress={see} accessibilityRole="button" style={link} testID="workout-verified-see">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{VERIFIED_NOTE.see}</Text>
        </Pressable>
        <Pressable onPress={close} accessibilityRole="button" style={link} testID="workout-verified-close">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary }}>{VERIFIED_NOTE.close}</Text>
        </Pressable>
      </View>
    </Card>
  );
}
