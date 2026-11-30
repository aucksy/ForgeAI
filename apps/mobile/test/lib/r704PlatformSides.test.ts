/**
 * R-704 G3 platform_sides: the help bubble (the round chat button) on iPhone and on Android.
 * The bubble's spot comes from the screen's safe areas (notch, home bar, gesture bar), never from the phone's
 * make. This test sets Platform.OS to 'ios' and to 'android' and checks that, on real screen sizes of each, the
 * whole bubble stays 16 dp from the side, below the top bar and above the bottom bar and the home bar.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterAll, describe, expect, it, vi } from 'vitest';

const fakeRN = vi.hoisted(() => ({ Platform: { OS: 'android' as 'ios' | 'android', select: (o: Record<string, unknown>) => o.default } }));
vi.mock('react-native', () => fakeRN);

const SRC = join(__dirname, '..', '..', 'src');
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8');

type Room = { name: string; width: number; height: number; insetTop: number; insetBottom: number };
const PHONES: Record<'ios' | 'android', Room[]> = {
  ios: [
    { name: 'iPhone 15 (notch, home bar)', width: 393, height: 852, insetTop: 59, insetBottom: 34 },
    { name: 'iPhone 15 Pro Max', width: 430, height: 932, insetTop: 59, insetBottom: 34 },
    { name: 'iPhone SE (no home bar)', width: 375, height: 667, insetTop: 20, insetBottom: 0 },
  ],
  android: [
    { name: 'Pixel, gesture bar', width: 360, height: 760, insetTop: 32, insetBottom: 24 },
    { name: 'Android, 3 buttons', width: 360, height: 740, insetTop: 24, insetBottom: 48 },
  ],
};
const SCREENS = ['/', '/workout', '/settings/look', '/exercise/12'];

afterAll(() => {
  fakeRN.Platform.OS = 'android';
});

for (const os of ['ios', 'android'] as const) {
  describe(`R-704 bubble with Platform.OS '${os}'`, () => {
    it('Platform.OS is set for this side', async () => {
      fakeRN.Platform.OS = os;
      const { Platform } = await import('react-native');
      expect(Platform.OS).toBe(os);
    });

    for (const phone of PHONES[os]) {
      for (const path of SCREENS) {
        it(`${phone.name} on ${path}: whole bubble inside the free band, 16 dp from the side`, async () => {
          fakeRN.Platform.OS = os;
          vi.resetModules();
          const b = await import('@/lib/feedbackButton');
          const room = { ...phone, bottomClear: b.bottomClearFor(path) };
          const { minY, maxY } = b.freeBand(room);
          // There is a real band to move in, even on the small iPhone SE.
          expect(maxY).toBeGreaterThan(minY);
          expect(minY).toBe(phone.insetTop + b.TOP_CLEAR);
          for (const side of ['left', 'right'] as const) {
            for (const y of [0, 0.5, 1]) {
              const at = b.spotToXY({ side, y }, room);
              expect(at.x).toBe(side === 'left' ? b.CORNER_GAP : phone.width - b.CORNER_GAP - b.FEEDBACK_BUTTON_SIZE);
              expect(at.y).toBeGreaterThanOrEqual(phone.insetTop + b.TOP_CLEAR);
              // The bubble's bottom edge stays above the bottom bar and the home bar or gesture bar.
              expect(at.y + b.FEEDBACK_BUTTON_SIZE).toBeLessThanOrEqual(phone.height - phone.insetBottom - room.bottomClear);
            }
          }
          // A drop anywhere comes back inside the band.
          for (const [x, y] of [[-50, -50], [phone.width, phone.height], [phone.width / 2, phone.height / 2]]) {
            const at = b.spotToXY(b.spotFromDrop(x, y, room), room);
            expect(at.y).toBeGreaterThanOrEqual(minY);
            expect(at.y).toBeLessThanOrEqual(maxY);
          }
        });
      }
    }
  });
}

describe('R-704 the bubble has one rule for both phones', () => {
  it('the same screen size and safe areas give the same spot on iPhone and on Android', async () => {
    const room = { width: 393, height: 852, insetTop: 59, insetBottom: 34, bottomClear: 150 };
    const spots: string[] = [];
    for (const os of ['ios', 'android'] as const) {
      fakeRN.Platform.OS = os;
      vi.resetModules();
      const b = await import('@/lib/feedbackButton');
      spots.push(JSON.stringify([b.spotToXY({ side: 'right', y: 1 }, room), b.spotToXY({ side: 'left', y: 0 }, room)]));
    }
    expect(spots[0]).toBe(spots[1]);
  });

  it('the bubble reads the safe areas from the screen, never the phone make', () => {
    const lib = read('lib/feedbackButton.ts');
    const screen = read('components/feedback/FeedbackButton.tsx');
    expect(lib).not.toMatch(/Platform\.OS|Platform\.select/);
    expect(screen).not.toMatch(/Platform\.OS|Platform\.select/);
    expect(screen).toMatch(/useSafeAreaInsets\(\)/);
    expect(screen).toMatch(/insetTop: insets\.top, insetBottom: insets\.bottom/);
  });
});
