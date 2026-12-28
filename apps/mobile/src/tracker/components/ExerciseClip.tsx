/**
 * R-170, R-1295: the looping demo clip at the top of an exercise's page and in its "how to" sheet.
 *
 * Only for exercises in the current list of clips (clips/clipList.ts); every other exercise renders nothing here and
 * looks exactly as before. The first visit downloads the still picture (about 20 KB) and then the film (about 280 KB)
 * from our own site and keeps them on the phone; later visits play the film offline. No sound and no controls (it is a
 * picture), looping. Under the phone's "Remove animations" / "Reduce motion" only the still picture shows, and the film
 * is never downloaded. No internet, or no answer within 2 seconds: the drawings (`fallback`) stand in.
 *
 * The still picture lies over the film until the film has drawn its first picture, so nothing flashes black or white.
 * A film that the phone cannot play: the still picture comes back, with no text.
 */
import { Image } from 'expo-image';
import { useIsFocused } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useReduceMotion } from '@/components/ui/useReduceMotion';
import { color, radius } from '@/theme/tokens';

import { FILM_VIEW, quietFilm } from '../clips/filmSettings';
import { clipFor, otherFilm } from '../clips/clipManifest';
import { clipCache, clipLists } from '../clips/clipFs';
import { useClipList, useFreshClipList } from '../clips/useClipList';
import { useTrackerPrefs } from '../store/trackerPrefsStore';

/** The clips are drawn on white; the frame keeps that white edge to edge. */
const CLIP_BACKGROUND = '#FFFFFF';
/** No still picture after this long (a line that does not answer): the drawings show until it is there. */
export const STILL_WAIT_MS = 2000;

type Got = { path: string | null; done: boolean };
const WAITING: Got = { path: null, done: false };

/** The still picture and the film of an exercise on the phone (downloaded the first time). */
export function useExerciseClip(catalogKey: string | null | undefined, moving: boolean) {
  useClipList();
  // The film shows the person of "Body figure", as the muscle picture does.
  const figure = useTrackerPrefs((s) => s.bodyFigure);
  const files = clipFor(catalogKey, figure);
  const [poster, setPoster] = useState<Got>(WAITING);
  const [clip, setClip] = useState<Got>(WAITING);
  const [late, setLate] = useState(false);
  const key = files?.key ?? null;
  const version = files?.version ?? 0;

  useEffect(() => {
    setPoster(WAITING);
    setClip(WAITING);
    setLate(false);
    if (!clipFor(catalogKey, figure)) return;
    let alive = true;
    const timer = setTimeout(() => {
      if (alive) setLate(true);
    }, STILL_WAIT_MS);
    // clipCache() and clipLists() never reject: a failure is logged there and answers null.
    void (async () => {
      // The kept list first: it can name a newer number than the list of the app, and then this effect runs again.
      await clipLists().kept();
      const f = clipFor(catalogKey, figure);
      if (!alive || !f || f.key !== key || f.version !== version) return;
      const cache = clipCache();
      // No internet and never loaded: the other person's film, when that one is on the phone.
      const other = otherFilm(catalogKey, figure);
      void cache.poster(f).then(async (path) => {
        const got = path ?? (other ? await cache.onPhone(other.posterName) : null);
        if (alive) setPoster({ path: got, done: true });
      });
      if (!moving) {
        setClip({ path: null, done: true });
        return;
      }
      let whole = false;
      void cache.older(f).then((path) => {
        if (alive && path && !whole) setClip({ path, done: false });
      });
      const path = (await cache.clip(f)) ?? (other ? await cache.onPhone(other.clipName) : null);
      whole = true;
      if (alive) setClip((was) => ({ path: path ?? was.path, done: true }));
    })();
    return () => {
      alive = false;
      clearTimeout(timer);
    };
    // `key` holds the exercise and the person.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, version, moving]);

  const broken = (path: string) => {
    void clipCache().broken(path);
    setClip((was) => (was.path === path ? { path: null, done: true } : was));
  };
  return { hasClip: files != null, poster, clip, late, broken };
}

/** One film. A new file gets a new part (`key`), so its own first picture and its own error count. */
function ClipFilm({ uri, playing, onDrawn, onBroken }: { uri: string; playing: boolean; onDrawn: () => void; onBroken: () => void }) {
  const player = useVideoPlayer(uri, quietFilm);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  useEffect(() => {
    const failed = (error: unknown): void => {
      console.warn('[ForgeErr] exercise clip: the phone cannot play the film (the still picture stays)', uri, error);
      onBroken();
    };
    if (player.status === 'error') {
      failed('it had failed already');
      return;
    }
    const sub = player.addListener('statusChange', ({ status, error }) => {
      if (status === 'error') failed(error?.message);
    });
    return () => sub.remove();
    // The two functions are new at each draw; the film is one for the life of this part.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, uri]);
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      {...FILM_VIEW}
      // Android: this kind of view keeps to the round corners of the frame.
      surfaceType="textureView"
      onFirstFrameRender={onDrawn}
      testID="exercise-clip-film"
    />
  );
}

export function ExerciseClip({
  catalogKey,
  name,
  height = 220,
  hidden = false,
  marginBottom = 0,
  fallback = null,
  paused = false,
}: {
  catalogKey: string | null | undefined;
  name: string;
  height?: number;
  /** The member's own photo or video wins over the library clip: nothing is shown then. */
  hidden?: boolean;
  /** Room under the frame (none when nothing is shown, so the page is as before). */
  marginBottom?: number;
  /** Shown instead when the clip cannot be had (the start and end drawings). */
  fallback?: ReactNode;
  /** The how-to sheet is open on top of the page: only the film in the sheet plays. */
  paused?: boolean;
}) {
  const reduced = useReduceMotion();
  const focused = useIsFocused();
  useFreshClipList();
  const { hasClip, poster, clip, late, broken } = useExerciseClip(hidden ? null : catalogKey, !reduced);
  const film = reduced ? null : clip.path;
  /** The film that has drawn its first picture: from then on the still picture is not needed. */
  const [drawn, setDrawn] = useState<string | null>(null);
  if (!hasClip || hidden) return null;

  const loading = !poster.path && !film && (!poster.done || !clip.done) && !late;
  // Nothing could be had (offline on the first visit, or no answer): no frame, no broken picture.
  if (!poster.path && !film && !loading) return <>{fallback}</>;

  const frame = {
    height,
    borderRadius: radius.md,
    overflow: 'hidden' as const,
    borderWidth: 1,
    borderColor: color.border,
    marginBottom,
  };
  if (loading) {
    // A calm, empty frame while the first download runs.
    return <View style={[frame, { backgroundColor: color.surfaceSunken }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
  }
  const moving = film != null && drawn === film;
  return (
    <View
      style={[frame, { backgroundColor: CLIP_BACKGROUND }]}
      accessible
      accessibilityRole="image"
      accessibilityLabel={moving ? `Moving demo of ${name}` : `Picture of ${name}`}
      testID="exercise-clip"
    >
      {film ? (
        <ClipFilm key={film} uri={film} playing={focused && !paused} onDrawn={() => setDrawn(film)} onBroken={() => broken(film)} />
      ) : null}
      {poster.path && !moving ? (
        <Image source={{ uri: poster.path }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory" recyclingKey={poster.path} />
      ) : null}
    </View>
  );
}
