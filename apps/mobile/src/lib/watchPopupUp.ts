import { create } from 'zustand';

/** R-801: the watch update's pop-up is on the screen (components/WatchUpdatePrompt.tsx says so). */
export const useWatchPopupUp = create<{ up: boolean }>(() => ({ up: false }));
