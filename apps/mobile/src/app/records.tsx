/**
 * Every record, newest first, under month headings (Phase 3); one row for one set, a badge for each record (R-1159). Opened from Progress → Records
 * → "See all". Tap a record → its exercise page, where each record also opens the workout it
 * was set in. Audit Phase 5 (PG-06, PG-14): opened with `from` / `to` (and a `label` such as
 * "the last 30 days" or "September 2026") it lists exactly that span — "See all 14" opens 14.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { FlatList, Pressable, Text, View } from 'react-native';

import { EmptyState, GhostButton, LoadError, Screen, Skeleton } from '@/components/ui';
import { useLoad } from '@/lib/useLoad';
import { goBack } from '@/lib/goBack';
import { tinyDateWithYear } from '@/lib/date';
import { fmtInt } from '@/lib/format';
import { useUnits } from '@/lib/useUnits';
import { color, radius, space, type } from '@/theme/tokens';
import { RecordRow } from '@/tracker/components/RecordRow';
import { liftsBeatingBest, recordsFromText, recordsTotal } from '@/tracker/engine/headline';
import { filterRecords } from '@/tracker/engine/progressTop';
import { groupRecordsBySet } from '@/tracker/engine/recordGroups';
import { recordRowSpoken, withMonthHeadings } from '@/tracker/services/recordText';
import { getRecordEvents } from '@/tracker/services/recordsService';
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
  // D-05 slice 2 (R-792): the one records total, so Profile's "Records" and the line on Charts match this page.
  const shown = rows ? recordsTotal(rows) : 0;

  return (
    <Screen
      title="Records"
      // R-1159: the line says what the number counts; every record is one badge below.
      subtitle={
        rows && rows.length > 0
          ? `${recordsFromText(shown, liftsBeatingBest(rows))}${span}, newest first`
          : undefined
      }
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
          data={withMonthHeadings(groupRecordsBySet(rows))}
          keyExtractor={(it) => it.key}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: space.xxl + bubbleRoom }}
          ListFooterComponent={
            scoped && all && all.length > rows.length ? (
              <View style={{ marginTop: space.lg }}>
                <GhostButton label={`See all ${fmtInt(all.length)} records`} onPress={() => router.setParams({ from: '', to: '', label: '' })} testID="records-see-all" />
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
              <Pressable
                onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: item.row.exerciseId } })}
                accessibilityRole="button"
                accessibilityLabel={recordRowSpoken(item.row, tinyDateWithYear(item.row.dateISO))}
                style={{
                  minHeight: 48,
                  paddingVertical: space.sm,
                  paddingHorizontal: space.md,
                  marginBottom: space.sm,
                  borderRadius: radius.md,
                  backgroundColor: color.surface,
                  borderWidth: 1,
                  borderColor: color.border,
                }}
                testID="records-button"
              >
                <RecordRow group={item.row} date={tinyDateWithYear(item.row.dateISO)} />
              </Pressable>
            )
          }
        />
      )}
    </Screen>
  );
}
