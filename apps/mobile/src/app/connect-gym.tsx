/**
 * R-782 (owner, 2 Dec 2026): straight after the welcome, an Android member with no gym sees one screen:
 * "Unlock all MettleUp Plus features by connecting your gym membership" (free month: "Keep every ..."),
 * one button "Scan the QR code at your gym", a small "Type a gym code" link, and at the bottom
 * "Continue without gym membership". A typed code opens the gym's usual Join screen, which asks first.
 * iPhone never opens this screen (everything is open there; Apple 3.1.1).
 */
import { Redirect, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { CONNECT_GYM, connectGymTitle, gymCodeFromTyped } from '@/onboarding/connectGym';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { color, radius, space, type } from '@/theme/tokens';

export default function ConnectGymScreen() {
  const router = useRouter();
  const access = useMemberAccess();
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const go = () => {
    const c = gymCodeFromTyped(code);
    if (!c) {
      setBad(true);
      return;
    }
    router.replace(`/j/${c}`);
  };

  // iPhone (and the web) never shows it, even from a typed link.
  if (Platform.OS !== 'android') return <Redirect href="/" />;

  const body = { fontFamily: type.body, fontSize: type.size.sub, lineHeight: 20, color: color.inkSecondary } as const;
  const link = { fontFamily: type.bodySemi, fontSize: type.size.sub, color: color.accent, textAlign: 'center' } as const;

  return (
    <Screen>
      <View style={{ gap: space.lg, paddingTop: space.xl, paddingBottom: space.xxl }} testID="connect-gym-screen">
        <Text
          accessibilityRole="header"
          style={{ fontFamily: type.display, fontSize: type.size.h2, lineHeight: 30, color: color.ink }}
        >
          {connectGymTitle({ inFreeMonth: access.why === 'trial' })}
        </Text>
        <Text style={body}>{CONNECT_GYM.body}</Text>

        <PrimaryButton label={CONNECT_GYM.scan} icon="camera" onPress={() => router.push('/scan')} />

        {typing ? (
          <Card>
            <View style={{ gap: space.sm }}>
              <TextInput
                value={code}
                onChangeText={(t) => {
                  setCode(t);
                  setBad(false);
                }}
                autoCapitalize="characters"
                autoCorrect={false}
                autoFocus
                maxLength={8}
                placeholder={CONNECT_GYM.codeLabel}
                placeholderTextColor={color.inkFaint}
                accessibilityLabel={CONNECT_GYM.codeLabel}
                onSubmitEditing={go}
                style={{
                  backgroundColor: color.surfaceSunken,
                  borderWidth: 1,
                  borderColor: color.border,
                  borderRadius: radius.md,
                  paddingHorizontal: space.md,
                  paddingVertical: space.sm,
                  minHeight: 48,
                  color: color.ink,
                  fontFamily: type.bodyMedium,
                }}
              />
              <InlineError message={bad ? CONNECT_GYM.codeBad : null} />
              <GhostButton label={CONNECT_GYM.codeGo} onPress={go} />
            </View>
          </Card>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => setTyping(true)}
            hitSlop={12}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <Text style={link}>{CONNECT_GYM.typeCode}</Text>
          </Pressable>
        )}

        <View style={{ height: space.xl }} />
        <Pressable
          accessibilityRole="button"
          onPress={leave}
          hitSlop={12}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <Text style={{ ...link, color: color.inkMuted }}>{CONNECT_GYM.skip}</Text>
        </Pressable>
        <BubbleRoom />
      </View>
    </Screen>
  );
}
