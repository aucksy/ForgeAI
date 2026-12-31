/**
 * Redesign R5 — Hevy's tabs under a page's header (the exercise page: Summary · History · How to).
 * One row of equal parts, the chosen one underlined in the accent; each part is a 48 dp target.
 * R-985: at the largest text a label never splits a word ("Summar / y"): the whole row shrinks to one size
 * until every word fits (WholeWordsText), and wraps only between words.
 */
import { Pressable, View } from 'react-native';

import { NEW_DOT_SPOKEN, NewDot } from '@/components/NewDot';
import { useWholeWordsRow, WholeWordsText } from '@/components/WholeWordsText';

import { tap } from '@/lib/haptics';
import { color, space, type } from '@/theme/tokens';

export function SegmentedTabs<T extends string>({ tabs, value, onChange, flush }: { tabs: readonly { id: T; label: string; /** F153: a small dot after the label. */ dot?: boolean }[]; value: T; onChange: (id: T) => void; /** No room under the row: it stays while the page moves (F671). */ flush?: boolean }) {
  const row = useWholeWordsRow(tabs.map((t) => t.label).join('|'), type.size.body);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: color.border, marginBottom: flush ? 0 : space.lg }}>
      {tabs.map((t) => {
        const on = t.id === value;
        return (
          <Pressable
            key={t.id}
            onPress={() => {
              if (on) return;
              tap();
              onChange(t.id);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t.dot ? `${t.label}, ${NEW_DOT_SPOKEN}` : t.label}
            style={{
              flex: 1,
              minHeight: 48,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: space.xs,
              borderBottomWidth: 2,
              borderBottomColor: on ? color.accent : 'transparent',
              marginBottom: -1,
              ...(t.dot ? { flexDirection: 'row' as const, gap: space.xs } : null),
            }}
            testID="segmented-tabs-button"
          >
            <WholeWordsText
              wordsFactor={row.factor}
              onWordSplit={row.onWordSplit}
              style={{ fontFamily: on ? type.bodySemi : type.bodyMedium, fontSize: type.size.body, color: on ? color.ink : color.inkMuted, textAlign: 'center' }}
            >
              {t.label}
            </WholeWordsText>
            {t.dot ? <NewDot spot={`section:${t.id}`} /> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
