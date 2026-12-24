/**
 * R-1081 F427 (design D8, task 1.6): the owner's phone did not offer his own number in the Gym tab phone box.
 * Every phone box now spreads one helper, phoneBoxProps() (phone keypad + "tel" autofill on Android and iPhone),
 * and every first, last or full name box tells the phone which name to offer. Pure test: it reads the screens'
 * source (the phone lane has no React Native render, build note 1); each screen is proven on a phone by UAT 5.1.
 * Scenarios: "Gym tab phone box (owner's case F427)", "autofill pastes +91".
 */
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { mobileInput } from '@forgeai/theme';
import { describe, expect, it } from 'vitest';

import { phoneBoxProps } from '@/components/phoneBox';

const SRC = path.resolve(__dirname, '../../src');

interface Box {
  file: string;
  line: number;
  props: string;
}

/** Every `<TextInput ... />` in one file's text, with the text of its props. */
function textInputsIn(file: string, text: string): Box[] {
  const out: Box[] = [];
  const re = /<TextInput\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const end = text.indexOf('/>', m.index);
    out.push({ file, line: text.slice(0, m.index).split('\n').length, props: text.slice(m.index, end) });
  }
  return out;
}

/** Every `<TextInput ... />` in every .tsx under src/. */
function allTextInputs(): Box[] {
  const files = (readdirSync(SRC, { recursive: true }) as string[])
    .map((f) => f.split('\\').join('/'))
    .filter((f) => f.endsWith('.tsx'));
  return files.flatMap((file) => textInputsIn(file, readFileSync(path.join(SRC, file), 'utf8')));
}

/** The values of the props a reader or a test sees: placeholder, accessibilityLabel, label, testID. */
function namingProps(props: string): string {
  const out: string[] = [];
  const re = /\b(placeholder|accessibilityLabel|label|testID)=(\{[^\n]*|"[^"]*")/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(props))) out.push(m[2]);
  return out.join(' ');
}

// A person's first, last or full name (not a routine, folder or exercise name).
const PERSON_NAME = /first ?name|last ?name|full ?name|your name|first and last|"Name"|firstLabel|lastLabel|firstHint|lastHint|\.nameLabel|\.nameHint|\.namePlaceholder|-name"|-first"|-last"/i;
// A routine, folder or exercise name box is never a person's name, even when its testID ends in "-name" (F438's
// "finish-routine-name" on the workout summary; run 50343057353).
const NOT_PERSON = /routine|folder|exercise/i;
const isNameBox = (b: Box): boolean => PERSON_NAME.test(namingProps(b.props)) && !NOT_PERSON.test(namingProps(b.props));

// A phone box: the phone keypad, the helper, or a label naming a phone or mobile number (the name box on the
// phone sign-in screen, testID "welcome-phone-name", is a name box, not a phone box).
const isPhoneBox = (b: Box): boolean =>
  b.props.includes('phone-pad') ||
  b.props.includes('phoneBoxProps()') ||
  (!isNameBox(b) && /phone|mobile|-number"/i.test(namingProps(b.props)));

const where = (b: Box): string => `${b.file}:${b.line}`;

describe('R-1081 F427: phoneBoxProps', () => {
  it('gives the phone keypad and the "tel" autofill on Android and iPhone', () => {
    expect(phoneBoxProps()).toEqual({
      keyboardType: 'phone-pad',
      autoComplete: 'tel',
      textContentType: 'telephoneNumber',
      importantForAutofill: 'yes',
    });
  });
});

describe('R-1081 F427: every phone box in the app uses phoneBoxProps()', () => {
  const boxes = allTextInputs();
  const phones = boxes.filter(isPhoneBox);

  it('finds the phone boxes (the scan itself works)', () => {
    // find-gym, PhoneBackup, JoinQuiet, WelcomePhone, WelcomeScreen, CheckInScreen, StaffDoorCard, VerifyMembership.
    expect(phones.length).toBeGreaterThanOrEqual(8);
  });

  it('each phone TextInput spreads phoneBoxProps() and sets no keyboard or autofill hint of its own', () => {
    const bad = phones
      .filter((b) => !b.props.includes('{...phoneBoxProps()}') || /\b(keyboardType|autoComplete|textContentType|importantForAutofill)=/.test(b.props))
      .map(where);
    expect(bad).toEqual([]);
  });

  it("Profile's mobile number box (drawn by its box() helper) uses phoneBoxProps() too", () => {
    const text = readFileSync(path.join(SRC, 'components/settings/ProfileCard.tsx'), 'utf8');
    const start = text.indexOf("box('phone'");
    expect(start).toBeGreaterThan(0);
    const call = text.slice(start, text.indexOf('})', start));
    expect(call).toContain('...phoneBoxProps()');
    expect(call).not.toMatch(/\b(keyboardType|autoComplete|textContentType):/);
  });
});

/** I22: the id a phone box gives its "Done" bar, as written in the code: `inputAccessoryViewID={Platform.OS === 'ios' ? ID : undefined}`. */
const barIdOf = (props: string): string | null => /inputAccessoryViewID(?:=\{|: )Platform\.OS === 'ios' \? (.+?) : undefined/.exec(props)?.[1] ?? null;

/** What is wrong with a phone box's "Done" bar in its own file, or null. */
function doneBarFault(props: string, text: string): string | null {
  const id = barIdOf(props);
  if (!id) return 'the box names no Done bar';
  const bars = text.split(`<NumberPadDone id={${id}} />`).length - 1 + (text.split(`<InputAccessoryView nativeID={${id}}>`).length - 1);
  if (bars !== 1) return `${bars} Done bars for this box`;
  // An iPhone ties a bar to its box only when the bar comes on screen, so the two must come and go together
  // ("Start again"): the branch of the box does not end between the box and its bar.
  const from = text.indexOf(`inputAccessoryViewID={Platform.OS === 'ios' ? ${id} : undefined}`);
  if (from < 0) return null; // Profile hands the props over by its box() helper: one card, no branch
  const bar = Math.max(text.indexOf(`<NumberPadDone id={${id}} />`), text.indexOf(`<InputAccessoryView nativeID={${id}}>`));
  let depth = 0;
  for (const [t] of text.slice(from, bar).matchAll(/\? \(|\) : null\}|\) : \(/g)) {
    if (t === '? (') depth += 1;
    else if (depth === 0) return 'the Done bar is in another branch than its box';
    else if (t === ') : null}') depth -= 1;
  }
  return null;
}

describe('I22: every phone box has a "Done" bar on an iPhone (its number pad has no key that closes it)', () => {
  const read = (file: string): string => readFileSync(path.join(SRC, file), 'utf8');
  const phones = allTextInputs().filter(isPhoneBox);
  const profile = read('components/settings/ProfileCard.tsx');
  const profileBox = profile.slice(profile.indexOf("box('phone'"), profile.indexOf('})', profile.indexOf("box('phone'")));

  it('each phone TextInput names its own bar, and its file draws that bar once', () => {
    const bad = phones.flatMap((b) => {
      const fault = doneBarFault(b.props, read(b.file));
      return fault ? [`${where(b)}: ${fault}`] : [];
    });
    expect(bad).toEqual([]);
  });

  it("Profile's mobile number box (drawn by its box() helper) has its bar too", () => {
    expect(profileBox).toContain('...phoneBoxProps()');
    expect(doneBarFault(profileBox, profile)).toBeNull();
  });

  it('no two boxes share a bar: the iPhone gives a bar to the first box with its id', () => {
    const ids = [...phones.map((b) => barIdOf(b.props)), barIdOf(profileBox)];
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('negative: a new phone box without a Done bar is caught', () => {
    const fault = (text: string): string | null => {
      const [b] = textInputsIn('new.tsx', text).filter(isPhoneBox);
      return doneBarFault(b.props, text);
    };
    const named = "<TextInput {...phoneBoxProps()} inputAccessoryViewID={Platform.OS === 'ios' ? doneBarId('new') : undefined} />";
    expect(fault('<TextInput {...phoneBoxProps()} />')).toBe('the box names no Done bar');
    expect(fault('<TextInput keyboardType="phone-pad" />')).toBe('the box names no Done bar');
    expect(fault(named)).toBe('0 Done bars for this box');
    expect(fault(`${named}<NumberPadDone id={doneBarId('other')} />`)).toBe('0 Done bars for this box');
    expect(fault(`${named}<NumberPadDone id={doneBarId('new')} />`)).toBeNull();
    // The place that the plan named first: at the root of the screen, after the branch of the box has ended.
    expect(fault(`{open ? (${named}) : null}<NumberPadDone id={doneBarId('new')} />`)).toBe('the Done bar is in another branch than its box');
    expect(fault(`{open ? (${named}{error ? (<Text />) : null}<NumberPadDone id={doneBarId('new')} />) : null}`)).toBeNull();
  });
});

describe('R-1081 F427: every first, last or full name box tells the phone which name to offer', () => {
  const names = allTextInputs().filter(isNameBox);

  it('finds the name boxes (the scan itself works)', () => {
    const files = new Set(names.map((b) => b.file));
    for (const f of [
      'app/find-gym.tsx',
      'app/edit-profile.tsx',
      'app/import/index.tsx',
      'onboarding/components/WelcomeScreen.tsx',
      'onboarding/components/WelcomePhone.tsx',
      'onboarding/components/GymFirstJoin.tsx',
      'onboarding/components/JoinQuiet.tsx',
      'shop/InviteScreen.tsx',
    ]) {
      expect(files.has(f), f).toBe(true);
    }
  });

  it('each name TextInput has autoComplete and textContentType', () => {
    const bad = names.filter((b) => !/\bautoComplete=/.test(b.props) || !/\btextContentType=/.test(b.props)).map(where);
    expect(bad).toEqual([]);
  });

  it('first names offer the given name, last names the family name, one-box names the full name', () => {
    for (const b of names) {
      const hint = /autoComplete="([^"]*)"/.exec(b.props)?.[1];
      const ios = /textContentType="([^"]*)"/.exec(b.props)?.[1];
      const pair = `${hint}/${ios}`;
      expect(['given-name/givenName', 'family-name/familyName', 'name/name'], where(b)).toContain(pair);
    }
  });

  it("the cloud sign-up's name field passes name/name to its TextInput", () => {
    const text = readFileSync(path.join(SRC, 'components/settings/CloudCard.tsx'), 'utf8');
    expect(text).toContain('autoComplete={props.autoComplete}');
    expect(text).toContain('textContentType={props.textContentType}');
    expect(text).toMatch(/label="Your name \(optional\)"[^\n]*autoComplete="name" textContentType="name"/);
  });
});

describe("R-1081 F427: autofill pastes the member's own number with +91", () => {
  it('"+91 98765 43210" becomes the 10 digits 9876543210', () => {
    expect(mobileInput('', '+91 98765 43210')).toBe('9876543210');
  });
});
