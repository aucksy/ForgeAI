// R-1139 (design D6): a crash report waits on the phone until the server took it.
import { describe, expect, it, vi } from 'vitest';

import { CRASH_FILE, CRASH_FILE_NEW, KEEP_DAYS, KEEP_REPORTS, WAITING_PER_RUN, crashKey, makeOutbox, sendWaiting, withDayLine } from '@/lib/crashOutbox';

const DAY = 24 * 60 * 60 * 1000;
const START = Date.UTC(2030, 0, 10, 12);

type Answer = 'sent' | 'refused' | 'keep';

/** A phone's files. A full phone does what a real one does: the write first empties the file, then fails. */
function memory(files: Record<string, string> = {}) {
  return {
    files,
    full: false,
    read(name: string): string | null {
      return files[name] ?? null;
    },
    write(name: string, text: string): void {
      files[name] = this.full ? '' : text;
      if (this.full) throw new Error('disk full');
    },
    move(from: string, to: string): void {
      if (!(from in files)) throw new Error('no such file');
      files[to] = files[from];
      delete files[from];
    },
  };
}

const PLACES = ['com.forgeai.a.A.one:1', 'com.forgeai.a.A.two:2', 'com.forgeai.a.A.three:3', 'com.forgeai.a.A.four:4', 'com.forgeai.a.A.five:5'];
function report(message: string, places: string[] = PLACES, app = '0.87.0', screen = 'app'): string {
  return JSON.stringify({ source: 'member', message, stack: places.join('\n'), app, screen, fatal: true });
}
const messages = (o: { waiting(): { body: string }[] }): string[] => o.waiting().map((w) => JSON.parse(w.body).message);
const sentMessages = (send: { mock: { calls: unknown[][] } }): string[] => send.mock.calls.map((c) => JSON.parse(c[0] as string).message);
/** A sender that gives the same answer each time. */
const answers = (a: Answer) => vi.fn(async (_body: string): Promise<Answer> => a);
/** A sender whose answer the test gives by hand. */
function slowSender() {
  const open: ((a: Answer) => void)[] = [];
  const send = vi.fn((_body: string) => new Promise<Answer>((resolve) => void open.push(resolve)));
  return { open, send };
}
function quiet() {
  return vi.spyOn(console, 'warn').mockImplementation(() => undefined);
}

describe('a report waits until it is delivered', () => {
  it('a crash with no internet: it goes out once at the next start with internet, with the version that crashed', async () => {
    const phone = memory();
    const before = makeOutbox(phone, () => START);
    before.add(report('a', PLACES, '0.86.0'));
    await sendWaiting(before, answers('keep'));

    const later = makeOutbox(phone, () => START + 60_000);
    const send = answers('sent');
    await sendWaiting(later, send);
    await sendWaiting(later, send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(send.mock.calls[0][0]).app).toBe('0.86.0');
    expect(later.waiting()).toHaveLength(0);
  });

  it('still no internet at the next start: the report stays', async () => {
    const phone = memory();
    makeOutbox(phone, () => START).add(report('a'));
    for (let i = 1; i <= 3; i++) await sendWaiting(makeOutbox(phone, () => START + i), answers('keep'));
    expect(messages(makeOutbox(phone, () => START + 9))).toEqual(['a']);
  });

  it('the app is closed before the send ends: the report is still on the phone', async () => {
    const phone = memory();
    const first = makeOutbox(phone, () => START);
    first.add(report('a'));
    const { send } = slowSender();
    void sendWaiting(first, send);
    expect(send).toHaveBeenCalledTimes(1);

    const next = makeOutbox(phone, () => START + 1);
    const again = answers('sent');
    await sendWaiting(next, again);
    expect(sentMessages(again)).toEqual(['a']);
  });

  it('the server is busy: the report stays, and no other waiting report goes out in this run', async () => {
    const phone = memory();
    const outbox = makeOutbox(phone, () => START);
    outbox.add(report('a'));
    outbox.add(report('b'));
    const send = answers('keep');
    await sendWaiting(outbox, send);
    await sendWaiting(outbox, send);
    expect(sentMessages(send)).toEqual(['a']);
    expect(messages(outbox)).toEqual(['a', 'b']);

    const next = answers('sent');
    await sendWaiting(makeOutbox(phone, () => START + 1), next);
    expect(sentMessages(next)).toEqual(['a', 'b']);
  });

  it('a sender that throws counts as no answer', async () => {
    const warn = quiet();
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('a'));
    await sendWaiting(outbox, async () => Promise.reject(new Error('no network')));
    expect(messages(outbox)).toEqual(['a']);
    expect(outbox.run.stopped).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('the server refuses for good: the report is deleted, and the next one still goes out', async () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('a'));
    outbox.add(report('b'));
    const send = answers('refused');
    await sendWaiting(outbox, send);
    expect(sentMessages(send)).toEqual(['a', 'b']);
    expect(outbox.waiting()).toHaveLength(0);
  });

  it('the same words with another place or another version: two reports; the same crash again: one', () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('Phone froze, on screen'));
    outbox.add(report('Phone froze, on screen'));
    expect(outbox.waiting()).toHaveLength(1);
    outbox.add(report('Phone froze, on screen', ['com.forgeai.b.B.other:1']));
    outbox.add(report('Phone froze, on screen', PLACES, '0.88.0'));
    outbox.add(report('Phone froze, on screen', PLACES, '0.87.0', 'android/frozen'));
    expect(outbox.waiting()).toHaveLength(4);
  });

  it('the key holds the first 3 places only, and the message line of a stack is no place', () => {
    const js = (fourth: string): string => report('TypeError: x', ['TypeError: x', '    at a (1)', '    at b (2)', '    at c (3)', fourth]);
    expect(crashKey(js('    at d (4)'))).toBe(crashKey(js('    at e (5)')));
    expect(crashKey(report('m', ['1', '2', '3', '4']))).toBe(crashKey(report('m', ['1', '2', '3', '9'])));
    expect(crashKey(report('m', ['1', '2', '3']))).not.toBe(crashKey(report('m', ['1', '2', '9'])));
  });

  it('oldest first, one after the other', async () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('new'), START - 1000);
    outbox.add(report('old'), START - 9000);
    const { open, send } = slowSender();
    const run = sendWaiting(outbox, send);
    expect(sentMessages(send)).toEqual(['old']);
    open[0]('sent');
    await vi.waitFor(() => expect(sentMessages(send)).toEqual(['old', 'new']));
    open[1]('sent');
    await run;
    expect(outbox.waiting()).toHaveLength(0);
  });

  it('one shared state: at most 5 in all calls of a run, also with two calls at the same time', async () => {
    const outbox = makeOutbox(memory(), () => START);
    for (let i = 0; i < 8; i++) outbox.add(report(`kind ${i}`), START - 100 + i);
    const send = answers('sent');
    await Promise.all([sendWaiting(outbox, send), sendWaiting(outbox, send)]);
    await sendWaiting(outbox, send);
    expect(WAITING_PER_RUN).toBe(5);
    expect(sentMessages(send)).toEqual(['kind 0', 'kind 1', 'kind 2', 'kind 3', 'kind 4']);
    expect(messages(outbox)).toEqual(['kind 5', 'kind 6', 'kind 7']);
  });

  it('a key in flight is skipped by a second call', async () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('a'));
    const { open, send } = slowSender();
    const one = sendWaiting(outbox, send);
    await sendWaiting(outbox, send);
    expect(send).toHaveBeenCalledTimes(1);
    open[0]('sent');
    await one;
    expect(outbox.waiting()).toHaveLength(0);
  });

  it('a new crash tries once by itself, also after the run has stopped; the waiting ones do not', async () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('old'));
    await sendWaiting(outbox, answers('keep'));
    const send = answers('sent');
    await outbox.deliver(outbox.add(report('new')).key, report('new'), send);
    await sendWaiting(outbox, send);
    expect(sentMessages(send)).toEqual(['new']);
    expect(messages(outbox)).toEqual(['old']);
  });

  it('a new crash with no answer stops the waiting ones too', async () => {
    const outbox = makeOutbox(memory(), () => START);
    outbox.add(report('old'));
    const send = answers('keep');
    await outbox.deliver(outbox.add(report('new')).key, report('new'), send);
    await sendWaiting(outbox, send);
    expect(sentMessages(send)).toEqual(['new']);
  });

  it('a report that was sent but could not be deleted is not sent again in this run', async () => {
    const warn = quiet();
    const phone = memory();
    const outbox = makeOutbox(phone, () => START);
    outbox.add(report('a'));
    phone.full = true;
    const send = answers('sent');
    await sendWaiting(outbox, send);
    expect(messages(outbox)).toEqual(['a']); // really not deleted
    await sendWaiting(outbox, send);
    expect(send).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('a crash that was told in this run and is read again is not saved again; a new crash of the same kind is', async () => {
    let clock = START;
    const outbox = makeOutbox(memory(), () => clock);
    outbox.add(report('a'), START - 1000);
    await sendWaiting(outbox, answers('sent'));
    expect(outbox.add(report('a'), START - 1000).saved).toBe(true);
    expect(outbox.waiting()).toHaveLength(0);
    clock += 1;
    outbox.add(report('a'));
    expect(messages(outbox)).toEqual(['a']);
  });
});

describe('limits on the phone', () => {
  it('more than 10 kinds: the oldest goes', () => {
    const outbox = makeOutbox(memory(), () => START);
    for (let i = 0; i < KEEP_REPORTS + 2; i++) outbox.add(report(`kind ${i}`), START - 1000 + i);
    expect(KEEP_REPORTS).toBe(10);
    expect(messages(outbox)[0]).toBe('kind 2');
    expect(outbox.waiting()).toHaveLength(10);
  });

  it('older than 30 days: deleted from the file, not sent', async () => {
    const phone = memory();
    makeOutbox(phone, () => START).add(report('a'));
    const send = answers('sent');
    await sendWaiting(makeOutbox(phone, () => START + KEEP_DAYS * DAY + 1), send);
    expect(KEEP_DAYS).toBe(30);
    expect(send).toHaveBeenCalledTimes(0);
    expect(JSON.parse(phone.files[CRASH_FILE])).toEqual([]);
  });

  it('a crash time in the future (a wrong clock) counts as now, so it still ends after 30 days', () => {
    const phone = memory();
    makeOutbox(phone, () => START).add(report('a'), START + 400 * DAY);
    expect(makeOutbox(phone, () => START).waiting()[0].at).toBe(START);
  });

  it('the clock was a year ahead at the crash and is right again: the report ends 30 days after that', () => {
    const phone = memory();
    makeOutbox(phone, () => START + 365 * DAY).add(report('a'));
    expect(makeOutbox(phone, () => START).waiting()[0].at).toBe(START);
    expect(JSON.parse(phone.files[CRASH_FILE])[0].at).toBe(START);
    expect(makeOutbox(phone, () => START + KEEP_DAYS * DAY).waiting()).toHaveLength(1);
    expect(makeOutbox(phone, () => START + KEEP_DAYS * DAY + 1).waiting()).toHaveLength(0);
  });
});

describe('a broken or full phone file', () => {
  it.each(['', '{', 'null', '{"a":1}', '[1,null,{"body":5}]'])('%s counts as empty, and a new report is kept', (text) => {
    const warn = quiet();
    const phone = memory({ [CRASH_FILE]: text });
    const outbox = makeOutbox(phone, () => START);
    expect(outbox.waiting()).toHaveLength(0);
    expect(outbox.add(report('a')).saved).toBe(true);
    expect(messages(outbox)).toEqual(['a']);
    warn.mockRestore();
  });

  it('a full phone: a new crash is not saved, still goes out, and the reports that wait stay whole', async () => {
    const warn = quiet();
    const phone = memory();
    const outbox = makeOutbox(phone, () => START);
    for (const m of ['a', 'b', 'c']) outbox.add(report(m));
    phone.full = true;
    const added = outbox.add(report('new'));
    expect(added.saved).toBe(false);
    const send = answers('sent');
    await outbox.deliver(added.key, report('new'), send);
    expect(sentMessages(send)).toEqual(['new']);
    expect(messages(makeOutbox(phone, () => START + 1))).toEqual(['a', 'b', 'c']);
    warn.mockRestore();
  });

  it('the app ends in the middle of the move: the new file is read, and the next save makes one file again', () => {
    const first = memory();
    makeOutbox(first, () => START).add(report('a'));
    const phone = memory({ [CRASH_FILE_NEW]: first.files[CRASH_FILE] });
    const outbox = makeOutbox(phone, () => START);
    expect(messages(outbox)).toEqual(['a']);
    outbox.add(report('b'));
    expect(messages(outbox)).toEqual(['a', 'b']);
    expect(Object.keys(phone.files)).toEqual([CRASH_FILE]);
  });

  it('a file that cannot be read or written: nothing throws, the failure is logged, and a new report still goes out', async () => {
    const warn = quiet();
    const broken = {
      read: (): string | null => {
        throw new Error('no access');
      },
      write: (): void => {
        throw new Error('disk full');
      },
      move: (): void => {
        throw new Error('disk full');
      },
    };
    const outbox = makeOutbox(broken, () => START);
    const added = outbox.add(report('a'));
    expect(added.saved).toBe(false);
    expect(warn).toHaveBeenCalled();
    const send = answers('sent');
    expect(await outbox.deliver(added.key, report('a'), send)).toBe('sent');
    await sendWaiting(outbox, send);
    expect(send).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it('only its own file is written: a backup file stays as it is', async () => {
    const phone = memory({ 'mettleup-backup-2030-01-01.zip': 'backup', 'mettleup-history-2030-01-01.csv': 'history' });
    const outbox = makeOutbox(phone, () => START);
    outbox.add(report('a'));
    await sendWaiting(outbox, answers('sent'));
    expect(Object.keys(phone.files).sort()).toEqual(['mettleup-backup-2030-01-01.zip', CRASH_FILE, 'mettleup-history-2030-01-01.csv'].sort());
    expect(phone.files['mettleup-backup-2030-01-01.zip']).toBe('backup');
    expect(CRASH_FILE).toBe('mettleup-crash.json');
  });
});

describe('the day line', () => {
  const lines = (body: string): string[] => JSON.parse(body).stack.split('\n');

  it('4 places or more: it is line 5; fewer: there is none', () => {
    expect(lines(withDayLine(report('m'), 3 * DAY))).toEqual([...PLACES.slice(0, 4), 'sent 3 days after the crash', PLACES[4]]);
    expect(lines(withDayLine(report('m', PLACES.slice(0, 4)), 3 * DAY))[4]).toBe('sent 3 days after the crash');
    expect(withDayLine(report('m', PLACES.slice(0, 3)), 3 * DAY)).toBe(report('m', PLACES.slice(0, 3)));
    expect(withDayLine(report('m', []), 3 * DAY)).toBe(report('m', []));
  });

  it('one day has no "s", and less than a day has no line', () => {
    expect(lines(withDayLine(report('m'), DAY))[4]).toBe('sent 1 day after the crash');
    expect(withDayLine(report('m'), DAY - 1)).toBe(report('m'));
  });

  it('the message line of a stack is not counted', () => {
    const body = report('TypeError: x', ['TypeError: x', ...PLACES]);
    expect(lines(withDayLine(body, 2 * DAY))[5]).toBe('sent 2 days after the crash');
  });

  it('it goes into the sent report only, and the report on the phone keeps its form', async () => {
    const phone = memory();
    makeOutbox(phone, () => START).add(report('m'));
    const later = makeOutbox(phone, () => START + 2 * DAY + 5000);
    const send = answers('keep');
    await sendWaiting(later, send);
    expect(send.mock.calls[0][0]).toContain('sent 2 days after the crash');
    expect(later.waiting()[0].body).toBe(report('m'));
  });
});
