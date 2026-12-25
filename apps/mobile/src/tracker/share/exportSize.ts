/**
 * T155: the size of the shared picture. PURE, imports nothing.
 *
 * react-native-svg's `toDataURL(cb, { width, height })` counts PIXELS on Android and POINTS on iPhone, where
 * the picture comes out at width x height times the screen scale. So the iPhone is asked for the picked size
 * divided by that scale, and the drawing on screen has to be that same size (ShareSheet.tsx).
 */
export interface PictureSize {
  width: number;
  height: number;
}

/** The size to hand to `toDataURL` so the PNG is exactly `picture` in pixels. */
export function exportBox(picture: PictureSize, os: 'ios' | 'android', scale: number): PictureSize {
  if (os === 'android') return { width: picture.width, height: picture.height };
  return { width: picture.width / scale, height: picture.height / scale };
}

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
/** The signature, then the length and name of the IHDR part, which holds the width and height. */
const PNG_START = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52];
/** The height ends at byte 24, which is exactly 32 base64 letters. */
const HEAD_LETTERS = 32;

/** Width and height in pixels from a PNG's own header, or null when the text is not a PNG. */
export function pngSize(base64: string): PictureSize | null {
  // Only the start is read (the whole text is megabytes); the native parts may break it into lines.
  const head = base64.slice(0, HEAD_LETTERS * 2).replace(/\s/g, '').slice(0, HEAD_LETTERS);
  if (head.length < HEAD_LETTERS) return null;
  const bytes: number[] = [];
  for (let i = 0; i < HEAD_LETTERS; i += 4) {
    let four = 0;
    for (let k = 0; k < 4; k++) {
      const six = BASE64.indexOf(head.charAt(i + k));
      if (six < 0) return null;
      four = four * 64 + six;
    }
    bytes.push((four >> 16) & 255, (four >> 8) & 255, four & 255);
  }
  if (PNG_START.some((b, i) => bytes[i] !== b)) return null;
  const read = (at: number): number => bytes.slice(at, at + 4).reduce((n, b) => n * 256 + b, 0);
  return { width: read(16), height: read(20) };
}
