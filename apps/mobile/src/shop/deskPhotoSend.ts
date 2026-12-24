/**
 * R-1135 (F584, desk-ask-photo): the phone's side of "Add your photo": the camera and the gallery, our own small copy
 * (320 x 320, nothing but the picture in it), the send, and the clean-up. Our copy lives in the app's cache only while
 * the page is open (design D14): nothing is kept on the phone, and no backup copies the cache. The rules and the words:
 * deskPhoto.ts. Each phone call is a stand-in in the tests (`deskPhotoKit`).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import { ImageManipulator, type SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { isCameraMissing, photoCameraMissing } from '@/lib/cameraCheck';
import { launchFor, takePendingPick } from '@/lib/pendingPick';
import { reportCaught } from '@/lib/reportCaught';
import { SHARE_FOLDER } from '@/lib/tempPictures';
import { uuid } from '@/lib/uuid';
import { isQaJoinProofBuild, isQaPlanBuild } from '@/plan/memberPlanStore';

import { deskPhotoDue, deskPhotoKey, type DeskPhotoAnswer, type DeskPhotoNext } from './deskPhoto';
import type { AskDeskAnswer } from './frontDesk';
import { apiRemoveDeskPhoto, apiSendDeskPhoto } from './gymApi';
import { useGymShop } from './gymStore';
import { cleanJpeg } from './jpegClean';

/** Which request the page was shown for: `<member id>|<the time of the first ask>` (design D4; not in the backup). */
export const DESK_PHOTO_SHOWN_KEY = 'mettleup.deskPhotoShown';
/** Design D7: the side of our square copy, its JPEG qualities (the second only when the first is too big), its limit. */
export const DESK_PHOTO_SIDE = 320;
const QUALITIES = [0.7, 0.5] as const;
export const DESK_PHOTO_MAX_BYTES = 58_000;
/** S2 "Getting your photo ready…" ends after this long (a slow phone draws two pictures one after the other). */
const PREPARE_MS = 20_000;

export type DeskPhotoHow = 'camera' | 'gallery';
export type DeskPhotoPick = { kind: 'photo'; uri: string } | { kind: 'closed' | 'cameraRefused' | 'noCamera' | 'galleryFailed' | 'cannotUse' };

/** What the page touches on the phone; a stand-in in the tests. */
export interface DeskPhotoDeps {
  /** The app's cache folder, ending in "/". */
  cacheDir: () => string | null;
  /** Ask for the camera; true = allowed. */
  askCamera: () => Promise<boolean>;
  cameraMissing: () => boolean;
  /** The phone's camera or gallery, with its own square crop page. */
  launch: (how: DeskPhotoHow) => Promise<{ canceled: boolean; assets?: { uri: string }[] | null }>;
  /** A new square JPEG of this picture in the cache (the upright picture, no notes); gives the new file. */
  draw: (from: string, quality: number) => Promise<string>;
  read: (uri: string) => Promise<string>;
  write: (uri: string, base64: string) => Promise<void>;
  mkdir: (dir: string) => Promise<void>;
  remove: (uri: string) => Promise<void>;
  /** The file that Android left behind when it closed the app behind the camera; its note is gone after this. */
  leftBehind: () => Promise<{ uri: string } | null>;
  memberKey: () => string | null;
  send: (key: string, jpeg: string) => Promise<DeskPhotoAnswer>;
  unsend: (key: string) => Promise<DeskPhotoAnswer>;
  /** Which request the page was shown for, and the note of it. */
  shown: () => Promise<string | null>;
  keepShown: (value: string) => Promise<void>;
  report: (where: string, e: unknown) => void;
  newId: () => string;
  prepareMs: number;
}

export interface DeskPhotoKit {
  afterAsk: (answer: AskDeskAnswer, memberId: string, adult: boolean) => Promise<DeskPhotoNext | null>;
  markShown: (next: DeskPhotoNext) => Promise<void>;
  pick: (how: DeskPhotoHow, onGot?: () => void) => Promise<DeskPhotoPick>;
  send: () => Promise<DeskPhotoAnswer>;
  removeSent: () => Promise<DeskPhotoAnswer>;
  clear: () => Promise<void>;
}

export function deskPhotoKit(d: DeskPhotoDeps): DeskPhotoKit {
  /** Our copy, shown on the page and sent; null = none. */
  let copy: string | null = null;
  /** Counts up at each pick and each clean-up: a copy that is ready too late is deleted, never shown. */
  let turn = 0;
  let sending: { uri: string; answer: Promise<DeskPhotoAnswer> } | null = null;
  /** The last call to the server: a send and a remove never overlap. */
  let calls: Promise<unknown> = Promise.resolve();

  const folder = (): string | null => {
    const cache = d.cacheDir();
    return cache ? `${cache}${SHARE_FOLDER}desk-photo/` : null;
  };
  const drop = (uri: string): Promise<void> => d.remove(uri).catch((e: unknown) => d.report('desk-photo/delete-file', e));
  /** The camera's or gallery's own file goes, but only inside the app's cache: never a photo of the member. */
  const dropPicked = async (uri: string): Promise<void> => {
    const cache = d.cacheDir();
    if (cache && uri.startsWith(cache) && !uri.includes('/../')) await drop(uri);
  };
  const inLine = <T>(job: () => Promise<T>): Promise<T> => {
    const run = calls.then(job, job);
    // Only the order of the calls: who asked gets the failure from `run`.
    calls = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };

  /** The picked picture as our small copy, or null when it cannot be one (not a picture, too big). */
  async function prepare(from: string, mine: number, at: (step: string) => void): Promise<string | null> {
    at('folder');
    const dir = folder();
    if (!dir) throw new Error('no cache folder');
    let small: ReturnType<typeof cleanJpeg> = null;
    for (const quality of QUALITIES) {
      at(`draw ${quality}`);
      const drawn = await d.draw(from, quality);
      at(`read ${quality}`);
      try {
        small = cleanJpeg(await d.read(drawn));
      } finally {
        await dropPicked(drawn);
      }
      if (!small || small.bytes <= DESK_PHOTO_MAX_BYTES) break;
    }
    if (!small) throw new Error('the drawn picture is not a whole JPEG');
    if (small.bytes > DESK_PHOTO_MAX_BYTES) throw new Error(`the drawn picture is too big: ${small.bytes} bytes`);
    at('save');
    await d.mkdir(dir);
    // A new name each time: the phone keeps a drawn picture in memory by its name.
    const to = `${dir}${d.newId()}.jpg`;
    await d.write(to, small.base64);
    if (turn !== mine) {
      await drop(to);
      return null;
    }
    const before = copy;
    copy = to;
    if (before) await drop(before);
    // The size only (task D3 reads it on the cloud phones); never a name or the picture.
    console.log(`[desk-photo] ${DESK_PHOTO_SIDE}x${DESK_PHOTO_SIDE}, ${small.bytes} bytes`);
    return to;
  }

  return {
    async afterAsk(answer, memberId, adult) {
      // Most answers open no page: then the phone's store is not read.
      if (!deskPhotoDue(answer, adult, memberId, null)) return null;
      try {
        return deskPhotoDue(answer, adult, memberId, await d.shown());
      } catch (e) {
        // Not known if she saw it: the card on the Gym tab is the way, so she is never asked two times.
        d.report('desk-photo/read-shown', e);
        return null;
      }
    },

    async markShown(next) {
      await d.keepShown(deskPhotoKey(next)).catch((e: unknown) => d.report('desk-photo/keep-shown', e));
    },

    async pick(how, onGot) {
      const mine = ++turn;
      let picked: string | null = null;
      try {
        if (how === 'camera') {
          if (!(await d.askCamera())) return { kind: 'cameraRefused' };
          if (d.cameraMissing()) return { kind: 'noCamera' };
        }
        const r = await d.launch(how);
        picked = r.canceled ? null : (r.assets?.[0]?.uri ?? null);
      } catch (e) {
        if (how === 'camera' && isCameraMissing(e)) return { kind: 'noCamera' };
        d.report(`desk-photo/${how}`, e);
        return { kind: how === 'gallery' ? 'galleryFailed' : 'cannotUse' };
      }
      if (!picked) return { kind: 'closed' };
      const from = picked;
      if (turn !== mine) {
        await dropPicked(from);
        return { kind: 'closed' };
      }
      onGot?.();
      // The step only, for the report when it fails or takes too long; never a name, a file or the picture.
      let step = 'start';
      let timer: ReturnType<typeof setTimeout> | undefined;
      const slow = new Promise<null>((done) => {
        timer = setTimeout(() => {
          if (turn === mine) {
            turn += 1;
            d.report('desk-photo/too-slow', new Error(`not ready after ${d.prepareMs} ms, at: ${step}`));
          }
          done(null);
        }, d.prepareMs);
      });
      const ready = prepare(from, mine, (s) => (step = s))
        .catch((e: unknown) => {
          d.report(`desk-photo/prepare (${step})`, e);
          return null;
        })
        .finally(() => dropPicked(from));
      const uri = await Promise.race([ready, slow]);
      if (timer) clearTimeout(timer);
      return uri ? { kind: 'photo', uri } : { kind: 'cannotUse' };
    },

    send() {
      const uri = copy;
      if (!uri) return Promise.resolve({ ok: false, problem: 'NO_FILE' });
      // A second tap while this photo is on its way waits for the same answer.
      if (sending && sending.uri === uri) return sending.answer;
      const answer = inLine(async (): Promise<DeskPhotoAnswer> => {
        const key = d.memberKey();
        if (!key) return { ok: false, problem: 'NO_GYM' };
        let jpeg: string;
        try {
          jpeg = await d.read(uri);
        } catch (e) {
          d.report('desk-photo/read-copy', e);
          return { ok: false, problem: 'NO_FILE' };
        }
        return d.send(key, jpeg);
      });
      const now = { uri, answer };
      sending = now;
      const over = (): void => {
        if (sending === now) sending = null;
      };
      answer.then(over, over);
      return answer;
    },

    removeSent() {
      return inLine(async (): Promise<DeskPhotoAnswer> => {
        const key = d.memberKey();
        return key ? d.unsend(key) : { ok: false, problem: 'NO_GYM' };
      });
    },

    async clear() {
      turn += 1;
      copy = null;
      const dir = folder();
      try {
        if (dir) await d.remove(dir);
      } finally {
        const left = await d.leftBehind();
        if (left) await dropPicked(left.uri);
      }
    },
  };
}

// ------------------------------------------------------------------ the phone

/** `SaveFormat.JPEG` (its value; the enum object itself is native-only). */
const JPEG = 'jpeg' as SaveFormat;

/** The largest square in the middle of a picture. PURE. */
export function middleSquare(width: number, height: number): { originX: number; originY: number; width: number; height: number } {
  const side = Math.min(width, height);
  return { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 2), width: side, height: side };
}

interface Held {
  release?: () => void;
}
interface DrawnImage extends Held {
  width: number;
  height: number;
  saveAsync: (o: { format: SaveFormat; compress: number }) => Promise<{ uri: string }>;
}
interface DrawContext extends Held {
  crop: (box: { originX: number; originY: number; width: number; height: number }) => DrawContext;
  resize: (size: { width: number; height: number }) => DrawContext;
  renderAsync: () => Promise<DrawnImage>;
}

/**
 * A new square JPEG of a picture. The phone's own reader gives the picture upright (a photo that was taken sideways is
 * turned first), then the middle square is cut out and made small; the new file has no notes of the old one.
 */
export async function drawSquareWith(from: string, quality: number, manipulate: (source: string | DrawnImage) => DrawContext): Promise<string> {
  const held: Held[] = [];
  try {
    const source = manipulate(from);
    held.push(source);
    const upright = await source.renderAsync();
    held.push(upright);
    const small = manipulate(upright);
    held.push(small);
    small.crop(middleSquare(upright.width, upright.height)).resize({ width: DESK_PHOTO_SIDE, height: DESK_PHOTO_SIDE });
    const image = await small.renderAsync();
    held.push(image);
    return (await image.saveAsync({ format: JPEG, compress: quality })).uri;
  } finally {
    for (const x of held.reverse()) {
      try {
        x.release?.();
      } catch (e) {
        console.log('[desk-photo] a picture was already released', e instanceof Error ? e.message : String(e));
      }
    }
  }
}

const phone = deskPhotoKit({
  cacheDir: () => FileSystem.cacheDirectory,
  askCamera: async () => (await ImagePicker.requestCameraPermissionsAsync()).granted,
  cameraMissing: () => photoCameraMissing() != null,
  launch: (how) =>
    how === 'camera'
      ? launchFor('desk-photo', () =>
          ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [1, 1], cameraType: 'front' as ImagePicker.CameraType }),
        )
      : launchFor('desk-photo', () =>
          ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [1, 1] }),
        ),
  draw: (from, quality) => drawSquareWith(from, quality, (source) => ImageManipulator.manipulate(source as never) as unknown as DrawContext),
  read: (uri) => FileSystem.readAsStringAsync(uri, { encoding: 'base64' }),
  write: (uri, base64) => FileSystem.writeAsStringAsync(uri, base64, { encoding: 'base64' }),
  mkdir: (dir) => FileSystem.makeDirectoryAsync(dir, { intermediates: true }),
  remove: (uri) => FileSystem.deleteAsync(uri, { idempotent: true }),
  leftBehind: () => takePendingPick('desk-photo'),
  memberKey: () => useGymShop.getState().link?.memberKey ?? null,
  send: (key, jpeg) => apiSendDeskPhoto(key, jpeg),
  unsend: (key) => apiRemoveDeskPhoto(key),
  shown: () => AsyncStorage.getItem(DESK_PHOTO_SHOWN_KEY),
  keepShown: (value) => AsyncStorage.setItem(DESK_PHOTO_SHOWN_KEY, value),
  report: (where, e) => {
    reportCaught(where, e);
    // An iPhone release build writes only errors to the phone's log: a cloud test build says it there too.
    if (isQaPlanBuild() || isQaJoinProofBuild()) console.error(`[desk-photo] ${where}: ${e instanceof Error ? e.message : 'failed'}`);
  },
  newId: () => uuid(),
  prepareMs: PREPARE_MS,
});

/** After an answer to "Ask the desk to add me": the request to open the page for, or null (design D3). Never throws. */
export const deskPhotoAfterAsk = phone.afterAsk;
/** The page opens for this request now: it never opens by itself for it again. Never throws. */
export const markDeskPhotoShown = phone.markShown;
/** Take or choose a photo; `onGot` = she gave one, our small copy is being made (S2). Never throws. */
export const pickDeskPhoto = phone.pick;
/** Send our copy. A failed send keeps it for "Try again". Never throws. */
export const sendDeskPhoto = phone.send;
/** "Remove photo": the photo that is with her request goes; the request stays. Never throws. */
export const removeDeskPhoto = phone.removeSent;
/** No file and no note of this page stays on the phone. */
export const clearDeskPhoto = phone.clear;
