/**
 * R-147 (owner, 27 Oct 2026): the proud headline of the workout-complete screen — today's kg lifted
 * big, "+45 kg more than last time" in green (a kind line when lower, never red), last time's total and
 * which workout it was. The words are `kgHero` (PURE, tested). With the comparison's exercises it
 * also opens to each one (up, down, why), as the comparison line did (R-75), so one card says it all.
 * R-311 (owner, 3 Nov 2026): with `onOpenLast` the "Last time: ... on 15 Oct" line is a quiet link
 * (a chevron, 44 dp tall) that opens that workout, to see what was done then.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Card, Icon } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

import type { ExerciseDelta } from '../lib/workoutCompare';
import type { KgHero } from '../services/kgHero';
import { DeltaRow } from './CompareNote';
import { TotalHead } from './TotalHead';

export function KgHeroCard({
  hero,
  exercises,
  cause,
  onOpenLast,
}: {
  hero: KgHero;
  exercises?: readonly ExerciseDelta[];
  cause?: string | null;
  onOpenLast?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const rows = exercises ?? [];
  const lastLink = hero.lastLine ? onOpenLast : undefined;
  // R-673 (7h): "Every target met." is green like a day above the previous total.
  const good = hero.tone === 'up' || hero.tone === 'met';
  const lineColor = good ? color.goodText : color.inkSecondary;
  return (
    <Card style={{ gap: space.sm, borderWidth: 2, borderColor: good ? color.goodText : color.border }}>
      <View accessible accessibilityRole="header" accessibilityLabel={`${hero.label}: ${hero.big}. ${hero.line}${hero.lastLine && !lastLink ? ` ${hero.lastLine}.` : ''}`}>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.inkMuted }}>{hero.label}</Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}
          style={{ fontFamily: type.displaySemi, fontSize: type.size.hero, color: color.ink, marginTop: 2 }}
        >
          {hero.big}
        </Text>
        <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: lineColor, marginTop: space.xs }}>{hero.line}</Text>
        {hero.lastLine && !lastLink ? (
          <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted, marginTop: 2 }}>{hero.lastLine}</Text>
        ) : null}
      </View>
      {hero.lastLine && lastLink ? (
        // R-311: last time's line opens that workout.
        <Pressable
          onPress={lastLink}
          accessibilityRole="link"
          accessibilityLabel={`${hero.lastLine}. Open that workout`} // member-words
          hitSlop={4}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, marginTop: -space.xs, opacity: pressed ? 0.6 : 1 })}
          testID="kg-hero-card-open-that-workout"
        >
          <Text style={{ flex: 1, fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkMuted }}>{hero.lastLine}</Text>
          <Icon name="chevron-right" size={18} color={color.inkMuted} />
        </Pressable>
      ) : null}
      {rows.length > 0 ? (
        <>
          <Pressable
            onPress={() => setOpen((o) => !o)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`${open ? 'Hide' : 'See'} each exercise against the previous time`}
            hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40 }}
            testID="kg-hero-card-each-exercise-against-the-previous-time"
          >
            <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent }}>
              {open ? 'Hide exercises' : 'See each exercise' /* R-699: no count; it also counts exercises left out today */}
            </Text>
            <View style={{ transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
              <Icon name="chevron-right" size={20} color={color.inkMuted} />
            </View>
          </Pressable>
          {open ? (
            <View style={{ borderTopWidth: 1, borderTopColor: color.border, paddingTop: space.sm, gap: space.xs }}>
              {cause ? (
                <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>{cause}</Text>
              ) : null}
              {/* R-957: each exercise's +40 kg is its sets added up against the previous time, under the same heading as the box. */}
              <TotalHead spoken />
              {rows.map((d) => (
                <DeltaRow key={`${d.kind}-${d.exerciseId}`} d={d} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </Card>
  );
}
