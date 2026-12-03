/**
 * R-784 (F294): the shop's order buttons ("Place order" in the bag, "Cancel order" on My orders).
 *
 * Both go through runGuarded (src/lib/guardedAction.ts): a ref guard, so two fast taps send ONE order
 * (React state is async: two taps in one frame both saw "not busy"); the spinner ALWAYS stops; a thrown
 * error is logged ("[ForgeErr] action failed") and shown as one calm line; the button works again.
 * A refusal from the gym (sold out, offline...) is normal: it shows the gym's own words, logged as a
 * plain "[shop]" line, never "[ForgeErr]" (the phone test reads that as a failure). PURE: no React here.
 */
import { runGuarded, type GuardResult } from '@/lib/guardedAction';

/** A throw can come after the gym wrote the order, so the line points to My orders before a retry. */
export const ORDER_NOT_PLACED =
  'We do not know if your order went through. Check "My orders" before you tap "Place order" again, so you do not place it twice.';
/** The same words cancelErrorText already uses for an unknown failure. */
export const CANCEL_FAILED = "Couldn't cancel the order. Try again.";

export type PlaceAnswer = { ok: true } | { ok: false; message: string };

export interface PlaceIo {
  place: () => Promise<PlaceAnswer>;
  setBusy: (busy: boolean) => void;
  /**
   * Leave for My orders. Runs outside the failure path: a throw here never says the order failed.
   * Returns false when it did not leave (the member was already elsewhere): the button is freed.
   */
  onPlaced: () => boolean | void;
  onProblem: (words: string | null) => void;
}

export interface CancelIo {
  confirm: () => Promise<boolean>;
  /** The server's words when it refused, or null when the order is cancelled. */
  cancel: () => Promise<string | null>;
  setCancelling: (on: boolean) => void;
  onWords: (words: string | null) => void;
}

/** "Place order": one tap, one order; never spins for good. */
export function placeOrderTap(guard: { current: boolean }, io: PlaceIo): Promise<GuardResult> {
  return runGuarded(
    guard,
    async () => {
      io.onProblem(null);
      io.setBusy(true);
      let answer: PlaceAnswer;
      try {
        answer = await io.place();
      } catch (e) {
        io.setBusy(false);
        throw e;
      }
      if (!answer.ok) {
        console.log('[shop] order not placed:', answer.message);
        io.setBusy(false);
        io.onProblem(answer.message);
        return;
      }
      let left = true;
      try {
        left = io.onPlaced() !== false;
      } catch (e) {
        console.warn('[ForgeErr] shop/bag leave after a placed order:', e instanceof Error ? e.message : String(e));
        left = false; // still on the bag: never leave the spinner on
      }
      if (left) return 'left'; // held while the page leaves, so a late tap cannot send the bag again
      // The member had already left the bag: the button must work when they come back.
      io.setBusy(false);
      return;
    },
    () => io.onProblem(ORDER_NOT_PLACED),
  );
}

/** "Cancel order": one cancel per tap; never stuck on "Cancelling…". */
export function cancelOrderTap(guard: { current: boolean }, io: CancelIo): Promise<GuardResult> {
  return runGuarded(
    guard,
    async () => {
      if (!(await io.confirm())) return;
      io.setCancelling(true);
      let words: string | null;
      try {
        words = await io.cancel();
      } finally {
        io.setCancelling(false);
      }
      io.onWords(words);
    },
    () => io.onWords(CANCEL_FAILED),
  );
}
