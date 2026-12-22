// R-1081 F427 (design D8): the one set of keyboard and autofill hints every phone number box uses, so the
// phone offers the member's own number and the number keypad on every screen. Pure (no react-native import):
// spread it into a TextInput, `<TextInput {...phoneBoxProps()} />`. mobileInput still trims "+91 ..." to 10 digits.
export function phoneBoxProps() {
  return {
    keyboardType: 'phone-pad',
    autoComplete: 'tel',
    textContentType: 'telephoneNumber',
    importantForAutofill: 'yes',
  } as const;
}
