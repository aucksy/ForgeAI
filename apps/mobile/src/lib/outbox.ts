/**
 * R-764 (D-46): one outbox for work the phone sends in the background. Before it, a Health removal of a
 * deleted workout, a "Did this solve it?" tap or a records rebuild after a restore was tried once and,
 * on failure, dropped with a log line. Now the failing site keeps the work here and it is tried again:
 * at app start, each return to the front and when the internet comes back (outboxStart.ts), and by the
 * Android catch-up job (catchUpRun.ts).
 *
 * Rules (docs/designs/R-764.md):
 *  - one item per kind and key: keeping it again replaces its data (the last tap wins) or merges it
 *    (`merge`, e.g. a list of ids);
 *  - waits between tries: 30 s, 2 min, 8 min, 32 min, then every hour; a forced drain (start, front,
 *    internet back) ignores the waits but never retries within 30 s of the last try;
 *  - a clock moved back: an item whose next try is over an hour ahead is tried now;
 *  - older than 30 days: one more try, then dropped with a log line; a kind may also give up after
 *    `maxTries`;
 *  - one lock for every read-modify-write. A send runs OUTSIDE the lock; its try is written before it
 *    starts (a killed app keeps the item), and afterwards the list is read again and only that item is
 *    changed, so nothing kept meanwhile, and nothing Erase all data removed meanwhile, is undone.
 * Lives in AsyncStorage under OUTBOX_KEY (Erase all data removes it; not in the backup). Never throws.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const OUTBOX_KEY = 'mettleup-outbox-v1';
const MIN = 60_000;
const HOUR = 60 * MIN;
/** An item is dropped after its first failed try past this age. */
export const OUTBOX_MAX_AGE_MS = 30 * 24 * HOUR;
/** A forced drain never retries an item tried less than this long ago. */
export const OUTBOX_FORCE_FLOOR_MS = 30_000;
const WAITS = [30_000, 2 * MIN, 8 * MIN, 32 * MIN, HOUR] as const;

export type OutboxSendResult = 'sent' | 'retry' | 'drop' | { retry: unknown };
export interface OutboxItem {
  id: string;
  kind: string;
  key: string;
  data: unknown;
  /** Tries so far (keeping it counts as the first: the site tried before keeping it). */
  tries: number;
  nextAt: number;
  addedAt: number;
  lastTryAt: number;
  lastError: string | null;
}
type Sender = { send: (data: unknown) => Promise<OutboxSendResult>; maxTries?: number };

/** The wait after `tries` tries. PURE. */
export function outboxWaitMs(tries: number): number {
  const i = Math.min(Math.max(1, Math.floor(tries)), WAITS.length) - 1;
  return WAITS[i];
}

/** Whether an item is tried in a drain at `now`. PURE. */
export function isDue(item: Pick<OutboxItem, 'nextAt' | 'lastTryAt'>, now: number, force = false): boolean {
  if (item.nextAt - now > HOUR) return true; // the clock was moved back
  if (force) return now < item.lastTryAt || now - item.lastTryAt >= OUTBOX_FORCE_FLOOR_MS;
  return now >= item.nextAt;
}

function parse(raw: string | null): OutboxItem[] {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw) as unknown;
    if (!Array.isArray(v)) return [];
    return v.filter(
      (x): x is OutboxItem =>
        x != null && typeof x === 'object' && typeof (x as OutboxItem).id === 'string' && typeof (x as OutboxItem).kind === 'string' && typeof (x as OutboxItem).key === 'string',
    );
  } catch (e) {
    console.warn('[ForgeErr] outbox: the kept list could not be read; starting empty', e);
    return [];
  }
}

const senders = new Map<string, Sender>();
const keptListeners = new Set<() => void>();
/** Ids being sent right now: keeping onto one gives the item a new id, so the send's result cannot remove the new data. */
const inFlight = new Set<string>();
let lock: Promise<unknown> = Promise.resolve();
let drainChain: Promise<unknown> = Promise.resolve();
let seq = 0;

/** Run `fn` under the one lock. */
function locked<T>(fn: () => Promise<T>): Promise<T> {
  const run = lock.then(fn, fn);
  lock = run.catch(() => undefined);
  return run;
}

async function read(): Promise<OutboxItem[]> {
  return parse(await AsyncStorage.getItem(OUTBOX_KEY));
}
async function write(list: OutboxItem[]): Promise<void> {
  if (list.length === 0) await AsyncStorage.removeItem(OUTBOX_KEY);
  else await AsyncStorage.setItem(OUTBOX_KEY, JSON.stringify(list));
}
function newId(now: number): string {
  seq += 1;
  return `${now.toString(36)}-${seq.toString(36)}-${Math.floor(Math.random() * 1e9).toString(36)}`;
}

/**
 * Keep work that could not be sent. `merge(old, add)` joins it with work of the same kind and key
 * already waiting; without it the new data replaces the old. Never throws.
 */
export async function keepOutbox(
  kind: string,
  key: string,
  data: unknown,
  opts: { now?: number; merge?: (old: unknown, add: unknown) => unknown } = {},
): Promise<void> {
  const now = opts.now ?? Date.now();
  try {
    await locked(async () => {
      const list = await read();
      const i = list.findIndex((x) => x.kind === kind && x.key === key);
      if (i >= 0) {
        const old = list[i];
        list[i] = {
          ...old,
          id: inFlight.has(old.id) ? newId(now) : old.id,
          data: opts.merge ? opts.merge(old.data, data) : data,
          nextAt: Math.min(old.nextAt, now + outboxWaitMs(1)),
        };
      } else {
        list.push({ id: newId(now), kind, key, data, tries: 1, nextAt: now + outboxWaitMs(1), addedAt: now, lastTryAt: now, lastError: null });
      }
      await write(list);
    });
  } catch (e) {
    console.warn(`[ForgeErr] outbox: could not keep ${kind}`, e);
    return;
  }
  for (const cb of keptListeners) {
    try {
      cb();
    } catch (e) {
      console.warn('[ForgeErr] outbox: a kept-item listener', e);
    }
  }
}

/**
 * Work that was kept BEFORE it was tried is done now: `rest(old)` gives what is still to do, null = nothing (the item goes).
 * No item = nothing happens. Never throws: an item that stays is only done once more.
 */
export async function settleOutbox(kind: string, key: string, rest: (old: unknown) => unknown): Promise<void> {
  try {
    await locked(async () => {
      const list = await read();
      const i = list.findIndex((x) => x.kind === kind && x.key === key);
      if (i < 0) return;
      const left = rest(list[i].data);
      if (left == null) list.splice(i, 1);
      else list[i] = { ...list[i], data: left };
      await write(list);
    });
  } catch (e) {
    console.warn(`[ForgeErr] outbox: could not settle ${kind}`, e);
  }
}

/** The owner of a kind says how to send it. `maxTries`: give up (logged) after that many tries. */
export function registerOutboxSender(kind: string, send: (data: unknown) => Promise<OutboxSendResult>, opts: { maxTries?: number } = {}): void {
  senders.set(kind, { send, maxTries: opts.maxTries });
}

/** Told each time an item is kept (the catch-up job registers itself). Returns the stop. */
export function onOutboxKept(cb: () => void): () => void {
  keptListeners.add(cb);
  return () => keptListeners.delete(cb);
}

/** What is waiting now (tests, the catch-up job). Never throws. */
export async function readOutbox(): Promise<OutboxItem[]> {
  try {
    return await read();
  } catch (e) {
    console.warn('[ForgeErr] outbox: reading', e);
    return [];
  }
}

function why(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function drainOnce(now: number, force: boolean, kinds: readonly string[] | undefined): Promise<{ sent: number; left: number; dropped: number }> {
  let sent = 0;
  let dropped = 0;
  const due = await locked(async () => (await read()).filter((x) => (!kinds || kinds.includes(x.kind)) && senders.has(x.kind) && isDue(x, now, force)));
  for (const item of due) {
    const sender = senders.get(item.kind);
    if (!sender) continue;
    // Write the try first: if the app is killed during the send, the item stays (and counts the try).
    const marked = await locked(async () => {
      const list = await read();
      const i = list.findIndex((x) => x.id === item.id);
      if (i < 0) return null; // erased, or sent by another drain
      const tries = list[i].tries + 1;
      list[i] = { ...list[i], tries, lastTryAt: now, nextAt: now + outboxWaitMs(tries) };
      await write(list);
      return list[i];
    });
    if (!marked) continue;
    inFlight.add(marked.id);
    let result: OutboxSendResult;
    let error: string | null = null;
    try {
      result = await sender.send(marked.data);
    } catch (e) {
      result = 'retry';
      error = why(e);
    }
    const outcome = await locked(async () => {
      // Under the lock: a keep that runs just now still sees the send, and gives the item a new id.
      inFlight.delete(marked.id);
      const list = await read();
      const i = list.findIndex((x) => x.id === marked.id);
      if (i < 0) return 'gone' as const; // erased meanwhile, or kept again with new data (new id)
      if (result === 'sent' || result === 'drop') {
        list.splice(i, 1);
        await write(list);
        return result;
      }
      const tooOld = now - list[i].addedAt > OUTBOX_MAX_AGE_MS;
      const tooMany = sender.maxTries != null && list[i].tries >= sender.maxTries;
      if (tooOld || tooMany) {
        list.splice(i, 1);
        await write(list);
        console.warn(`[ForgeErr] outbox: gave up on ${marked.kind} after ${marked.tries} tries${tooOld ? ' (30 days)' : ''}`, error ?? '');
        return 'drop' as const;
      }
      list[i] = { ...list[i], lastError: error ?? 'retry', data: typeof result === 'object' ? result.retry : list[i].data };
      await write(list);
      console.warn(`[outbox] ${marked.kind} not sent yet (try ${marked.tries})`, error ?? '');
      return 'retry' as const;
    });
    if (outcome === 'sent') sent += 1;
    else if (outcome === 'drop') dropped += 1;
  }
  // Prune: work no sender knows (an older build's kind) is dropped after 30 days too.
  const left = await locked(async () => {
    const list = await read();
    const keep = list.filter((x) => senders.has(x.kind) || now - x.addedAt <= OUTBOX_MAX_AGE_MS);
    if (keep.length !== list.length) {
      dropped += list.length - keep.length;
      await write(keep);
      console.warn('[ForgeErr] outbox: dropped work no sender knows, kept over 30 days');
    }
    return keep.length;
  });
  return { sent, left, dropped };
}

/**
 * Try what is due. `force`: start, front, internet back (ignores the waits, keeps the 30 s floor).
 * `kinds`: only these (the background job). Drains run one after another. Never throws.
 */
export function drainOutbox(opts: { now?: number; force?: boolean; kinds?: readonly string[] } = {}): Promise<{ sent: number; left: number; dropped: number }> {
  const run = drainChain.then(() => drainOnce(opts.now ?? Date.now(), opts.force === true, opts.kinds));
  drainChain = run.catch(() => undefined);
  return run.catch((e: unknown) => {
    console.warn('[ForgeErr] outbox: draining', e);
    return { sent: 0, left: -1, dropped: 0 };
  });
}

/** Tests only. */
export function resetOutboxForTests(): void {
  senders.clear();
  keptListeners.clear();
  inFlight.clear();
  lock = Promise.resolve();
  drainChain = Promise.resolve();
}
