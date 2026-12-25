/**
 * Progress photos (Phase 3) — free and private. Add from the camera or the gallery (the
 * picture is copied into the app, so it survives being deleted from the gallery); tap one to
 * see it big; "Compare two photos" puts any two side by side.
 *
 * Audit Phase 5:
 *  - PG-16: a gallery picture with no date of its own is not silently dated today — the
 *    member is asked the day; any photo's date can be changed from the viewer.
 *  - PG-17 / D11: "Save to phone gallery" on each photo (through the share list), and the
 *    opt-in backup copy is kept current when photos are added, re-dated or deleted.
 *  - PG-18: the viewer pinches and double-taps to zoom.
 *
 * Audit Phase 8 (PG-19, years of photos): the grid is a virtualised list of rows of three
 * (`photoRows`), so only the rows near the screen are drawn — 500 photos open as fast as 5.
 * The tiles, the buttons above them and every state look exactly as before.
 *
 * F146: "Share before and after" (two photos or more): one picture of the first photo and the
 * latest side by side, either one changeable (tracker/components/BeforeAfterShare).
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, FlatList, Linking, Modal, Platform, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { askConfirm, EmptyState, GhostButton, Icon, IconButton, PrimaryButton, Screen, Skeleton } from '@/components/ui';
import { dateWithYear, tinyDateWithYear } from '@/lib/date';
import { goBack } from '@/lib/goBack';
import { CAMERA_MISSING_TEXT, GALLERY_FAILED_TEXT, cameraMissingFor } from '@/lib/cameraCheck';
import { qaRead } from '@/lib/qaFault';
import { quietRetryLog, readWithRetry } from '@/lib/retryRead';
import { reportCaught } from '@/lib/reportCaught';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { color, radius, space, type } from '@/theme/tokens';
import { popupBarsFollowLook } from '@/theme/appearance';
import { inkTint, tint } from '@/theme/tint';
import { BeforeAfterShare } from '@/tracker/components/BeforeAfterShare';
import { DatePickerSheet } from '@/tracker/components/DatePickerSheet';
import { NotHereFill, PhotosNotHereNote } from '@/tracker/components/PhotosNotHere';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import { SheetRow, TrackerSheet } from '@/tracker/components/TrackerSheet';
import { ZoomImage } from '@/tracker/components/ZoomImage';
import { setPhotoDate } from '@/tracker/db/bodyEntries';
import { photoRows, tileWidth, type PhotoRow } from '@/tracker/lib/photoGrid';
import { isPhotoBackupOn, refreshPhotoBackup, relinkPhotosFromBackup } from '@/tracker/services/photoBackup';
import { notHereSpoken, photoPlaceLine } from '@/tracker/services/photoBackupPlan';
import { savePhotoToGallery } from '@/tracker/services/photoSave';
import {
  addPhotoFromCamera,
  addPhotoFromGallery,
  deleteProgressPhoto,
  getProgressPhotos,
  keepPendingPhoto,
  type ProgressPhoto,
} from '@/tracker/services/progressPhotos';
import { photoSource, QA_MISSING, QA_PROGRESS_PHOTOS, useQaPhotos } from '@/tracker/services/qaPhotos';
import { useBubbleRoom } from '@/components/BubbleRoom';

const COLS = 3;
const GAP = 8;
const NONE_MISSING: ReadonlySet<string> = new Set();

/** The space between two rows of tiles (the grid's old wrap gap). */
function RowGap() {
  return <View style={{ height: GAP }} />;
}

/** One action line in the dark viewer. */
function ViewerAction({ label, icon, onPress, danger }: { label: string; icon: ReactNode; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 48,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingVertical: space.sm,
        borderRadius: radius.md,
        backgroundColor: pressed ? inkTint(0.08) : 'transparent',
      })}
      testID="photos-press"
    >
      {icon}
      <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.caption, color: danger ? color.criticalText : color.ink, textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

export default function ProgressPhotosScreen() {
  const bubbleRoom = useBubbleRoom(); // R-704 escape: the last row scrolls clear of the round Help button
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [readPhotos, setPhotos] = useState<ProgressPhoto[] | null>(null);
  const sampleCard = useQaPhotos((s) => s.card); // QA builds only (lab pictures)
  const sampleGone = useQaPhotos((s) => s.gone);
  const photos = sampleGone ? QA_PROGRESS_PHOTOS : readPhotos;
  const missing = sampleGone ? QA_MISSING : NONE_MISSING;
  // Two photos side by side: only photos that are on this phone.
  const herePhotos = useMemo(() => (photos ?? []).filter((p) => !missing.has(p.id)), [photos, missing]);
  // PG-23: a failed read never shows "No photos yet". R-691 S27/S28 (G2 critic 11): the read is tried
  // again quietly first; only then a calm card says "Couldn't load your photos just now." (the whole card is Try again).
  const [failed, setFailed] = useState(false);
  // R-691 S28: Try again is working (a small spinner shows in the card, which cannot be tapped then).
  const [retrying, setRetrying] = useState(false);
  // R-691 G5 1: each read gets a number; only the newest one may change the page, and never a page that
  // has closed (Try again used to change the page whenever its read ended, even after the page closed).
  const readGen = useRef(0);
  const onPage = useRef(true);
  useEffect(() => {
    onPage.current = true;
    return () => {
      onPage.current = false;
    };
  }, []);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState<ProgressPhoto | null>(null);
  const [sharingPair, setSharingPair] = useState(false);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [backupOn, setBackupOn] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  // UAT B-04 (30 Oct 2026): a blocked camera gets an "Allow the camera in Settings" button (opens the phone's settings for this app) under the message.
  const [cameraBlocked, setCameraBlocked] = useState(false);
  // R-878 G5: the camera pick found no camera (kept: the empty page then says the gallery, not "Take one").
  const [cameraMissing, setCameraMissing] = useState(false);
  // Review of 0.63.0: any other message drops the camera button, so it never sits under a delete error.
  const say = (n: string): void => {
    setCameraBlocked(false);
    setNote(n);
  };
  // PG-16: the photo whose day is being set, and why ('undated' = it came without one).
  const [dating, setDating] = useState<{ photo: ProgressPhoto; why: 'undated' | 'change' } | null>(null);

  const load = useCallback(() => {
    const mine = ++readGen.current;
    const wanted = () => onPage.current && readGen.current === mine;
    // PG-17: after a fresh install, photos come back from the backup folder first; then a
    // photo taken while Android closed the app behind the camera is saved.
    relinkPhotosFromBackup()
      .catch((e) => {
        reportCaught('photos/relink-backup', e);
        return 0;
      })
      .then(() =>
        keepPendingPhoto().catch((e) => {
          reportCaught('photos/pending-photo', e);
          return null;
        }),
      )
      // R-691 S27: tried again quietly (4 tries, about 4 s) before the page says it failed; each quiet
      // retry leaves a [ForgeRetry] log line (G5 2: never a report). The QA switch `photos/read` shows both.
      .then(() =>
        readWithRetry(() => qaRead('photos/read', getProgressPhotos), {
          wanted,
          onRetry: quietRetryLog('photos/read'),
        }),
      )
      .then((p) => {
        if (!wanted()) return;
        setPhotos(p);
        setFailed(false);
        setRetrying(false);
      })
      .catch((e: unknown) => {
        // G5 5: a read stopped because the page closed (or a newer read began) is not a failure.
        // Photos already on screen stay; with none, the page shows the calm card.
        if (!wanted()) return;
        reportCaught('photos/read', e);
        setFailed(true);
        setRetrying(false);
      });
    isPhotoBackupOn()
      .then((on) => onPage.current && setBackupOn(on))
      .catch((e) => reportCaught('photos/backup-setting-read', e));
  }, []);
  useFocusEffect(load);
  const retry = (): void => {
    if (retrying) return;
    setRetrying(true);
    load();
  };
  // R-691 S27: while the page shows the failure, coming back to the app (or a save) reads again by itself.
  // G5 3: it goes through Try again, so the card shows the spinner and a tap cannot start a second read.
  useRereadWhenFailed(failed && photos === null, retry);

  const changed = (): void => {
    load();
    void refreshPhotoBackup();
  };

  const add = async (from: 'camera' | 'gallery'): Promise<void> => {
    setAdding(false);
    if (busy) return;
    setBusy(true);
    setNote(null);
    setCameraBlocked(false);
    try {
      const photo = from === 'camera' ? await addPhotoFromCamera() : await addPhotoFromGallery();
      if (photo) {
        changed();
        // A picture with no date of its own (a WhatsApp copy, a screenshot): ask the day.
        if (from === 'gallery' && photo.undated) setDating({ photo, why: 'undated' });
      }
    } catch (e) {
      const denied = e instanceof Error && e.message === 'camera-denied';
      // R-878: no camera on this phone is a phone fact: an info line and the gallery way.
      // R-878 G5: only a camera pick can be "no camera"; a failed gallery pick has its own line.
      const missing = !denied && cameraMissingFor(from, e);
      if (missing) console.log('[ForgeInfo] progress photo: no camera on this phone', e);
      else if (!denied) console.warn('progress photo not added', from, e);
      setCameraBlocked(denied);
      if (missing) setCameraMissing(true);
      setNote(
        denied
          ? 'Camera not allowed. Allow the camera for MettleUp in your phone settings, or choose a photo from the gallery.'
          : missing
            ? CAMERA_MISSING_TEXT
            : from === 'gallery'
              ? GALLERY_FAILED_TEXT
              : "Couldn't add the photo. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const onDelete = async (photo: ProgressPhoto): Promise<void> => {
    const ok = await askConfirm({
      title: 'Delete this photo?',
      body: `From ${dateWithYear(photo.dateISO)}. It is removed from the app for good.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    if (sampleGone) {
      useQaPhotos.setState({ gone: false });
      return;
    }
    setViewing(null);
    try {
      await deleteProgressPhoto(photo);
      changed();
    } catch (e) {
      reportCaught('photos/delete', e);
      say("Couldn't delete the photo. Please try again.");
    }
  };

  const onSave = async (photo: ProgressPhoto): Promise<void> => {
    try {
      const ok = await savePhotoToGallery(photo.uri);
      if (!ok) say("This phone has no share list, so the photo couldn't be handed over.");
    } catch (e) {
      reportCaught('photos/hand-over', e);
      say("Couldn't hand the photo over. Please try again.");
    }
  };

  const onChooseDay = async (iso: string): Promise<void> => {
    const d = dating;
    setDating(null);
    if (!d) return;
    try {
      await setPhotoDate(d.photo.id, iso);
      if (d.why === 'change') setViewing({ ...d.photo, dateISO: iso });
      changed();
    } catch (e) {
      reportCaught('photos/change-date', e);
      say("Couldn't change the date. Please try again.");
    }
  };

  const onTap = (photo: ProgressPhoto) => {
    if (missing.has(photo.id)) {
      if (!picking) void onDelete(photo);
      return;
    }
    if (sampleGone) return;
    if (!picking) {
      setViewing(photo);
      return;
    }
    const next = picked.includes(photo.id) ? picked.filter((id) => id !== photo.id) : [...picked, photo.id];
    if (next.length === 2) {
      setPicking(false);
      setPicked([]);
      router.push({ pathname: '/photos/compare', params: { a: next[0], b: next[1] } });
      return;
    }
    setPicked(next);
  };

  // Screen padding is 20 on each side.
  const tile = tileWidth(width, space.screenX, GAP, COLS);
  const rows = useMemo(() => photoRows(photos ?? [], COLS), [photos]);

  const renderTile = (p: ProgressPhoto) => {
    const order = picked.indexOf(p.id);
    const gone = missing.has(p.id);
    return (
      <Pressable
        key={p.id}
        onPress={() => onTap(p)}
        accessibilityRole="button"
        disabled={gone && picking}
        accessibilityLabel={gone ? notHereSpoken((photos ?? []).indexOf(p) + 1) : `Progress photo, ${dateWithYear(p.dateISO)}${picking ? (order >= 0 ? ', picked' : ', tap to pick') : ''}`}
        style={{ width: tile, gap: 4, opacity: gone && picking ? 0.45 : 1 }}
        testID={gone ? 'photos-not-here' : 'photos-progress-photo'}
      >
        <View
          style={{
            width: tile,
            height: Math.round(tile * 1.33),
            borderRadius: radius.md,
            overflow: 'hidden',
            backgroundColor: color.surfaceRaised,
            borderWidth: order >= 0 ? 2 : 1,
            borderColor: order >= 0 ? color.accent : color.border,
          }}
        >
          {gone ? <NotHereFill /> : <Image source={photoSource(p)} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory" />}
          {order >= 0 ? (
            <View
              style={{
                position: 'absolute',
                top: 6,
                right: 6,
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: color.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontFamily: type.monoBold, fontSize: type.size.caption, color: color.onAccent }}>{order + 1}</Text>
            </View>
          ) : null}
        </View>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, textAlign: 'center' }}>
          {tinyDateWithYear(p.dateISO)}
        </Text>
      </Pressable>
    );
  };

  return (
    <Screen
      title="Progress photos"
      subtitle={photoPlaceLine({ iphone: Platform.OS === 'ios', on: sampleCard ? sampleCard !== 'off' : backupOn })}
      onBack={() => goBack(router, '/profile')}
      scroll={false}
    >
      <FlatList
        data={rows}
        keyExtractor={(r) => r.key}
        renderItem={({ item }: { item: PhotoRow<ProgressPhoto> }) => (
          <View style={{ flexDirection: 'row', gap: GAP }}>{item.photos.map(renderTile)}</View>
        )}
        // A pick, a cancel or a new width redraws the rows on screen.
        extraData={`${picking ? 1 : 0}|${picked.join(',')}|${tile}`}
        ItemSeparatorComponent={RowGap}
        ListHeaderComponent={
          <View style={{ gap: space.lg, paddingBottom: space.lg }}>
            {picking ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
                  {picked.length === 0 ? 'Tap the first photo' : 'Now tap the second photo'}
                </Text>
                <Pressable
                  onPress={() => {
                    setPicking(false);
                    setPicked([]);
                  }}
                  accessibilityRole="button"
                  hitSlop={8}
                  testID="photos-cancel"
                >
                  <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>Cancel</Text>
                </Pressable>
              </View>
            ) : (
              <View style={{ gap: space.md }}>
                {/* R-691 G5 10: no "Add a photo" while the photos cannot be read (a new one would look like the only one). */}
                {photos === null && failed ? null : (
                  <PrimaryButton label="Add a photo" icon="camera" loading={busy} onPress={() => setAdding(true)} testID="photos-add-a-photo" />
                )}
                {herePhotos.length >= 2 ? (
                  <GhostButton label="Compare two photos" icon="camera" onPress={() => setPicking(true)} />
                ) : null}
                {herePhotos.length >= 2 ? (
                  <GhostButton label="Share before and after" icon="send" onPress={() => setSharingPair(true)} />
                ) : null}
              </View>
            )}

            {note ? (
              <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, lineHeight: 17, color: color.criticalText }}>
                {note}
              </Text>
            ) : null}
            {/* R-878 G5 (rel-r878-c1): the line says "choose a photo from the gallery", so the button is right here. */}
            {note === CAMERA_MISSING_TEXT && cameraMissing ? <GhostButton label="Choose from gallery" onPress={() => void add('gallery')} /> : null}
            {note && cameraBlocked ? (
              <GhostButton
                label="Allow the camera in Settings"
                icon="settings"
                onPress={() => void Linking.openSettings().catch((e) => console.warn('phone settings not opened', e))}
              />
            ) : null}
          </View>
        }
        ListFooterComponent={
          missing.size > 0 ? (
            <View style={{ paddingTop: space.lg }}>
              <PhotosNotHereNote count={(photos ?? []).length - herePhotos.length} />
            </View>
          ) : null
        }
        ListEmptyComponent={
          photos === null && failed ? (
            // R-691 G5 10: a warning look (never the "No photos yet" look), "your photos", and the whole card
            // is the Try again button (72 dp tall). While a read runs it shows a spinner and cannot be tapped.
            <Pressable
              onPress={retry}
              disabled={retrying}
              accessibilityRole="button"
              accessibilityState={{ busy: retrying, disabled: retrying }}
              accessibilityLabel="Try loading your progress photos again"
              style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: tint(color.warning, 0.08), borderWidth: 1, borderColor: tint(color.warning, 0.35) }}
              testID="photos-try-loading-your-progress-photos-again"
            >
              <Glyph name="info" size={20} color={color.warning} />
              <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.ink }}>
                {"Couldn't load your photos just now."}
              </Text>
              {retrying ? (
                <ActivityIndicator size="small" color={color.accent} accessibilityLabel="Loading your photos" style={{ minWidth: 44, minHeight: 44 }} />
              ) : (
                <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent, paddingHorizontal: space.sm }}>Try again</Text>
              )}
            </Pressable>
          ) : photos === null ? (
            <Skeleton width="100%" height={tile} radius={radius.md} />
          ) : (
            <EmptyState
              icon="camera"
              title="No photos yet"
              body={
                cameraMissing
                  ? 'Tap "Add a photo" and choose one from your gallery. Use photos taken in the same spot and light every few weeks, then compare any two side by side.'
                  : 'Take one in the same spot and light every few weeks. Then compare any two side by side.'
              }
            />
          )
        }
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={5}
        maxToRenderPerBatch={4}
        windowSize={7}
        contentContainerStyle={{ paddingBottom: space.xxl + bubbleRoom }}
      />

      <TrackerSheet visible={adding} title="Add a progress photo" subtitle="Same spot, same light, every few weeks." onClose={() => setAdding(false)}>
        <View style={{ gap: 2 }}>
          <SheetRow label="Take a photo" leading={<Icon name="camera" size={20} color={color.accent} />} onPress={() => void add('camera')} />
          <SheetRow label="Choose from gallery" leading={<Glyph name="image" size={20} color={color.accent} />} onPress={() => void add('gallery')} />
        </View>
      </TrackerSheet>

      {/* The viewer steps aside while its date is being changed (one window at a time). */}
      <Modal visible={viewing != null && dating == null} animationType="fade" onRequestClose={() => setViewing(null)} onShow={popupBarsFollowLook} statusBarTranslucent>
        <GestureHandlerRootView style={{ flex: 1 }}>
          <View style={{ flex: 1, backgroundColor: color.bg, paddingTop: insets.top + space.md, paddingBottom: insets.bottom + space.md }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: space.lg, gap: space.md }}>
              <Text style={{ flex: 1, fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
                {viewing ? dateWithYear(viewing.dateISO) : ''}
              </Text>
              <IconButton icon="close" onPress={() => setViewing(null)} accessibilityLabel="Close photo" testID="photos-close-photo" />
            </View>
            {viewing ? <ZoomImage key={viewing.id} uri={viewing.uri} style={{ marginVertical: space.md }} accessibilityLabel={`Progress photo, ${dateWithYear(viewing.dateISO)}`} /> : null}
            {viewing ? (
              <>
                <View style={{ flexDirection: 'row', paddingHorizontal: space.md, gap: space.sm }}>
                  <ViewerAction label="Save to phone gallery" icon={<Glyph name="image" size={20} color={color.ink} />} onPress={() => void onSave(viewing)} />
                  <ViewerAction label="Change date" icon={<Icon name="calendar" size={20} color={color.ink} />} onPress={() => setDating({ photo: viewing, why: 'change' })} />
                  <ViewerAction label="Delete photo" danger icon={<Glyph name="trash" size={20} color={color.criticalText} />} onPress={() => void onDelete(viewing)} />
                </View>
                <Text style={{ marginTop: space.xs, paddingHorizontal: space.lg, textAlign: 'center', fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>
                  {"Saving opens your phone's share list: choose “Save image”, Photos or Files."}
                </Text>
              </>
            ) : null}
          </View>
        </GestureHandlerRootView>
      </Modal>

      {herePhotos.length >= 2 ? <BeforeAfterShare visible={sharingPair} photos={herePhotos} onClose={() => setSharingPair(false)} /> : null}

      <DatePickerSheet
        visible={dating != null}
        title={dating?.why === 'undated' ? 'When was this photo taken?' : 'Photo date'}
        subtitle={dating?.why === 'undated' ? 'It came without a date of its own, so it shows today until you pick one.' : undefined}
        value={dating?.photo.dateISO ?? ''}
        onChoose={(iso) => void onChooseDay(iso)}
        onClose={() => setDating(null)}
      />
    </Screen>
  );
}
