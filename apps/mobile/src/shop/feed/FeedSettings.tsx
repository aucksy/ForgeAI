/** F153 Gym feed: the rows of "Gym feed settings", and the switch with its rows in "What my gym can see". Data as props. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { SettingRow, ToggleRow } from '@/components/settings/SettingRow';
import { ConfirmSheet, GlassCard, Icon } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { color } from '@/theme/tokens';

import type { FeedView } from './FeedPart';
import type { FeedMe } from './feedTypes';
import { closedWords, FEED_WORDS, sharesCaption } from './feedWords';
import { OffWaiting, ShareTerms } from './ShareSwitchCard';

const arrow = () => <Icon name="chevron-right" size={16} color={color.inkMuted} />;

/** The question before the sharing stops, the same wherever the switch stands. */
export function StopSharing({ visible, ranking, onStop, onClose }: { visible: boolean; /** The gym has the ranking in its pack. */ ranking: boolean; onStop: () => void; onClose: () => void }) {
  return (
    <ConfirmSheet
      visible={visible}
      title={FEED_WORDS.off.title}
      body={ranking ? FEED_WORDS.off.body : FEED_WORDS.off.bodyNoRanking}
      confirmLabel={FEED_WORDS.off.yes}
      cancelLabel={FEED_WORDS.off.no}
      destructive
      onConfirm={() => {
        onClose();
        onStop();
      }}
      onCancel={onClose}
    />
  );
}

export interface FeedSettingsProps {
  me: Pick<FeedMe, 'photoV' | 'likesPush'>;
  ranking?: boolean;
  onOff: () => void;
  /** false = the server said no: the switch stands as before, and the card says so. */
  onPhoto: (show: boolean) => void | Promise<boolean>;
  onLikes: (tell: boolean) => void | Promise<boolean>;
  onBlocked: () => void;
  onWrite: () => void;
}

export function FeedSettings({ me, ranking = true, onOff, onPhoto, onLikes, onBlocked, onWrite }: FeedSettingsProps) {
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const w = FEED_WORDS.settings;
  const send = async (end: void | Promise<boolean>): Promise<void> => {
    setFailed(false);
    if ((await end) === false) setFailed(true);
  };
  return (
    <View testID="feed-settings" collapsable={false}>
      <GlassCard style={{ backgroundColor: color.surface }}>
        <ToggleRow title={FEED_WORDS.share.title} caption={sharesCaption(me.photoV != null)} value onChange={(v) => setAsking(!v)} />
        <ToggleRow title={w.showPhoto} value={me.photoV != null} onChange={(v) => void send(onPhoto(v))} divider />
        <ToggleRow title={w.likes} value={me.likesPush} onChange={(v) => void send(onLikes(v))} divider />
        <InlineError message={failed ? w.failed : null} />
        <Pressable onPress={onBlocked} accessibilityRole="button" accessibilityLabel={w.blocked} style={{ minHeight: 48 }} testID="feed-settings-blocked">
          <SettingRow title={w.blocked} right={arrow()} divider />
        </Pressable>
        <Pressable onPress={onWrite} accessibilityRole="button" accessibilityLabel={FEED_WORDS.menu.write} style={{ minHeight: 48 }} testID="feed-settings-write">
          <SettingRow title={FEED_WORDS.menu.write} right={arrow()} divider />
        </Pressable>
      </GlassCard>
      <StopSharing visible={asking} ranking={ranking} onStop={onOff} onClose={() => setAsking(false)} />
    </View>
  );
}

/**
 * The feed has a switch or a closed page to show here; else the page has no row of it. Under 18: no row at all. `on`: the member
 * shares. Then the switch is there also while the posts cannot show (no internet for days): the sharing can always stop (R-1302). PURE.
 */
export function hasShareRows(view: FeedView | null, on = false): view is FeedView {
  if (view == null) return false;
  if (view.kind === 'closed') return view.state !== 'minor' && closedWords(view.state, view.wasOn) != null;
  return view.kind === 'on' || view.kind === 'off' || on;
}

export interface ShareRowsProps {
  view: FeedView | null;
  /** The member shares, as this phone knows it. */
  on?: boolean;
  ranking?: boolean;
  onYes: (withPhoto: boolean) => void;
  onOff: () => void;
  /** "Got it" under the words of a switch-off without internet. */
  onOffRead?: () => void;
  /** Feed is closed for this member: its page says why. */
  onFeed: () => void;
  onSettings: () => void;
}

/** The first rows of the card in "What my gym can see": the one switch, and "Gym feed settings" while it is on. */
export function ShareRows({ view, on = false, ranking = true, onYes, onOff, onOffRead = () => undefined, onFeed, onSettings }: ShareRowsProps) {
  const [asking, setAsking] = useState(false);
  if (!hasShareRows(view, on)) return null;
  const w = FEED_WORDS.share;
  if (view.kind === 'closed')
    return (
      <Pressable onPress={onFeed} accessibilityRole="button" accessibilityLabel={w.title} style={{ minHeight: 48 }} testID="share-closed">
        <SettingRow icon="person" title={w.title} caption={closedWords(view.state, view.wasOn)?.title} right={arrow()} />
      </Pressable>
    );
  if (view.kind === 'off' && view.waiting) return <OffWaiting bare onGotIt={onOffRead} />;
  if (view.kind === 'off')
    return (
      <View testID="share-switch" collapsable={false}>
        <ToggleRow icon="person" title={w.title} caption={sharesCaption(view.photo != null && view.show !== false)} value={view.busy} locked={view.busy} onChange={(v) => v && onYes(view.show !== false)} />
        <InlineError message={view.failed ? w.failed : null} />
        <ShareTerms />
      </View>
    );
  const s = FEED_WORDS.settings;
  return (
    <View testID="share-switch" collapsable={false}>
      {/* The posts cannot show now: it is not known here if the photo shows, so the line names it. Their settings need the feed. */}
      <ToggleRow icon="person" title={w.title} caption={sharesCaption(view.kind !== 'on' || view.list.me.photoV != null)} value onChange={(v) => setAsking(!v)} />
      {view.kind === 'on' ? (
        <Pressable onPress={onSettings} accessibilityRole="button" accessibilityLabel={s.row} style={{ minHeight: 48 }} testID="feed-settings-open">
          <SettingRow icon="settings" title={s.row} caption={s.rowCaption} right={arrow()} divider />
        </Pressable>
      ) : null}
      <StopSharing visible={asking} ranking={ranking} onStop={onOff} onClose={() => setAsking(false)} />
    </View>
  );
}
