/**
 * R-1159 (F364): the inside of one record row, on the Records page and in the month report. The name and the value
 * share the top line; under it, over the full width, one line for each record of that set: its badge and grey text.
 * Nothing is cut: the value gets at most half and goes on to a second line, a long grey text goes under its badge.
 */
import { Text, View } from 'react-native';

import { Badge } from '@/components/LookBadge';
import { color, space, type } from '@/theme/tokens';

import type { RecordGroup } from '../engine/recordGroups';
import { RECORD_LABEL } from '../engine/records';
import { recordBadgeText, recordGroupValue } from '../services/recordText';
import type { RecordEventRow } from '../services/recordsService';

export function RecordRow({ group, date }: { group: RecordGroup<RecordEventRow>; date?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
        <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{group.exerciseName}</Text>
        <View style={{ maxWidth: '50%', alignItems: 'flex-end' }}>
          <Text style={{ fontFamily: type.monoBold, fontSize: type.size.body, color: color.ink, textAlign: 'right' }}>{recordGroupValue(group, group.info)}</Text>
          {date ? <Text style={{ fontFamily: type.bodyMedium, fontSize: type.size.caption, color: color.inkMuted, marginTop: 2 }}>{date}</Text> : null}
        </View>
      </View>
      {group.hits.map((hit) => {
        const text = recordBadgeText(hit, group, group.info);
        return (
          <View key={hit.kind} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: 2 }}>
            <Badge label={RECORD_LABEL[hit.kind]} tone="accent" />
            {text ? <Text style={{ flexShrink: 1, fontFamily: type.body, fontSize: type.size.caption, color: color.inkMuted }}>{text}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
