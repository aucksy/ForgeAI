/**
 * I22 (join-one-journey 8.2): the bar with "Done" over an iPhone's phone-number pad, which has no key that closes it.
 * The same bar as JoinQuiet's. Android draws nothing: its pad has its own key.
 *
 * Put it right after the box, in the SAME branch of the screen: the iPhone ties the bar to its box only at the moment
 * the bar comes on screen (RCTInputAccessoryComponentView.didMoveToWindow), so a box that comes back later without its
 * bar would have none.
 */
import type { ReactElement } from 'react';
import { InputAccessoryView, Keyboard, Platform, Pressable, Text, View } from 'react-native';

import { JOIN_VERIFIED_WORDS } from '@/onboarding/joinVerified';
import { color, space, type } from '@/theme/tokens';

/** The name that ties a box (inputAccessoryViewID) to its bar. One for each box. */
export const doneBarId = (screen: string): string => `done-bar-${screen}`;

export function NumberPadDone({ id }: { id: string }): ReactElement | null {
  if (Platform.OS !== 'ios') return null;
  return (
    <InputAccessoryView nativeID={id}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.border, paddingHorizontal: space.md }}>
        <Pressable onPress={() => Keyboard.dismiss()} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }} testID={`pad-done-${id}`}>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>{JOIN_VERIFIED_WORDS.done}</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}
