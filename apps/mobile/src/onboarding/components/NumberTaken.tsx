/**
 * R-1059 (review J1, J11; decision D18; SPEC numberTaken): "This number is on another account". Shown after a WhatsApp
 * proof when the server says the number is the phone sign-in of ANOTHER MettleUp account. Nothing is joined. Ways on:
 * "Sign in with that account" (only when nothing on this phone belongs to the current account, numberTakenButtons),
 * "Use another number", "Verify later". Never "You are still in <gym>" (D1). Android and iPhone alike.
 */
import { Text, View } from 'react-native';

import { Card, GhostButton, PrimaryButton } from '@/components/ui';
import { WholeWordsText } from '@/components/WholeWordsText';
import { color, space, type } from '@/theme/tokens';

import { GYM_FIRST_WORDS } from '../gymFirst';
import { NUMBER_TAKEN_WORDS as W, type numberTakenButtons } from '../numberTaken';
import { TextLink } from './WelcomeParts';

export interface NumberTakenProps {
  /** The proven number as shown ("+91 98765 43210"). */
  shown: string;
  buttons: ReturnType<typeof numberTakenButtons>;
  onSignIn?: () => void;
  onAnother: () => void;
  onLater: () => void;
}

export function NumberTaken({ shown, buttons, onSignIn, onAnother, onLater }: NumberTakenProps) {
  const body = { fontFamily: type.body, fontSize: type.size.body, lineHeight: 22, color: color.inkSecondary } as const;
  const signIn = buttons.signIn && onSignIn != null;
  return (
    <View style={{ gap: space.lg }} testID="number-taken">
      <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h1, color: color.ink, letterSpacing: -0.5 }}>
        {GYM_FIRST_WORDS.verifyTitle}
      </WholeWordsText>
      <Card style={{ gap: space.md }}>
        <WholeWordsText accessibilityRole="header" style={{ fontFamily: type.display, fontSize: type.size.h2, color: color.ink }}>
          {W.title}
        </WholeWordsText>
        <Text style={body} testID="number-taken-body">
          {W.body(shown)}
        </Text>
        {buttons.moveLine ? (
          <Text style={body} testID="number-taken-move">
            {W.moveLine}
          </Text>
        ) : null}
        {signIn ? <PrimaryButton label={W.signIn} onPress={() => onSignIn?.()} testID="number-taken-sign-in" /> : null}
        {buttons.another && signIn ? <GhostButton label={W.another} onPress={onAnother} testID="number-taken-another" /> : null}
        {buttons.another && !signIn ? <PrimaryButton label={W.another} onPress={onAnother} testID="number-taken-another" /> : null}
      </Card>
      {buttons.later ? (
        <View style={{ alignItems: 'center' }}>
          <TextLink label={W.later} onPress={onLater} testID="number-taken-later" />
        </View>
      ) : null}
    </View>
  );
}
