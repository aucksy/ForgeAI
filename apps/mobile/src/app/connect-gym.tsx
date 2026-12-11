/**
 * R-782 (owner, 2 Dec 2026; design approved "Yes, build them", canvas E2anxCCi6PSEDqVoHzd4Yo, board 1):
 * straight after the welcome, an Android member with no gym sees one screen. Top half: a QR mark,
 * "Connect your gym" and one line ("Keep every MettleUp Plus feature after your free month." /
 * "Get every MettleUp Plus feature through your gym membership."). Bottom: the button
 * "Scan the QR code at your gym", the hint "The QR code is at the front desk.", a "Type a gym code" link,
 * a thin line, then "Continue without gym membership". A typed code opens the gym's usual Join screen,
 * which asks first. iPhone never opens this screen (everything is open there; Apple 3.1.1).
 * R-891 (owner, 4 Dec 2026: "Yes, build it", same board): under the QR hint, an outlined button "Connect with my
 * phone number" and its hint "Use the number you gave your gym.", for a member invited by WhatsApp who installs the
 * app away from the gym. It opens Find my gym (from=connect); Skip or Back there returns here.
 */
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';

import { BubbleRoom } from '@/components/BubbleRoom';
import { Card, GhostButton, PrimaryButton, Screen } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import {
  CONNECT_GYM,
  codeBoxScrollToEnd,
  connectGymLine,
  gymCodeFromTyped,
  phoneButtonBorder,
  phoneConnectPath,
} from '@/onboarding/connectGym';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { takeCodeBoxAsk } from '@/shop/scanPoster';
import { isLightLook } from '@/theme/brandTokens';
import { color, radius, space, type } from '@/theme/tokens';
import { WholeWordsText } from '@/components/WholeWordsText';

/** The QR mark from the approved design (drawn here: the shared icon set is frozen). */
function QrMark() {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width: 112,
        height: 112,
        borderRadius: 28,
        backgroundColor: color.accentSoft,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Svg width={56} height={56} viewBox="0 0 24 24" fill="none" stroke={color.accent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        <Rect x={3} y={3} width={7} height={7} rx={1.5} />
        <Rect x={14} y={3} width={7} height={7} rx={1.5} />
        <Rect x={3} y={14} width={7} height={7} rx={1.5} />
        <Path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3" />
      </Svg>
    </View>
  );
}

/** R-891: the phone outline from the approved board, in the accent. */
function PhoneMark() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={color.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Rect x={6} y={2} width={12} height={20} rx={2.5} />
      <Path d="M11 18h2" />
    </Svg>
  );
}

/**
 * R-891: the board's outlined button (1.5 px accent outline, clear fill, radius 16, bold 16 px ink), built here
 * because the shared buttons are frozen. minHeight, never a fixed height: at the largest text the label wraps and
 * the button grows instead of cutting it.
 */
function OutlineButton({ label, onPress, testID }: { label: string; onPress: () => void; testID: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => ({
        minHeight: 56,
        marginTop: 6,
        borderRadius: 16,
        borderWidth: 1.5,
        borderColor: phoneButtonBorder(isLightLook()),
        backgroundColor: 'transparent',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        paddingHorizontal: space.lg,
        paddingVertical: space.sm,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <PhoneMark />
      <Text style={{ flexShrink: 1, fontFamily: type.bodyBold, fontSize: 16, lineHeight: 22, color: color.ink, textAlign: 'center' }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function ConnectGymScreen() {
  const router = useRouter();
  const access = useMemberAccess();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [typing, setTyping] = useState(false);
  // R-878 G5: back from a scanner that could not start, via its "Type a gym code": the code box opens.
  useFocusEffect(
    useCallback(() => {
      if (takeCodeBoxAsk()) setTyping(true);
    }, []),
  );
  const [code, setCode] = useState('');
  const [bad, setBad] = useState(false);
  // The buttons' measured height (first guess until the first layout), so the top part leaves exactly that room.
  const [low, setLow] = useState(220);
  // R-782 G6 (picture tour-20d): the page's own scroll view, so the code box and "Find this gym" can be lifted above the keyboard.
  const page = useRef<ScrollView>(null);
  const seen = useRef(0);
  const onPageLayout = (h: number) => {
    const prev = seen.current;
    seen.current = h;
    if (codeBoxScrollToEnd({ typing, prevHeight: prev, nextHeight: h })) {
      setTimeout(() => page.current?.scrollToEnd({ animated: true }), 60);
    }
  };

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

  // Fill the phone so the buttons sit low, as in the design (Screen scrolls and adds its own top and bottom space).
  const fill = Math.max(0, height - insets.top - insets.bottom - space.lg - space.xxl);
  const link = { fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent, textAlign: 'center' } as const;

  return (
    <Screen scroll={false} noPad>
      <ScrollView
        ref={page}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        onLayout={(e) => onPageLayout(e.nativeEvent.layout.height)}
        contentContainerStyle={{ paddingHorizontal: space.screenX, paddingBottom: space.xxl }}
      >
        <View style={{ minHeight: fill, gap: space.xl, paddingTop: space.xxl, paddingBottom: space.xl }} testID="connect-gym-screen">
          {/* R-782 G5 (picture tour-20b): flexGrow under a minHeight parent did not push the buttons down on Android,
              so the top part gets its own height: the phone minus the buttons' own measured height (design match, tour-20b
              run 46864177094: a fixed 300 left about 150 dp empty under the buttons; the board has them at the bottom). */}
          <View
            style={{
              minHeight: Math.max(260, fill - low - space.xxl - space.xl * 3),
              alignItems: 'center',
              justifyContent: 'center',
              gap: space.lg,
            }}
          >
            <QrMark />
            <WholeWordsText
              accessibilityRole="header"
              style={{ fontFamily: type.display, fontSize: type.size.h1, lineHeight: 34, color: color.ink, textAlign: 'center' }}
            >
              {CONNECT_GYM.title}
            </WholeWordsText>
            <Text
              style={{
                fontFamily: type.body,
                fontSize: 16,
                lineHeight: 24,
                color: color.inkSecondary,
                textAlign: 'center',
                maxWidth: 300,
              }}
            >
              {connectGymLine({ inFreeMonth: access.why === 'trial' })}
            </Text>
          </View>

          <View style={{ gap: space.md }} onLayout={(e) => setLow(Math.ceil(e.nativeEvent.layout.height))}>
            <PrimaryButton label={CONNECT_GYM.scan} icon="camera" onPress={() => router.push('/scan')} testID="connect-gym-button" />
            <Text
              style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 18, color: color.inkMuted, textAlign: 'center' }}
            >
              {CONNECT_GYM.hint}
            </Text>

            <OutlineButton label={CONNECT_GYM.phone} onPress={() => router.push(phoneConnectPath() as never)} testID="connect-gym-phone" />
            <Text
              style={{ fontFamily: type.body, fontSize: type.size.sub, lineHeight: 18, color: color.inkMuted, textAlign: 'center' }}
            >
              {CONNECT_GYM.phoneHint}
            </Text>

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
                hitSlop={8}
                style={{ minHeight: 48, justifyContent: 'center' }}
                testID="connect-gym-set-typing"
              >
                <Text style={link}>{CONNECT_GYM.typeCode}</Text>
              </Pressable>
            )}

            <View style={{ height: 1, backgroundColor: color.border }} />
            <Pressable
              accessibilityRole="button"
              onPress={leave}
              hitSlop={8}
              style={{ minHeight: 48, justifyContent: 'center' }}
              testID="connect-gym-leave"
            >
              <Text style={{ ...link, color: color.inkMuted }}>{CONNECT_GYM.skip}</Text>
            </Pressable>
          </View>
          <BubbleRoom />
        </View>
      </ScrollView>
    </Screen>
  );
}
