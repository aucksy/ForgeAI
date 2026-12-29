/**
 * R-1141 (B-27): two quick taps open the phone's share list one time.
 *
 * On Android `Share.share` answers before the list covers the page, so a button that waits only for that answer is free
 * again while the member still sees it. So: while one list opens nothing else opens, for 1 second from the tap, and
 * never longer than 10 seconds when the phone gives no answer. Timers, not the clock: a changed phone clock cannot block it.
 *
 * Returns true when the list was opened, false when the tap was ignored. An error of `open` goes to the caller.
 * Not for `saveDataFile.ts` (it opens two lists in a row on purpose) nor `ShareSheet.tsx` (it has its own guard).
 */
let held = false;
let turn = 0;
export const SHARE_GAP_MS = 1000;
export const SHARE_CAP_MS = 10_000;
export async function shareOnce(open: () => Promise<unknown>): Promise<boolean> {
  if (held) return false;
  held = true;
  turn += 1;
  const mine = turn;
  const free = (): void => {
    if (mine === turn) held = false;
  };
  const gap = new Promise<void>((r) => setTimeout(r, SHARE_GAP_MS));
  const cap = setTimeout(free, SHARE_CAP_MS);
  try {
    await open();
    return true;
  } finally {
    void gap.then(() => {
      clearTimeout(cap);
      free();
    });
  }
}
