/**
 * F153 Gym feed: the first page (state `off`). The button first, one line of what the member gives, and all the rest in a
 * row that opens (owner, 28 Dec 2026: "the actionable buttons in focus and rest information tucked in"). The gym's logo and
 * name stand in the Gym tab's own header above it.
 */
import { useState } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { tap } from '@/lib/haptics';
import { isLightLook } from '@/theme/brandTokens';
import { color, radius, space, type } from '@/theme/tokens';
import { Glyph } from '@/tracker/components/TrackerGlyph';

import { FeedFace } from './FeedFace';
import { FeedPost, type FeedAround } from './FeedPost';
import type { FeedPost as Post } from './feedTypes';
import { alsoSee, FEED_WORDS, firstPageCount, theySee } from './feedWords';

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
  onTerms: () => void;
}

export function FeedFirstPage({ gym, count, preview, around, photo, busy, failed, onYes, onTerms }: FeedFirstPageProps) {
  const [photoOn, setPhotoOn] = useState(true);
  const [open, setOpen] = useState(false);
  const w = FEED_WORDS.first;
  const me = around.me;
  const withPhoto = photo != null && photoOn;
  const face = withPhoto ? photo : null;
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
        <InlineError message={failed ? w.failed : null} />
        <PrimaryButton label={w.yes} loading={busy} onPress={() => onYes(withPhoto)} testID="feed-first-yes" />
        <Text style={{ ...small, textAlign: 'center' }}>{alsoSee(withPhoto)}</Text>
      </View>

      <View style={{ borderTopWidth: 1, borderTopColor: color.border }}>
        <Pressable
          onPress={() => {
            tap();
            setOpen(!open);
          }}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={w.details}
          style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.md }}
          testID="feed-first-details"
        >
          <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{w.details}</Text>
          <Glyph name={open ? 'chevron-up' : 'chevron-down'} size={18} color={color.inkMuted} />
        </Pressable>
        {open ? (
          <View style={{ gap: space.lg, paddingTop: space.sm }}>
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
                  value={photoOn}
                  accessibilityLabel={w.showPhoto}
                  onValueChange={(v) => {
                    tap();
                    setPhotoOn(v);
                  }}
                  trackColor={isLightLook() ? { false: '#C4C7CE', true: color.accent } : { false: color.inkDisabled, true: color.accentDeep }}
                  thumbColor={isLightLook() ? '#FAFAFA' : photoOn ? color.accentBright : color.inkSecondary}
                  testID="feed-first-photo"
                />
              </View>
            ) : null}
            {[theySee(withPhoto), w.neverSee].map((t) => {
              // The words before the colon are the label of the line.
              const at = t.indexOf(':') + 1;
              return (
                <Text key={t.slice(0, at)} style={small}>
                  <Text style={{ fontFamily: type.bodySemi, color: color.ink }}>{t.slice(0, at)}</Text>
                  {t.slice(at)}
                </Text>
              );
            })}
            <Text style={small}>{w.team}</Text>
            <Text style={small}>{w.deal}</Text>
            <Text style={small}>{w.wrongName}</Text>
            <Pressable onPress={onTerms} accessibilityRole="link" style={{ alignSelf: 'flex-start', minHeight: 48, minWidth: 48, justifyContent: 'center' }} testID="feed-first-terms">
              <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{w.terms}</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    </View>
  );
}
