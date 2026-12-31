/**
 * F153: the one switch for Feed and the ranking (owner, 31 Dec 2026: "a simple toggle and a concise plain English summary of
 * what it is"). The switch first, how many share, and all the rest in a row that opens. Data as props.
 */
import { useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';

import { ToggleRow } from '@/components/settings/SettingRow';
import { Card } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { tap } from '@/lib/haptics';
import { color, radius, space, type } from '@/theme/tokens';
import { Glyph } from '@/tracker/components/TrackerGlyph';

import { PRIVACY_URL, TERMS_URL } from '../joinTerms';
import { FeedFace } from './FeedFace';
import { FeedPost, type FeedAround } from './FeedPost';
import type { FeedPost as Post } from './feedTypes';
import { FEED_WORDS, sharesCaption, sharingCount, theySee } from './feedWords';

/** Switched off without internet: these words stand in place of the switch until "Got it" or until the server heard it. */
export function OffWaiting({ onGotIt, bare }: { onGotIt: () => void; /** Inside a card already. */ bare?: boolean }) {
  const inside = (
    <View testID="share-off-waiting" collapsable={false}>
      <Text accessibilityLiveRegion="polite" style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.ink, paddingTop: space.md }}>
        {FEED_WORDS.off.waiting}
      </Text>
      <Pressable
        onPress={() => {
          tap();
          onGotIt();
        }}
        accessibilityRole="button"
        style={{ alignSelf: 'flex-end', minHeight: 48, minWidth: 48, justifyContent: 'center' }}
        testID="share-off-got-it"
      >
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>{FEED_WORDS.state.gotIt}</Text>
      </Pressable>
    </View>
  );
  return bare ? inside : <Card style={{ paddingVertical: space.sm }}>{inside}</Card>;
}

/** The line at the switch while it is off, in each of its places: the tap on the switch is the yes to these two papers. */
export function ShareTerms() {
  const w = FEED_WORDS.share;
  const link = { fontFamily: type.bodySemi, color: color.accent, textDecorationLine: 'underline' } as const;
  const open = (url: string) => void Linking.openURL(url).catch((e: unknown) => console.warn('[feed] the paper did not open', url, e));
  return (
    <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary, paddingBottom: space.md }} testID="share-agree">
      {`${w.agree} `}
      <Text style={link} accessibilityRole="link" onPress={() => open(TERMS_URL)} testID="share-terms">
        {w.terms}
      </Text>
      {` ${w.and} `}
      <Text style={link} accessibilityRole="link" onPress={() => open(PRIVACY_URL)} testID="share-privacy">
        {w.privacy}
      </Text>
      .
    </Text>
  );
}

export interface ShareSwitchCardProps {
  gym: string;
  count: number;
  /** The member's newest workout as a post; null = none in the past 7 days. */
  preview: Post | null;
  around: FeedAround;
  /** The member's profile photo; null = none, and no switch for it. */
  photo: string | null;
  /** "Show my photo" as the member left it before; it starts on. */
  show?: boolean;
  /** The gym has a ranking: the details say so. */
  ranking: boolean;
  busy: boolean;
  failed: boolean;
  /** "Show my photo"; also true without a photo: one that is added later may show. */
  onYes: (withPhoto: boolean) => void;
}

export function ShareSwitchCard({ gym, count, preview, around, photo, show = true, ranking, busy, failed, onYes }: ShareSwitchCardProps) {
  const [photoOn, setPhotoOn] = useState(show);
  const [open, setOpen] = useState(false);
  const w = FEED_WORDS.share;
  const me = around.me;
  const withPhoto = photo != null && photoOn;
  const face = withPhoto ? photo : null;
  const mine: FeedAround = { ...around, faceOf: () => face };
  const small = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  return (
    <Card style={{ paddingVertical: space.sm }}>
      <View testID="share-switch" collapsable={false}>
        {/* While the server works the switch stands at its new place and cannot be tapped. */}
        <ToggleRow title={w.title} caption={sharesCaption(withPhoto)} value={busy} locked={busy} onChange={(v) => v && onYes(photoOn)} />
      </View>
      <InlineError message={failed ? w.failed : null} />
      <Text style={{ ...small, paddingBottom: space.sm }}>{sharingCount(count, gym)}</Text>
      <ShareTerms />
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
          testID="share-details"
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
              <View testID="share-photo" collapsable={false}>
                <ToggleRow title={w.showPhoto} value={photoOn} onChange={setPhotoOn} />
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
            {ranking ? <Text style={small}>{w.ranking}</Text> : null}
            <Text style={small}>{w.team}</Text>
            <Text style={small}>{w.off}</Text>
            <Text style={small}>{w.wrongName}</Text>
          </View>
        ) : null}
      </View>
    </Card>
  );
}
