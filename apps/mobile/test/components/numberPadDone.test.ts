/**
 * I22 (join-one-journey 8.2): the "Done" bar over an iPhone's phone-number pad. The test lane has no React Native
 * render, so the part is called as a function (one call = one time on screen) and its tree is read. That every phone box
 * uses it is phoneBox.test.ts; that the bar shows on a real pad is ios-gym-tab-join.yaml.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { createElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ OS: 'ios', closed: 0 }));
vi.mock('react', async (original) => ({
  ...(await original<typeof import('react')>()),
  useState: (first: unknown) => [typeof first === 'function' ? (first as () => unknown)() : first, () => undefined],
}));
vi.mock('react-native', () => ({
  InputAccessoryView: 'InputAccessoryView',
  Keyboard: { dismiss: () => void (phone.closed += 1) },
  Platform: phone,
  Pressable: 'Pressable',
  Text: 'Text',
  View: 'View',
}));

import { WithPadDone } from '@/components/NumberPadDone';

type Props = Record<string, unknown> & { children?: ReactNode };
interface Part {
  type: unknown;
  props: Props;
}

/** Every element of the tree, top to bottom; a part of our own is opened. */
function all(node: ReactNode, out: Part[] = []): Part[] {
  if (Array.isArray(node)) for (const n of node) all(n as ReactNode, out);
  else if (isValidElement<Props>(node)) {
    if (typeof node.type === 'function') return all((node.type as (p: Props) => ReactNode)(node.props), out);
    out.push({ type: node.type, props: node.props });
    all(node.props.children, out);
  }
  return out;
}

/** The box and its bar, one time on screen. */
function open(screen = 'find-gym', testID?: string): Part[] {
  const box = (barId: string | undefined): ReactElement => createElement('TextInput', { inputAccessoryViewID: barId } as object);
  return all(WithPadDone({ screen, ...(testID ? { testID } : {}), children: box }));
}
const boxOf = (tree: Part[]): string => tree.find((x) => x.type === 'TextInput')?.props.inputAccessoryViewID as string;
const barOf = (tree: Part[]): string => tree.find((x) => x.type === 'InputAccessoryView')?.props.nativeID as string;

/**
 * React Native 0.85.3 on the iPhone (RCTTextInputComponentView): one box that is closed and used again. `updateProps`
 * sets the name only when it differs from the last one it was given; `prepareForRecycle` wipes the name, not the memory.
 */
function iphoneBox(): { show: (id: string) => void; close: () => void; name: () => string | null } {
  let last = '';
  let name: string | null = null;
  return {
    show: (id) => {
      if (id !== last) name = id;
      last = id;
    },
    close: () => void (name = null),
    name: () => name,
  };
}

beforeEach(() => {
  phone.OS = 'ios';
  phone.closed = 0;
});

describe('I22: WithPadDone', () => {
  it('iPhone: the box, then one bar with the same name and "Done", which closes the pad', () => {
    const tree = open();
    expect(tree.filter((x) => x.type === 'TextInput' || x.type === 'InputAccessoryView').map((x) => x.type)).toEqual(['TextInput', 'InputAccessoryView']);
    expect(boxOf(tree)).toMatch(/^done-bar-find-gym-/);
    expect(barOf(tree)).toBe(boxOf(tree));
    expect(tree.filter((x) => x.type === 'Text').map((x) => x.props.children)).toEqual(['Done']);
    const button = tree.find((x) => x.props.testID === 'pad-done-done-bar-find-gym');
    expect(button?.type).toBe('Pressable');
    expect(phone.closed).toBe(0);
    (button?.props.onPress as () => void)();
    expect(phone.closed).toBe(1);
  });

  it('Settings, phone sign-in: the number box takes the name of its bar', () => {
    const src = readFileSync(join(__dirname, '..', '..', 'src/components/settings/PhoneBackup.tsx'), 'utf8');
    const held = src.slice(src.indexOf('<WithPadDone screen="phone-backup">'), src.indexOf('</WithPadDone>'));
    expect(held).toContain('testID="phone-backup-number"');
    expect(held).toContain('inputAccessoryViewID={barId}');
  });

  it('the join page keeps its own name for the button', () => {
    expect(open('join-quiet', 'join-quiet-done').some((x) => x.props.testID === 'join-quiet-done')).toBe(true);
  });

  it('the page opened again: the box that React Native uses again still finds its bar (run 51547634224)', () => {
    const box = iphoneBox();
    for (let time = 0; time < 3; time += 1) {
      const tree = open();
      box.show(boxOf(tree));
      expect(box.name(), `time ${time + 1}`).toBe(barOf(tree));
      box.close();
    }
  });

  it('negative: with one fixed name, as before, the second time has no bar', () => {
    const box = iphoneBox();
    box.show('done-bar-find-gym');
    expect(box.name()).toBe('done-bar-find-gym');
    box.close();
    box.show('done-bar-find-gym');
    expect(box.name()).toBeNull();
  });

  it('negative: Android draws the box only, with no name', () => {
    phone.OS = 'android';
    const tree = open();
    expect(tree.map((x) => x.type)).toEqual(['TextInput']);
    expect(boxOf(tree)).toBeUndefined();
  });
});
