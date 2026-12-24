/**
 * F394 (join-one-journey 8.1): the card of a stuck account wait. The test lane has no React Native render and runs only
 * *.test.ts files (vitest.config.ts), so the card, which has no state, is called as a function and its tree is read:
 * the 4 strings, and each button calls its own way on.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { isValidElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ AccessibilityInfo: { announceForAccessibility: vi.fn() }, Text: 'Text', View: 'View' }));
vi.mock('@/components/ui', () => ({ GhostButton: 'GhostButton', PrimaryButton: 'PrimaryButton' }));

import { AccountStuck, SpokenOnce } from '@/onboarding/components/AccountStuck';

type Props = Record<string, unknown> & { children?: ReactNode };

/** Every element of the tree, top to bottom. */
function all(node: ReactNode, out: { type: unknown; props: Props }[] = []): { type: unknown; props: Props }[] {
  if (Array.isArray(node)) for (const n of node) all(n as ReactNode, out);
  else if (isValidElement<Props>(node)) {
    out.push({ type: node.type, props: node.props });
    all(node.props.children, out);
  }
  return out;
}

describe('F394: AccountStuck', () => {
  const onRetry = vi.fn();
  const onSignIn = vi.fn();
  const tree = all(AccountStuck({ onRetry, onSignIn }));
  const byId = (id: string): Props => {
    const e = tree.find((x) => x.props.testID === id);
    expect(e, id).toBeDefined();
    return (e as { props: Props }).props;
  };

  it('shows the 4 strings, the title as a heading', () => {
    expect(byId('welcome-account-stuck')).toBeDefined();
    const texts = tree.filter((x) => x.type === 'Text').map((x) => x.props.children);
    expect(texts).toEqual(["We couldn't open your account", 'Your phone took too long to load it. Try again, or sign in again.']);
    expect(tree.find((x) => x.type === 'Text')?.props.accessibilityRole).toBe('header');
    expect(byId('welcome-account-retry').label).toBe('Try again');
    expect(byId('welcome-account-signin').label).toBe('Sign in again');
  });

  it('a screen reader hears the card only when the card is on screen, never over a join (review, 23 Dec 2026)', () => {
    const spoken = tree.filter((x) => x.type === SpokenOnce).map((x) => x.props.text);
    expect(spoken).toEqual(["We couldn't open your account. Your phone took too long to load it. Try again, or sign in again."]);
    // The welcome knows only that the read is stuck, not which view it draws: it must not speak these words itself.
    const welcome = readFileSync(resolve(__dirname, '../../src/onboarding/components/WelcomeScreen.tsx'), 'utf8');
    expect(welcome).not.toContain('ACCOUNT_WAIT_WORDS');
  });

  it('"Try again" is the main button and only tries again', () => {
    expect(tree.find((x) => x.props.testID === 'welcome-account-retry')?.type).toBe('PrimaryButton');
    (byId('welcome-account-retry').onPress as () => void)();
    expect(onRetry).toHaveBeenCalledTimes(1);
    expect(onSignIn).not.toHaveBeenCalled();
  });

  it('"Sign in again" only goes to the sign-in', () => {
    onRetry.mockClear();
    expect(tree.find((x) => x.props.testID === 'welcome-account-signin')?.type).toBe('GhostButton');
    (byId('welcome-account-signin').onPress as () => void)();
    expect(onSignIn).toHaveBeenCalledTimes(1);
    expect(onRetry).not.toHaveBeenCalled();
  });
});
