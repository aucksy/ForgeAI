/**
 * R-1303: "You can change both in Profile" and its button "Open Profile" lead to the page where the goal and the
 * experience are ("Your profile"), not to the Profile tab, which has neither. The card is drawn for real.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { draw, phone, type Drawn } from '../helpers/draw';

const h = vi.hoisted(() => ({ went: [] as string[], mark: 'due' as string }));
vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', async () => {
  const { useEffect } = await import('react');
  return { useRouter: () => ({ push: (to: string) => void h.went.push(to) }), useFocusEffect: (run: () => (() => void) | undefined) => useEffect(run, [run]) };
});
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/db', () => ({ getMeta: async () => h.mark, setMeta: async (_: string, v: string) => void (h.mark = v) }));
vi.mock('@/db/writeQueue', () => ({ enqueueWrite: async (run: () => Promise<unknown>) => run() }));

let card: Drawn | null = null;
beforeEach(() => {
  phone.reset();
  h.went = [];
  h.mark = 'due';
});
afterEach(() => {
  card?.unmount();
  card = null;
});

async function shown(): Promise<Drawn> {
  const { StraightInNoteCard } = await import('@/onboarding/components/StraightInNoteCard');
  card = draw(createElement(StraightInNoteCard));
  await card.settle();
  return card;
}

describe('the note after a member went straight into the gym', () => {
  it('"Open Profile" opens the page with the goal and the experience, and the note is done', async () => {
    const c = await shown();
    expect(c.text()).toContain('You can change both in Profile.');
    await c.tap('straight-in-note-card-open');
    expect(h.went).toEqual(['/edit-profile']);
    expect(h.mark).toBe('done');
    expect(c.text()).toBe('');
  });

  it('still works: "Got it" goes nowhere, and the note is done', async () => {
    const c = await shown();
    await c.tap('straight-in-note-card-close');
    expect(h.went).toEqual([]);
    expect(h.mark).toBe('done');
    expect(c.text()).toBe('');
  });
});
