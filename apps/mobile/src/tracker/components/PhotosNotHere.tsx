/**
 * R-1150 (photos-come-back, W7 and W8): a photo whose file is not on this phone any more. `NotHereFill` fills the photo's
 * square ("Not here"); `PhotosNotHereNote` stands under the photos: how many are gone, and the way to bring them back.
 */
import { useRouter } from 'expo-router';
import { useRef } from 'react';
import { Text, View } from 'react-native';

import { GhostButton } from '@/components/ui';
import { navigateOnce } from '@/lib/guardedAction';
import { color, space, type } from '@/theme/tokens';

import { missingLine, PHOTO_WORDS } from '../services/photoBackupPlan';

export function NotHereFill() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 4 }}>
      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkSecondary, textAlign: 'center' }}>{PHOTO_WORDS.notHere}</Text>
    </View>
  );
}

export function PhotosNotHereNote({ count }: { count: number }) {
  const router = useRouter();
  const nav = useRef(false);
  if (count <= 0) return null;
  return (
    <View style={{ gap: space.md }}>
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 19, color: color.inkSecondary }}>{missingLine(count)}</Text>
      <GhostButton label={PHOTO_WORDS.restore} onPress={() => navigateOnce(nav, () => router.push('/settings/restore-backup'))} testID="photos-not-here-restore" />
    </View>
  );
}
