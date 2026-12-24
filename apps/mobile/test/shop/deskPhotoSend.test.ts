// R-1135 (F584, desk-ask-photo, task C3): the phone's side of "Add your photo". A stand-in for the camera, the gallery,
// the files and the server: our copy is 320 x 320, small, and has nothing but the picture in it (design D7); the
// picker's own file goes and a file outside the app's cache never; one send at a time; a failed send keeps the copy;
// nothing stays on the phone after the page (design D14).
import { describe, expect, it, vi } from 'vitest';

// The kit gets its server calls as stand-ins; the real file needs a phone to load.
vi.mock('@/cloud/client', () => ({ getSupabase: () => { throw new Error('no server in this test'); } }));

import type { AskDeskAnswer } from '@/shop/frontDesk';
import { DESK_PHOTO_MAX_BYTES, DESK_PHOTO_SIDE, deskPhotoKit, drawSquareWith, middleSquare, type DeskPhotoDeps, type DeskPhotoKit } from '@/shop/deskPhotoSend';
import { cleanJpeg } from '@/shop/jpegClean';

/** A real JPEG (16 x 8, made for this test) with a place, a time, a phone model, "turned" and a comment in it. */
const WITH_NOTES =
  '/9j/4AAQSkZJRgABAQAAAQABAAD/4QDiRXhpZgAATU0AKgAAAAgABQEPAAIAAAAKAAAASgEQAAIAAAAMAAAAVAESAAMAAAABAAYAAAEyAAIAAAAUAAAAYIglAAQAAAABAAAAdAAAAABUZXN0TWFrZXIAVGVzdFBob25lIDkAMjAyNjoxMjoyNCAxMDowMDowMAAABAABAAIAAAACTgAAAAACAAUAAAADAAAAqgADAAIAAAACRQAAAAAEAAUAAAADAAAAwgAAAAAAAAATAAAAAQAAAAQAAAABAAAAHgAAAAEAAABIAAAAAQAAADQAAAABAAAACgAAAAH//gAObWFkZSBhdCBob21l/9sAQwAUDg8SDw0UEhASFxUUGB4yIR4cHB49LC4kMklATEtHQEZFUFpzYlBVbVZFRmSIZW13e4GCgU5gjZeMfZZzfoF8/9sAQwEVFxceGh47ISE7fFNGU3x8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8fHx8/8AAEQgACAAQAwEiAAIRAQMRAf/EABYAAQEBAAAAAAAAAAAAAAAAAAAFBv/EABQQAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAD/8QAGREAAgMBAAAAAAAAAAAAAAAAAEIEBYHB/9oADAMBAAIRAxEAPwCC0IGtU3gsRj//2Q==';

const CACHE = 'file:///cache/';
const PICKED = `${CACHE}ImagePicker/shot.jpg`;
const raw = (base64: string): string => Buffer.from(base64, 'base64').toString('latin1');
const b64 = (latin1: string): string => Buffer.from(latin1, 'latin1').toString('base64');
/** A whole small JPEG of about this many bytes. */
const jpegOf = (bytes: number): string => b64(`\xff\xd8\xff\xda\x00\x02${'a'.repeat(bytes - 8)}\xff\xd9`);

interface World {
  files: Map<string, string>;
  calls: string[];
  reports: string[];
  sent: string[];
}

/** Written out, so a stand-in may use the world that it is part of. */
interface Made {
  w: World;
  kit: DeskPhotoKit;
}

function world(over: Partial<DeskPhotoDeps> = {}): Made {
  const w: World = { files: new Map(), calls: [], reports: [], sent: [] };
  let id = 0;
  let drawn = 0;
  const d: DeskPhotoDeps = {
    cacheDir: () => CACHE,
    askCamera: async () => true,
    cameraMissing: () => false,
    launch: async (how) => {
      w.calls.push(how);
      w.files.set(PICKED, WITH_NOTES);
      return { canceled: false, assets: [{ uri: PICKED }] };
    },
    draw: async (_from, quality) => {
      w.calls.push(`draw ${quality}`);
      const uri = `${CACHE}ImageManipulator/${++drawn}.jpg`;
      w.files.set(uri, jpegOf(20_000));
      return uri;
    },
    read: async (uri) => {
      const f = w.files.get(uri);
      if (f == null) throw new Error('no such file');
      return f;
    },
    write: async (uri, base64) => void w.files.set(uri, base64),
    mkdir: async () => undefined,
    remove: async (uri) => {
      w.calls.push(`remove ${uri}`);
      for (const f of [...w.files.keys()]) if (f === uri || (uri.endsWith('/') && f.startsWith(uri))) w.files.delete(f);
    },
    leftBehind: async () => null,
    memberKey: () => 'key-a',
    send: async (_key, jpeg) => {
      w.sent.push(jpeg);
      return { ok: true, photo: true };
    },
    unsend: async () => {
      w.calls.push('unsend');
      return { ok: true, photo: false };
    },
    shown: async () => null,
    keepShown: async (v) => void w.calls.push(`shown ${v}`),
    report: (where, e) => void w.reports.push(/^desk-photo\/(prepare|too-slow)/.test(where) ? `${where}: ${(e as Error).message}` : where),
    newId: () => `n${++id}`,
    prepareMs: 10_000,
    ...over,
  };
  return { w, kit: deskPhotoKit(d) };
}

describe('nothing but the picture is in our copy (design D7)', () => {
  it('a real photo with a place, a time and a phone model: all of them go, the picture stays the same', () => {
    expect(raw(WITH_NOTES)).toMatch(/TestPhone 9/);
    expect(raw(WITH_NOTES)).toMatch(/Exif/);
    const clean = cleanJpeg(WITH_NOTES)!;
    const bytes = raw(clean.base64);
    expect(bytes).not.toMatch(/Exif|TestMaker|TestPhone|2026:12:24|made at home/);
    expect(bytes.length).toBe(clean.bytes);
    // From the first table to the end: the same picture data.
    const picture = (s: string): string => s.slice(s.indexOf('\xff\xdb'));
    expect(picture(bytes)).toBe(picture(raw(WITH_NOTES)));
    expect(clean.base64).toMatch(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/);
    // Clean already: nothing changes.
    expect(cleanJpeg(clean.base64)).toEqual(clean);
  });

  it('whatever a phone writes after the end of the picture goes too', () => {
    const clean = cleanJpeg(b64(`${raw(WITH_NOTES)}SECRET PLACE`))!;
    expect(raw(clean.base64)).not.toContain('SECRET');
  });

  it('NEGATIVE: not a picture, another kind of picture, or half a file: null', () => {
    for (const bad of ['', '????', b64('hello, this is text'), b64('\x89PNG\r\n\x1a\n0000'), b64(raw(WITH_NOTES).slice(0, 300))]) expect(cleanJpeg(bad)).toBeNull();
  });

  it('the server gets the copy that the page shows, with no notes, also when the phone would write notes', async () => {
    const { w, kit }: Made = world({ draw: async () => { w.files.set(`${CACHE}ImageManipulator/x.jpg`, WITH_NOTES); return `${CACHE}ImageManipulator/x.jpg`; } });
    const r = await kit.pick('gallery');
    expect(r).toEqual({ kind: 'photo', uri: `${CACHE}share/desk-photo/n1.jpg` });
    await kit.send();
    expect(w.sent).toEqual([w.files.get(`${CACHE}share/desk-photo/n1.jpg`)]);
    expect(raw(w.sent[0])).not.toMatch(/Exif|TestPhone/);
  });
});

describe('the square', () => {
  it('the middle of a wide and of a tall picture', () => {
    expect(middleSquare(400, 300)).toEqual({ originX: 50, originY: 0, width: 300, height: 300 });
    expect(middleSquare(300, 401)).toEqual({ originX: 0, originY: 50, width: 300, height: 300 });
  });

  it('it is cut from the UPRIGHT picture that the phone gives, never from the turned file; every picture is let go', async () => {
    const log: string[] = [];
    let made = 0;
    const manipulate = (source: unknown) => {
      const n = ++made;
      log.push(typeof source === 'string' ? `open ${source}` : 'open the upright picture');
      const ctx: ReturnType<Parameters<typeof drawSquareWith>[2]> = {
        crop: (b) => (log.push(`crop ${b.originX},${b.originY} ${b.width}x${b.height}`), ctx),
        resize: (s) => (log.push(`resize ${s.width}x${s.height}`), ctx),
        // The file is 4000 x 3000 and "turned"; the phone gives it upright: 3000 x 4000.
        renderAsync: async () => ({ width: n === 1 ? 3000 : 320, height: n === 1 ? 4000 : 320, saveAsync: async (o) => (log.push(`save ${o.compress}`), { uri: 'out.jpg' }), release: () => void log.push('release') }),
        release: () => void log.push('release'),
      };
      return ctx;
    };
    expect(await drawSquareWith('in.jpg', 0.7, manipulate)).toBe('out.jpg');
    expect(log).toEqual(['open in.jpg', 'open the upright picture', 'crop 0,500 3000x3000', 'resize 320x320', 'save 0.7', 'release', 'release', 'release', 'release']);
    expect(DESK_PHOTO_SIDE).toBe(320);
  });
});

describe('the size (design D7)', () => {
  const drawing = (sizes: Record<string, number>) => world({ draw: async (_f, q) => { const uri = `${CACHE}ImageManipulator/${q}.jpg`; t.w.calls.push(`draw ${q}`); t.w.files.set(uri, jpegOf(sizes[String(q)])); return uri; } });
  let t: Made;

  it('small enough: one time, quality 0.7', async () => {
    t = drawing({ '0.7': DESK_PHOTO_MAX_BYTES, '0.5': 1000 });
    expect((await t.kit.pick('gallery')).kind).toBe('photo');
    expect(t.w.calls.filter((c) => c.startsWith('draw'))).toEqual(['draw 0.7']);
  });

  it('too big: once more with 0.5; the biggest copy fits in what the server takes', async () => {
    t = drawing({ '0.7': DESK_PHOTO_MAX_BYTES + 1, '0.5': DESK_PHOTO_MAX_BYTES });
    const r = await t.kit.pick('gallery');
    expect(r.kind).toBe('photo');
    expect(t.w.calls.filter((c) => c.startsWith('draw'))).toEqual(['draw 0.7', 'draw 0.5']);
    await t.kit.send();
    expect(t.w.sent[0].length).toBeLessThanOrEqual(80_000);
  });

  it('NEGATIVE: still too big, or no picture at all: cannot use it, and no file stays', async () => {
    t = drawing({ '0.7': 90_000, '0.5': 70_000 });
    expect(await t.kit.pick('gallery')).toEqual({ kind: 'cannotUse' });
    expect([...t.w.files.keys()]).toEqual([]);
    // The report says why, with sizes and steps only.
    expect(t.w.reports).toEqual(['desk-photo/prepare (read 0.5): the drawn picture is too big: 70000 bytes']);
    const broken = world({ draw: async () => { throw new Error('cannot read this picture'); } });
    expect(await broken.kit.pick('gallery')).toEqual({ kind: 'cannotUse' });
    expect([...broken.w.files.keys()]).toEqual([]);
    expect(broken.w.reports).toEqual(['desk-photo/prepare (draw 0.7): cannot read this picture']);
  });

  it('getting it ready takes too long: cannot use it; the copy that comes later is deleted', async () => {
    let go: () => void = () => undefined;
    const slow = new Promise<void>((r) => (go = r));
    const s: Made = world({ prepareMs: 5, draw: async () => { await slow; const uri = `${CACHE}ImageManipulator/late.jpg`; s.w.files.set(uri, jpegOf(900)); return uri; } });
    expect(await s.kit.pick('camera')).toEqual({ kind: 'cannotUse' });
    expect(s.w.reports).toEqual(['desk-photo/too-slow: not ready after 5 ms, at: draw 0.7']);
    go();
    await new Promise((r) => setTimeout(r, 10));
    expect([...s.w.files.keys()]).toEqual([]);
    expect(await s.kit.send()).toEqual({ ok: false, problem: 'NO_FILE' });
  });
});

describe('the camera and the gallery', () => {
  it('a photo: "getting it ready" is told, the picker\'s own file is deleted', async () => {
    const { w, kit }: Made = world();
    let got = 0;
    expect((await kit.pick('camera', () => void (got += 1))).kind).toBe('photo');
    expect(got).toBe(1);
    expect(w.files.has(PICKED)).toBe(false);
    expect([...w.files.keys()]).toEqual([`${CACHE}share/desk-photo/n1.jpg`]);
  });

  it('NEGATIVE: a file outside the app\'s cache is never deleted (her own gallery)', async () => {
    const mine = 'file:///storage/DCIM/me.jpg';
    const { w, kit }: Made = world({ launch: async () => (w.files.set(mine, WITH_NOTES), { canceled: false, assets: [{ uri: mine }] }) });
    expect((await kit.pick('gallery')).kind).toBe('photo');
    expect(w.files.has(mine)).toBe(true);
    expect(w.calls.some((c) => c.includes('DCIM'))).toBe(false);
  });

  it('refused, no camera, closed with no photo, the gallery did not open: each has its own answer', async () => {
    const refused = world({ askCamera: async () => false });
    expect(await refused.kit.pick('camera')).toEqual({ kind: 'cameraRefused' });
    expect(refused.w.calls).toEqual([]);
    expect(await world({ cameraMissing: () => true }).kit.pick('camera')).toEqual({ kind: 'noCamera' });
    expect(await world({ launch: async () => { throw new Error('No Activity found'); } }).kit.pick('camera')).toEqual({ kind: 'noCamera' });
    expect(await world({ launch: async () => { throw new Error('No Activity found'); } }).kit.pick('gallery')).toEqual({ kind: 'galleryFailed' });
    expect(await world({ launch: async () => { throw new Error('the camera failed'); } }).kit.pick('camera')).toEqual({ kind: 'cannotUse' });
    let got = 0;
    expect(await world({ launch: async () => ({ canceled: true, assets: null }) }).kit.pick('gallery', () => void (got += 1))).toEqual({ kind: 'closed' });
    expect(got).toBe(0);
  });

  it('the gallery asks no question about access', async () => {
    let asked = 0;
    const { kit }: Made = world({ askCamera: async () => { asked += 1; return false; } });
    expect((await kit.pick('gallery')).kind).toBe('photo');
    expect(asked).toBe(0);
  });

  it('another photo takes the place of the first; closing the picker keeps the photo she had', async () => {
    let cancel = false;
    const { w, kit }: Made = world({ launch: async () => (cancel ? { canceled: true, assets: null } : { canceled: false, assets: [{ uri: PICKED }] }) });
    await kit.pick('gallery');
    expect(await kit.pick('gallery')).toEqual({ kind: 'photo', uri: `${CACHE}share/desk-photo/n2.jpg` });
    expect([...w.files.keys()]).toEqual([`${CACHE}share/desk-photo/n2.jpg`]);
    cancel = true;
    expect(await kit.pick('gallery')).toEqual({ kind: 'closed' });
    expect(await kit.send()).toEqual({ ok: true, photo: true });
  });
});

describe('the send', () => {
  it('one at a time: a second tap waits for the same answer', async () => {
    const { w, kit }: Made = world();
    await kit.pick('gallery');
    const both = await Promise.all([kit.send(), kit.send()]);
    expect(both).toEqual([{ ok: true, photo: true }, { ok: true, photo: true }]);
    expect(w.sent).toHaveLength(1);
  });

  it('a failed send keeps the photo: "Try again" sends the same one', async () => {
    let first = true;
    const { w, kit }: Made = world({ send: async (_k, jpeg) => { w.sent.push(jpeg); if (first) { first = false; return { ok: false, problem: 'OFFLINE' }; } return { ok: true, photo: true }; } });
    await kit.pick('gallery');
    expect(await kit.send()).toEqual({ ok: false, problem: 'OFFLINE' });
    expect(w.files.size).toBe(1);
    expect(await kit.send()).toEqual({ ok: true, photo: true });
    expect(w.sent[1]).toBe(w.sent[0]);
  });

  it('a new photo and a remove wait for the send that is on its way, so the last thing she did counts', async () => {
    const order: string[] = [];
    let go: () => void = () => undefined;
    const slow = new Promise<void>((r) => (go = r));
    let n = 0;
    const { kit }: Made = world({
      send: async () => { const me = ++n; if (me === 1) await slow; order.push(`send ${me}`); return { ok: true, photo: true }; },
      unsend: async () => { order.push('remove'); return { ok: true, photo: false }; },
    });
    await kit.pick('gallery');
    const a = kit.send();
    await kit.pick('gallery');
    const b = kit.send();
    const c = kit.removeSent();
    go();
    await Promise.all([a, b, c]);
    expect(order).toEqual(['send 1', 'send 2', 'remove']);
  });

  it('NEGATIVE: no photo, a photo that the phone deleted, or no gym any more', async () => {
    expect(await world().kit.send()).toEqual({ ok: false, problem: 'NO_FILE' });
    const gone = world();
    await gone.kit.pick('gallery');
    gone.w.files.clear();
    expect(await gone.kit.send()).toEqual({ ok: false, problem: 'NO_FILE' });
    const left = world({ memberKey: () => null });
    await left.kit.pick('gallery');
    expect(await left.kit.send()).toEqual({ ok: false, problem: 'NO_GYM' });
    expect(await left.kit.removeSent()).toEqual({ ok: false, problem: 'NO_GYM' });
    expect(left.w.sent).toEqual([]);
  });
});

describe('nothing stays on the phone (design D14)', () => {
  it('clear: no file, no note, and the file that Android left behind goes; it is never used', async () => {
    let notes = 1;
    const { w, kit }: Made = world({ leftBehind: async () => (notes-- > 0 ? { uri: PICKED } : null) });
    await kit.pick('camera');
    w.files.set(PICKED, WITH_NOTES);
    await kit.clear();
    expect([...w.files.keys()]).toEqual([]);
    expect(notes).toBe(0);
    expect(await kit.send()).toEqual({ ok: false, problem: 'NO_FILE' });
  });

  it('the page closed while a photo was being made ready: that copy is deleted too', async () => {
    let go: () => void = () => undefined;
    const slow = new Promise<void>((r) => (go = r));
    const t: Made = world({ draw: async () => { await slow; const uri = `${CACHE}ImageManipulator/late.jpg`; t.w.files.set(uri, jpegOf(900)); return uri; } });
    const pick = t.kit.pick('camera');
    await new Promise((r) => setTimeout(r, 5));
    await t.kit.clear();
    go();
    await pick;
    expect([...t.w.files.keys()]).toEqual([]);
  });

  it('a folder that cannot be deleted still gives the note back, and says so to who asked', async () => {
    let taken = 0;
    const { kit }: Made = world({ remove: async () => { throw new Error('busy'); }, leftBehind: async () => ((taken += 1), null) });
    let failed = false;
    await kit.clear().catch(() => (failed = true));
    expect([failed, taken]).toEqual([true, 1]);
  });
});

describe('the page opens one time for one request (design D3, D4)', () => {
  const sent: AskDeskAnswer = { ok: true, linked: false, photo: false, askedAt: 7 };

  it('not shown yet: open it; then it is noted; shown: no', async () => {
    let stored: string | null = null;
    const { kit }: Made = world({ shown: async () => stored, keepShown: async (v) => void (stored = v) });
    const next = await kit.afterAsk(sent, 'me', true);
    expect(next).toEqual({ memberId: 'me', askedAt: 7 });
    await kit.markShown(next!);
    expect(stored).toBe('me|7');
    expect(await kit.afterAsk(sent, 'me', true)).toBeNull();
    expect(await kit.afterAsk(sent, 'me', false)).toBeNull();
  });

  it('NEGATIVE: the phone cannot read its note: no page (the card on the Gym tab is the way); a note that fails stops nothing', async () => {
    const { w, kit }: Made = world({ shown: async () => { throw new Error('locked'); }, keepShown: async () => { throw new Error('full'); } });
    expect(await kit.afterAsk(sent, 'me', true)).toBeNull();
    await kit.markShown({ memberId: 'me', askedAt: 7 });
    expect(w.reports).toEqual(['desk-photo/read-shown', 'desk-photo/keep-shown']);
  });
});
