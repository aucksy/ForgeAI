/**
 * Two progress photos side by side, older on the left, with their dates (Phase 3).
 *
 * Audit PG-18: each photo is shown WHOLE (contain, never cover) in two boxes of the same size,
 * so a wide photo next to a tall one keeps its arms and sides — both at the same scale against
 * the box. Tap either to open it full screen with pinch and double-tap zoom.
 *
 * F146: "Share before and after" makes one picture of these two (tracker/components/BeforeAfterShare).
 */
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, GhostButton, IconButton, LoadError, Screen, Skeleton } from '@/components/ui';
import { useLoad } from '@/lib/useLoad';
import { goBack } from '@/lib/goBack';
import { dateWithYear } from '@/lib/date';
import { popupBarsFollowLook } from '@/theme/appearance';
import { color, radius, space, type } from '@/theme/tokens';
import { BeforeAfterShare } from '@/tracker/components/BeforeAfterShare';
import { ZoomImage } from '@/tracker/components/ZoomImage';
import { inOrder } from '@/tracker/share/beforeAfterCard';
import { apartText } from '@/tracker/lib/months';
import { getProgressPhotos, type ProgressPhoto } from '@/tracker/services/progressPhotos';
import { BubbleRoom } from '@/components/BubbleRoom';

export default function ComparePhotosScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ a?: string; b?: string }>();
  const [zoomed, setZoomed] = useState<{ photo: ProgressPhoto; label: string } | null>(null);
  const [sharing, setSharing] = useState(false);
  // A failed read says "Couldn't load these photos" — not "One of these photos was deleted".
  const load = useLoad<{ pair: [ProgressPhoto, ProgressPhoto]; all: ProgressPhoto[] } | null>(async () => {
    const all = await getProgressPhotos();
    const a = all.find((p) => p.id === params.a);
    const b = all.find((p) => p.id === params.b);
    if (!a || !b) return null;
    // R-728 (C-54): the one shared older-first rule the share sheet uses too.
    return { pair: inOrder(a, b), all };
  }, [params.a, params.b]);
  const loaded = load.state === 'ready' ? load.data : undefined;
  const pair = loaded === undefined ? undefined : loaded === null ? null : loaded.pair;

  return (
    <Screen
      title="Compare"
      subtitle={pair ? apartText(pair[0].dateISO, pair[1].dateISO) : undefined}
      onBack={() => goBack(router, '/profile')}
    >
      {load.state === 'error' ? (
        <LoadError what="these photos" onRetry={load.retry} />
      ) : pair === undefined ? (
        <Skeleton width="100%" height={360} radius={radius.lg} />
      ) : pair === null ? (
        <EmptyState icon="camera" title="Photos not found" body="One of these photos was deleted. Go back and pick two again." />
      ) : (
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            {pair.map((p, i) => {
              const label = i === 0 ? 'Before' : 'After';
              return (
                <View key={p.id} style={{ flex: 1, gap: space.sm }}>
                  <Pressable
                    onPress={() => setZoomed({ photo: p, label })}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}, ${dateWithYear(p.dateISO)}. Open to zoom`}
                    style={{
                      aspectRatio: 3 / 4,
                      borderRadius: radius.md,
                      overflow: 'hidden',
                      backgroundColor: '#000',
                      borderWidth: 1,
                      borderColor: color.border,
                    }}
                    testID="compare-open-to-zoom"
                  >
                    <Image source={{ uri: p.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" cachePolicy="memory" />
                  </Pressable>
                  <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.ink, textAlign: 'center' }}>{label}</Text>
                  <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center' }}>
                    {dateWithYear(p.dateISO)}
                  </Text>
                </View>
              );
            })}
          </View>
          <Text style={{ fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center' }}>
            Tap a photo to open it and pinch to zoom.
          </Text>
          <GhostButton label="Share before and after" icon="send" onPress={() => setSharing(true)} />
        </View>
      )}
      {loaded ? <BeforeAfterShare visible={sharing} photos={loaded.all} start={loaded.pair} onClose={() => setSharing(false)} /> : null}

      <Modal visible={zoomed != null} animationType="fade" onRequestClose={() => setZoomed(null)} onShow={popupBarsFollowLook} statusBarTranslucent>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, gap: space.md }}>
              <Text style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
                {zoomed ? `${zoomed.label} · ${dateWithYear(zoomed.photo.dateISO)}` : ''}
              </Text>
              <IconButton icon="close" onPress={() => setZoomed(null)} accessibilityLabel="Close photo" testID="compare-close-photo" />
            </View>
            {zoomed ? <ZoomImage key={zoomed.photo.id} uri={zoomed.photo.uri} style={{ marginTop: space.md }} accessibilityLabel={`${zoomed.label} photo`} /> : null}
          </View>
        </GestureHandlerRootView>
      </Modal>
      <BubbleRoom />
    </Screen>
  );
}
