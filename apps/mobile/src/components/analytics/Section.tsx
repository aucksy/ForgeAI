import type { ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Card, Skeleton } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

export interface SectionProps {
  /** Omit inside a fold, whose heading already names it (the header row then shows only `right`). */
  title?: string;
  /** Right slot of the header row (inspect readout / mini stat). */
  right?: ReactNode;
  /** Stagger position for the entrance animation. */
  index: number;
  /** Muted caption rendered under the card. */
  caption?: string;
  children?: ReactNode;
}

/**
 * Analytics section shell: header row (title + right slot) above a Card,
 * with no entrance of its own (R-1287: `index` no longer delays anything). The right slot doubles as the crosshair
 * inspect readout for chart sections.
 */
export function Section({ title, right, caption, children }: SectionProps) {
  return (
    <View style={{ marginBottom: space.xxl }}>
      {title || right ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: title ? 'space-between' : 'flex-end',
            marginBottom: space.md,
            minHeight: 30,
          }}
        >
          {title ? (
            <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
              {title}
            </Text>
          ) : null}
          {right}
        </View>
      ) : null}
      <Card>{children}</Card>
      {caption ? (
        <Text
          style={{
            fontFamily: type.body,
            fontSize: type.size.caption,
            color: color.inkMuted,
            marginTop: space.sm,
            marginLeft: space.xs,
          }}
        >
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** Crosshair readout for the section-header right slot: value over date. */
export function InspectReadout({ value, sub }: { value: string; sub: string }) {
  return (
    <View style={{ alignItems: 'flex-end' }}>
      <Text
        style={{ fontFamily: type.monoBold, fontSize: type.size.sub, color: color.accentBright }}
      >
        {value}
      </Text>
      <Text
        style={{
          fontFamily: type.bodyMedium,
          fontSize: 10,
          color: color.inkMuted,
          marginTop: 1,
        }}
      >
        {sub}
      </Text>
    </View>
  );
}

/** Quiet mono mini-stat for the header right slot when nothing is inspected. */
export function HeaderStat({ text }: { text: string }) {
  return (
    <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkSecondary }}>
      {text}
    </Text>
  );
}

/** Shimmer stand-in for a whole section while the bundle loads. */
export function SectionSkeleton(_props: { index: number }) {
  return (
    <View style={{ marginBottom: space.xxl }}>
      <Skeleton width={150} height={16} radius={6} />
      <View style={{ height: space.md }} />
      <Card>
        <Skeleton width="100%" height={170} radius={12} />
      </Card>
    </View>
  );
}
