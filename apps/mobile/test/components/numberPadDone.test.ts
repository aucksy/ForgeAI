/**
 * I22 (join-one-journey 8.2): the "Done" bar over an iPhone's phone-number pad. The test lane has no React Native
 * render, so the bar, which has no state, is called as a function and its tree is read. That every phone box has its
 * bar is phoneBox.test.ts.
 */
import { isValidElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ OS: 'ios', closed: 0 }));
vi.mock('react-native', () => ({
  InputAccessoryView: 'InputAccessoryView',
  Keyboard: { dismiss: () => void (phone.closed += 1) },
  Platform: phone,
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
}));

import { doneBarId, NumberPadDone } from '@/components/NumberPadDone';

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

beforeEach(() => {
  phone.OS = 'ios';
  phone.closed = 0;
});

describe('I22: NumberPadDone', () => {
  it('iPhone: one bar with the box\'s id and "Done", which closes the pad', () => {
    const tree = all(NumberPadDone({ id: doneBarId('find-gym') }));
    expect(tree[0].type).toBe('InputAccessoryView');
    expect(tree[0].props.nativeID).toBe('done-bar-find-gym');
    expect(tree.filter((x) => x.type === 'Text').map((x) => x.props.children)).toEqual(['Done']);
    const button = tree.find((x) => x.props.testID === 'pad-done-done-bar-find-gym');
    expect(button?.type).toBe('Pressable');
    expect(phone.closed).toBe(0);
    (button?.props.onPress as () => void)();
    expect(phone.closed).toBe(1);
  });

  it('negative: Android draws nothing', () => {
    phone.OS = 'android';
    expect(NumberPadDone({ id: doneBarId('find-gym') })).toBeNull();
  });
});
