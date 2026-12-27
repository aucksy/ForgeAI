/**
 * Every record, newest first, under month headings (Phase 3). R-1345: one row is one set, with a label for each
 * record it earned, so the labels add up to the total. Opened from Progress → Records
 * → "See all". Tap a record → its exercise page, where each record also opens the workout it
 * was set in. Audit Phase 5 (PG-06, PG-14): opened with `from` / `to` (and a `label` such as
 * "the last 30 days" or "September 2026") it lists exactly that span — "See all 14" opens 14.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';

import { EmptyState, GhostButton, LoadError, Screen, Skeleton } from '@/components/ui';
import { Badge } from '@/components/LookBadge';
import { useLoad } from '@/lib/useLoad';
import { goBack } from '@/lib/goBack';
import { tinyDateWithYear } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { useUnits } from '@/lib/useUnits';
import { color, radius, space, type } from '@/theme/tokens';
import { recordsFromExercisesText, recordsTotal } from '@/tracker/engine/headline';
import { filterRecords } from '@/tracker/engine/progressTop';
import { RECORD_LABEL } from '@/tracker/engine/records';
import { recordSetRows, type RecordSetRow } from '@/tracker/engine/recordSets';
import { recordPartText, recordRowSpoken, recordRowValue, withMonthHeadings } from '@/tracker/services/recordText';
import { getRecordEvents, type RecordEventRow } from '@/tracker/services/recordsService';
import { useBubbleRoom } from '@/components/BubbleRoom';

export default function RecordsScreen() {
  const bubbleRoom = useBubbleRoom(); // R-704 escape: the last row scrolls clear of the round Help button
  useUnits(); // v0.27.0: the record and set texts follow Profile → Units
  const router = useRouter();
  // HI-11: a failed read says "Couldn't load your records", never "No records yet".
  const { data: all, state, retry } = useLoad(getRecordEvents, [], { onFocus: true });
  const params = useLocalSearchParams<{ from?: string; to?: string; label?: string }>();
  const one = (v: string | string[] | undefined): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const from = one(params.from);
  const to = one(params.to);
  const scoped = from != null || to != null;
  const label = typeof params.label === 'string' && params.label.length > 0 ? params.label : null;
  const rows = all ? filterRecords(all, from, to) : null;
  const span = scoped ? (label ? ` in ${label}` : '') : '';
  const sets = rows ? recordSetRows(rows) : [];

  return (
    <Screen
      title="Records"
      // D-05 slice 2 (R-792): the one records total, so Profile's "Records" and Charts match this page.
      subtitle={rows && rows.length > 0 ? `${recordsFromExercisesText(rows)}${span}, newest first` : undefined}
      scroll={false}
      onBack={() => goBack(router, '/profile')}
    >
      {state === 'error' ? (
        <LoadError what="your records" onRetry={retry} />
      ) : rows === null ? (
        <View style={{ gap: space.md }}>
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} width="100%" height={58} radius={radius.lg} />
          ))}
        </View>
      ) : rows.length === 0 ? (
        <View>
          <EmptyState icon="medal" title={scoped ? `No new bests${span}` : 'No records yet'} body="Beat a previous best and it lands here." />
          {scoped && all && all.length > 0 ? <GhostButton label="See all records" onPress={() => router.setParams({ from: '', to: '', label: '' })} /> : null}
        </View>
      ) : (
        <FlatList
          data={withMonthHeadings(sets)}
          keyExtractor={(it) => it.key}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: space.xxl + bubbleRoom }}
          ListHeaderComponent={
            sets.length < rows.length ? (
              <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary }}>One set can earn more than one record.</Text>
            ) : null
          }
          ListFooterComponent={
            scoped && all && all.length > rows.length ? (
              <View style={{ marginTop: space.lg }}>
                <GhostButton label={`See all ${fmtInt(recordsTotal(all))} records`} onPress={() => router.setParams({ from: '', to: '', label: '' })} testID="records-see-all" />
              </View>
            ) : null
          }
          renderItem={({ item }) =>
            item.kind === 'month' ? (
              <Text
                style={{
                  fontFamily: type.heading,
                  fontSize: type.size.sub,
                  color: color.inkSecondary,
                  marginTop: space.lg,
                  marginBottom: space.sm,
                }}
              >
                {item.title}
              </Text>
            ) : (
              <RecordRow row={item.row} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: item.row.exerciseId } })} testID="records-button" />
            )
          }
        />
      )}
    </Screen>
  );
}

/** One set: the exercise, one line for each record it earned (its text wraps, it is never cut), and the set with its day. */
function RecordRow({ row, onPress, testID }: { row: RecordSetRow<RecordEventRow>; onPress: () => void; testID: string }) {
  const { exerciseName, info } = row.hits[0];
  const date = tinyDateWithYear(row.dateISO);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={recordRowSpoken(exerciseName, date, row.hits, info)}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.md,
        minHeight: 48,
        paddingVertical: space.sm,
        paddingHorizontal: space.md,
        marginBottom: space.sm,
        borderRadius: radius.md,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
      }}
      testID={testID}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text numberOfLines={2} style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>
          {exerciseName}
        </Text>
        {row.hits.map((hit, i) => {
          const text = recordPartText(hit, info, row.hits.length === 1);
          return (
            <View key={`${hit.kind}-${i}`} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 2 }}>
              <Badge label={RECORD_LABEL[hit.kind]} tone="accent" />
              {text ? <Text style={{ flexShrink: 1, fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>{text}</Text> : null}
            </View>
          );
        })}
      </View>
      <View style={{ maxWidth: '45%', alignItems: 'flex-end' }}>
        <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: color.ink, textAlign: 'right' }}>{recordRowValue(row.hits, info)}</Text>
        <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: 2, textAlign: 'right' }}>{date}</Text>
      </View>
    </Pressable>
  );
}
