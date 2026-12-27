/**
 * F394: the welcome could not read who is signed in on this phone (onboarding/accountWait decides when). "Try again"
 * reads it again; "Sign in again" opens the sign-in screen, which writes the account again. Android and iPhone alike.
 */
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Text, View } from 'react-native';

import { GhostButton, PrimaryButton } from '@/components/ui';
import { color, space, type } from '@/theme/tokens';

import { ACCOUNT_WAIT_WORDS as W, SETUP_NOT_SAVED as N } from '../accountWait';

/** Speaks the card once, when the card itself comes on screen: never over a join that is shown in its place. */
export function SpokenOnce({ text }: { text: string }) {
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(text);
  }, [text]);
  return null;
}

export function AccountStuck({ onRetry, onSignIn }: { onRetry: () => void; onSignIn: () => void }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }} testID="welcome-account-stuck">
      <SpokenOnce text={`${W.title}. ${W.line}`} />
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, color: color.ink, textAlign: 'center' }}>
        {W.title}
      </Text>
      <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkMuted, textAlign: 'center', lineHeight: 22 }}>{W.line}</Text>
      <View style={{ alignSelf: 'stretch', gap: space.sm, marginTop: space.md }}>
        <PrimaryButton label={W.retry} onPress={onRetry} testID="welcome-account-retry" />
        <GhostButton label={W.signIn} onPress={onSignIn} testID="welcome-account-signin" />
      </View>
    </View>
  );
}

/** R-1291: "Welcome back" could not be saved on this phone. Her saved profile is kept; "Try again" saves it once more. */
export function SetupNotSaved({ onRetry }: { onRetry: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  // The lock is a ref, as in the join form: two taps in one frame both read the old state.
  const working = useRef(false);
  const again = async (): Promise<void> => {
    if (working.current) return;
    working.current = true;
    setBusy(true);
    try {
      await onRetry();
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.md }} testID="welcome-not-saved">
      <SpokenOnce text={`${N.title} ${N.line}`} />
      <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h2, color: color.ink, textAlign: 'center' }}>
        {N.title}
      </Text>
      <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkMuted, textAlign: 'center', lineHeight: 22 }}>{N.line}</Text>
      <View style={{ alignSelf: 'stretch', marginTop: space.md }}>
        <PrimaryButton label={N.retry} onPress={() => void again()} loading={busy} testID="welcome-not-saved-retry" />
      </View>
    </View>
  );
}
