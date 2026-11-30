/**
 * R-709 (30 Nov 2026): the one text box every number box in the app types through.
 *
 * A tap that gives the box the cursor selects the whole text, so the first key replaces the old number (owner
 * rule, part USEL, 5 Nov 2026). A tap on a box that already has the cursor is the retap layer's (SetRow, plate
 * calculator); a touch on the box itself never selects, so a drag that scrolls the page from the box cannot
 * select a number the member is typing (code review, 30 Nov 2026). The first key ends that and every key after it
 * is added where the phone put the cursor, however slowly it comes. 3, a pause, 7 = 37.
 *
 * Why not React Native's `selectTextOnFocus`: on Android it selects once, at the box's first layout while it
 * has the cursor, and that layout often comes after the first key, so the next key replaced the first
 * (lib/tapSelect.ts). This box asks for the selection through its own `selection` instead, which React Native
 * keeps sending until the first key, and then asks for none.
 *
 * Same props as TextInput, without `selectTextOnFocus` and `selection` (this box owns them). `value` is required.
 */
import { forwardRef, useRef, useState } from 'react';
import { TextInput, type TextInputProps } from 'react-native';

import { firstKeyText, tapSelection } from '@/lib/tapSelect';

export type TapSelectInputProps = Omit<TextInputProps, 'selectTextOnFocus' | 'selection' | 'value'> & { value: string };

export const TapSelectInput = forwardRef<TextInput, TapSelectInputProps>(function TapSelectInput(
  { value, onChangeText, onFocus, onBlur, ...rest },
  ref,
) {
  // `fresh` is read inside the key handler, which can run before React draws the tap's state.
  const fresh = useRef(false);
  const [whole, setWhole] = useState(false);
  const tapped = (): void => {
    fresh.current = true;
    setWhole(true);
  };
  return (
    <TextInput
      ref={ref}
      {...rest}
      value={value}
      selection={tapSelection(whole, value.length)}
      onFocus={(e) => {
        tapped();
        onFocus?.(e);
      }}
      onBlur={(e) => {
        fresh.current = false;
        setWhole(false);
        onBlur?.(e);
      }}
      onChangeText={(t) => {
        const next = fresh.current ? firstKeyText(value, t) : t;
        fresh.current = false;
        setWhole(false);
        onChangeText?.(next);
      }}
    />
  );
});
