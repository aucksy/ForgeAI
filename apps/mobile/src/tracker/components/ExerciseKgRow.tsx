/**
 * One exercise on the Start / Resume screen (app/today.tsx), OWNER-INBOX #9 (decided 18 Oct 2026):
 * its name, its Target line, and its target total with the % on previous. Tap to open it: each
 * set's weight × reps. An exercise with no kg to beat (a first time, a hold, an easy week) shows
 * its Target line only and doesn't open. Words: tracker/lib/kgTarget.ts (tested).
 * R-60 (owner, 22 Oct 2026): a move with no kilos shows its REPS to beat and opens to each set's reps.
 */
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui';
import { fmtInt, fmtWeight, kgToDisplay, weightUnit } from '@/lib/format';
import { color, space, type } from '@/theme/tokens';
import type { UnitSystem } from '@/types/models';

import { targetLine } from '../engine/progression';
import { BOX_TITLE, beatPlan, kgSetLines, kgToBeatLine, repSetLines, repsToBeatLine, targetWhy, weightDayLine, whyText } from '../lib/kgTarget';
import type { KgTarget } from '../services/coachTargets';
import { TotalHead } from './TotalHead';

export function ExerciseKgRow({ target: t, index, units }: { target: KgTarget; index: number; units: UnitSystem }) {
  const [open, setOpen] = useState(false);
  const weight = (kg: number) => fmtWeight(kg, units);
  const line = targetLine(t, weight);
  const plan = useMemo(() => beatPlan(t, t.lastSets ?? []), [t]);
  // Owner, 12 Nov 2026 (R-454): a total never says "each" (it was "1,800 kg each to beat"); "each" stays on
  // the per-set weight in the Target line above.
  const toBeat = !plan
    ? null
    : plan.reps
      ? repsToBeatLine(plan, t.perSide === true)
      : kgToBeatLine(plan, (kg) => `${fmtInt(Math.round(kgToDisplay(kg, units)))} ${weightUnit(units)}`);
  // R-1154 (W6): the weight on its own line above the heading: a weight is no total.
  const newWeight = plan ? weightDayLine(plan, (kg) => `${weight(kg)}${t.each ? ' each' : ''}`) : null;
  const sets = plan && open ? (plan.reps ? repSetLines(plan) : kgSetLines(plan, weight)) : null;
  // R-576: an unusual target says why here too (the first reason; the workout card lists them all).
  const why = (plan ? plan.why ?? [] : targetWhy(t))[0];
  const reason = why ? whyText(why, weight) : null;

  const body = (
    <>
      <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkMuted, width: 18 }}>{index + 1}</Text>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.body, color: color.ink }}>{t.exerciseName}</Text>
        <Text style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkSecondary }}>{line}</Text>
        {/* R-957 (owner, 10 Dec 2026: "applied everywhere"): "990 kg target" is every set added up, so it sits under
            the same "TOTAL OF ALL SETS" heading as the workout card's box, a little apart from the per-set Target line. */}
        {toBeat ? (
          <>
            {newWeight ? <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accentBright, marginTop: space.xs }}>{newWeight}</Text> : null}
            <TotalHead marginTop={space.xs} />
            <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accentBright }}>{toBeat}</Text>
          </>
        ) : null}
        {reason ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>{reason}</Text> : null}
        {sets ? (
          <View style={{ gap: 2, marginTop: space.xs }}>
            {sets.map((s) => (
              <Text key={s} style={{ fontFamily: type.mono, fontSize: type.size.sub, color: color.inkSecondary }}>
                {s}
              </Text>
            ))}
          </View>
        ) : null}
      </View>
      {plan ? (
        <View style={{ paddingTop: 2, transform: [{ rotate: open ? '90deg' : '0deg' }] }}>
          <Icon name="chevron-right" size={18} color={color.inkMuted} />
        </View>
      ) : null}
    </>
  );
  const rowStyle = { flexDirection: 'row' as const, gap: space.md, paddingVertical: space.sm + 2, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: color.border };

  if (!plan) {
    return (
      <View accessibilityLabel={`${t.exerciseName}. ${line}`} style={rowStyle}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={() => setOpen((v) => !v)}
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      accessibilityLabel={`${t.exerciseName}. ${line}. ${newWeight ? `${newWeight}. ` : ''}${BOX_TITLE}: ${toBeat}.${reason ? ` ${reason}` : ''}`}
      accessibilityHint={
        plan.reps
          ? open
            ? 'Hides the reps of each set'
            : 'Shows the reps of each set'
          : open
            ? 'Hides the weight and reps of each set'
            : 'Shows the weight and reps of each set'
      }
      style={({ pressed }) => [rowStyle, { opacity: pressed ? 0.7 : 1 }]}
      testID="exercise-kg-row-reason"
    >
      {body}
    </Pressable>
  );
}
