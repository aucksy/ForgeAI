/**
 * I22 (join-one-journey 8.2): the bar with "Done" over an iPhone's phone-number pad, which has no key that closes it.
 * Android draws nothing: its pad has its own key.
 *
 *   <WithPadDone screen="find-gym">{(barId) => (the TextInput, with inputAccessoryViewID={barId})}</WithPadDone>
 *
 * It holds the box and its bar together, because the iPhone ties them by a name, and only at the moment the bar comes on
 * screen (RCTInputAccessoryComponentView.didMoveToWindow).
 *
 * Each box that comes on screen gets a NEW name. React Native keeps a closed box and uses it again for the next one: it
 * wipes the name on the iPhone's own box but still remembers the old one (RCTTextInputComponentView.prepareForRecycle,
 * 0.85.3), so a next box with the SAME name never gets it back, and its bar finds no box. That was Find my gym, opened
 * for the second time (iPhone run 51547634224).
 */
import { useState, type ReactElement } from 'react';
import { InputAccessoryView, Keyboard, Platform, Pressable, Text, View } from 'react-native';

import { JOIN_VERIFIED_WORDS } from '@/onboarding/joinVerified';
import { color, space, type } from '@/theme/tokens';

/** Starts at the clock, so a name is new also after the app's code restarts inside the same open app. */
let boxes = Date.now();

/** A name that no box had before. */
export function newBarId(screen: string): string {
  boxes += 1;
  return `done-bar-${screen}-${boxes}`;
}

function NumberPadDone({ id, testID }: { id: string; testID: string }): ReactElement {
  return (
    <InputAccessoryView nativeID={id}>
      <View style={{ flexDirection: 'row', justifyContent: 'flex-end', backgroundColor: color.surface, borderTopWidth: 1, borderTopColor: color.border, paddingHorizontal: space.md }}>
        <Pressable onPress={() => Keyboard.dismiss()} accessibilityRole="button" hitSlop={8} style={{ minHeight: 44, justifyContent: 'center' }} testID={testID}>
          <Text style={{ fontFamily: type.bodySemi, fontSize: type.size.body, color: color.accent }}>{JOIN_VERIFIED_WORDS.done}</Text>
        </Pressable>
      </View>
    </InputAccessoryView>
  );
}

export function WithPadDone({
  screen,
  testID = `pad-done-done-bar-${screen}`,
  children,
}: {
  screen: string;
  /** Of the "Done" button. */
  testID?: string;
  /** The box; it takes `barId` as its inputAccessoryViewID (undefined on Android). */
  children: (barId: string | undefined) => ReactElement;
}): ReactElement {
  const [barId] = useState(() => newBarId(screen));
  if (Platform.OS !== 'ios') return children(undefined);
  return (
    <>
      {children(barId)}
      <NumberPadDone id={barId} testID={testID} />
    </>
  );
}
