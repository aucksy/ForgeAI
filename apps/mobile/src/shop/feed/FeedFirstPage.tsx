/**
 * F153 Gym feed: the first page (state `off`, design D2.4). How gym mates would see this member, what they see and never
 * see, and one button. The gym's logo and name stand in the Gym tab's own header above it.
 */
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { GhostButton, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { tap } from '@/lib/haptics';
import { isLightLook } from '@/theme/brandTokens';
import { color, radius, space, type } from '@/theme/tokens';

import { FeedFace } from './FeedFace';
import { FeedPost, type FeedAround } from './FeedPost';
import type { FeedPost as Post } from './feedTypes';
import { FEED_WORDS, firstPageCount } from './feedWords';

export interface FeedFirstPageProps {
  gym: string;
  count: number;
  /** The member's newest workout as a post; null = none in the past 7 days. */
  preview: Post | null;
  around: FeedAround;
  /** The member's profile photo; null = none, and no switch. */
  photo: string | null;
  busy: boolean;
  failed: boolean;
  onYes: (withPhoto: boolean) => void;
  onNotNow: () => void;
  onTerms: () => void;
}

export function FeedFirstPage({ gym, count, preview, around, photo, busy, failed, onYes, onNotNow, onTerms }: FeedFirstPageProps) {
  const [withPhoto, setWithPhoto] = useState(true);
  const w = FEED_WORDS.first;
  const me = around.me;
  const face = photo && withPhoto ? photo : null;
  const mine: FeedAround = { ...around, faceOf: () => face };
  const small = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  return (
    <View style={{ gap: space.lg }}>
      <View style={{ gap: space.sm }}>
        <Text accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, lineHeight: 36, color: color.ink }}>
          {w.title}
        </Text>
        <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary }}>{firstPageCount(count, gym)}</Text>
      </View>

      <View style={{ gap: space.md }}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted }}>{w.preview}</Text>
        {preview ? (
          <FeedPost post={preview} around={mine} />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, padding: space.lg, borderRadius: radius.lg, borderWidth: 1, borderColor: color.border, backgroundColor: color.surface }}>
            <FeedFace name={me.name} uri={face} size={56} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{me.name}</Text>
              <Text style={small}>{w.noWorkout}</Text>
            </View>
          </View>
        )}
        {photo ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
            <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{w.showPhoto}</Text>
            <Switch
              value={withPhoto}
              accessibilityLabel={w.showPhoto}
              onValueChange={(v) => {
                tap();
                setWithPhoto(v);
              }}
              trackColor={isLightLook() ? { false: '#C4C7CE', true: color.accent } : { false: color.inkDisabled, true: color.accentDeep }}
              thumbColor={isLightLook() ? '#FAFAFA' : withPhoto ? color.accentBright : color.inkSecondary}
              testID="feed-first-photo"
            />
          </View>
        ) : null}
      </View>

      <View style={{ gap: space.lg }}>
        {[w.see, w.neverSee].map((t) => {
          // The words before the colon are the label of the line.
          const at = t.indexOf(':') + 1;
          return (
            <Text key={t} style={small}>
              <Text style={{ fontFamily: type.bodySemi, color: color.ink }}>{t.slice(0, at)}</Text>
              {t.slice(at)}
            </Text>
          );
        })}
        <Text style={small}>{w.team}</Text>
      </View>

      <View style={{ gap: space.md, marginTop: space.md }}>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, lineHeight: 22, color: color.ink, marginBottom: space.xs }}>{w.deal}</Text>
        <InlineError message={failed ? w.failed : null} />
        <PrimaryButton label={w.yes} loading={busy} onPress={() => onYes(photo != null && withPhoto)} testID="feed-first-yes" />
        <GhostButton label={w.notNow} onPress={onNotNow} testID="feed-first-not-now" />
        <Text style={{ ...small, color: color.inkMuted, textAlign: 'center', marginTop: space.sm }}>{w.wrongName}</Text>
        <Pressable onPress={onTerms} accessibilityRole="link" style={{ alignSelf: 'center', minHeight: 48, minWidth: 96, alignItems: 'center', justifyContent: 'center' }} testID="feed-first-terms">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{w.terms}</Text>
        </Pressable>
      </View>
    </View>
  );
}
