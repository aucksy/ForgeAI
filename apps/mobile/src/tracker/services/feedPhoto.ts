/**
 * F153 Gym feed: the small picture of the profile photo that gym mates see: the square in the middle, 160 x 160, JPEG, at most
 * 12,288 bytes. The profile photo itself does not change. Nothing about the place, the time or the camera goes with it.
 */
import type { SaveFormat } from 'expo-image-manipulator';

export const FEED_PHOTO_SIDE = 160;
export const FEED_PHOTO_MAX_BYTES = 12_288;
const JPEG = 'jpeg' as SaveFormat;

/** A native image or its editor: it holds memory until it is released. */
interface Held {
  release?: () => void;
}
interface SmallImage extends Held {
  width: number;
  height: number;
  saveAsync: (o: { format: SaveFormat; compress: number; base64: boolean }) => Promise<{ uri: string; base64?: string }>;
}
interface SmallEditor extends Held {
  crop: (r: { originX: number; originY: number; width: number; height: number }) => SmallEditor;
  resize: (size: { width: number; height: number }) => SmallEditor;
  renderAsync: () => Promise<SmallImage>;
}
export interface FeedPhotoDeps {
  manipulate: (source: string | SmallImage) => SmallEditor;
  /** Deletes the copy that the save leaves in the cache. */
  remove: (uri: string) => Promise<void>;
}

const text = (s: string, from: number, n: number): string => s.slice(from, from + n);

/**
 * A JPEG without its notes: Exif (the place, the time, the phone), XMP, comments and the like. The colour profile stays. null =
 * no whole JPEG. PURE.
 */
export function bareJpeg(base64: string): string | null {
  let s: string;
  try {
    s = atob(base64.replace(/\s/g, ''));
  } catch {
    // quiet: no base64 is no picture.
    return null;
  }
  if (text(s, 0, 2) !== '\xff\xd8') return null;
  let out = '\xff\xd8';
  for (let at = 2; at + 4 <= s.length; ) {
    if (s.charCodeAt(at) !== 0xff) return null;
    const kind = s.charCodeAt(at + 1);
    if (kind === 0xff) {
      at += 1;
      continue;
    }
    // The picture itself: up to its end; what an app put behind the end stays out.
    if (kind === 0xda) {
      const end = s.lastIndexOf('\xff\xd9');
      return end > at ? btoa(out + s.slice(at, end + 2)) : null;
    }
    const size = 2 + s.charCodeAt(at + 2) * 256 + s.charCodeAt(at + 3);
    if (size < 4 || at + size > s.length) return null;
    const note = kind === 0xfe || (kind >= 0xe1 && kind <= 0xef && kind !== 0xee && !(kind === 0xe2 && text(s, at + 4, 11) === 'ICC_PROFILE'));
    if (!note) out += text(s, at, size);
    at += size;
  }
  return null;
}

/** The picture as base64; null = none that is small enough, so the initials show. */
export async function feedPhotoWith(uri: string, d: FeedPhotoDeps): Promise<string | null> {
  const held: Held[] = [];
  const hold = <T extends Held>(x: T): T => {
    held.push(x);
    return x;
  };
  try {
    const whole = await hold(d.manipulate(uri)).renderAsync();
    hold(whole);
    const side = Math.min(whole.width, whole.height);
    const square = { originX: Math.floor((whole.width - side) / 2), originY: Math.floor((whole.height - side) / 2), width: side, height: side };
    const small = await hold(d.manipulate(whole)).crop(square).resize({ width: FEED_PHOTO_SIDE, height: FEED_PHOTO_SIDE }).renderAsync();
    hold(small);
    for (const compress of [0.7, 0.5]) {
      const saved = await small.saveAsync({ format: JPEG, compress, base64: true });
      await d.remove(saved.uri).catch((e: unknown) => console.warn('[feed] the small photo stays in the cache', e));
      const bare = saved.base64 ? bareJpeg(saved.base64) : null;
      if (bare && atob(bare).length <= FEED_PHOTO_MAX_BYTES) return bare;
    }
    return null;
  } finally {
    for (const x of held.reverse()) {
      try {
        x.release?.();
      } catch {
        // quiet: already released.
      }
    }
  }
}
