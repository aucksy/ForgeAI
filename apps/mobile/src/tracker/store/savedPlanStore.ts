/**
 * F649 (R-1406): the plan that was saved a moment ago, until the Workout tab has read it. The tab keeps its old picture
 * until its reads finish, so without this the old plan card would show for a moment after a save. In memory only.
 */
import { create } from 'zustand';

export interface SavedPlanState {
  /** The folder that was just saved; null once the tab has read it. */
  folderId: string | null;
  /** It was saved as the followed plan (the tab then also waits for "Up next" and the slim row). */
  follow: boolean;
  /** When it was saved (ms): only a read that failed later ends the tab's wait. */
  at: number;
  saved: (folderId: string, follow: boolean) => void;
  seen: () => void;
}

export const useSavedPlan = create<SavedPlanState>()((set) => ({
  folderId: null,
  follow: false,
  at: 0,
  saved: (folderId, follow) => set({ folderId, follow, at: Date.now() }),
  seen: () => set({ folderId: null, follow: false, at: 0 }),
}));
