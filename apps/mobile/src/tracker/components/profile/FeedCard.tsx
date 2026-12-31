/**
 * Redesign R2 — one card of the Profile's Workouts feed, laid out like Hevy's (PLAN §3 item 6):
 * the member's photo or letter, name and full date, ⋯; the workout's name; Time · Kg lifted ·
 * Records; the first 3 exercises with their pictures in circles ("3 sets Chin Up"), then
 * "See 2 more exercises". Share and ⋯ sit together at the top right, beside the name (12 Oct
 * 2026: share had a row of its own at the bottom, alone in empty space). No likes, no comments.
 * The words are `feedCardFacts` (PURE, tested). Tap the card → the workout.
 *
 * 15 Oct 2026: a workout's photos (up to 4, `workoutPhotos.ts`) show as a small strip of squares
 * under its numbers, as Hevy shows a workout's pictures on its feed card. Private: shown from the
 * app's own folder with `cachePolicy="memory"`, never written to the image disk cache.
 */
import { Image } from 'expo-image';
import { memo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { color, space, type } from '@/theme/tokens';
import type { UnitSystem } from '@/lib/units';

import type { FeedThumb, FeedItem } from '../../services/profileService';
import { feedCardFacts, type FeedCardFacts } from '../../services/feedCard';
import { ExerciseThumb } from '../ExerciseThumb';
import { StatsRow } from '../StatsRow';
import { Glyph } from '../TrackerGlyph';
import { Avatar } from './Avatar';

const THUMB = 40;
/** A workout photo's square on the card. */
const PHOTO = 56;
const TOP_BUTTON = 48;

/** One of the two round buttons at the card's top right (share, ⋯): a 48 dp target. */
export function TopButton({ glyph, label, onPress, testID }: { glyph: 'share' | 'more'; label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ width: TOP_BUTTON, height: TOP_BUTTON, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
      testID={testID}
    >
      <Glyph name={glyph} size={22} color={color.inkSecondary} />
    </Pressable>
  );
}

function Round({ thumb, name }: { thumb: FeedThumb | undefined; name: string }) {
  return (
    <View style={{ width: THUMB, height: THUMB, borderRadius: THUMB / 2, overflow: 'hidden', backgroundColor: color.surfaceRaised }}>
      <ExerciseThumb
        catalogKey={thumb?.catalogKey ?? null}
        name={name}
        size={THUMB}
        media={thumb ? { uri: thumb.mediaUri, type: thumb.mediaType } : null}
      />
    </View>
  );
}

/** What the drawing needs; the facts are `feedCardFacts` of an own workout, or of a gym mate's (F153, shop/feed/feedLook.ts). */
export interface FeedCardViewProps {
  facts: FeedCardFacts;
  thumbs: ReadonlyMap<string, FeedThumb>;
  photos?: readonly string[];
  name: string;
  photoUri: string | null;
  /** Another round picture than the own one (a gym mate's page). */
  face?: ReactNode;
  onOpen: () => void;
  /** At the top right (`TopButton`), and how many. */
  buttons: ReactNode;
  buttonCount: number;
  /** Under the exercises. */
  foot?: ReactNode;
}

/** The drawing of a card, also of a gym mate's workout on their page (F153). */
export function FeedCardView({ facts: f, thumbs, photos = [], name, photoUri, face, onOpen, buttons, buttonCount, foot }: FeedCardViewProps) {
  return (
    <View style={{ paddingVertical: space.lg, gap: space.md, borderBottomWidth: 1, borderBottomColor: color.border }}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={`${f.label}. Open`}
        style={({ pressed }) => ({ gap: space.md, opacity: pressed ? 0.85 : 1 })}
        testID="feed-card-open"
      >
        {/* Who and when. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingRight: buttonCount * TOP_BUTTON - 8 }}>
          {face ?? <Avatar uri={photoUri} name={name} size={40} />}
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
              {name}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>
              {f.date}
            </Text>
          </View>
        </View>

        <Text style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>{f.title}</Text>

        {/* R-141: the shared stats row (the exercise History cards use the same one). */}
        <StatsRow stats={f.stats} />

        {photos.length > 0 ? (
          <View
            accessible
            accessibilityLabel={photos.length === 1 ? '1 photo' : `${photos.length} photos`}
            style={{ flexDirection: 'row', gap: space.sm }}
          >
            {photos.slice(0, 4).map((uri) => (
              <View key={uri} style={{ width: PHOTO, height: PHOTO, borderRadius: 10, overflow: 'hidden', backgroundColor: color.surfaceRaised, borderWidth: 1, borderColor: color.border }}>
                <Image source={{ uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory" />
              </View>
            ))}
          </View>
        ) : null}

        {f.rows.length > 0 ? (
          <View style={{ gap: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: color.border }}>
            {f.rows.map((r) => (
              <View key={r.exerciseId} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                <Round thumb={thumbs.get(r.exerciseId)} name={r.name} />
                <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.ink }}>{r.text}</Text>
              </View>
            ))}
            {f.more ? (
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkSecondary, textAlign: 'center', paddingTop: space.xs }}>
                {f.more}
              </Text>
            ) : null}
          </View>
        ) : null}
      </Pressable>

      {/* The buttons, top right, centred on the name row (which is at least 48 dp tall). */}
      <View style={{ position: 'absolute', top: space.lg, right: -8, height: TOP_BUTTON, flexDirection: 'row', alignItems: 'center' }}>
        {buttons}
      </View>
      {foot}
    </View>
  );
}

export const FeedCard = memo(function FeedCard({
  feed,
  thumbs,
  photos = [],
  name,
  photoUri,
  units,
  onOpen,
  onMore,
  onShare,
}: {
  feed: FeedItem;
  thumbs: ReadonlyMap<string, FeedThumb>;
  /** This workout's photo paths, in order (15 Oct 2026). */
  photos?: readonly string[];
  name: string;
  photoUri: string | null;
  units: UnitSystem;
  onOpen: (id: string) => void;
  onMore: (id: string) => void;
  onShare: (id: string) => void;
}) {
  const f = feedCardFacts(feed.item, feed.records, units);
  const id = feed.item.id;
  return (
    <FeedCardView
      facts={f}
      thumbs={thumbs}
      photos={photos}
      name={name}
      photoUri={photoUri}
      onOpen={() => onOpen(id)}
      buttonCount={2}
      buttons={
        <>
          <TopButton glyph="share" label={`Share ${f.title}`} onPress={() => onShare(id)} testID="feed-card-press" />
          <TopButton glyph="more" label={`More for ${f.title}`} onPress={() => onMore(id)} testID="feed-card-press" />
        </>
      }
    />
  );
});
