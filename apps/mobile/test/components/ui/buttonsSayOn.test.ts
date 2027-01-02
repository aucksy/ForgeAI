/**
 * R-1151 (phone part U420, 25 Dec 2026): "Start routine" was off with no exercise and came on with the first one. It
 * looked right, but a screen reader still heard "off": the button gave the phone `undefined` in place of "not off", and
 * the phone then keeps the last answer. So every shared button always says a plain true or false.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Pressable: 'Pressable', Text: 'Text', View: 'View', ActivityIndicator: 'ActivityIndicator', Platform: { OS: 'android' } }));
vi.mock('react-native-reanimated', () => ({
  default: { View: 'AnimatedView' },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (f: () => unknown) => f(),
  useReducedMotion: () => false,
  withSpring: (v: number) => v,
}));
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/components/ui/useReduceMotion', () => ({ useReduceMotion: () => false }));
vi.mock('@/components/ui/Icon', () => ({ Icon: 'Icon' }));

import { GhostButton } from '@/components/ui/GhostButton';
import { PressScale } from '@/components/ui/PressScale';
import { PrimaryButton } from '@/components/ui/PrimaryButton';

type El = { props: { disabled?: boolean; accessibilityState?: { disabled?: boolean; busy?: boolean } } };
const press = (disabled?: boolean): El => PressScale({ children: null, onPress: () => undefined, disabled }) as unknown as El;
const ghost = (p: { disabled?: boolean; loading?: boolean }): El => GhostButton({ label: 'Start routine', onPress: () => undefined, ...p }) as unknown as El;

describe('a button that comes on says so to the phone', () => {
  it('the case of the phone test: off with no exercise, then a plain "not off", never undefined', () => {
    expect(ghost({ disabled: true }).props.disabled).toBe(true);
    expect(ghost({ disabled: false }).props.disabled).toBe(false);
  });

  it('every button built on the shared touch part: no word about off = not off', () => {
    expect(press().props.disabled).toBe(false);
    expect(press(false).props.disabled).toBe(false);
  });

  it('negative: off stays off, and at work is off and busy', () => {
    expect(press(true).props.disabled).toBe(true);
    expect(press(true).props.accessibilityState?.disabled).toBe(true);
    expect(ghost({ loading: true }).props.disabled).toBe(true);
    expect(ghost({ loading: true }).props.accessibilityState?.busy).toBe(true);
  });

  // F690 (2 Jan 2027): after a wait the phone kept "busy", and a screen reader said only that word and not the button's name.
  it('the wait is over: each button says a plain "not busy", never nothing', () => {
    const main = (loading?: boolean): El => PrimaryButton({ label: 'Join', onPress: () => undefined, loading }) as unknown as El;
    for (const b of [main(), main(false), ghost({}), ghost({ loading: false })]) expect(b.props.accessibilityState?.busy).toBe(false);
    expect(main(true).props.accessibilityState?.busy).toBe(true);
  });

  it('no button in the app takes its "busy" away without a word', () => {
    const src = join(__dirname, '../../../src');
    const bad = (readdirSync(src, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && /busy: true \} : undefined/.test(readFileSync(join(src, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
