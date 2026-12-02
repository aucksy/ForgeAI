/**
 * R-784 (F294): the shop's order buttons. Tests first: not built yet (G3).
 */
import type { GuardResult } from '@/lib/guardedAction';

export const ORDER_NOT_PLACED = 'Your order may not have gone through. Check My orders before you try again.';
export const CANCEL_FAILED = "Couldn't cancel the order. Try again.";

export type PlaceAnswer = { ok: true } | { ok: false; message: string };

export interface PlaceIo {
  place: () => Promise<PlaceAnswer>;
  setBusy: (busy: boolean) => void;
  onPlaced: () => void;
  onProblem: (words: string | null) => void;
}

export interface CancelIo {
  confirm: () => Promise<boolean>;
  cancel: () => Promise<string | null>;
  setCancelling: (on: boolean) => void;
  onWords: (words: string | null) => void;
}

export async function placeOrderTap(_guard: { current: boolean }, _io: PlaceIo): Promise<GuardResult> {
  return 'busy'; // R-784 not built
}

export async function cancelOrderTap(_guard: { current: boolean }, _io: CancelIo): Promise<GuardResult> {
  return 'busy'; // R-784 not built
}
