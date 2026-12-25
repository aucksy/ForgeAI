/**
 * R-1287: the folders the Workout tab draws. A dragged or moved routine shows in its new place at once (`local`),
 * until the list that was read after the save comes, or the save fails. PURE.
 */
import type { Folder } from '../db/folderRepo';

export function shownFolders(local: Folder[] | null, folders: Folder[] | undefined): Folder[] {
  return local ?? folders ?? [];
}
