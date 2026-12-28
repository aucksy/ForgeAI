/**
 * F153 Gym feed: the feed is not open for this member, or it could not be read (design D2.5). One heading, one line, the
 * way on. The body of the posts stands over it with no muscle
 * lit, small enough that the buttons are in view on a phone of 800 dp.
 */
import { Text, View } from 'react-native';

import { GhostButton, PrimaryButton } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';
import type { BodyFigure } from '@/tracker/catalog/bodyMapPaths';
import { BodyMap } from '@/tracker/components/BodyMap';

import type { FeedClosedState } from './feedTypes';
import { closedWords, type FeedClosedAction } from './feedWords';

const UNLIT = new Map<never, never>();

export function FeedClosed({ state, wasOn, figure, onAction }: { state: FeedClosedState; wasOn: boolean; figure: BodyFigure; onAction: (a: FeedClosedAction) => void }) {
  const w = closedWords(state, wasOn);
  if (!w) return null;
  return <FeedNote figure={figure} title={w.title} body={w.body} buttons={w.buttons.map((b) => ({ label: b.label, onPress: () => onAction(b.action), quiet: b.action === 'off' }))} />;
}

export interface FeedNoteProps {
  title: string;
  body?: string | null;
  figure?: BodyFigure;
  buttons?: readonly { label: string; onPress: () => void; quiet?: boolean }[];
}

/** One calm message in place of the feed; the first button is the main one. */
export function FeedNote({ title, body, figure, buttons = [] }: FeedNoteProps) {
  return (
    <View style={{ alignItems: 'center', paddingTop: space.lg, paddingHorizontal: space.sm }}>
      {figure ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ marginBottom: space.lg }}>
          <BodyMap levels={UNLIT} figure={figure} height={104} labels={false} />
        </View>
      ) : null}
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, lineHeight: 30, color: color.ink, textAlign: 'center' }}>
        {title}
      </Text>
      {body ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary, textAlign: 'center', marginTop: space.md }}>{body}</Text> : null}
      {buttons.length > 0 ? (
        <View style={{ alignSelf: 'stretch', gap: space.md, marginTop: space.xxl }}>
          {buttons.map((b, i) =>
            i === 0 && !b.quiet ? <PrimaryButton key={b.label} label={b.label} onPress={b.onPress} testID={`feed-note-${i}`} /> : <GhostButton key={b.label} label={b.label} onPress={b.onPress} testID={`feed-note-${i}`} />,
          )}
        </View>
      ) : null}
    </View>
  );
}
