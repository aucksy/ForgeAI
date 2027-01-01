/**
 * "Join your gym" with the gym's code (owner report, 17 Oct 2026). Next opens the invite screen for
 * that code, which shows the gym and asks before joining (never automatic). Joining paints the app in
 * the gym's colours (part BR).
 *
 * Release A (A2/A3, docs/ux/MEMBER-APP-MAP.md): the card is the top of the Gym tab's no-gym screen,
 * the one place to join. R-782 (owner, 2 Dec 2026, design approved "Yes, build them", canvas board 2,
 * "One way in"): with `scan` it is the ONLY way in on the Gym tab. One line, the button "Scan the QR code
 * at your gym" (the same name as the connect-your-gym screen), and a "Type a gym code" link that opens
 * the code box. iPhone keeps a line with no "Plus" (everything is open there; Apple 3.1.1).
 * R-1060 (approved onboarding prototype, gymDoor e2): with `scan`, "Verify with my phone number" comes first (Find my
 * gym), with its small line; the scan becomes the second, plainer button; "Type a gym code" stays last.
 */
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';

import { HelpVideoButton } from '@/components/HelpVideoRow';
import { GhostButton, GlassCard, Icon, PrimaryButton } from '@/components/ui';
import { InlineError } from '@/components/ui/InlineError';
import { useAboveKeyboard } from '@/components/ui/useAboveKeyboard';
import { JOIN_CODE_LENGTH, joinCodeFromTyped, joinPathFromSettings } from '@/shop/gym';
import { onIphone } from '@/lib/onIphone';
import { iphonePaymentsLiveHere } from '@/plan/memberPlan';
import { useMemberAccess } from '@/plan/memberPlanStore';
import { CONNECT_GYM, GYM_DOOR, findGymPath, gymDoorLine } from '@/onboarding/connectGym';
import { takeCodeBoxAsk } from '@/shop/scanPoster';
import { shopInputStyle } from '@/shop/ShopParts';
import { color, space, type } from '@/theme/tokens';
import { WholeWordsText } from '@/components/WholeWordsText';

/**
 * `onCodeBox`: this card opened its code box because another screen asked for it; the Gym tab door then keeps it shown.
 * `help` (R-1428): the small video button beside the title; off where another card on the same page has it.
 */
export function JoinGymCard({ scan = false, onCodeBox, help = false }: { scan?: boolean; onCodeBox?: () => void; help?: boolean }) {
  const router = useRouter();
  // R-1405: with Plus for life a gym unlocks nothing and nothing ends with its plan, so the line says neither.
  const gift = useMemberAccess().why === 'gift';
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  // R-782: with `scan`, the code box opens from the "Type a gym code" link.
  const [typing, setTyping] = useState(!scan);
  const room = useAboveKeyboard();
  const boxRef = useRef<TextInput>(null);
  // R-878 G5: back from a scanner that could not start, via its "Type a gym code": the code box opens.
  useFocusEffect(
    useCallback(() => {
      if (!takeCodeBoxAsk()) return;
      setTyping(true);
      onCodeBox?.();
    }, [onCodeBox]),
  );

  const next = (): void => {
    const path = joinPathFromSettings(code);
    if (!path) {
      setError(`The code is ${JOIN_CODE_LENGTH} letters or numbers. Ask at your gym's desk.`);
      return;
    }
    // R-1156: "Next" is tapped with the keyboard open. The box lets go of the cursor, so no keyboard and no room for it stay
    // for the join page (on an iPhone Keyboard.dismiss alone was not enough, SetRow.tsx).
    boxRef.current?.blur();
    Keyboard.dismiss();
    router.push(path);
  };

  // F56 (12 Nov 2026): spoken "Join with this code", not "Find my gym": that is now the Gym tab's other card (find by
  // mobile number), and two buttons with one name confused screen readers and the phone tests (run 43212511204).
  // R-1156: box, error line and button are one part, and the page keeps the whole part above the keyboard.
  const codeBox = (
    <View ref={room.partRef} collapsable={false} onLayout={room.look} style={{ gap: scan ? space.lg : space.md }}>
      <TextInput
        ref={boxRef}
        onFocus={room.onFocus}
        onBlur={room.onBlur}
        value={code}
        onChangeText={(t) => {
          setCode(joinCodeFromTyped(t));
          setError(null);
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        autoComplete="off"
        spellCheck={false}
        autoFocus={scan}
        returnKeyType="go"
        onSubmitEditing={next}
        placeholder={`${JOIN_CODE_LENGTH} letters or numbers`}
        placeholderTextColor={color.inkFaint}
        accessibilityLabel="Gym code"
        accessibilityHint={`The ${JOIN_CODE_LENGTH} letters and numbers your gym gave you`}
        // R-267: the wide code look only for the code itself; the hint in body type fits a large display size.
        style={[shopInputStyle(), code ? { fontFamily: type.monoBold, letterSpacing: 2 } : null]}
      />
      <InlineError message={error} />
      {scan ? (
        <GhostButton label="Next" accessibilityLabel="Join with this code" onPress={next} />
      ) : (
        <PrimaryButton label="Next" accessibilityLabel="Join with this code" onPress={next} testID="join-gym-card-join-with-this-code" />
      )}
    </View>
  );

  if (!scan) {
    return (
      <GlassCard style={{ gap: space.md, backgroundColor: color.surface }}>
        <View style={{ gap: space.xs }}>
          <Text accessibilityRole="header" style={{ fontFamily: type.heading, fontSize: type.size.h3, color: color.ink }}>
            Join your gym
          </Text>
          <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkSecondary, lineHeight: 20 }}>
            Got a code from your gym? Join to check in, order from its shop, and see the app in its colours. Your workouts stay as they are.
          </Text>
        </View>
        {codeBox}
      </GlassCard>
    );
  }

  // Both cards are solid white: GlassCard is see-through, and on Android its shadow shows through as a box
  // inside the card (R-782 G5 picture tour-22).
  // R-782 (approved design, board 2) + R-1060 (prototype e2): icon + heading, one line, Verify with my phone number and
  // its small line, the scan button, then "Type a gym code".
  return (
    <GlassCard style={{ gap: space.lg, backgroundColor: color.surface }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: help ? space.sm : space.md }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: color.accentSoft, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name="dumbbell" size={26} color={color.accent} />
        </View>
        <WholeWordsText accessibilityRole="header" style={{ flex: 1, fontFamily: type.heading, fontSize: 20, lineHeight: 26, color: color.ink }}>
          {GYM_DOOR.title}
        </WholeWordsText>
        {help ? <HelpVideoButton kind="join" spot="door" /> : null}
      </View>
      <Text style={{ fontFamily: type.body, fontSize: type.size.body, color: color.inkSecondary, lineHeight: 22 }}>
        {gymDoorLine(onIphone(), iphonePaymentsLiveHere(), gift)}
      </Text>
      <View style={{ gap: space.sm }}>
        <PrimaryButton label={GYM_DOOR.verify} onPress={() => router.push(findGymPath() as never)} testID="join-gym-card-verify" />
        <Text style={{ fontFamily: type.body, fontSize: type.size.sub, color: color.inkMuted, lineHeight: 20, textAlign: 'center' }}>
          {GYM_DOOR.verifyHint}
        </Text>
      </View>
      <GhostButton label={CONNECT_GYM.scan} icon="camera" onPress={() => router.push('/scan')} testID="join-gym-card-button" />
      {typing ? (
        codeBox
      ) : (
        <Pressable accessibilityRole="button" onPress={() => setTyping(true)} hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }} testID="join-gym-card-set-typing">
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent, textAlign: 'center' }}>
            {CONNECT_GYM.typeCode}
          </Text>
        </Pressable>
      )}
    </GlassCard>
  );
}
