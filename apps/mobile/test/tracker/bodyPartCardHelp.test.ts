/**
 * R-1428: the small help video button on the body-part card, in each of its forms, drawn for real (test/helpers/draw.ts). Found by
 * the code review of 31 Dec 2026: the slim card (she follows a plan, or her trainer sent one) never drew the button.
 */
import { createElement } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('@/components/ui', async () => {
  const { createContext } = await import('react');
  return { ...(await import('../helpers/draw')).kitPart(), ScreenReveal: createContext(null) };
});
vi.mock('@/lib/haptics', () => ({ tap: () => undefined }));
vi.mock('@/tracker/components/BodyPartArt', () => ({ BodyPartArt: () => null }));
vi.mock('@/tracker/store/trackerPrefsStore', async () => ({ useTrackerPrefs: await (await import('../helpers/draw')).storePart({ bodyFigure: 'male' }) }));

import { BodyPartCard } from '@/tracker/components/BodyPartCard';

import { draw } from '../helpers/draw';

const none = (): void => undefined;
const card = (size: 'full' | 'short' | 'slim', played: string[], help = true) =>
  draw(
    createElement(BodyPartCard, {
      size,
      onNext: none,
      onStartEmpty: none,
      help: help ? createElement('Pressable' as never, { testID: 'help-video', onPress: () => void played.push(size) } as never) : null,
    }),
  );

describe('the help video button on the body-part card', () => {
  it.each(['full', 'short', 'slim'] as const)('%s: it is there, and a tap opens the video', async (size) => {
    const played: string[] = [];
    const p = card(size, played);
    expect(p.has('help-video')).toBe(true);
    await p.tap('help-video');
    expect(played).toEqual([size]);
  });
  it('slim: a tap on it does not open the card; a tap on the row does, and the button stays', async () => {
    const p = card('slim', []);
    await p.tap('help-video');
    expect(p.has('body-part-next')).toBe(false);
    await p.tap('body-part-slim');
    expect(p.has('body-part-next')).toBe(true);
    expect(p.has('help-video')).toBe(true);
  });
  it('she has finished a workout: no button, and the row works as before', async () => {
    const p = card('slim', [], false);
    expect(p.has('help-video')).toBe(false);
    await p.tap('body-part-slim');
    expect(p.has('body-part-next')).toBe(true);
  });
});
