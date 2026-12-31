/**
 * R-1153 (F327), design D1: a picture counts as gone only when the phone surely says so. Before, an error of the phone
 * ("could not be read") counted as "not there", and a small copy was written over the full photo.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({
  files: new Set<string>(),
  folders: new Set<string>(),
  /** Folders the phone gives an error for. */
  badFolders: new Set<string>(),
  /** Files the phone gives an error for. */
  badFiles: new Set<string>(),
  /** Files the folder's list leaves out, although they are there. */
  notListed: new Set<string>(),
  lists: [] as string[],
}));

vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'file:///docs/',
  readDirectoryAsync: async (dir: string) => {
    phone.lists.push(dir);
    if (phone.badFolders.has(dir) || !phone.folders.has(dir)) throw new Error('could not read the folder');
    const names = [...phone.files].filter((f) => f.startsWith(dir) && !f.slice(dir.length).includes('/') && !phone.notListed.has(f)).map((f) => decodeURIComponent(f.slice(dir.length)));
    const subs = [...phone.folders].filter((f) => f !== dir && f.startsWith(dir) && !f.slice(dir.length, -1).includes('/')).map((f) => f.slice(dir.length, -1));
    return [...names, ...subs];
  },
  getInfoAsync: async (uri: string) => {
    if (phone.badFiles.has(uri)) throw new Error('could not read the file');
    return phone.files.has(uri) ? { exists: true, isDirectory: false, size: 10 } : { exists: false, isDirectory: false };
  },
}));

const DIR = 'file:///docs/progress-photos/';

beforeEach(() => {
  phone.files = new Set([`${DIR}here.jpg`]);
  phone.folders = new Set(['file:///docs/', DIR]);
  phone.badFolders = new Set();
  phone.badFiles = new Set();
  phone.notListed = new Set();
  phone.lists = [];
});

const filesGone = async (uris: string[]): Promise<Set<string>> => (await import('@/tracker/services/filesGone')).filesGone(uris);
const gone = async (...uris: string[]): Promise<string[]> => [...(await filesGone(uris))];

describe('is the picture gone? (R-1153)', () => {
  it('a name that is not in its folder, and the phone says it is not there: gone', async () => {
    expect(await gone(`${DIR}a.jpg`, `${DIR}here.jpg`)).toEqual([`${DIR}a.jpg`]);
  });

  it('the folder itself is not there (a reinstall): gone', async () => {
    phone.folders.delete(DIR);
    phone.files.clear();
    expect(await gone(`${DIR}a.jpg`)).toEqual([`${DIR}a.jpg`]);
  });

  it('the folder cannot be read, but its parent has it: not gone', async () => {
    phone.badFolders.add(DIR);
    expect(await gone(`${DIR}a.jpg`)).toEqual([]);
  });

  it('the folder and its parent cannot be read: not gone', async () => {
    phone.badFolders.add(DIR);
    phone.badFolders.add('file:///docs/');
    expect(await gone(`${DIR}a.jpg`)).toEqual([]);
  });

  it('the list misses the name, but the file is there: not gone', async () => {
    phone.notListed.add(`${DIR}here.jpg`);
    expect(await gone(`${DIR}here.jpg`)).toEqual([]);
  });

  it('the phone gives an error for the file: not gone', async () => {
    phone.badFiles.add(`${DIR}a.jpg`);
    expect(await gone(`${DIR}a.jpg`)).toEqual([]);
  });

  it('the name is in the folder, although the phone says it is not there: not gone', async () => {
    phone.files.add(`${DIR}b%20c.jpg`);
    // The list gives "b c.jpg", the address says "b%20c.jpg"; a name that cannot be decoded is compared as it is.
    expect(await gone(`${DIR}b%20c.jpg`, `${DIR}x%20y.jpg`, `${DIR}100%.jpg`)).toEqual([`${DIR}x%20y.jpg`, `${DIR}100%.jpg`]);
    phone.badFiles.add(`${DIR}b%20c.jpg`);
    expect(await gone(`${DIR}b%20c.jpg`)).toEqual([]);
  });

  it('an address that is no file: not gone, and nothing is thrown', async () => {
    expect(await gone('', 'photo', DIR)).toEqual([]);
  });

  it('200 photos of one folder: the folder is read one time', async () => {
    const uris = Array.from({ length: 200 }, (_, i) => `${DIR}p${i}.jpg`);
    expect((await filesGone(uris)).size).toBe(200);
    expect(phone.lists).toEqual([DIR]);
  });
});
