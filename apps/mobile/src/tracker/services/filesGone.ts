/**
 * R-1153 (F327): is a picture SURELY not on this phone any more?
 *
 * "The size could not be read" is no answer: the phone gives the same null for a file that is not there and for one it
 * could not look at. A photo that counted as gone by mistake got its small backup copy written over it. So an address is
 * gone only when both are true:
 *  1. its folder was listed and has no file of that name; or the folder could not be listed, and its parent was listed
 *     and has no such folder (after a reinstall the photo folders do not exist);
 *  2. the phone was asked for the file itself and said, without an error, that it is not there.
 * Any error means: not gone. The older file API on purpose: its folder list throws when the folder cannot be read, the
 * newer one gives an empty list on Android.
 */
import * as FileSystem from 'expo-file-system/legacy';

/** A folder's names, 'missing' when the folder itself is surely not there, null when it cannot be told. */
type Listed = ReadonlySet<string> | 'missing' | null;

async function namesIn(dir: string): Promise<ReadonlySet<string> | null> {
  try {
    return new Set(await FileSystem.readDirectoryAsync(dir));
  } catch {
    return null; // quiet: a folder that cannot be read is an answer here ("not known"), and counts as "not gone"
  }
}

async function look(dir: string): Promise<Listed> {
  const names = await namesIn(dir);
  if (names) return names;
  const at = dir.lastIndexOf('/', dir.length - 2);
  if (at < 0) return null;
  const parent = await namesIn(dir.slice(0, at + 1));
  return parent && !hasName(parent, dir.slice(at + 1, -1)) ? 'missing' : null;
}

/** The list gives plain names; an address may hold the same name percent-encoded ("b%20c.jpg"). */
function hasName(names: ReadonlySet<string>, name: string): boolean {
  if (names.has(name)) return true;
  try {
    return names.has(decodeURIComponent(name));
  } catch {
    return false; // quiet: a "%" that is part of the name itself; the plain name was compared already
  }
}

/** The addresses that are surely gone. Each folder is listed one time per call. Never throws. */
export async function filesGone(uris: readonly string[]): Promise<Set<string>> {
  const gone = new Set<string>();
  const folders = new Map<string, Listed>();
  for (const uri of new Set(uris)) {
    const cut = uri.lastIndexOf('/') + 1;
    const name = uri.slice(cut);
    if (cut === 0 || name.length === 0) continue;
    const dir = uri.slice(0, cut);
    let listed = folders.get(dir);
    if (listed === undefined) {
      listed = await look(dir);
      folders.set(dir, listed);
    }
    if (listed === null || (listed !== 'missing' && hasName(listed, name))) continue;
    try {
      if ((await FileSystem.getInfoAsync(uri)).exists === false) gone.add(uri);
    } catch (e) {
      console.warn('[ForgeErr] photos: the phone could not look for a file; it counts as here', e);
    }
  }
  return gone;
}
