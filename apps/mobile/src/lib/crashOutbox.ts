/**
 * Crash reports that wait on the phone until the server took them (R-1139, design D6).
 *
 * One small file in the cache folder: [{ body, key, at }]. The cache is not in a phone backup, and "Erase all data"
 * removes every cache file whose name starts with "mettleup". The file is read again for each step, so an erase in
 * between is respected. A save writes a second file and moves it over the first, so a full phone keeps the old one.
 * No import of a native package here: crashStart.ts gives the real file.
 */

/** sent = the server took it; refused = it can never pass; keep = not now, try at a later start. */
export type CrashAnswer = 'sent' | 'refused' | 'keep';
export type CrashSend = (body: string) => Promise<CrashAnswer>;

export const CRASH_FILE = 'mettleup-crash.json';
export const CRASH_FILE_NEW = 'mettleup-crash.json.new';
export const KEEP_REPORTS = 10;
export const KEEP_DAYS = 30;
/** Waiting reports that may go out in one app run, all calls of sendWaiting together. */
export const WAITING_PER_RUN = 5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** The phone's files, all calls synchronous: a crashing app has no time to wait. They may throw. */
export interface CrashStore {
  read(name: string): string | null;
  /** A write that fails can leave the file empty (a full phone). */
  write(name: string, text: string): void;
  /** Over the file that is there. */
  move(from: string, to: string): void;
}

export interface WaitingReport {
  body: string;
  key: string;
  /** When it crashed (ms). */
  at: number;
}

/** One for the whole app run: every sender looks at it. */
export interface CrashRun {
  sends: number;
  /** The server gave no yes and no no: nothing more goes out from the file in this run. */
  stopped: boolean;
  sending: Map<string, Promise<CrashAnswer>>;
  /** Answered for good in this run, and when: a file that cannot be written, or a second read, does not send it twice. */
  finished: Map<string, number>;
}

export interface CrashOutbox {
  run: CrashRun;
  add(body: string, at?: number): { key: string; saved: boolean };
  remove(key: string): void;
  waiting(): WaitingReport[];
  /** Send one report now, and take it off the phone after a final answer. Never throws. */
  deliver(key: string, body: string, send: CrashSend): Promise<CrashAnswer>;
  now(): number;
}

interface Fields {
  message: string;
  stack: string;
  app: string;
  screen: string;
}

function fieldsOf(body: string): Fields {
  const text = (v: unknown): string => (typeof v === 'string' ? v : '');
  try {
    const b = JSON.parse(body) as Record<string, unknown> | null;
    return { message: text(b?.message), stack: text(b?.stack), app: text(b?.app), screen: text(b?.screen) };
  } catch {
    return { message: body, stack: '', app: '', screen: '' }; // quiet: a body that is no JSON is known by its own text
  }
}

/** The stack in two parts: its message line(s), if any, and the code places after them. PURE. */
function split(f: Fields): { head: string[]; places: string[] } {
  const lines = f.stack.split('\n').filter((l) => l.trim() !== '');
  const head = f.message && f.stack.startsWith(f.message) ? f.message.split('\n').filter((l) => l.trim() !== '').length : 0;
  return { head: lines.slice(0, head), places: lines.slice(head) };
}

/** What makes two crashes the same: version, screen, first 200 letters of the message, first 3 places. PURE. */
export function crashKey(body: string): string {
  const f = fieldsOf(body);
  return [f.app, f.screen, f.message.slice(0, 200), ...split(f).places.slice(0, 3).map((l) => l.trim())].join('\n');
}

/**
 * A report that goes out a day or more after its crash says so, as line 5 of the places. The server names a kind by
 * the first 3 lines, so this line never makes a new kind; with fewer than 4 lines it is left out. PURE.
 */
export function withDayLine(body: string, ageMs: number): string {
  const days = Math.floor(ageMs / DAY_MS);
  if (days < 1) return body;
  const { head, places } = split(fieldsOf(body));
  if (places.length < 4) return body;
  const line = `sent ${days} ${days === 1 ? 'day' : 'days'} after the crash`;
  const stack = [...head, ...places.slice(0, 4), line, ...places.slice(4)].join('\n');
  return JSON.stringify({ ...(JSON.parse(body) as object), stack });
}

function isReport(v: unknown): v is WaitingReport {
  const r = v as Partial<WaitingReport> | null;
  return typeof r === 'object' && r !== null && typeof r.body === 'string' && typeof r.key === 'string' && typeof r.at === 'number' && Number.isFinite(r.at);
}

export function makeOutbox(store: CrashStore, now: () => number = Date.now): CrashOutbox {
  const run: CrashRun = { sends: 0, stopped: false, sending: new Map(), finished: new Map() };

  const read = (): WaitingReport[] => {
    try {
      // Only the new file is there: the app ended in the middle of the move, and the new one is whole.
      const text = store.read(CRASH_FILE) ?? store.read(CRASH_FILE_NEW);
      if (text === null) return [];
      const list: unknown = JSON.parse(text);
      return Array.isArray(list) ? list.filter(isReport).sort((a, b) => a.at - b.at) : [];
    } catch (e) {
      // The kind of the error only: the text of a JSON error can quote the file.
      console.warn('[crash] the waiting reports could not be read', e instanceof Error ? e.name : typeof e);
      return [];
    }
  };
  const write = (list: WaitingReport[]): boolean => {
    try {
      store.write(CRASH_FILE_NEW, JSON.stringify(list));
      store.move(CRASH_FILE_NEW, CRASH_FILE);
      return true;
    } catch (e) {
      console.warn('[crash] the waiting reports could not be saved', e);
      return false;
    }
  };

  const waiting = (): WaitingReport[] => {
    const all = read();
    const time = now();
    // A crash time after now comes from a clock that was wrong then; without this the report could stay for ever.
    const young = all.map((r) => (r.at > time ? { ...r, at: time } : r)).filter((r) => time - r.at <= KEEP_DAYS * DAY_MS);
    if (young.length < all.length || all.some((r) => r.at > time)) write(young);
    return young;
  };
  const remove = (key: string): void => {
    const all = read();
    const left = all.filter((r) => r.key !== key);
    if (left.length < all.length) write(left);
  };

  return {
    run,
    now,
    waiting,
    remove,
    add(body, at = now()) {
      const key = crashKey(body);
      const all = waiting();
      if (all.some((r) => r.key === key)) return { key, saved: true };
      // Told in this run already, and this crash is from before that: the phone part has given it twice. A crash of
      // the same kind that happens now is a new one, and is saved.
      const told = run.finished.get(key);
      if (told !== undefined && at < told) return { key, saved: true };
      const next = [...all, { body, key, at: Math.min(at, now()) }].sort((a, b) => a.at - b.at).slice(-KEEP_REPORTS);
      return { key, saved: write(next) };
    },
    deliver(key, body, send) {
      const running = run.sending.get(key);
      if (running) return running;
      const job = (async (): Promise<CrashAnswer> => {
        let answer: CrashAnswer = 'keep';
        try {
          answer = await send(body);
        } catch (e) {
          console.warn('[crash] a report could not be sent', e);
        }
        if (answer === 'keep') {
          run.stopped = true;
        } else {
          run.finished.set(key, now());
          remove(key);
        }
        run.sending.delete(key);
        return answer;
      })();
      run.sending.set(key, job);
      return job;
    },
  };
}

/**
 * Send what waits, oldest first, one after the other. It may be called more than once in a run: the outbox holds one
 * shared state, so all calls together send at most WAITING_PER_RUN, never a report that is on its way, and nothing
 * after the first "not now".
 */
export async function sendWaiting(outbox: CrashOutbox, send: CrashSend): Promise<void> {
  const { run } = outbox;
  while (!run.stopped && run.sends < WAITING_PER_RUN) {
    const next = outbox.waiting().find((r) => !run.sending.has(r.key) && !run.finished.has(r.key));
    if (!next) return;
    run.sends += 1;
    await outbox.deliver(next.key, withDayLine(next.body, outbox.now() - next.at), send);
  }
}
