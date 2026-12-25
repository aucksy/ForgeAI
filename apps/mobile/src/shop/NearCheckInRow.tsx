/**
 * R-1208 (F221) task 3.8, design D8 and "Words": the row "Check-in by location" in the Gym tab, under "Check in". What it
 * says is nearRowView in nearWords.ts. It reads the phone again when the tab shows and when the app comes to the front.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { AppState, Linking, Text, View } from 'react-native';

import { EmberSwitch } from '@/components/settings/SettingRow';
import { GhostButton, Icon } from '@/components/ui';
import { isQaPlanBuild } from '@/plan/memberPlanStore';
import { color, radius, space, type } from '@/theme/tokens';

import { openNearSheet } from './NearCheckInHost';
import { qaNearLine } from './nearCheckInQa';
import { readNearPhone, setNearOn } from './nearCheckInRun';
import { useNearDeskLine, useNearState } from './nearHooks';
import { nearRowView } from './nearWords';

const TEST_ID = { scan: 'near-row-scan', 'set-up': 'near-row-set-up', settings: 'near-row-settings' } as const;

export function NearCheckInRow({ refreshKey }: { refreshKey: number }) {
  const router = useRouter();
  const state = useNearState();
  const desk = useNearDeskLine(state.memberId, refreshKey);
  useFocusEffect(
    useCallback(() => {
      void readNearPhone();
    }, []),
  );
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void readNearPhone();
    });
    return () => sub.remove();
  }, []);

  const row = nearRowView(state, Date.now(), desk ?? null);
  // After "Continue" the row needs the phone's answer; a wrong sentence for a moment is worse than none.
  if (!row || desk === undefined || (state.ask?.answer === 'yes' && !state.phoneRead)) return null;
  const does = row.does;
  const press = (): void => {
    if (does === 'scan') router.push('/scan');
    else if (does === 'set-up') openNearSheet();
    else void Linking.openSettings().catch((e: unknown) => console.warn('[ForgeErr] near check-in: the phone settings did not open', e));
  };
  const test = isQaPlanBuild() ? qaNearLine() : null;
  const small = { fontFamily: type.bodyMedium, fontSize: type.size.sub, lineHeight: 18 } as const;
  return (
    <View
      testID="near-row"
      style={{
        marginTop: space.md,
        padding: space.md,
        gap: space.md,
        borderRadius: radius.md,
        backgroundColor: color.surface,
        borderWidth: 1,
        borderColor: color.border,
      }}
    >
      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="pin" size={16} color={color.accent} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 32 }}>
            <Text style={{ flex: 1, fontFamily: type.bodySemi, fontSize: type.size.body, color: color.ink }}>{row.title}</Text>
            {row.switchOn == null ? null : (
              <View style={{ minWidth: 48, minHeight: 48, marginVertical: -space.sm, alignItems: 'flex-end', justifyContent: 'center' }}>
                <EmberSwitch value={row.switchOn} onChange={setNearOn} label={row.title} testID="near-row-switch" />
              </View>
            )}
          </View>
          {/* A sentence that asks for something is easier to read than one that only says "all is well". */}
          <Text style={{ ...small, color: row.button || row.state === 'plan-ended' ? color.inkSecondary : color.inkMuted }}>{row.text}</Text>
          {row.desk ? <Text style={{ ...small, color: color.inkSecondary }}>{row.desk}</Text> : null}
          {test ? <Text style={{ ...small, color: color.inkMuted }}>{test}</Text> : null}
        </View>
      </View>
      {row.button && does ? <GhostButton label={row.button} onPress={press} testID={TEST_ID[does]} /> : null}
    </View>
  );
}
