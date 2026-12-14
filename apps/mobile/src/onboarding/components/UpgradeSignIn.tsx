/**
 * R-1058 S2 (D28, 15 Dec 2026): a member who used MettleUp with no account sees the sign-in screen once after the
 * update. The approved sign-in screen (SignFirst) in the welcome's page frame, with a quiet "Not now". Drawn by the
 * root layout INSTEAD of the app while the upgrade ask says 'ask' (one screen at a time: nothing else opens until it
 * is left). A host only: no screen of its own (card G1 not_screens).
 *
 * Ways out:
 * - Apple or Google: the phone is already set up, so a finished sign-in is the 'app' step: the answer is saved, the
 *   app opens, and the workouts on this phone go up to the account (today's sign-in rules; nothing is deleted).
 * - "Not now": the answer is saved and the app opens as before; the backup card keeps reminding.
 * - Offline "Start a workout": the app opens for this run only (back online, the next start asks once more).
 * - A refused sign-in whose other account uses a phone number: the app opens on Settings > Backup, where that
 *   account's phone sign-in is (the answer is saved: she chose to go there).
 */
import NetInfo from '@react-native-community/netinfo';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView } from 'react-native';

import { Screen } from '@/components/ui';
import { useScreenBottomInset } from '@/components/ui/Screen';
import { useGymShop } from '@/shop/gymStore';
import { space } from '@/theme/tokens';

import { isOffline } from '../signFirst';
import { openUpgrade } from '../upgradeAskRun';
import { SignFirst } from './SignFirst';

export function UpgradeSignIn() {
  const bottomInset = useScreenBottomInset();
  const code = useGymShop((s) => s.link?.joinCode ?? null) || null;
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const stop = NetInfo.addEventListener((st) => setOffline(isOffline(st)));
    return () => stop();
  }, []);
  const done = () => void openUpgrade(true);

  return (
    <Screen scroll={false}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space.xxl + bottomInset }}
          testID="upgrade-sign-in"
        >
          <SignFirst
            code={code}
            finding={false}
            offline={offline}
            onOffline={setOffline}
            onApp={done}
            onDone={done}
            onPhone={() => {
              void openUpgrade(true).then(() =>
                setTimeout(() => {
                  try {
                    router.push('/settings/backup' as never);
                  } catch (e) {
                    console.warn('[upgrade] could not open Settings > Backup', e);
                  }
                }, 300),
              );
            }}
            onOtherWays={done}
            onOfflineStart={() => void openUpgrade(false)}
            onNotNow={done}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}
