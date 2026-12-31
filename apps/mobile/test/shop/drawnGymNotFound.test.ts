/**
 * R-1301: the card "We couldn't find this gym", drawn for real (test/helpers/draw.ts). Before, a test only searched the
 * source text for the line with the address, and no test tapped the buttons. Made-up gym code.
 */
import { createElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ link: null as object | null, went: [] as string[], closed: 0 }));

vi.mock('react-native', async () => (await import('../helpers/draw')).nativePart());
vi.mock('expo-router', () => ({ useRouter: () => ({ replace: (to: string) => void h.went.push(to) }) }));
vi.mock('@/components/ui', async () => (await import('../helpers/draw')).kitPart());
vi.mock('@/shop/gymStore', () => ({ useGymShop: (pick: (s: { link: object | null }) => unknown) => pick({ link: h.link }) }));

import { GymNotFoundCard } from '@/shop/GymNotFoundCard';

import { draw, phone, type Drawn } from '../helpers/draw';

const TITLE = "We couldn't find this gym";

let page: Drawn | null = null;
async function open(code: string | null): Promise<Drawn> {
  page = draw(createElement(GymNotFoundCard, { code, onClose: () => void (h.closed += 1) }));
  await page.settle();
  return page;
}
beforeEach(() => {
  phone.reset();
  Object.assign(h, { link: null, went: [], closed: 0 });
});
afterEach(() => {
  page?.unmount();
  page = null;
});

describe('a code that no gym has', () => {
  it('the code is named, and the address stands under the buttons', async () => {
    expect((await open('ZZZZ99')).words()).toEqual([
      TITLE,
      "No gym has the code ZZZZ99, so scan the poster at your gym or type your gym's code again.",
      'Scan the poster',
      'Type a gym code',
      'If you are sure the code is right, write to contact@mettleup.fit.',
    ]);
  });

  it('no code could be read: the words speak of the poster', async () => {
    expect((await open(null)).words()).toEqual([
      TITLE,
      "Scan the poster at your gym, or type your gym's code.",
      'Scan the poster',
      'Type a gym code',
      'If the poster does not work, write to contact@mettleup.fit.',
    ]);
  });

  it.each([
    ['Scan the poster', '/scan'],
    ['Type a gym code', '/shop'],
  ])('still works: "%s" opens %s', async (button, to) => {
    const p = await open('ZZZZ99');
    await p.tap(button);
    expect(h.went).toEqual([to]);
    expect(h.closed).toBe(0);
  });

  it('still works: a member of a gym gets "Close", which closes the page', async () => {
    h.link = { memberKey: 'k1' };
    const p = await open('ZZZZ99');
    expect(p.words()).not.toContain('Type a gym code');
    await p.tap('Close');
    expect(h.closed).toBe(1);
    expect(h.went).toEqual([]);
  });
});
