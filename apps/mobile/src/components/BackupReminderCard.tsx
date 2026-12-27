/**
 * R-917 (owner, Sat 5 Dec 2026, design note section 14 S-B; prototype v3 Profile tab): ONE "Back up your workouts"
 * card on the Profile tab, after the member's first own saved workout, while they are not signed in (no Google, no
 * phone account). "Back up now" opens Settings -> Backup and restore, where the app's sign-in already is ("Continue
 * with your phone number", and Google on Android). Read again on every visit, so the card goes by itself once the
 * member signs in. Never for a profile under 18 (cloud/phoneAccount.ts backupCardDue).
 *
 * Not a second copy of the Workout tab's notice (SafekeepNudgeCard): that one is a Workout tab notice from the 3rd
 * workout with "Hide for 30 days"; this one is the Profile tab's own place for it, as the owner approved.
 */
import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Text } from 'react-native';

import { ageNow } from '@/cloud/ageRule';
import { backupCardDue } from '@/cloud/phoneAccount';
import { Card, PrimaryButton } from '@/components/ui';
import { getDb } from '@/db';
import { navigateOnce } from '@/lib/guardedAction';
import { ownWorkoutCount } from '@/lib/safekeepNudge';
import { GYM_FIRST_WORDS } from '@/onboarding/gymFirst';
import { useAccount } from '@/store/accountStore';
import { color, space, type } from '@/theme/tokens';

/** The profile's age now (it grows from the day it was typed), or null. Never throws. */
async function profileAgeNow(): Promise<number | null> {
  try {
    const row = await getDb().getFirstAsync<{ age: number | null; age_set_at: number | null }>('SELECT age, age_set_at FROM user_profile LIMIT 1');
    if (!row) return null;
    const now = Date.now();
    return ageNow(row.age, row.age_set_at ?? now, now);
  } catch (e) {
    console.warn('[backup card] could not read the age', e);
    return null;
  }
}

/** `onKnown`: R-1287, it is known whether the card shows: the Profile page shows all its parts together. */
export function BackupReminderCard({ onKnown }: { onKnown?: () => void } = {}) {
  const router = useRouter();
  const busy = useRef(false);
  const signedIn = useAccount((s) => s.account != null);
  const [due, setDue] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        await useAccount
          .getState()
          .init()
          .catch((e: unknown) => console.warn('[backup card] could not read the account', e));
        const [workouts, age] = await Promise.all([ownWorkoutCount(), profileAgeNow()]);
        if (!live) return;
        const a = useAccount.getState();
        setDue(backupCardDue({ workouts, signedIn: a.account != null, accountAvailable: a.configured, age }));
      })()
        .catch((e: unknown) => console.warn('[backup card] could not read if it is due', e))
        .finally(() => {
          if (live) onKnown?.();
        });
      return () => {
        live = false;
      };
    }, [onKnown]),
  );

  if (!due || signedIn) return null;
  const open = () => navigateOnce(busy, () => router.push('/settings/backup' as Href));
  return (
    <Card style={{ gap: space.sm }}>
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.body, color: color.ink }}>
        {GYM_FIRST_WORDS.backupCardTitle}
      </Text>
      <Text style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary }}>{GYM_FIRST_WORDS.backupCardBody}</Text>
      <PrimaryButton label={GYM_FIRST_WORDS.backupCardButton} onPress={open} testID="backup-reminder-card-open" />
    </Card>
  );
}
