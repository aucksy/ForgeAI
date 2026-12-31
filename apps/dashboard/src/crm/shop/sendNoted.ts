/**
 * R-1253: one send in the app, with what this browser remembers about it. Used by the Messages page and the AI Assistant.
 *  - The group's members without the app are noted BEFORE the send: when the answer is lost, the Sent list still finds
 *    them by the words and the time (logic/sendQueue.ts groupOf). A send the server refused leaves no note.
 *  - Who already got these words on WhatsApp counts for the sent message too.
 */
import { dateISOFromEpoch } from '../logic/dates';
import { browserStore, messageListKey, readDone, saveDone, saveGroup, waitingKey, wordsListKey, type KeyValueStore, type NotedMessage } from '../logic/sendQueue';
import { errorText } from './logic';

export interface SendNote extends NotedMessage {
  /** The group's members without the app; null = a message to everyone. */
  members: readonly string[] | null;
}

/** The server said no, so nothing was saved. Anything else (no answer, still saving) may have gone. PURE. */
export function wasRefused(err: unknown): boolean {
  return /\b(OFFER_TODAY|OFFER_WEEK|TOO_MANY|TOO_LONG|EMPTY|NO_ONE|BAD_TIME|BAD_KEY|SUSPENDED)\b/.test(errorText(err));
}

export async function sendNoted<T extends { id: string }>(
  gymId: string,
  note: SendNote,
  run: () => Promise<T>,
  store: KeyValueStore | null = browserStore(),
  now: number = Date.now(),
): Promise<T> {
  const waiting = waitingKey(note);
  if (note.members) saveGroup(store, gymId, waiting, note.members, now);
  try {
    const m = await run();
    if (note.members) {
      saveGroup(store, gymId, m.id, note.members, now);
      saveGroup(store, gymId, waiting, null, now);
    }
    const before = readDone(store, gymId, wordsListKey(note, dateISOFromEpoch(now)));
    if (before.size > 0) saveDone(store, gymId, messageListKey(m.id), new Set([...before, ...readDone(store, gymId, messageListKey(m.id))]), now);
    return m;
  } catch (e) {
    if (note.members && wasRefused(e)) saveGroup(store, gymId, waiting, null, now);
    throw e;
  }
}
