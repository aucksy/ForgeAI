/** R-1295: draws a part again when the list of clips changes (a new list came from the phone or from the site). */
import { useEffect, useSyncExternalStore } from 'react';

import { clipLists } from './clipFs';
import { currentClipList, watchClipList, type ClipList } from './clipList';

/** The current list. The first use in an app start takes the kept list from the phone; it asks nobody on the internet. */
export function useClipList(): ClipList {
  useEffect(() => {
    void clipLists().kept();
  }, []);
  return useSyncExternalStore(watchClipList, currentClipList, currentClipList);
}

/** An exercise or a workout is open (`open`): the site's list is read when the last good read is older than 24 hours. */
export function useFreshClipList(open = true): void {
  useEffect(() => {
    if (open) void clipLists().refresh();
  }, [open]);
}
