/**
 * R-1142: the download of an exercise clip ends on a line that is silent (src/tracker/clips/clipFs.ts).
 *  - it is a foreground download: iPhone keeps the default kind waiting for days, and the how-to stays a grey box;
 *  - iPhone stops a foreground download when the member leaves the app, so the app tries one more time when she is back;
 *  - a failure with the app in front all the time, and every failure on Android, ends at the first try: the drawings show.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type State = 'active' | 'inactive' | 'background';
interface Download {
  url: string;
  path: string;
  options: unknown;
  /** Where the app was when the download started. */
  app: State;
}

// react-native, the file system and the storage are ONE file in vitest.config.ts (the native stub): one shared stand-in.
const { h, phone } = vi.hoisted(() => {
  const h = {
    os: 'ios',
    app: 'active' as State,
    listeners: new Set<(s: State) => void>(),
    disk: new Set<string>(),
    downloads: [] as Download[],
    removed: [] as string[],
    /** What each download does, one after the other. */
    lines: [] as ((path: string) => Promise<{ status: number }>)[],
  };
  const phone = {
    default: { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined },
    Platform: {
      get OS() {
        return h.os;
      },
    },
    AppState: {
      get currentState() {
        return h.app;
      },
      addEventListener: (_type: string, f: (s: State) => void) => {
        h.listeners.add(f);
        return { remove: () => void h.listeners.delete(f) };
      },
    },
    documentDirectory: 'file:///docs/',
    cacheDirectory: 'file:///cache/',
    FileSystemSessionType: { BACKGROUND: 0, FOREGROUND: 1 },
    getInfoAsync: async (path: string) => ({ exists: h.disk.has(path) || path.endsWith('/'), isDirectory: path.endsWith('/'), size: 10 }),
    makeDirectoryAsync: async () => undefined,
    downloadAsync: async (url: string, path: string, options?: unknown) => {
      h.downloads.push({ url, path, options, app: h.app });
      const line = h.lines.shift();
      if (!line) throw new Error('one download too many');
      return line(path);
    },
    moveAsync: async ({ from, to }: { from: string; to: string }) => {
      if (!h.disk.delete(from)) throw new Error(`no file at ${from}`);
      h.disk.add(to);
    },
    deleteAsync: async (path: string) => {
      h.removed.push(path);
      h.disk.delete(path);
    },
    readDirectoryAsync: async (dir: string) => [...h.disk].filter((p) => p.startsWith(dir)).map((p) => p.slice(dir.length)),
    readAsStringAsync: async () => '',
    writeAsStringAsync: async () => undefined,
  };
  return { h, phone };
});
vi.mock('react-native', () => phone);
vi.mock('expo-file-system/legacy', () => phone);
vi.mock('@react-native-async-storage/async-storage', () => phone);
vi.mock('@/tracker/store/activeWorkoutStore', () => ({ useActiveWorkout: { getState: () => ({ exercises: [] }) } }));

const FILES = {
  key: 'lateral_raise',
  version: 7,
  clipName: 'lateral_raise.v7.mp4',
  clipUrl: 'https://cdn.example/lateral_raise.v7.mp4',
  posterName: 'lateral_raise.v7.still.webp',
  posterUrl: 'https://cdn.example/lateral_raise.v7.still.webp',
};
/** R-1295: on the iPhone the clips stand in the caches folder (never in the iCloud backup). */
const clipAt = (): string => `file:///${h.os === 'ios' ? 'cache' : 'docs'}/exercise-clips/lateral_raise.v7.mp4`;

const goTo = (s: State): void => {
  h.app = s;
  for (const f of [...h.listeners]) f(s);
};
/** Lets everything that waits for nothing more run on. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 3; i++) await new Promise<void>((done) => setImmediate(done));
};
const arrives = async (path: string): Promise<{ status: number }> => {
  h.disk.add(path);
  return { status: 200 };
};
const breaks = async (path: string): Promise<{ status: number }> => {
  h.disk.add(path); // the part that came
  throw new Error('The network connection was lost.');
};
/** She leaves the app while the clip comes; the phone cuts the download before the app is in front again. */
const breaksWhileAway = async (path: string): Promise<{ status: number }> => {
  goTo('inactive');
  goTo('background');
  return breaks(path);
};

/** Opens the how-to on a fresh start of the app. */
async function openClip(): Promise<{ path: () => string | null | 'waiting' }> {
  vi.resetModules();
  const { clipCache } = await import('@/tracker/clips/clipFs');
  let got: string | null | 'waiting' = 'waiting';
  void clipCache()
    .clip(FILES)
    .then((p) => {
      got = p;
    });
  await settle();
  return { path: () => got };
}

beforeEach(() => {
  h.os = 'ios';
  h.app = 'active';
  h.listeners.clear();
  h.disk.clear();
  h.downloads.length = 0;
  h.removed.length = 0;
  h.lines = [];
});

describe('the clip download ends on a silent line (R-1142)', () => {
  it.each([['ios'], ['android']])('%s: it is a foreground download, which stops after 60 seconds without data', async (os) => {
    h.os = os;
    h.lines = [arrives];
    const clip = await openClip();
    expect(clip.path()).toBe(clipAt());
    expect(h.downloads.map((d) => ({ ...d, url: d.url.replace(/\?t=\d+$/, '') }))).toEqual([{ url: FILES.clipUrl, path: `${clipAt()}.part`, options: { sessionType: 1 }, app: 'active' }]);
    expect(h.listeners.size).toBe(0);
  });

  it('iPhone, she left the app: one new download, only when the app is in front again, and the clip is there', async () => {
    h.lines = [breaksWhileAway, arrives];
    const clip = await openClip();
    expect(h.downloads).toHaveLength(1);
    expect(clip.path()).toBe('waiting');
    goTo('inactive');
    await settle();
    expect(h.downloads).toHaveLength(1);
    goTo('active');
    await settle();
    expect(h.downloads.map((d) => d.app)).toEqual(['active', 'active']);
    expect(clip.path()).toBe(clipAt());
    expect(h.listeners.size).toBe(0);
  });

  it('iPhone, the cut is told only after she is back: the new download starts at once', async () => {
    h.lines = [
      async (path) => {
        goTo('background');
        goTo('active');
        return breaks(path);
      },
      arrives,
    ];
    const clip = await openClip();
    expect(h.downloads).toHaveLength(2);
    expect(clip.path()).toBe(clipAt());
  });

  it('iPhone, the second download fails too: it ends, with two downloads in all', async () => {
    h.lines = [breaksWhileAway, breaksWhileAway];
    const clip = await openClip();
    goTo('active');
    await settle();
    expect(clip.path()).toBeNull();
    goTo('active');
    await settle();
    expect(h.downloads).toHaveLength(2);
    expect([...h.disk]).toEqual([]);
    expect(h.listeners.size).toBe(0);
  });

  it('iPhone, the app was in front all the time: one download, then the drawings', async () => {
    h.lines = [breaks];
    const clip = await openClip();
    expect(clip.path()).toBeNull();
    expect(h.downloads).toHaveLength(1);
    expect(h.listeners.size).toBe(0);
  });

  it('Android: one download, also when she left the app', async () => {
    h.os = 'android';
    h.lines = [breaksWhileAway];
    const clip = await openClip();
    goTo('active');
    await settle();
    expect(clip.path()).toBeNull();
    expect(h.downloads).toHaveLength(1);
  });
});

describe('the folder of the clips (R-1295)', () => {
  const OLD = 'file:///docs/exercise-clips/';
  it('iPhone: the old folder in the documents (it went into the iCloud backup) goes, one time', async () => {
    h.lines = [arrives];
    await openClip();
    expect(h.removed.filter((p) => p === OLD)).toHaveLength(1);
  });
  it('Android: the folder is the same as before, so it is never removed', async () => {
    h.os = 'android';
    h.lines = [arrives];
    await openClip();
    expect(h.removed).not.toContain(OLD);
  });
});
