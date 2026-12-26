/**
 * R-228: MettleUp's own QR scanner for the gym poster (and an invite QR). Live camera only (R-152):
 * no photo is taken or saved, and nothing is read from a saved picture. The first gym QR it sees opens the
 * check-in (or join) screen in its place; any other QR says so and scanning goes on.
 * The camera panel is PosterScanner (shared with the welcome screen); the words and the routing are in
 * scanPoster.ts (tested); this file only routes and lays out the screen.
 */
import { useRouter } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { Screen } from '@/components/ui';

import { scanToJoinWords } from './findGym';
import { useGymShop } from './gymStore';
import { PosterScanner, type ScannerWords } from './PosterScanner';
import { askForCodeBox, posterRoute, SCAN_WORDS, scannerNoCamera } from './scanPoster';
import { leave } from './ShopParts';
import { BubbleRoom } from '@/components/BubbleRoom';

export function ScanPosterScreen() {
  const router = useRouter();
  const close = useCallback(() => leave(router, '/shop'), [router]);
  // R-878 G5: in a gym = the scanner was opened to check in (the desk is the way); no gym = to join (type the code).
  const inGym = useGymShop((s) => s.link != null);
  const noCamera = scannerNoCamera(inGym);
  // K3: with no gym she scans to join: join words, and "Type a gym code" on every card that has no live camera.
  const words = useMemo<ScannerWords>(
    () => ({
      ...(scanToJoinWords(inGym) ?? { asking: SCAN_WORDS.asking, refused: SCAN_WORDS.asking, camOff: SCAN_WORDS.camOff }),
      noCamera: noCamera.line,
    }),
    [inGym, noCamera.line],
  );
  const typeCode = useCallback(() => {
    // join-one-journey B1: the Gym tab has the code box. Not "back": Find my gym opens this scanner in its own place, so
    // the page under it can be another one.
    askForCodeBox(inGym);
    router.replace('/shop');
  }, [router, inGym]);

  const onRead = useCallback(
    (data: string): boolean => {
      const to = posterRoute(data);
      if (!to) return false;
      router.replace(to);
      return true;
    },
    [router],
  );

  return (
    <Screen title={SCAN_WORDS.title} onBack={close}>
      <PosterScanner
        onRead={onRead}
        onClose={close}
        words={words}
        noCameraAction={noCamera.typeCode ? { label: SCAN_WORDS.typeCode, onPress: typeCode } : undefined}
      />
      <BubbleRoom />
    </Screen>
  );
}
