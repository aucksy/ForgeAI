/**
 * R-1057 S4 / D19: "Erase the workouts on this phone and start fresh", under the refusal "This phone has another
 * person's workouts" on the welcome. The first screen (SignFirst), the phone number screen (WelcomePhone, R-1132)
 * and the welcome's own Google button (WelcomeGoogle, R-1294) share it. What was never backed up is counted first; nothing goes before the confirm.
 */
import { Alert } from 'react-native';

import { thud } from '@/lib/haptics';

import { eraseSheetBody, SIGN_FIRST_WORDS } from '../signFirst';
import { TextLink } from './WelcomeParts';

export function EraseForAnother({
  noWorkouts,
  onErased,
  onFailed,
}: {
  /** The phone holds another person's data, but no workout. */
  noWorkouts: boolean;
  onErased: () => void;
  /** The erase did not work: the line to show. */
  onFailed: (line: string) => void;
}) {
  const askErase = async (): Promise<void> => {
    let n = 0;
    try {
      const { neverBackedUpWorkouts } = await import('@/cloud/copyLocal');
      n = await neverBackedUpWorkouts();
    } catch (e) {
      console.warn('[signFirst] could not count the workouts never backed up', e);
    }
    Alert.alert(noWorkouts ? SIGN_FIRST_WORDS.eraseTitleNoWorkouts : SIGN_FIRST_WORDS.eraseTitle, eraseSheetBody(n, noWorkouts), [
      { text: SIGN_FIRST_WORDS.cancel, style: 'cancel' },
      {
        text: SIGN_FIRST_WORDS.eraseGo,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              const { useOnboarding } = await import('../store/onboardingStore');
              // join-one-journey S23: the gym of the QR that brought her here stays for the new member.
              const { keepLinksOver } = await import('@/shop/pendingInvite');
              await keepLinksOver(() => useOnboarding.getState().erase({ lastTry: true }));
              onErased();
            } catch (e) {
              console.warn('[signFirst] the erase failed', e);
              thud();
              onFailed(noWorkouts ? SIGN_FIRST_WORDS.eraseFailedNoWorkouts : SIGN_FIRST_WORDS.eraseFailed);
            }
          })();
        },
      },
    ]);
  };
  return <TextLink label={noWorkouts ? SIGN_FIRST_WORDS.eraseLinkNoWorkouts : SIGN_FIRST_WORDS.eraseLink} onPress={() => void askErase()} testID="sign-first-erase" />;
}
