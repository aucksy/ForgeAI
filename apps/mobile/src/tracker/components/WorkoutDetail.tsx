/**
 * Redesign R5 — the body of a saved workout's page, as Hevy's Workout Detail (PLAN §4.5): the
 * stats row (Time · Total kg lifted · Sets · Records), how that total is made, the workout's note, the muscle split, then every
 * exercise with its sets — W / 1 / 2 / D / F, weight × reps, RPE, the exercise's note — and its
 * records: named under the exercise, and a medal on the set that holds each one. Tap an exercise
 * → its page. The words are `services/workoutDetail` (PURE, tested).
 */
import { Pressable, Text, View } from 'react-native';

import { HBarList } from '@/components/charts';
import { Card } from '@/components/ui';
import { Badge } from '@/components/LookBadge';
import { WholeWordsText } from '@/components/WholeWordsText';
import { weightUnitOf, workoutLiftedWords } from '@/lib/units';
import { useUnits } from '@/lib/useUnits';
import { color, space, type } from '@/theme/tokens';

import { MUSCLE_LABEL } from '../catalog/muscles';
import { repsPerSide, weightIsEach, type LoadMode, type LogType } from '../engine/logTypes';
import { RECORD_LABEL } from '../engine/records';
import { setsText } from '../engine/volume';
import { shownNotes } from '../lib/workoutText';
import { supersetLabel } from '../lib/superset';
import type { SessionSummaryData } from '../services/finishSummary';
import { groupByExercise, recordValueText } from '../services/recordText';
import { detailSetRows, detailStats, liftedHelp, recordSets, type DetailSetRow, type DetailStat } from '../services/workoutDetail';
import { ExerciseThumb } from './ExerciseThumb';
import { SetTable } from './SetTable';

// Read when drawn: gym branding repaints the tokens.
const label = () => ({ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted }) as const;

/** The day and the name over a saved workout: the page of an own workout and of a gym mate's (F153). */
export function WorkoutHead({ title, when }: { title: string; when: string }) {
  return (
    <View style={{ marginTop: -space.sm }}>
      <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
        {title}
      </WholeWordsText>
      {/* HI-15 / Hevy: the day and the time it started (a gym mate's: the day). HI-19: an easy-week workout says so. */}
      <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.sub, color: color.inkSecondary, marginTop: 3 }}>{when}</Text>
    </View>
  );
}

/** Time · Total kg lifted · Sets · Records, each label over its number. */
export function WorkoutStats({ stats }: { stats: readonly DetailStat[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: space.xl, rowGap: space.sm }}>
      {stats.map((st) => (
        <View key={st.label} accessible accessibilityLabel={`${st.label}: ${st.value}`}>
          <Text style={label()}>{st.label}</Text>
          <Text style={{ fontFamily: type.monoBold, fontSize: type.size.h3, color: color.ink }}>{st.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** "kg each · reps per side", or null when the number is the whole weight. PURE. */
export function countingText(lt: LogType, mode: LoadMode, unit: string): string | null {
  if (lt !== 'weight_reps') return null;
  if (weightIsEach(mode)) return repsPerSide(mode) ? `${unit} each · reps per side` : `${unit} each`;
  return repsPerSide(mode) ? 'reps per side' : null;
}

export interface ExerciseSetsCardProps {
  name: string;
  catalogKey: string | null;
  counting: string | null;
  superset?: string | null;
  note?: string | null;
  records?: readonly { key: string; label: string }[];
  rows: readonly DetailSetRow[];
  lt: LogType;
  /** None = nothing opens (a gym mate's workout). */
  onOpen?: () => void;
}

/** One exercise with its sets: an own saved workout's, and a gym mate's (F153). */
export function ExerciseSetsCard({ name, catalogKey, counting, superset, note, records = [], rows, lt, onOpen }: ExerciseSetsCardProps) {
  return (
    <Card style={{ gap: space.sm }}>
      <Pressable
        onPress={onOpen}
        disabled={!onOpen}
        accessibilityRole={onOpen ? 'button' : 'header'}
        accessibilityLabel={onOpen ? `${name}. Open the exercise` : name}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, opacity: pressed ? 0.7 : 1 })}
        testID="workout-detail-open-the-exercise"
      >
        <View style={{ width: 40, height: 40, borderRadius: 20, overflow: 'hidden', backgroundColor: color.surfaceRaised }}>
          <ExerciseThumb catalogKey={catalogKey} name={name} size={40} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: onOpen ? color.accent : color.ink }}>{name}</Text>
          {counting ? <Text style={label()}>{counting}</Text> : null}
        </View>
        {superset ? <Badge label={superset} tone="neutral" /> : null}
      </Pressable>

      {note ? <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 19 }}>{note}</Text> : null}

      {records.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {records.map((r) => (
            <Badge key={r.key} label={r.label} tone="accent" />
          ))}
        </View>
      ) : null}

      <SetTable rows={rows} logType={lt} />
    </Card>
  );
}

export function WorkoutDetail({ data, onOpenExercise }: { data: SessionSummaryData; onOpenExercise: (exerciseId: string) => void }) {
  const units = useUnits();
  const wu = weightUnitOf(units);
  const { session, setMeta, kinds, muscles } = data;
  const records = data.records ?? [];
  const stats = detailStats(data, units);
  const help = liftedHelp(data, units);
  const note = shownNotes(session);
  const byExercise = new Map(groupByExercise(records).map((g) => [g.exerciseId, g.rows]));
  // A lift done as two cards (heavy, back-off) names its records once, on the first card.
  const named = new Set<string>();

  return (
    <View style={{ gap: space.lg }}>
      {/* Time · Total kg lifted · Sets · Records */}
      <WorkoutStats stats={stats} />

      {/* F680: a member did not know what the number was. */}
      {help ? (
        <Text testID="workout-lifted-help" style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkMuted }}>
          {help}
        </Text>
      ) : null}

      {data.needsBodyweight ? (
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted }}>
          Log your body weight so pull-ups and dips count in your {workoutLiftedWords(units)}.
        </Text>
      ) : null}

      {/* HI-04: the workout's note (the name is the page's title). */}
      {note ? <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.ink, lineHeight: 21 }}>{note}</Text> : null}

      {/* Muscle split — working sets per muscle (a bench set = 1 chest, ½ triceps). Each number
          says "sets" (12 Oct 2026: a bare "2" beside Chest never said what it counted). */}
      {muscles.length > 0 ? (
        <View style={{ gap: space.sm }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
            Muscle split
          </Text>
          <Card>
            <HBarList data={muscles.map((m) => ({ label: MUSCLE_LABEL[m.muscle], value: m.sets }))} valueFormat={(v) => setsText(v)} />
          </Card>
        </View>
      ) : null}

      {/* Every exercise with its sets. */}
      <View style={{ gap: space.md }}>
        {session.exercises.map((g, gi) => {
          const kind = kinds[g.exercise.id];
          const lt = kind?.logType ?? 'weight_reps';
          const mode = kind?.loadMode ?? 'one';
          const firstMeta = g.sets.length > 0 ? setMeta[g.sets[0].id] : undefined;
          const ssg = firstMeta?.supersetGroup ?? null;
          const exNote = g.sets.map((s) => setMeta[s.id]?.note).find((n) => !!n && n.trim().length > 0) ?? null;
          const exRecords = named.has(g.exercise.id) ? [] : (byExercise.get(g.exercise.id) ?? []);
          named.add(g.exercise.id);
          const held = recordSets(g.sets, setMeta, byExercise.get(g.exercise.id) ?? []);
          const rows = detailSetRows(g.sets, setMeta, kind, units, held);
          return (
            // LW-28: the same lift can be two cards (heavy, back-off) — the key keeps them apart.
            <ExerciseSetsCard
              key={`${g.exercise.id}:${gi}`}
              name={g.exercise.name}
              catalogKey={kind?.catalogKey ?? null}
              counting={countingText(lt, mode, wu)}
              superset={ssg != null ? `Superset ${supersetLabel(ssg)}` : null}
              note={exNote}
              records={exRecords.map((r) => ({ key: r.kind, label: `${RECORD_LABEL[r.kind]} · ${recordValueText(r, r.info)}` }))}
              rows={rows}
              lt={lt}
              onOpen={() => onOpenExercise(g.exercise.id)}
            />
          );
        })}
      </View>
    </View>
  );
}
