/**
 * R-152 (owner, 28 Oct 2026): scanning the gym's check-in QR is camera only — never "pick a photo
 * from the gallery" (a saved photo or screenshot of the poster would check a member in from home).
 * R-228: "Scan the poster" opens MettleUp's own scanner (expo-camera, live camera, QR only).
 * This guard fails if any check-in / scan code gains a gallery or file path.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { posterRoute } from '@/shop/scanPoster';

const root = resolve(__dirname, '../..');
const read = (p: string) => readFileSync(join(root, p), 'utf8');

/** Every source file of the gym tab and the check-in link screen. */
function files(dir: string): string[] {
  return readdirSync(join(root, dir)).flatMap((n) => {
    const p = `${dir}/${n}`;
    return statSync(join(root, p)).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
}
/**
 * F584: the member may choose a photo of their FACE for the gym desk. These files never read a QR and never check
 * anybody in (the last test below); every other file of the gym tab stays camera only.
 */
const DESK_PHOTO = ['src/shop/DeskPhotoScreen.tsx', 'src/shop/deskPhoto.ts', 'src/shop/deskPhotoSend.ts'];
const SCAN_CODE = [
  ...files('src/shop').filter((f) => !DESK_PHOTO.includes(f)),
  ...files('src/app/c'),
  'src/app/scan.tsx',
  'src/components/settings/JoinGymCard.tsx',
  // 1 Nov 2026: the welcome screen scans the poster too.
  'src/onboarding/components/WelcomeGymCode.tsx',
  'src/onboarding/welcomeGym.ts',
];

/** Ways a picture could come from the gallery or a file instead of the live camera. */
const GALLERY = [
  /expo-image-picker/,
  /launchImageLibrary/,
  /ImagePicker/,
  /expo-document-picker/,
  /scanFromURLAsync/,
  /BarCodeScanner\.scanFromURL/,
  /android\.intent\.action\.(GET_CONTENT|PICK|OPEN_DOCUMENT)/,
  /\bgallery\b/i,
  /photo library/i,
];

describe('R-152: the check-in scan is camera only', () => {
  it('"Scan the poster" uses the live camera scanner, QR codes only, no picture taken', () => {
    // The camera panel is shared by the Gym tab's scanner screen and the welcome screen.
    expect(read('src/shop/ScanPosterScreen.tsx')).toMatch(/<PosterScanner/);
    expect(read('src/onboarding/components/WelcomeGymCode.tsx')).toMatch(/<PosterScanner/);
    const screen = read('src/shop/PosterScanner.tsx');
    expect(screen).toMatch(/<CameraView/);
    expect(screen).toMatch(/barcodeTypes: \['qr'\]/);
    expect(screen).not.toMatch(/takePictureAsync|recordAsync/);
  });

  it('R-228: a scanned gym QR opens check-in or join; anything else opens nothing', () => {
    expect(posterRoute('https://app.mettleup.fit/c/rams01')).toBe('/c/RAMS01');
    expect(posterRoute('https://forgeai.aakashpahuja.in/c/RAMS01')).toBe('/c/RAMS01');
    expect(posterRoute('https://app.mettleup.fit/j/RAMS01')).toBe('/j/RAMS01');
    expect(posterRoute('https://evil.example/c/RAMS01')).toBeNull();
    expect(posterRoute('hello')).toBeNull();
    expect(posterRoute('')).toBeNull();
  });

  it('no check-in or scan code offers the gallery, a file or a saved photo', () => {
    expect(SCAN_CODE.length).toBeGreaterThan(5);
    const hits = SCAN_CODE.flatMap((f) => GALLERY.filter((re) => re.test(read(f))).map((re) => `${f}: ${re}`));
    expect(hits).toEqual([]);
  });

  it('F584: the photo for the desk reads no QR and checks nobody in, and no scan code uses it', () => {
    for (const f of DESK_PHOTO) expect(read(f)).not.toMatch(/PosterScanner|CameraView|posterRoute|barcode|checkIn|apiCheckIn|'\/c\//);
    for (const f of ['src/shop/PosterScanner.tsx', 'src/shop/ScanPosterScreen.tsx', 'src/shop/CheckInScreen.tsx', 'src/shop/scanPoster.ts', 'src/app/scan.tsx', 'src/app/c/[code].tsx']) {
      expect(read(f), f).not.toMatch(/deskPhoto|DeskPhoto/);
    }
  });

  it('the check-in screen is reached only from the poster link, never from a picked picture', () => {
    expect(read('src/app/c/[code].tsx')).not.toMatch(/picker|library|base64|readAsString/i);
  });
});
