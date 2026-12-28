/** F153 Gym feed: the rows of "Gym feed settings", and the row that opens them from "What my gym can see". Data as props. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { SettingRow, ToggleRow } from '@/components/settings/SettingRow';
import { ConfirmSheet, GlassCard, Icon } from '@/components/ui';
import { color } from '@/theme/tokens';

import type { FeedMe } from './feedTypes';
import { FEED_WORDS } from './feedWords';

const arrow = () => <Icon name="chevron-right" size={16} color={color.inkMuted} />;

export interface FeedSettingsProps {
  me: Pick<FeedMe, 'photoV' | 'likesPush'>;
  onOff: () => void;
  onPhoto: (show: boolean) => void;
  onLikes: (tell: boolean) => void;
  onBlocked: () => void;
}

export function FeedSettings({ me, onOff, onPhoto, onLikes, onBlocked }: FeedSettingsProps) {
  const [asking, setAsking] = useState(false);
  const w = FEED_WORDS.settings;
  return (
    <View testID="feed-settings" collapsable={false}>
      <GlassCard style={{ backgroundColor: color.surface }}>
        <ToggleRow title={w.feed} value onChange={(v) => setAsking(!v)} />
        <ToggleRow title={w.showPhoto} value={me.photoV != null} onChange={onPhoto} divider />
        <ToggleRow title={w.likes} value={me.likesPush} onChange={onLikes} divider />
        <Pressable onPress={onBlocked} accessibilityRole="button" accessibilityLabel={w.blocked} style={{ minHeight: 48 }} testID="feed-settings-blocked">
          <SettingRow title={w.blocked} right={arrow()} divider />
        </Pressable>
      </GlassCard>
      <ConfirmSheet
        visible={asking}
        title={FEED_WORDS.off.title}
        body={FEED_WORDS.off.body}
        confirmLabel={FEED_WORDS.off.yes}
        cancelLabel={FEED_WORDS.off.no}
        destructive
        onConfirm={() => {
          setAsking(false);
          onOff();
        }}
        onCancel={() => setAsking(false)}
      />
    </View>
  );
}

export function FeedSettingsRow({ onPress, testID }: { onPress: () => void; testID: string }) {
  const w = FEED_WORDS.settings;
  return (
    <GlassCard style={{ backgroundColor: color.surface }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={w.row} style={{ minHeight: 48 }} testID={testID}>
        <SettingRow icon="person" title={w.row} caption={w.rowCaption} right={arrow()} />
      </Pressable>
    </GlassCard>
  );
}
