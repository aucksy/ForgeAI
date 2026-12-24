/**
 * Offline front desk, step 3 (owner #7): "Anything that cannot work offline is greyed out/disabled".
 * What every screen needs to know about the internet, provided by CrmProvider (store.tsx). Plain
 * data only (no UI imports), so the kit's Button can read it.
 */
import { createContext, useContext } from 'react';

import type { DeskState } from '../data/cloud';
import type { HeldMoney, RefusedMember } from '../data/outbox';

export interface OfflineInfo {
  /** An online gym whose server cannot be reached right now. */
  offline: boolean;
  /** Ids of records made on this device that are not on the server yet ("Waiting to send"). */
  waitingIds: ReadonlySet<string>;
  /** How many things wait to be sent (what is not saved is not counted: it waits for the owner). */
  waiting: number;
  /** This device has its own receipt series (it can take payments offline). */
  canPayOffline: boolean;
  /** R-1183: money and plans on this device that are not saved (refused by the server), for the lines beside the member. */
  heldMoney: readonly HeldMoney[];
  /** R-1183 (D7): new members on this device that the server refused. */
  refusedMembers: readonly RefusedMember[];
}

export const NO_OFFLINE: OfflineInfo = { offline: false, waitingIds: new Set(), waiting: 0, canPayOffline: false, heldMoney: [], refusedMembers: [] };

/** What the screens read from this desk's waiting list. PURE. */
export function offlineInfoOf(desk: DeskState | null): OfflineInfo {
  if (!desk) return NO_OFFLINE;
  return {
    offline: desk.offline,
    waitingIds: new Set(desk.waitingIds),
    // Not yet sent and not refused (what is not saved waits for the owner, filed under this gym).
    waiting: desk.waiting - desk.stuck,
    canPayOffline: desk.canPayOffline,
    heldMoney: desk.heldMoney,
    refusedMembers: desk.refusedMembers,
  };
}

/** The waiting list as it was at the last look. */
export interface SentMark {
  waiting: number;
  takenOff: number;
}

/**
 * R-1183 (D8): "All sent. Everything saved on this device is now online." only when the last things were really sent:
 * never after something was removed or cleared, in this window or in another one that shares the list. PURE.
 */
export function saysAllSent(was: SentMark, desk: DeskState | null): boolean {
  return desk !== null && !desk.offline && was.waiting > 0 && desk.waiting === 0 && desk.takenOff === was.takenOff;
}

export const OfflineContext = createContext<OfflineInfo>(NO_OFFLINE);

export function useOffline(): OfflineInfo {
  return useContext(OfflineContext);
}

/** Under a greyed-out button while offline. */
export const NEEDS_INTERNET_WORDS = 'Needs internet';
