/**
 * Your profile (redesign R2 "Edit profile"; Release A, A9: the ONE profile editor). The Profile's
 * pencil and Settings → Your profile both open it. First Hevy's part: the photo (take one, choose
 * one, remove it), the name, a short bio and one link. Then what Settings → "Your details" held
 * (`ProfileCard`): mobile number, goal, experience, age, height and body figure. Saves as you type, like Your details in Settings (no Save button): a
 * moment after the member stops typing, when a box loses focus, and when the app goes to the
 * background. A wrong answer is written under its own box and simply not saved; a quiet "Saved"
 * line confirms each save.
 *
 * The photo is copied into the app's own folder (`profilePhoto.ts`), so deleting it from the
 * gallery does not lose it. It stays on this phone.
 */
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';

import { Card, GhostButton, Icon, LoadError, Screen, askConfirm } from '@/components/ui';
import { useAnnounce } from '@/components/ui/useAnnounce';
import { ProfileCard, tellProfileChangeLost } from '@/components/settings/ProfileCard';
import { AUTOSAVE_DELAY_MS, SAVED_SHOWN_MS } from '@/components/settings/profileAutosave';
import { updateProfile } from '@/db/queuedWrites';
import { getProfile } from '@/db/repos/userRepo';
import { CAMERA_MISSING_TEXT, GALLERY_FAILED_TEXT, cameraMissingFor } from '@/lib/cameraCheck';
import { qaRead } from '@/lib/qaFault';
import { feedbackScreenName } from '@/lib/feedbackButton';
import { useFeedbackButton } from '@/lib/feedbackButtonStore';
import { quietRetryLog, readWithRetry } from '@/lib/retryRead';
import { useRereadWhenFailed } from '@/lib/useRereadWhenFailed';
import { goBack } from '@/lib/goBack';
import { isNoProfileYet, reportCaught } from '@/lib/reportCaught';
import { tell } from '@/lib/tell';
import { checkName, NAME_MAX } from '@/onboarding/form';
import { useDashboard } from '@/store/dashboardStore';
import { useFeedNow } from '@/shop/feed/feedNow';
import { useFeedStore } from '@/shop/feed/feedStore';
import { FEED_WORDS } from '@/shop/feed/feedWords';
import { color, radius, space, type } from '@/theme/tokens';

import { Avatar } from '@/tracker/components/profile/Avatar';
import { Glyph } from '@/tracker/components/TrackerGlyph';
import { SheetRow, TrackerSheet } from '@/tracker/components/TrackerSheet';
import { BIO_MAX, cleanBio, cleanLink, getProfileExtras, LINK_MAX, setProfileExtras } from '@/tracker/db/profileExtras';
import {
  keepPendingProfilePhoto,
  pickProfilePhoto,
  removeProfilePhoto,
  takeProfilePhoto,
} from '@/tracker/services/profilePhoto';
import { BubbleRoom } from '@/components/BubbleRoom';

type Field = 'name' | 'bio' | 'link';

/** F153: gym mates see the photo and the bio while the member shares; the feed decides what goes. Nobody waits for it. */
function tellFeed(what: 'photo' | 'line'): void {
  void import('@/shop/feed/feedSync').then((m) => m.feedSync.profileChanged(what)).catch((e: unknown) => console.warn('[feed] a change of the profile was not noted', e));
}

// Read when drawn: gym branding repaints the tokens.
const inputStyle = () => ({
  backgroundColor: color.surfaceSunken,
  borderWidth: 1,
  borderColor: color.border,
  borderRadius: radius.md,
  paddingHorizontal: space.md,
  paddingVertical: space.sm,
  minHeight: 48,
  color: color.ink,
  fontFamily: type.bodyMedium,
  fontSize: type.size.body,
}) as const;

/**
 * R-691 S6b: while there is no profile yet (just after Erase all data), the page reads again this often.
 * G5 5 (written down): with the quiet tries of each read (about 3.8 s), one round is about 9 s, so the
 * page asks the database about every 9 s while it waits. That is one small read, and it stops as soon as
 * the profile is there or the page closes.
 */
const NO_PROFILE_REREAD_MS = 5_000;

// Read when drawn: gym branding repaints the tokens.
const labelStyle = () => ({ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, marginBottom: space.xs }) as const;

export default function EditProfileScreen() {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  // R-634: a failed load shows "Couldn't load your profile" with Try again (`attempt` re-runs the read).
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // R-691 S9 (G5 8): Try again taps that failed. From the first one, the message changes to "still isn't loading".
  const [failedTaps, setFailedTaps] = useState(0);
  const tapped = useRef(false);
  // R-691 S6b (G2 critic 16): "No profile yet" after every quiet try: the spinner stays (never the error) and
  // the page reads again in 5 s, on app front and on screen focus, until the profile is there.
  const [waiting, setWaiting] = useState(false);
  const waitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (waitTimer.current) clearTimeout(waitTimer.current);
    },
    [],
  );
  const { height } = useWindowDimensions();
  // R-634: false once the page has closed, so a save that fails after leaving says so on the page behind.
  const mounted = useRef(true);
  useEffect(
    () => () => {
      mounted.current = false;
    },
    [],
  );
  const [photo, setPhoto] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  // F153: only while the member shares in the Gym feed.
  const feedOn = useFeedNow((f) => f.view?.kind === 'on');
  // The word filter did not take the bio: the feed has none until it changes.
  const bioRefused = useFeedStore((f) => f.self.refused);
  const [link, setLink] = useState('');
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [saved, setSaved] = useState(false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  // R-691 G5 13f: true while the details card below shows "Couldn't load your goal, age and height".
  const [detailsFailed, setDetailsFailed] = useState(false);
  // R-691 G5 8: the second failure is spoken once, the moment it shows (the line itself has no live region).
  useAnnounce(failed && failedTaps >= 1 ? "Your profile still isn't loading. Wait a minute, then tap Try again. If it keeps failing, tap Tell us." : null);

  // What is stored now — a box saves only when it differs.
  const stored = useRef<{ name: string; bio: string | null; link: string | null }>({ name: '', bio: null, link: null });
  const values = useRef({ name: '', bio: '', link: '' });
  values.current = { name, bio, link };
  const timers = useRef(new Map<Field, ReturnType<typeof setTimeout>>());
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // R-691 S5: the read is tried again quietly (4 tries, about 4 s) while the spinner shows; each quiet
  // retry leaves a log line. "No profile yet" (demo data loading, just after Erase all data) is normal:
  // it is tried again too (the demo data may be ready a moment later), with no log line.
  useEffect(() => {
    let alive = true;
    if (waitTimer.current) clearTimeout(waitTimer.current);
    waitTimer.current = null;
    readWithRetry(() => Promise.all([qaRead('profile/read', getProfile), getProfileExtras()]), {
      wanted: () => alive,
      // R-691 G5 2: a quiet retry is logged, never reported; only a read whose every try failed is reported.
      onRetry: (e, n) => {
        if (!isNoProfileYet(e)) quietRetryLog('profile/read')(e, n);
      },
    })
      .then(([p, x]) => {
        if (!alive) return;
        stored.current = { name: p.name, bio: x.bio, link: x.link };
        setName(p.name);
        setBio(x.bio ?? '');
        setLink(x.link ?? '');
        setPhoto(x.photoUri);
        tapped.current = false;
        setFailedTaps(0);
        setFailed(false);
        setWaiting(false);
        setLoaded(true);
      })
      .catch((e: unknown) => {
        // R-691 G5 5: a read stopped because the page closed (or a newer read began) is not a failure.
        if (!alive) return;
        const noProfile = isNoProfileYet(e);
        if (!noProfile) reportCaught('profile/read', e);
        if (noProfile) {
          tapped.current = false;
          setFailed(false);
          setWaiting(true);
          waitTimer.current = setTimeout(() => setAttempt((a) => a + 1), NO_PROFILE_REREAD_MS);
          return;
        }
        setWaiting(false);
        if (tapped.current) setFailedTaps((n) => n + 1);
        tapped.current = false;
        setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);
  // R-691 S7: while the page shows the failure (or waits for a profile), coming back to the app (or a save)
  // reads again by itself. G5 3: it shows the spinner like Try again does, so Try again is gone while
  // that read runs and two reads never run at once. It is not a tap, so it never counts as a failed one.
  const rereadQuietly = (): void => {
    setFailed(false);
    setAttempt((a) => a + 1);
  };
  useRereadWhenFailed(failed || waiting, rereadQuietly);
  // R-691 S7 (G2 critic 7): and so does coming back to this page from another page.
  const stuck = useRef(false);
  stuck.current = failed || waiting;
  useFocusEffect(
    useCallback(() => {
      if (stuck.current) rereadQuietly();
    }, []),
  );
  // R-691 S8: the spinner takes the message's place, so a second tap is not possible while it works.
  const tryAgain = (): void => {
    tapped.current = true;
    setFailed(false);
    setAttempt((a) => a + 1);
  };

  // A photo Android's restart left behind (it closed ForgeAI behind the camera) is kept.
  useFocusEffect(
    useCallback(() => {
      keepPendingProfilePhoto()
        .then((uri) => {
          if (!uri) return;
          setPhoto(uri);
          tellFeed('photo');
        })
        .catch((e: unknown) => reportCaught('profile/pending-photo', e));
    }, []),
  );

  const showSaved = (): void => {
    setSaved(true);
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSaved(false), SAVED_SHOWN_MS);
  };

  const save = useCallback(async (field: Field): Promise<void> => {
    const v = values.current;
    try {
      if (field === 'name') {
        const r = checkName(v.name);
        if (!r.ok) {
          setErrors((e) => ({ ...e, name: r.message }));
          return;
        }
        setErrors((e) => ({ ...e, name: undefined }));
        if (r.name === stored.current.name) return;
        await updateProfile({ name: r.name });
        stored.current.name = r.name;
        void useDashboard.getState().refresh().catch((e: unknown) => reportCaught('profile/dashboard-refresh', e));
      } else if (field === 'bio') {
        const b = cleanBio(v.bio);
        setErrors((e) => ({ ...e, bio: undefined }));
        if (b === stored.current.bio) return;
        await setProfileExtras({ bio: b });
        stored.current.bio = b;
        tellFeed('line');
      } else {
        const l = cleanLink(v.link);
        if (l.error) {
          setErrors((e) => ({ ...e, link: l.error ?? undefined }));
          return;
        }
        setErrors((e) => ({ ...e, link: undefined }));
        if (l.link === stored.current.link) return;
        await setProfileExtras({ link: l.link });
        stored.current.link = l.link;
      }
      showSaved();
    } catch (e) {
      reportCaught(`profile/save-${field}`, e);
      if (!mounted.current) tellProfileChangeLost();
      setErrors((er) => ({ ...er, [field]: "Couldn't save this. Please try again." }));
    }
  }, []);

  const schedule = (field: Field): void => {
    const t = timers.current.get(field);
    if (t) clearTimeout(t);
    timers.current.set(
      field,
      setTimeout(() => {
        timers.current.delete(field);
        void save(field);
      }, AUTOSAVE_DELAY_MS),
    );
  };

  const flush = useCallback(
    (field?: Field): void => {
      const keys = field ? [field] : ([...timers.current.keys()] as Field[]);
      for (const k of keys) {
        const t = timers.current.get(k);
        if (!t) continue;
        clearTimeout(t);
        timers.current.delete(k);
        void save(k);
      }
    },
    [save],
  );

  // Review fix: leaving starts the save BEFORE the back animation, so the Profile (which reads
  // its header when it comes back on screen) already finds the new name, bio and link.
  const navigation = useNavigation();
  useEffect(() => navigation.addListener('beforeRemove', () => flush()), [navigation, flush]);

  // Leaving the page, or the app going to the background, saves what is waiting.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [flush]);

  const onPhoto = async (how: 'camera' | 'gallery' | 'remove'): Promise<void> => {
    setPhotoMenu(false);
    if (photoBusy) return;
    setPhotoBusy(true);
    // R-878 G5 (rel-r878-c2): "No camera" says choose from the gallery, so its button opens the gallery.
    let thenGallery = false;
    try {
      // Let the menu slide away before the camera or gallery opens.
      await new Promise((r) => setTimeout(r, 260));
      if (how === 'remove') {
        await removeProfilePhoto();
        setPhoto(null);
      } else {
        const uri = how === 'camera' ? await takeProfilePhoto() : await pickProfilePhoto();
        if (uri) setPhoto(uri);
        else return;
      }
      tellFeed('photo');
      showSaved();
    } catch (e) {
      if (e instanceof Error && e.message === 'camera-denied') {
        void tell('Camera not allowed', "Allow the camera for MettleUp in your phone's settings, or choose a photo instead.");
      } else if (cameraMissingFor(how, e)) {
        // R-878: a phone fact, not an app failure. Only a camera pick can be "no camera" (G5 code review A).
        console.log('[ForgeInfo] profile photo: no camera on this phone', e);
        // Nothing is saving while the sheet is up (rel-r878-c2 showed "Saving the photo…" behind it).
        setPhotoBusy(false);
        thenGallery = await askConfirm({ title: 'No camera', body: CAMERA_MISSING_TEXT, confirmLabel: 'Choose from gallery', cancelLabel: 'Close' });
      } else if (how === 'gallery') {
        reportCaught('profile/photo-gallery', e);
        void tell("Couldn't change the photo", GALLERY_FAILED_TEXT);
      } else {
        reportCaught('profile/photo', e);
        void tell("Couldn't change the photo", 'Please try again.');
      }
    } finally {
      setPhotoBusy(false);
    }
    if (thenGallery) void onPhoto('gallery');
  };

  const error = (f: Field) =>
    errors[f] ? (
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.criticalText, marginTop: space.xs }}>
        {errors[f]}
      </Text>
    ) : null;

  return (
    <Screen title="Your profile" onBack={() => goBack(router, '/profile')}>
      {loaded ? (
        <View style={{ gap: space.xl }}>
          <View style={{ alignItems: 'center', gap: space.sm }}>
            <Avatar uri={photo} name={name} size={104} />
            <Pressable
              onPress={() => setPhotoMenu(true)}
              accessibilityRole="button"
              accessibilityLabel={photo ? 'Change your photo' : 'Add a photo'}
              style={({ pressed }) => ({ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.md, opacity: pressed || photoBusy ? 0.6 : 1 })}
              testID="edit-profile-set-photo-menu"
            >
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>
                {photoBusy ? 'Saving the photo…' : photo ? 'Change photo' : 'Add photo'}
              </Text>
            </Pressable>
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, minHeight: 18 }}>
              {/* R-691 G5 13f: never above a details card that could not load. */}
              {saved ? 'Saved' : detailsFailed ? '' : 'Changes save as you type.'}
            </Text>
            {feedOn ? (
              <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: bioRefused ? color.criticalText : color.inkMuted }}>
                {bioRefused ? FEED_WORDS.settings.lineRefused : FEED_WORDS.settings.profileLine}
              </Text>
            ) : null}
          </View>

          <Card style={{ gap: space.lg }}>
            <View>
              <Text style={labelStyle()}>Name</Text>
              <TextInput
                value={name}
                onChangeText={(t) => {
                  setName(t);
                  schedule('name');
                }}
                onBlur={() => flush('name')}
                maxLength={NAME_MAX + 10}
                autoCapitalize="words"
                autoComplete="name"
                textContentType="name"
                accessibilityLabel="Name"
                style={inputStyle()}
                placeholderTextColor={color.inkFaint}
              />
              {error('name')}
            </View>

            <View>
              <Text style={labelStyle()}>Bio</Text>
              <TextInput
                value={bio}
                onChangeText={(t) => {
                  setBio(t.slice(0, BIO_MAX));
                  schedule('bio');
                }}
                onBlur={() => flush('bio')}
                multiline
                maxLength={BIO_MAX}
                placeholder="A line about you"
                placeholderTextColor={color.inkFaint}
                accessibilityLabel={`Bio, up to ${BIO_MAX} characters`}
                style={[inputStyle(), { minHeight: 88, textAlignVertical: 'top' }]}
              />
              <Text style={{ fontFamily: type.mono, fontSize: type.size.caption, color: color.inkMuted, marginTop: space.xs, textAlign: 'right' }}>
                {`${bio.length} / ${BIO_MAX}`}
              </Text>
              {error('bio')}
            </View>

            <View>
              <Text style={labelStyle()}>Link</Text>
              <TextInput
                value={link}
                onChangeText={(t) => {
                  setLink(t);
                  schedule('link');
                }}
                onBlur={() => flush('link')}
                maxLength={LINK_MAX}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                placeholder="instagram.com/yourname"
                placeholderTextColor={color.inkFaint}
                accessibilityLabel="Link"
                style={inputStyle()}
              />
              {error('link')}
            </View>
          </Card>

          {/* Release A, A9: the rest of you (what "Your details" in Settings held), on this one page. */}
          <ProfileCard showHint={false} onLoadFailedChange={setDetailsFailed} onSaved={() => void useDashboard.getState().refresh().catch((e: unknown) => console.warn('[profile] refresh after a save failed', e))} />
        </View>
      ) : (
        // R-691 S6: the spinner and the message sit about a fifth down the page, in the same place, so
        // nothing jumps between them. R-634 review: while the page (re)loads, a spinner, never an empty page.
        <View style={{ paddingTop: Math.round(height * 0.2) }}>
          {failed && failedTaps >= 1 ? (
            // R-691 G5 8, 9, 11: the second failure looks different (its own title), its advice matches the
            // Try again under it, and "Tell us" opens the feedback sheet right here.
            <View style={{ alignItems: 'center', gap: space.md, paddingHorizontal: space.lg }}>
              <Icon name="person" size={40} color={color.inkMuted} />
              <Text
                accessibilityRole="header"
                style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink, textAlign: 'center' }}
              >
                {"Your profile still isn't loading"}
              </Text>
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, textAlign: 'center' }}>
                Wait a minute, then tap Try again. If it keeps failing, tap Tell us.
              </Text>
              <View style={{ alignSelf: 'stretch', gap: space.sm }}>
                <GhostButton label="Try again" accessibilityLabel="Try loading your profile again" onPress={tryAgain} />
                <GhostButton label="Tell us" accessibilityLabel="Tell us your profile isn't loading" onPress={() => useFeedbackButton.getState().open(feedbackScreenName('/edit-profile'))} />
              </View>
            </View>
          ) : failed ? (
            <>
              <View style={{ alignItems: 'center' }}>
                <Icon name="person" size={40} color={color.inkMuted} />
              </View>
              <LoadError compact what="your profile" onRetry={tryAgain} />
            </>
          ) : (
            <ActivityIndicator color={color.accent} accessibilityLabel="Loading your profile" style={{ minHeight: 48 }} />
          )}
        </View>
      )}

      <TrackerSheet visible={photoMenu} title="Profile photo" onClose={() => setPhotoMenu(false)}>
        <View style={{ gap: 2 }}>
          <SheetRow label="Take a photo" leading={<Glyph name="image" size={20} color={color.accent} />} onPress={() => void onPhoto('camera')} />
          <SheetRow label="Choose from gallery" leading={<Glyph name="image" size={20} color={color.accent} />} onPress={() => void onPhoto('gallery')} />
          {photo ? (
            <SheetRow label="Remove photo" danger leading={<Glyph name="trash" size={20} color={color.criticalText} />} onPress={() => void onPhoto('remove')} />
          ) : null}
        </View>
      </TrackerSheet>
      <BubbleRoom />
    </Screen>
  );
}
