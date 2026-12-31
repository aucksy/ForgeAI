/** An in-memory stand-in for the phone's files (src/backup/backupIo.ts), for the backup tests. */
import type { BackupIo, ReadHandle, WriteHandle } from '@/backup/backupIo';

export class MemIo implements BackupIo {
  files = new Map<string, Uint8Array>();
  /** Files that are here, but the phone gives an error for them (R-1153). */
  unreadable = new Set<string>();
  /** When a file was written (ms). */
  times = new Map<string, number>();
  /** How often the app asked which pictures are gone. */
  goneCalls = 0;
  cacheDir = 'file:///cache/';
  docDir = 'file:///docs/';
  free: number | null = 1e12;
  /** Largest single read asked for (the save and restore must read in pieces). */
  biggestRead = 0;

  freeBytes(): number | null {
    return this.free;
  }
  fileSize(uri: string): number | null {
    return this.unreadable.has(uri) ? null : this.files.get(uri)?.length ?? null;
  }
  async gone(uris: readonly string[]): Promise<Set<string>> {
    this.goneCalls++;
    return new Set(uris.filter((u) => u.length > 0 && !this.files.has(u) && !this.unreadable.has(u)));
  }
  openRead(uri: string): ReadHandle {
    const b = this.files.get(uri);
    if (!b) throw new Error(`no such file: ${uri}`);
    return {
      size: b.length,
      readAt: (offset, length) => {
        this.biggestRead = Math.max(this.biggestRead, length);
        return b.slice(offset, offset + length);
      },
      close: () => undefined,
    };
  }
  openWrite(uri: string): WriteHandle {
    const parts: Uint8Array[] = [];
    this.files.set(uri, new Uint8Array(0));
    return {
      write: (bytes) => {
        parts.push(bytes.slice());
      },
      close: () => {
        const n = parts.reduce((s, p) => s + p.length, 0);
        const all = new Uint8Array(n);
        let at = 0;
        for (const p of parts) {
          all.set(p, at);
          at += p.length;
        }
        this.put(uri, all);
      },
    };
  }
  remove(uri: string): void {
    this.files.delete(uri);
  }
  mkdir(): void {
    // folders are implied
  }
  list(dir: string): string[] {
    return [...this.files.keys()].filter((k) => k.startsWith(dir) && !k.slice(dir.length).includes('/')).map((k) => k.slice(dir.length));
  }
  put(uri: string, text: string | Uint8Array): void {
    this.files.set(uri, typeof text === 'string' ? Uint8Array.from(Buffer.from(text, 'utf8')) : text);
    this.times.set(uri, Date.now());
  }
  /** An iPhone gives the app another folder: every file moves along, no row changes. */
  moveApp(to: string): void {
    for (const [k, v] of [...this.files]) {
      if (!k.startsWith(this.docDir)) continue;
      const moved = to + k.slice(this.docDir.length);
      this.files.delete(k);
      this.files.set(moved, v);
      this.times.set(moved, this.times.get(k) ?? 0);
    }
    this.docDir = to;
  }
}

/** The older file API of the phone (expo-file-system/legacy) over the same files, for a `vi.mock` factory. */
export function legacyFiles(io: () => MemIo) {
  const under = (dir: string): string[] => [...io().files.keys()].filter((k) => k.startsWith(dir.endsWith('/') ? dir : `${dir}/`));
  const read = (uri: string): Uint8Array => {
    const b = io().files.get(uri);
    if (!b || io().unreadable.has(uri)) throw new Error(`could not read ${uri}`);
    return b;
  };
  return {
    get documentDirectory() {
      return io().docDir;
    },
    get cacheDirectory() {
      return io().cacheDir;
    },
    getInfoAsync: async (uri: string) => {
      if (io().unreadable.has(uri)) throw new Error(`could not look at ${uri}`);
      const b = io().files.get(uri);
      if (b) return { exists: true, isDirectory: false, size: b.length, modificationTime: (io().times.get(uri) ?? 0) / 1000 };
      return under(uri).length > 0 ? { exists: true, isDirectory: true } : { exists: false, isDirectory: false };
    },
    readDirectoryAsync: async (dir: string) => io().list(dir),
    makeDirectoryAsync: async () => undefined,
    copyAsync: async ({ from, to }: { from: string; to: string }) => io().put(to, read(from)),
    moveAsync: async ({ from, to }: { from: string; to: string }) => {
      io().put(to, read(from));
      io().files.delete(from);
    },
    deleteAsync: async (uri: string) => {
      for (const k of [uri, ...under(uri)]) io().files.delete(k);
    },
    writeAsStringAsync: async (uri: string, text: string) => io().put(uri, text),
    readAsStringAsync: async (uri: string) => Buffer.from(read(uri)).toString('utf8'),
  };
}

/** Some picture-like bytes (not a real JPEG; the backup never looks inside). */
export function fakePicture(seed: number, size = 300_000): Uint8Array {
  const b = new Uint8Array(size);
  let x = seed * 2654435761;
  for (let i = 0; i < size; i++) {
    x = (x * 1103515245 + 12345) >>> 0;
    b[i] = x >>> 24;
  }
  return b;
}
