/**
 * verify-tap-answers (design D1): the one button that starts the WhatsApp step, on every page that has it. It answers
 * where she tapped: a spinner with "Opening WhatsApp…" at once, and the words right above it when it did not work.
 * Every page that starts the step must draw it (test/onboarding/verifyTapPages.test.ts finds them).
 * The page never moves under her finger: "Opening WhatsApp…" is shorter than most labels, so while the button waits it
 * keeps the height that it had before the tap.
 */
import { useRef } from 'react';
import { View } from 'react-native';

import { PrimaryButton, type PrimaryButtonProps } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useAnnounce } from '@/components/ui/useAnnounce';

import { WA_CHECK_WORDS } from '../waCheckPhase';

export interface VerifyTapButtonProps {
  label: string;
  /** The page's own busy flag, or `here` (useWaCheck): the page waits for WhatsApp. Turns the button off. */
  busy: boolean;
  /** Only once the name, the number and the 18+ tick are right, and only when this tap asks WhatsApp. */
  opensWhatsApp: boolean;
  error: string | null;
  onPress: () => void;
  testID: string;
  icon?: PrimaryButtonProps['icon'];
}

export function VerifyTapButton({ label, busy, opensWhatsApp, error, onPress, testID, icon }: VerifyTapButtonProps) {
  const opening = busy && opensWhatsApp;
  useAnnounce(opening ? WA_CHECK_WORDS.opening : null);
  const restHeight = useRef(0);
  return (
    <>
      <InlineError message={error} />
      <View
        onLayout={(e) => {
          if (!busy) restHeight.current = e.nativeEvent.layout.height;
        }}
      >
        <PrimaryButton label={opening ? WA_CHECK_WORDS.opening : label} icon={icon} loading={busy} onPress={onPress} testID={testID} minHeight={busy && restHeight.current > 0 ? restHeight.current : undefined} />
      </View>
    </>
  );
}
