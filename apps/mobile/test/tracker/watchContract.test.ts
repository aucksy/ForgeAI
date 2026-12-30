/**
 * R-1161 (watch-and-phone-agree, task 2.6): the link between the phone app and the Wear OS watch app, read on both sides.
 *
 * A phone and its watch are often on different versions. So every key and every message path stands in one list,
 * test/fixtures/watch-link-contract.json, with what it means when it is not there ("absentMeans"). Kotlin builds only in
 * cloud CI, so this test reads the Kotlin as text (the same style as watchBridge.test.ts) and compares it with the list.
 *
 * Each check is a function that gives the faults it found. It runs on the real code (no fault) and on a small text that
 * has the fault (found), so a check that finds nothing any more is seen.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { RPE_CHOICES } from '@/tracker/lib/rpe';

type Kind = 'text' | 'number' | 'yes/no';
/** File name -> its Kotlin. */
type Sources = Record<string, string>;
interface Key {
  key: string;
  type: Kind;
  writer: string[];
  absentMeans: string;
  since: string;
}
interface Message {
  path: string;
  from: 'phone' | 'watch';
  writer: string;
  type: string;
  data: string;
  absentMeans: string;
  since: string;
  row?: string[];
  log?: string[];
}
interface Contract {
  items: Record<string, Key[]>;
  watchItems: Record<string, Key[]>;
  messages: Message[];
}
/** A key as the code writes or reads it: in which function, and the text of its value (writes only). */
interface Found {
  fn: string;
  key: string;
  expr: string;
  type: Kind | null;
}

const ROOT = path.join(__dirname, '../..');
const REST = 'modules/forge-rest/android/src/main/java/com/forgeai/rest';
const WEAR = 'android/wear/src/main/java/com/forgeai/wear';
const REST_ITEM = '/forge/rest';
const WORKOUT_ITEM = '/forge/workout';
/** R-1270: the data on the phone was erased. */
const CLEAR_ITEM = '/forge/clear';
/** The start of the four button messages: the code joins it with done, add, sub or skip. */
const ACT = '/forge/act';

const TO_DO =
  "What to do: add the key to watch-link-contract.json with 'absent means', and make sure an older app on the other side still works.";
const KEEP =
  'What to do: put it back. An app from 0.81.0 on the other side needs this key with this name and type; for a new meaning add a new key.';

const contract = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/watch-link-contract.json'), 'utf8')) as Contract;

/** Every Kotlin file of a folder as it is. */
const kotlin = (dir: string): Sources => {
  const out: Sources = {};
  for (const f of fs.readdirSync(path.join(ROOT, dir))) {
    if (f.endsWith('.kt')) out[f] = fs.readFileSync(path.join(ROOT, dir, f), 'utf8').replace(/\r\n/g, '\n');
  }
  return out;
};

/** The code without its comments (spaces stand in their place): a key named in a comment is not a key. */
const withoutComments = (src: string): string =>
  src.replace(
    /"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\u[0-9a-fA-F]{4}|\\.|[^'\\\n])'|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,
    (t) => (t.startsWith('//') || t.startsWith('/*') ? t.replace(/[^\n]/g, ' ') : t),
  );

const codeOf = (files: Sources): Sources =>
  Object.fromEntries(Object.entries(files).map(([name, src]) => [name, withoutComments(src)]));

const watchRaw = kotlin(WEAR);
const phone = codeOf(kotlin(REST));
const watch = codeOf(watchRaw);

const FUN = /^ {2}(?:(?:private|internal|public|protected|override|inline|suspend|open) )*fun (?:<[^>\n]*> )?(\w+)\(/gm;

/** The function that holds the place [at] ("" = before the first one). */
const fnAt = (code: string, at: number): string => {
  let name = '';
  for (const m of code.matchAll(FUN)) {
    if (m.index > at) break;
    name = m[1];
  }
  return name;
};

/** The function [name] with its first line, up to the next function of the file. */
const fnBody = (code: string, name: string): string => {
  const all = [...code.matchAll(FUN)];
  const i = all.findIndex((m) => m[1] === name);
  if (i < 0) throw new Error(`fun ${name} is not in the file any more: this test reads it, so correct the name here`);
  return code.slice(all[i].index, all[i + 1]?.index ?? code.length);
};

/** The value that starts at [at]: up to the comma, line end or closing bracket that ends it. */
const valueAt = (code: string, at: number): string => {
  let depth = 0;
  let inText = false;
  let i = at;
  for (; i < code.length; i += 1) {
    const c = code[i];
    if (inText) {
      if (c === '\\') i += 1;
      else if (c === '"') inText = false;
    } else if (c === '"') inText = true;
    else if ('([{'.includes(c)) depth += 1;
    else if (')]}'.includes(c)) {
      if (depth === 0) break;
      depth -= 1;
    } else if ((c === ',' || c === '\n') && depth === 0) break;
  }
  return code.slice(at, i).trim();
};

/** The text of a `const val`, or its own name when it is not in this file (the list then does not know it). */
const constText = (code: string, name: string): string =>
  new RegExp(`const val ${name}(?:: String)? = "([^"]*)"`).exec(code)?.[1] ?? name;

const PUT_KIND: Record<string, Kind> = { Long: 'number', String: 'text', Boolean: 'yes/no' };

/** Every key that a file writes for the other device, with the function that writes it. */
const writesIn = (file: string, code: string): Found[] => {
  const owner = file.replace('.kt', '');
  const out: Found[] = [];
  const add = (at: number, end: number, quoted: string | undefined, constant: string | undefined, type: Kind | null): void => {
    out.push({
      fn: `${owner}.${fnAt(code, at)}`,
      key: quoted ?? constText(code, constant ?? ''),
      expr: valueAt(code, end),
      type,
    });
  };
  // "key" to value
  for (const m of code.matchAll(/(?:"([\w.-]+)"|\b([A-Z][A-Z0-9_]+)) to /g)) add(m.index, m.index + m[0].length, m[1], m[2], null);
  // values["key"] = value
  for (const m of code.matchAll(/\w\[(?:"([\w.-]+)"|([A-Z][A-Z0-9_]+))\] = /g)) add(m.index, m.index + m[0].length, m[1], m[2], null);
  // dataMap.putLong("key", value)
  for (const m of code.matchAll(/dataMap\.put(\w+)\(\s*(?:"([\w.-]+)"|(?:\w+\.)?([A-Z][A-Z0-9_]+)), /g)) {
    add(m.index, m.index + m[0].length, m[2], m[3], PUT_KIND[m[1]] ?? null);
  }
  // values.put("key", value): only in the file that fills the items (elsewhere it is JSON of another kind)
  if (file === 'WearSync.kt') {
    for (const m of code.matchAll(/\w\.put\((?:"([\w.-]+)"|([A-Z][A-Z0-9_]+)), /g)) add(m.index, m.index + m[0].length, m[1], m[2], null);
  }
  return out;
};

/** Which item a function of the phone fills. A function that is not here must not write a key. */
const PHONE_WRITERS: Record<string, string[]> = {
  'WearSync.rest': [REST_ITEM],
  'WearSync.restGone': [REST_ITEM],
  'WearWire.workoutItem': [WORKOUT_ITEM],
  'WearSync.settings': [WORKOUT_ITEM],
  'WearWire.lockedItem': [WORKOUT_ITEM],
  'WearSync.clearWatch': [CLEAR_ITEM],
  'WearSync.flush': [REST_ITEM, WORKOUT_ITEM, CLEAR_ITEM],
};
/** Which item a function of WatchSync.kt reads. */
const WATCH_READERS: Record<string, string[]> = {
  'WatchSync.apply': [REST_ITEM, WORKOUT_ITEM, CLEAR_ITEM],
  'WatchSync.clear': [CLEAR_ITEM],
  'WatchSync.rest': [REST_ITEM],
  'WatchSync.workout': [WORKOUT_ITEM],
  'WatchSync.entry': [WORKOUT_ITEM],
};
/** Which item of its own a function of the watch fills. */
const WATCH_WRITERS: Record<string, string[]> = {
  'WatchVersion.publish': ['/forge/watch-version'],
  'AmbientDiag.presenceItem': ['/forge/diag'],
  'AmbientDiag.push': ['/forge/diag'],
  'DiagSend.answer': ['/forge/diag'],
};

/** (a) Keys that the code writes and the list does not name, or names with another writer. */
const unlistedWrites = (found: Found[], writers: Record<string, string[]>, items: Record<string, Key[]>): string[] =>
  found.flatMap((w) => {
    const into = writers[w.fn];
    if (!into) return [`${w.fn} writes the key "${w.key}", and this test does not know which item that is. ${TO_DO} Then name the function in this test.`];
    return into
      .filter((item) => !items[item].some((k) => k.key === w.key && k.writer.includes(w.fn)))
      .map((item) => `${item}: ${w.fn} writes the key "${w.key}", and the list does not name it with this writer. ${TO_DO}`);
  });

const phoneWrites = (files: Sources): Found[] => ['WearSync.kt', 'WearWire.kt'].flatMap((f) => writesIn(f, files[f] ?? ''));

/** (a) Keys that the watch reads and the list does not name, or names with another type. */
const unlistedReads = (watchSync: string): string[] =>
  [...watchSync.matchAll(/\b\w+\.(get\w+|containsKey)\(\s*(?:"([\w.-]+)"|([A-Z][A-Z0-9_]+))/g)].flatMap((m) => {
    const key = m[2] ?? constText(watchSync, m[3]);
    const fn = `WatchSync.${fnAt(watchSync, m.index)}`;
    const from = WATCH_READERS[fn];
    if (!from) return [`${fn} reads the key "${key}", and this test does not know from which item. ${TO_DO} Then name the function in this test.`];
    return from.flatMap((item) => {
      const listed = contract.items[item].find((k) => k.key === key);
      if (!listed) return [`${item}: ${fn} reads the key "${key}", and the list does not name it. ${TO_DO}`];
      if (m[1] === 'containsKey' || PUT_KIND[m[1].slice(3)] === listed.type) return [];
      return [`${item}: ${fn} reads "${key}" with ${m[1]}, and the list says ${listed.type}. ${KEEP}`];
    });
  });

/** R-1164: the item of the workout is built in WearWire.workoutItem; its first line gives the types. */
const ITEM_ARGS =
  'fun workoutItem(\n    active: Boolean,\n    title: String,\n    text: String,\n    done: String,\n    lines: WatchLines,\n    accent: String,\n    saved: Boolean,\n  ): Map<String, Any> {';
/** WearSync.workout gives each value its own place, and a closed workout names no set. */
const ITEM_CALL =
  'if (active) WearWire.workoutItem(true, title, text, done, l, accent, false)\n      else WearWire.workoutItem(false, "", "", "", l, accent, closedSaved)';

/** A value in the code -> its type, and the lines of code that prove the type: [file, text]. */
const VALUES: Record<string, { type: Kind; proof: [string, string][] }> = {
  'r.startedAt': { type: 'number', proof: [['RestCard.kt', 'data class Rest(val startedAt: Long, val endsAt: Long,']] },
  'r.endsAt': { type: 'number', proof: [['RestCard.kt', 'data class Rest(val startedAt: Long, val endsAt: Long,']] },
  next: { type: 'text', proof: [['WearSync.kt', 'val next = if (r.allDone) "All sets done" else r.next.orEmpty()']] },
  done: {
    type: 'text',
    proof: [
      ['WearSync.kt', 'val done = restDone(ctx, r)'],
      ['WearSync.kt', 'private fun restDone(ctx: Context, r: RestCard.Rest): String {'],
      ['WearWire.kt', ITEM_ARGS],
    ],
  },
  ended: { type: 'yes/no', proof: [['WearSync.kt', 'fun restGone(ctx: Context, ended: Boolean)']] },
  'RestCard.ringThroughDnd(ctx)': { type: 'yes/no', proof: [['RestCard.kt', 'fun ringThroughDnd(ctx: Context): Boolean']] },
  active: { type: 'yes/no', proof: [['WearWire.kt', ITEM_ARGS]] },
  'lines.set': { type: 'text', proof: [['WearWire.kt', ITEM_ARGS], ['WearWire.kt', 'class WatchLines(val set: String,']] },
  'lines.last': { type: 'text', proof: [['WearWire.kt', ITEM_ARGS], ['WearWire.kt', 'val last: String,']] },
  'lines.goal': { type: 'text', proof: [['WearWire.kt', ITEM_ARGS], ['WearWire.kt', 'val goal: String,']] },
  saved: { type: 'yes/no', proof: [['WearWire.kt', ITEM_ARGS]] },
  '(entry != null)': { type: 'yes/no', proof: [] },
  'entry.wOn': { type: 'yes/no', proof: [['WearWire.kt', 'val wOn: Boolean,']] },
  'entry.rOn': { type: 'yes/no', proof: [['WearWire.kt', 'val rOn: Boolean,']] },
  'entry.w': { type: 'text', proof: [['WearWire.kt', 'val w: String,']] },
  'entry.r': { type: 'number', proof: [['WearWire.kt', 'val r: Long,']] },
  'entry.unit': { type: 'text', proof: [['WearWire.kt', 'val unit: String,']] },
  'entry.step': { type: 'text', proof: [['WearWire.kt', 'val step: String,']] },
  'entry.warm': { type: 'yes/no', proof: [['WearWire.kt', 'val warm: Boolean,']] },
  'entry.rpe': { type: 'yes/no', proof: [['WearWire.kt', 'val rpe: Boolean,']] },
  'entry.rest': { type: 'number', proof: [['WearWire.kt', 'val rest: Long,']] },
  'entry.wNeed': { type: 'yes/no', proof: [['WearWire.kt', 'val wNeed: Boolean = false,']] },
  title: { type: 'text', proof: [['WearWire.kt', 'fun lockedItem(title: String, text: String, accent: String)'], ['WearWire.kt', ITEM_ARGS]] },
  text: { type: 'text', proof: [['WearWire.kt', 'fun lockedItem(title: String, text: String, accent: String)'], ['WearWire.kt', ITEM_ARGS]] },
  accent: { type: 'text', proof: [['WearWire.kt', 'fun lockedItem(title: String, text: String, accent: String)'], ['WearWire.kt', ITEM_ARGS]] },
  'p.getBoolean(KEY_OPEN_ON_WATCH, true)': { type: 'yes/no', proof: [] },
  start: { type: 'number', proof: [['WearSync.kt', 'val start = p.getLong(KEY_WORKOUT_START, 0L)']] },
  's.seq': {
    type: 'number',
    proof: [['WearSync.kt', 'val s = WearLink.next(ctx)'], ['WearLink.kt', 'class Stamp(val id: String, val seq: Long)']],
  },
  's.id': {
    type: 'text',
    proof: [['WearSync.kt', 'val s = WearLink.next(ctx)'], ['WearLink.kt', 'class Stamp(val id: String, val seq: Long)']],
  },
  'System.currentTimeMillis()': { type: 'number', proof: [] },
};

/** The type of a value in the phone's code; null = the code does not say it as this test knows it. */
const kindOf = (expr: string, files: Sources): Kind | null => {
  if (/^(?:true|false)$/.test(expr)) return 'yes/no';
  if (/^-?\d+L$/.test(expr)) return 'number';
  if (/^"[^"]*"$/.test(expr)) return 'text';
  const v = VALUES[expr];
  return v && v.proof.every(([file, line]) => (files[file] ?? '').includes(line)) ? v.type : null;
};

/** (b) Keys of the list that a phone function no longer writes, or writes with another type. */
const lostWrites = (files: Sources): string[] => {
  const found = phoneWrites(files);
  return Object.entries(contract.items).flatMap(([item, keys]) =>
    keys.flatMap((k) =>
      k.writer.flatMap((fn) => {
        const w = found.find((x) => x.fn === fn && x.key === k.key);
        if (!w) return [`${item}: ${fn} no longer writes the key "${k.key}" (since ${k.since}). ${KEEP}`];
        const type = w.type ?? kindOf(w.expr, files);
        if (type === k.type) return [];
        return [
          type
            ? `${item}: ${fn} writes "${k.key}" as ${type}, and the list says ${k.type}. ${KEEP}`
            : `${item}: this test cannot see that \`${w.expr}\`, which ${fn} writes as "${k.key}", is still ${k.type}. If the type is the same, correct VALUES in this test. ${KEEP}`,
        ];
      }),
    ),
  );
};

/** (c) Places that ask the watch app's capability alone, outside the three that may. */
const loneQuestions = (files: Sources): string[] =>
  Object.entries(files).flatMap(([file, code]) =>
    [...code.matchAll(/getCapability\(\s*(?:(?:\w+\.)*CAP_WATCH_APP|"forgeai_watch_app")/g)]
      .map((m) => fnAt(code, m.index))
      .filter((fn) => file !== 'WatchSignalRead.kt' && !(file === 'WearSync.kt' && (fn === 'openWatch' || fn === 'watchDiag')))
      .map(
        (fn) =>
          `${file}, ${fn}: asks the capability alone. Some watches with our app do not answer it. What to do: use WatchSignalRead with WearWire.watchesSeen, as "Install on watch" does.`,
      ),
  );

/** (d) Settings (s_...) in the function that saves and clears a rest. */
const settingsInRest = (watchState: string): string[] =>
  [...fnBody(watchState, 'saveRest').matchAll(/"(s_\w+)"/g)].map(
    (m) =>
      `WatchState.saveRest uses the setting "${m[1]}". What to do: take it out. The end of a rest must not touch a setting, or the next rest forgets the phone's switch.`,
  );

/** (e) How many lines the watch app can write in the screen diary that a member sends to support. */
const diaryCalls = (files: Sources): number =>
  Object.values(files).reduce((n, src) => n + (src.match(/AmbientDiag\.note\(/g) ?? []).length, 0);
/**
 * `git grep -c "AmbientDiag.note("` in apps/mobile/android/wear/src/main at 84f8b6688, the commit before this change:
 * 16, all in MainActivity.kt, with the one of the test-only qaWorkout.
 */
const DIARY_CALLS_BEFORE = 16;
const newDiaryLines = (files: Sources): string[] =>
  diaryCalls(files) > DIARY_CALLS_BEFORE
    ? [
        `the watch has ${diaryCalls(files)} calls of AmbientDiag.note, and it had ${DIARY_CALLS_BEFORE}. What to do: use Log for a line about the link; the diary of the support log is only for the screen.`,
      ]
    : [];

/** (f) The screen goes away during the effort question: the set goes, and the CPU lock has its limit. */
const screenFaults = (main: string): string[] => {
  const out: string[] = [];
  const stop = fnBody(main, 'onStop');
  const end = stop.indexOf('super.onStop()');
  for (const line of ['if (isChangingConfigurations) keptLogUi = logUi', 'sender.onStop(isChangingConfigurations)']) {
    const at = stop.indexOf(line);
    if (at < 0 || end < 0 || at > end) {
      out.push(`MainActivity.onStop has no \`${line}\` before super.onStop(). What to do: put it back, or a set is lost when the screen closes during the effort question.`);
    }
  }
  const limits = [...main.matchAll(/doneLock\.acquire\(([^)]*)\)/g)].map((m) => m[1].trim());
  if (limits.length === 0 || limits.some((l) => l !== '6_000L')) {
    out.push(
      `doneLock is taken with the limit [${limits.join(', ')}] and not with 6_000L. What to do: keep doneLock.acquire(6_000L), or the set waits for the next wrist raise, or the lock drains the battery.`,
    );
  }
  return out;
};

/** The paths in one side's code: each "/forge/..." text, and the button messages that the code puts together. */
const pathsIn = (files: Sources): Set<string> => {
  const out = new Set<string>();
  for (const code of Object.values(files)) {
    for (const m of code.matchAll(/"(\/forge\/[\w/-]+)"/g)) out.add(m[1]);
    // The phone: "$PATH_ACT/done", "${WearSync.PATH_ACT}/done"
    for (const m of code.matchAll(/"\$(?:PATH_ACT|\{(?:\w+\.)?PATH_ACT\})\/(\w+)"/g)) out.add(`${ACT}/${m[1]}`);
    // The watch: send(ctx, "done", ...), WatchActions.pending(ctx, "add", ...)
    for (const m of code.matchAll(/\b(?:send|pending)\((?:this|ctx|app|context), "(\w+)"/g)) out.add(`${ACT}/${m[1]}`);
  }
  out.delete(ACT);
  return out;
};

const listedPaths = (): string[] => [
  ...Object.keys(contract.items),
  ...Object.keys(contract.watchItems),
  ...contract.messages.map((m) => m.path),
];

const pathFaults = (side: string, files: Sources): string[] => {
  const inCode = pathsIn(files);
  const listed = listedPaths();
  return [
    ...[...inCode].filter((p) => !listed.includes(p)).map((p) => `the ${side} uses the path ${p}, and the list does not name it. ${TO_DO}`),
    ...listed.filter((p) => !inCode.has(p)).map((p) => `the ${side} no longer uses the path ${p}. ${KEEP}`),
  ];
};

/** [src] with one text changed; the text must be there, or the sample would test nothing. */
const swap = (src: string, from: string, to: string): string => {
  if (!src.includes(from)) throw new Error(`the sample of this test needs the text "${from}" in the code: correct the sample`);
  return src.replace(from, () => to);
};
const phoneWith = (file: string, from: string, to: string): Sources => ({ ...phone, [file]: swap(phone[file], from, to) });

describe('the list itself (R-1161)', () => {
  it('says for each key and message its type, writer, "absent means" and since when', () => {
    const keys = [...Object.values(contract.items), ...Object.values(contract.watchItems)].flat();
    for (const k of keys) {
      expect(['text', 'number', 'yes/no'], k.key).toContain(k.type);
      expect(k.writer.length, k.key).toBeGreaterThan(0);
    }
    for (const e of [...keys, ...contract.messages]) {
      const name = 'key' in e ? e.key : e.path;
      expect(e.absentMeans.trim(), `${name}: 'absent means' is empty`).not.toBe('');
      expect(e.since, name).toMatch(/^(?:this change|\d+\.\d+\.\d+)$/);
    }
    for (const [item, list] of Object.entries(contract.items)) {
      expect(new Set(list.map((k) => k.key)).size, `${item}: a key stands two times in the list`).toBe(list.length);
    }
  });

  it('still works: an old watch app with a new phone app (L4, L20, L21): no key of 0.81.0 leaves the list or changes its type', () => {
    const old = (item: string): string[] =>
      contract.items[item].filter((k) => k.since === '0.81.0').map((k) => `${k.key}: ${k.type}`).sort();
    expect(old(REST_ITEM), KEEP).toEqual(
      ['startedAt: number', 'endsAt: number', 'next: text', 'ended: yes/no', 'ringThroughDnd: yes/no', 'done: text', 'seq: number'].sort(),
    );
    expect(old(WORKOUT_ITEM), KEEP).toEqual(
      [
        'active: yes/no', 'title: text', 'text: text', 'done: text', 'set: text', 'last: text', 'goal: text', 'accent: text',
        'saved: yes/no', 'logFlow: yes/no', 'locked: yes/no', 'seq: number', 'eOn: yes/no', 'eWOn: yes/no', 'eROn: yes/no',
        'eW: text', 'eR: number', 'eUnit: text', 'eStep: text', 'eWarm: yes/no', 'eRpe: yes/no', 'eRest: number', 'eWNeed: yes/no',
      ].sort(),
    );
  });
});

describe('(a) a key is written or read without the list (L3)', () => {
  it('the phone writes only keys that the list names', () => {
    expect(phoneWrites(phone).length).toBeGreaterThan(40);
    expect(unlistedWrites(phoneWrites(phone), PHONE_WRITERS, contract.items)).toEqual([]);
  });

  it('the watch reads only keys that the list names, with the type of the list', () => {
    expect(watch['WatchSync.kt']).toContain('m.getLong("startedAt", 0L)');
    expect(unlistedReads(watch['WatchSync.kt'])).toEqual([]);
  });

  it('the two items that the watch writes itself have only keys that the list names (N5)', () => {
    const found = Object.entries(watch).flatMap(([file, code]) => writesIn(file, code).filter((w) => w.type !== null));
    expect(unlistedWrites(found, WATCH_WRITERS, contract.watchItems)).toEqual([]);
    for (const [item, keys] of Object.entries(contract.watchItems)) {
      for (const k of keys) {
        for (const fn of k.writer) {
          expect(found.some((w) => w.fn === fn && w.key === k.key && w.type === k.type), `${item}: ${fn} writes "${k.key}" as ${k.type}. ${KEEP}`).toBe(true);
        }
      }
    }
  });

  it('finds a new key in each way that the code can write one, and names it', () => {
    const faults = (body: string): string[] =>
      unlistedWrites(phoneWrites({ 'WearSync.kt': `  private fun settings(ctx: Context) {\n${body}\n  }\n` }), PHONE_WRITERS, contract.items);
    for (const body of [
      '    val out = linkedMapOf<String, Any>("newKey" to true)',
      '    out["newKey"] = true',
      '    out.put("newKey", true)',
      '    req.dataMap.putBoolean("newKey", true)',
      '    private const val KEY_NEW = "newKey"\n    out[KEY_NEW] = true',
    ]) {
      expect(faults(body), body).toHaveLength(1);
      expect(faults(body)[0]).toContain('/forge/workout: WearSync.settings writes the key "newKey"');
      expect(faults(body)[0]).toContain("add the key to watch-link-contract.json with 'absent means'");
    }
    // A key of the list, in an item that does not have it.
    expect(faults('    out["startedAt"] = 1L')).toHaveLength(1);
    // A comment is not a key.
    expect(phoneWrites(codeOf({ 'WearSync.kt': '  // "newKey" to true\n' }))).toEqual([]);
  });

  it('finds a key in a function that it does not know', () => {
    const found = phoneWrites({ 'WearSync.kt': '  fun battery(ctx: Context) {\n    put(ctx, PATH_REST, mapOf("battery" to 5L))\n  }\n' });
    expect(unlistedWrites(found, PHONE_WRITERS, contract.items)).toEqual([expect.stringContaining('WearSync.battery writes the key "battery"')]);
  });

  it('finds a new key and another type on the watch', () => {
    const read = (line: string): string[] => unlistedReads(`  internal fun rest(ctx: Context, m: DataMap) {\n    ${line}\n  }\n`);
    expect(read('m.getLong("newKey", 0L)')).toEqual([expect.stringContaining('/forge/rest: WatchSync.rest reads the key "newKey"')]);
    expect(read('m.containsKey("newKey")')).toHaveLength(1);
    expect(read('m.getString("endsAt", "")')).toEqual([expect.stringContaining('the list says number')]);
    expect(read('m.getLong("endsAt", 0L)')).toEqual([]);
  });
});

describe('(b) a key of the list is still written, with its name and type (L4, L20, L21)', () => {
  it('by each function that the list names', () => {
    expect(lostWrites(phone)).toEqual([]);
  });

  it('the parts are put together: the settings in both workout items, the types in fill, the counter and the link in flush', () => {
    const sync = phone['WearSync.kt'];
    expect(fnBody(sync, 'workout')).toContain(ITEM_CALL);
    expect(fnBody(sync, 'workout')).toContain('val closedSaved = !active && saved');
    expect(fnBody(sync, 'workout')).toContain('values.putAll(settings)');
    expect(fnBody(sync, 'workoutLocked')).toContain('WearWire.lockedItem(title, text, accent) + settings');
    const fill = fnBody(sync, 'fill');
    for (const line of ['is Boolean -> m.putBoolean(k, v)', 'is Long -> m.putLong(k, v)', 'is Int -> m.putLong(k, v.toLong())', 'else -> m.putString(k, v.toString())']) {
      expect(fill).toContain(line);
    }
    expect(fnBody(sync, 'flush')).toContain('val s = WearLink.next(app)');
  });

  it('the counter lives in the folder that no backup copies (L10 to L12, L23)', () => {
    const link = phone['WearLink.kt'];
    expect(link).toContain('File(app.noBackupFilesDir, FILE)');
    expect(link).toContain('val dir = app.noBackupFilesDir');
    expect(link).not.toMatch(/\bfilesDir\b|getSharedPreferences|cacheDir/);
  });

  it('finds a key that is gone, one with a new name and one with another type', () => {
    expect(lostWrites(phoneWith('WearWire.kt', 'values["eR"] = entry.r\n', '\n'))).toEqual([
      expect.stringContaining('/forge/workout: WearWire.workoutItem no longer writes the key "eR"'),
    ]);
    expect(lostWrites(phoneWith('WearSync.kt', '"endsAt" to r.endsAt,', '"endAt" to r.endsAt,'))).toEqual([
      expect.stringContaining('/forge/rest: WearSync.rest no longer writes the key "endsAt"'),
    ]);
    expect(lostWrites(phoneWith('WearWire.kt', '"logFlow" to true', '"logFlow" to "yes"'))).toEqual([
      expect.stringContaining('writes "logFlow" as text, and the list says yes/no'),
    ]);
    expect(lostWrites(phoneWith('WearWire.kt', 'values["eR"] = entry.r\n', 'values["eR"] = entry.r.toString()\n'))).toHaveLength(1);
    expect(lostWrites(phoneWith('WearWire.kt', 'val r: Long,', 'val r: String,'))).toHaveLength(1);
    expect(lostWrites(phoneWith('WearSync.kt', 'dataMap.putLong("seq"', 'dataMap.putString("seq"'))).toHaveLength(3);
  });
});

describe('the messages (L22)', () => {
  it('both sides use each path of the list, and no other', () => {
    expect(pathFaults('phone', phone)).toEqual([]);
    expect(pathFaults('watch', watch)).toEqual([]);
  });

  it('Done carries the row of the phone, and "log" with the numbers of the watch', () => {
    const done = contract.messages.find((m) => m.path === `${ACT}/done`);
    const wire = phone['WearWire.kt'];
    const names = (body: string, re: RegExp): string[] => [...new Set([...body.matchAll(re)].map((m) => m[1]))].sort();
    const opt = /\bo\.opt\w+\("(\w+)"/g;
    // R-1172: the row is written in WearWire.restRow, and it may already carry the numbers used with the app closed.
    expect(fnBody(phone['WearSync.kt'], 'restDone')).toContain('WearWire.restRow(');
    expect(names(fnBody(wire, 'restRow'), /\.put\("(\w+)"/g)).toEqual([...(done?.row ?? []), 'log'].sort());
    expect(names(fnBody(wire, 'parseDone'), opt)).toEqual([...(done?.row ?? []), 'log'].sort());
    expect(names(fnBody(watch['WatchLog.kt'], 'withLog'), /\\"(\w+)\\":/g)).toEqual([...(done?.log ?? []), 'log'].sort());
    expect(names(fnBody(wire, 'watchLog'), opt)).toEqual(done?.log);
  });

  it('finds a new path and one that is gone', () => {
    const extra = pathFaults('watch', { ...watch, 'New.kt': 'const val PATH = "/forge/new"\nWatchActions.send(this, "pause", "")' });
    expect(extra).toHaveLength(2);
    expect(extra[0]).toContain('the watch uses the path /forge/new');
    expect(extra[1]).toContain('the watch uses the path /forge/act/pause');
    expect(pathFaults('phone', phoneWith('WearSync.kt', '"/forge/open"', '"/forge/start"'))).toHaveLength(2);
  });
});

describe('(c) one rule for "this watch has our app" (N5)', () => {
  it('only openWatch, watchDiag and WatchSignalRead.kt ask the capability', () => {
    expect(phone['WatchSignalRead.kt']).toContain('getCapability(WearSync.CAP_WATCH_APP');
    expect(loneQuestions(phone)).toEqual([]);
  });

  it('finds another place that asks it', () => {
    const ask = (fn: string): string => `  fun ${fn}(ctx: Context) {\n    client.getCapability(CAP_WATCH_APP, FILTER_REACHABLE)\n  }\n`;
    expect(loneQuestions({ 'WearSync.kt': ask('openWatch') + ask('probeWatch') })).toEqual([expect.stringContaining('WearSync.kt, probeWatch')]);
    expect(loneQuestions({ 'ForgeRestModule.kt': ask('openWatch').replace('CAP_WATCH_APP', 'WearSync.CAP_WATCH_APP') })).toHaveLength(1);
  });
});

describe('(d) the end of a rest keeps the settings of the watch', () => {
  it('saveRest has no setting (s_...)', () => {
    expect(watch['WatchState.kt']).toContain('"s_ringThroughDnd"');
    expect(settingsInRest(watch['WatchState.kt'])).toEqual([]);
  });

  it('finds a setting in saveRest', () => {
    const sample = '  private fun saveRest(ctx: Context, r: Rest?) {\n    e.remove("endsAt").remove("s_ringThroughDnd")\n  }\n';
    expect(settingsInRest(sample)).toEqual([expect.stringContaining('"s_ringThroughDnd"')]);
  });
});

describe('(e) still works: the support log (N7)', () => {
  it('the watch writes no new kind of line in the screen diary', () => {
    expect(newDiaryLines(watchRaw)).toEqual([]);
  });

  it('finds one call more', () => {
    const calls = (n: number): Sources => ({ 'A.kt': 'AmbientDiag.note(this, "x")\n'.repeat(n) });
    expect(newDiaryLines(calls(DIARY_CALLS_BEFORE))).toEqual([]);
    expect(newDiaryLines(calls(DIARY_CALLS_BEFORE + 1))).toHaveLength(1);
  });
});

describe('(f) the screen goes away during the effort question (D11, D12)', () => {
  it('onStop sends the kept set, a rebuild keeps the question, and the lock ends after 6 seconds', () => {
    expect(screenFaults(watch['MainActivity.kt'])).toEqual([]);
    expect(watch['MainActivity.kt']).toContain('newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "mettleup:set-done")');
  });

  it('finds each line that is gone, and a lock without the limit', () => {
    const sample = (stop: string, lock: string): string => `  override fun onStop() {\n${stop}\n  }\n  private fun hold() {\n    ${lock}\n  }\n`;
    const keep = '    if (isChangingConfigurations) keptLogUi = logUi';
    const send = '    sender.onStop(isChangingConfigurations)';
    const end = '    super.onStop()';
    const good = 'doneLock.acquire(6_000L)';
    expect(screenFaults(sample([keep, send, end].join('\n'), good))).toEqual([]);
    expect(screenFaults(sample([keep, end].join('\n'), good))).toEqual([expect.stringContaining('sender.onStop(isChangingConfigurations)')]);
    expect(screenFaults(sample([keep, end, send].join('\n'), good))).toHaveLength(1);
    expect(screenFaults(sample([send, end].join('\n'), good))).toHaveLength(1);
    expect(screenFaults(sample([keep, send, end].join('\n'), 'doneLock.acquire()'))).toHaveLength(1);
    expect(screenFaults(sample([keep, send, end].join('\n'), 'doneLock.acquire(60_000L)'))).toHaveLength(1);
    expect(screenFaults(sample([keep, send, end].join('\n'), ''))).toHaveLength(1);
  });
});

/** (f), R-1170: a set kept on the storage goes only after the phone's stored items were read (or did not come in 2 seconds). */
const resumeFaults = (main: string): string[] => {
  const out: string[] = [];
  const count = (code: string, text: string): number => code.split(text).length - 1;
  if (count(main, 'sender.resume(') !== 1 || count(fnBody(main, 'resumeHeld'), 'sender.resume(') !== 1) {
    out.push('sender.resume( has to stand one time, in resumeHeld. What to do: call resumeHeld, or a set goes before the watch knows that its workout is closed.');
  }
  const start = fnBody(main, 'onStart');
  const afterItems = 'WatchSync.refresh(this) { main.post { resumeHeld() } }';
  const noAnswer = 'main.postDelayed({ resumeHeld() }, 2_000L)';
  if (!start.includes(afterItems) || !start.includes(noAnswer)) {
    out.push(`MainActivity.onStart needs \`${afterItems}\` and \`${noAnswer}\`. What to do: put them back, or a kept set is lost or goes too early.`);
  }
  if (count(main, 'resumeHeld()') !== 3) out.push('resumeHeld() is called in another place than these two of onStart.');
  return out;
};

describe('(f) a set that outlives the app waits for the phone\'s items (R-1170, X6)', () => {
  it('only resumeHeld sends it, and onStart calls that after the refresh or after 2 seconds', () => {
    expect(resumeFaults(watch['MainActivity.kt'])).toEqual([]);
  });

  it('each new screen looks again: heldRead belongs to the screen, not to the app (swiped away, the app lives on)', () => {
    const main = watch['MainActivity.kt'];
    const at = main.indexOf('private var heldRead by mutableStateOf(false)');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(main.indexOf('companion object'));
    expect(main.split('var heldRead')).toHaveLength(2);
  });

  it('finds a set that goes at once, and a refresh that tells nobody', () => {
    const main = (start: string): string =>
      `  private fun resumeHeld() {\n    sender.resume(held)\n  }\n  override fun onStart() {\n${start}\n  }\n  override fun onStop() {\n  }\n`;
    const good = '    WatchSync.refresh(this) { main.post { resumeHeld() } }\n    if (!heldRead) main.postDelayed({ resumeHeld() }, 2_000L)';
    expect(resumeFaults(main(good))).toEqual([]);
    expect(resumeFaults(main(`    sender.resume(held)\n${good}`))).toHaveLength(1);
    expect(resumeFaults(main(`    resumeHeld()\n${good}`))).toHaveLength(1);
    expect(resumeFaults(main('    WatchSync.refresh(this)\n    main.postDelayed({ resumeHeld() }, 2_000L)')).length).toBeGreaterThan(0);
  });
});

/** (f), R-1171: a first question shows only at `askNow`, which turns true only after the phone's stored items were read. */
const askFaults = (main: string): string[] => {
  const out: string[] = [];
  const count = (code: string, text: string): number => code.split(text).length - 1;
  const from = main.indexOf('LaunchedEffect(calm, heldRead, linkAt, frontAt) {');
  const yes = main.indexOf('askNow = true');
  const guard = main.indexOf('if (!calm || !heldRead) return@LaunchedEffect', from);
  if (from < 0 || guard < from || yes < guard || count(main, 'askNow = true') !== 1) {
    out.push('`askNow = true` has to stand one time, in LaunchedEffect(calm, heldRead, linkAt, frontAt), after `if (!calm || !heldRead) return@LaunchedEffect`. What to do: put it back, or a question shows before the open workout is on the watch.');
  }
  for (const line of ['val hrAsk = askHeartRate && askNow', 'val alertsAsk = askAlerts && askNow']) {
    if (!main.includes(line)) out.push(`\`${line}\` is gone. What to do: put it back, or this question does not wait for the phone's items.`);
  }
  if (count(main, 'heldRead = true') !== 1 || !fnBody(main, 'resumeHeld').includes('heldRead = true')) {
    out.push('`heldRead = true` has to stand one time, in resumeHeld, which comes after the phone\'s items.');
  }
  return out;
};

// Scenario "The watch app is installed or opened in the middle of a workout" (openspec watch-questions-wait).
describe('(f) no question before the phone\'s data is read (R-1171)', () => {
  it('the two question pages wait for askNow, and askNow waits for heldRead', () => {
    expect(askFaults(watch['MainActivity.kt'])).toEqual([]);
  });

  it('finds a question that does not wait', () => {
    const guard = '      if (!calm || !heldRead) return@LaunchedEffect\n';
    const good = `  override fun onCreate() {\n    LaunchedEffect(calm, heldRead, linkAt, frontAt) {\n      askNow = false\n${guard}      askNow = true\n    }\n    val hrAsk = askHeartRate && askNow\n    val alertsAsk = askAlerts && askNow\n  }\n  private fun resumeHeld() {\n    heldRead = true\n  }\n`;
    expect(askFaults(good)).toEqual([]);
    expect(askFaults(good.replace(guard, ''))).toHaveLength(1);
    expect(askFaults(good.replace(' || !heldRead', ''))).toHaveLength(1);
    expect(askFaults(good.replace('      askNow = false\n', '      askNow = true\n'))).toHaveLength(1);
    expect(askFaults(good.replace('askHeartRate && askNow', 'askHeartRate'))).toHaveLength(1);
    expect(askFaults(`${good}  override fun onStart() {\n    heldRead = true\n  }\n`)).toHaveLength(1);
  });
});

/** (f), R-1175: what is wrong in the way of a second opening: the questions have to wait 3 seconds for a workout ([WatchAsks.wait]). */
const againFaults = (main: string): string[] => {
  const out: string[] = [];
  const start = fnBody(main, 'onStart');
  const set = start.indexOf('again = WatchAsks.reopened(opened, boxOpen, WatchAsks.sentKey(prefs()))');
  const mark = start.indexOf('opened = true');
  const front = start.indexOf('frontAt = SystemClock.elapsedRealtime()');
  if (set < 0 || mark < set || front < mark) {
    out.push('onStart has to set `again` from `opened`, `boxOpen` and `sentKey`, then `opened = true`, both before `frontAt`. What to do: put it back, or a question shows before a new workout has reached the watch, or waits after the watch\'s own Allow box.');
  }
  const from = main.indexOf('LaunchedEffect(calm, heldRead, linkAt, frontAt) {');
  const effect = from < 0 ? '' : main.slice(from, main.indexOf('askNow = true', from));
  if (!/val wait = WatchAsks\.wait\([^\n]*, again\)/.test(effect) || !effect.includes('delay(wait)')) {
    out.push('The effect of askNow has to hand `again` on to WatchAsks.wait, and to wait that long. What to do: put it back, or a second opening asks at once.');
  }
  // K-ask-settings (24 Dec 2026): the saved workout counts before the screen draws it.
  const calm = effect.indexOf('if (!WatchAsks.stillCalm(this@MainActivity)) return@LaunchedEffect');
  if (calm < effect.indexOf('delay(wait)') || effect.indexOf('WatchAsks.settle(') < calm) {
    out.push('`WatchAsks.stillCalm` has to stand after `delay(wait)` and before `WatchAsks.settle`. What to do: put it back, or a workout that opens MettleUp from the settings counts as an answer.');
  }
  return out;
};

// Scenario "Q1 a workout is on its way" (openspec watch-kept-sets).
describe('(f) a question waits for the workout at a second opening (R-1175, Q1)', () => {
  it('onStart knows a second opening before the questions start to wait, and the wait gets it', () => {
    expect(againFaults(watch['MainActivity.kt'])).toEqual([]);
  });

  it('finds a wait that does not know the second opening, and one that is asked too late', () => {
    const set = '    again = WatchAsks.reopened(opened, boxOpen, WatchAsks.sentKey(prefs()))\n';
    const mark = '    opened = true\n';
    const front = '    frontAt = SystemClock.elapsedRealtime()\n';
    const sample = (start: string, wait: string): string =>
      `  override fun onCreate() {\n    LaunchedEffect(calm, heldRead, linkAt, frontAt) {\n      ${wait}\n      askNow = true\n    }\n  }\n  override fun onStart() {\n${start}  }\n  override fun onStop() {\n  }\n`;
    const waits = 'val wait = WatchAsks.wait(if (linkAt > 0L) now - linkAt else null, again)\n      delay(wait)\n';
    const calm = '      if (!WatchAsks.stillCalm(this@MainActivity)) return@LaunchedEffect\n';
    const good = `${waits}${calm}      if (WatchAsks.settle(prefs())) refreshAsks()`;
    expect(againFaults(sample(set + mark + front, good))).toEqual([]);
    expect(againFaults(sample(set + mark + front, good.replace(', again)', ')')))).toHaveLength(1);
    expect(againFaults(sample(set + mark + front, good.replace(calm, '')))).toHaveLength(1);
    expect(againFaults(sample(set + mark + front, `${calm}      ${waits}      if (WatchAsks.settle(prefs())) refreshAsks()`))).toHaveLength(1);
    expect(againFaults(sample(mark + set + front, good))).toHaveLength(1); // then the first opening counts as the second one
    expect(againFaults(sample(front + set + mark, good))).toHaveLength(1);
    expect(againFaults(sample(set.replace(' boxOpen,', ' false,') + mark + front, good))).toHaveLength(1);
    expect(againFaults(sample(front, good))).toHaveLength(1);
  });
});

/** (f), R-1175: each line that gives the screen another heart reading. The same number again must not draw the screen. */
const heartFaults = (main: string): string[] => {
  const out: string[] = [];
  const code = withoutComments(main);
  const writes = code.split('\n').map((l) => l.trim()).filter((l) => /\bheartHold = /.test(l));
  const drawn = writes.filter((l) => l === 'if (draw) heartHold = next');
  if (drawn.length !== 1 || !/\bval draw = heartNow\.draws\(next, \w+\)/.test(code)) {
    out.push('A reading reaches the screen one time, as `if (draw) heartHold = next`, with `draw` from HeartHold.draws. What to do: put it back, or the watch draws its screen for each reading, about once a second.');
  }
  const other = writes.filter((l) => l !== 'if (draw) heartHold = next');
  if (other.length !== 1 || !code.includes('fun forgetHeart(') || !fnBody(code, 'forgetHeart').includes('heartHold = heartNow')) {
    out.push(`Only forgetHeart may clear the heart number (\`heartHold = heartNow\`); found: ${other.join(' / ') || 'nothing'}. What to do: call forgetHeart, or the newest reading and the screen say two things.`);
  }
  if (!code.includes('bpmAgeMs = heartNow.ageMs(') || !code.includes('delay(heartNow.wakeInMs(')) {
    out.push('The age of the number and its wake come from the newest reading (`heartNow`), not from the drawn one. What to do: put it back, or a steady pulse turns to "Reading…" after 10 seconds.');
  }
  return out;
};

// Scenario "H1 the same number again" (openspec watch-kept-sets).
describe('(f) the watch draws the heart line only for a new number (R-1175, H1)', () => {
  it('a reading is written to the screen only when it changes something, and cleared in one place', () => {
    expect(heartFaults(watch['MainActivity.kt'])).toEqual([]);
  });

  it('finds a reading that is always written, and a second place that clears the number', () => {
    const line = '      if (draw) heartHold = next\n';
    const forget = '    heartNow = HeartHold()\n    heartHold = heartNow\n';
    const good = `  private var heartHold by mutableStateOf(HeartHold())\n  override fun onCreate() {\n      val draw = heartNow.draws(next, t)\n      heartNow = next\n${line}      delay(heartNow.wakeInMs(t) ?: break)\n        bpmAgeMs = heartNow.ageMs(t),\n  }\n  private fun forgetHeart() {\n${forget}  }\n`;
    expect(heartFaults(good)).toEqual([]);
    expect(heartFaults(good.replace('bpmAgeMs = heartNow', 'bpmAgeMs = heartHold'))).toHaveLength(1);
    expect(heartFaults(good.replace('delay(heartNow', 'delay(heartHold'))).toHaveLength(1);
    expect(heartFaults(good.replace(line, '      heartHold = next\n')).length).toBeGreaterThan(0);
    expect(heartFaults(good.replace('heartNow.draws(next, t)', 'true'))).toHaveLength(1);
    expect(heartFaults(`${good}  private fun onHeartStatus() {\n    heartHold = HeartHold()\n  }\n`)).toHaveLength(1);
    expect(heartFaults(good.replace(forget, '    heartNow = HeartHold()\n'))).toHaveLength(1);
  });
});

/** (f), R-1171: each function that opens the watch's own Allow box, and what it opens it with. */
const ALLOW_BOXES = [
  ['requestAll', 'ask.launch('],
  ['askNotifications', 'askNotif.launch('],
  ['allowSteps', 'askStepsPermission.launch('],
] as const;
const boxFaults = (main: string): string[] => {
  const out: string[] = [];
  const gate = 'if (!mayOpenBox()) return';
  for (const [fn, open] of ALLOW_BOXES) {
    const body = fnBody(main, fn);
    // R-1412: the box of a rest's "Turn on" hands `inRest` on to the same gate.
    const at = body.search(/if \(!mayOpenBox\((inRest)?\)\) return/);
    if (at < 0 || body.indexOf(open) < at) {
      out.push(`${fn} needs \`${gate}\` before \`${open}\`. What to do: put it back, or two quick taps on Allow ask two times.`);
    }
  }
  const all = main.match(/\.launch\(/g)?.length ?? 0;
  if (all !== ALLOW_BOXES.length) out.push(`MainActivity opens a box in ${all} places, and this test knows ${ALLOW_BOXES.length}. What to do: add the new one to ALLOW_BOXES.`);
  if (!/\{\s*if \(boxOpen\) return false\s+boxOpen = true\s/.test(fnBody(main, 'mayOpenBox'))) {
    out.push('mayOpenBox has to begin with `if (boxOpen) return false` and then `boxOpen = true`. What to do: put it back, or the second tap opens a second box.');
  }
  return out;
};

// Scenario "Two taps on Allow" (openspec watch-questions-wait): one box opens.
describe('(f) two taps on Allow open one box (R-1171)', () => {
  it('all three Allow paths ask mayOpenBox first, and it says no while a box is open', () => {
    expect(boxFaults(watch['MainActivity.kt'])).toEqual([]);
  });

  it('finds a path that does not ask, one more path, and a gate that is always open', () => {
    const gate = '    if (!mayOpenBox()) return\n';
    const no = '    if (boxOpen) return false\n';
    const path3 = (fn: string, open: string): string => `  private fun ${fn}() {\n${gate}    ${open}x)\n  }\n`;
    const good = `  private fun mayOpenBox(): Boolean {\n${no}    boxOpen = true\n    return true\n  }\n${ALLOW_BOXES.map(([fn, open]) => path3(fn, open)).join('')}`;
    expect(boxFaults(good)).toEqual([]);
    for (const [fn, open] of ALLOW_BOXES) {
      expect(boxFaults(good.replace(path3(fn, open), path3(fn, open).replace(gate, '')))).toEqual([expect.stringContaining(fn)]);
      expect(boxFaults(good.replace(path3(fn, open), `  private fun ${fn}() {\n    ${open}x)\n${gate}  }\n`))).toHaveLength(1);
    }
    expect(boxFaults(good.replace(/mayOpenBox\(\)\) return/g, 'mayOpenBox(inRest)) return'))).toEqual([]);
    expect(boxFaults(good.replace('mayOpenBox()) return', 'mayOpenBox(true)) return'))).toHaveLength(1);
    expect(boxFaults(good.replace(no, ''))).toHaveLength(1);
    expect(boxFaults(`${good}  private fun other() {\n    ask.launch(x)\n  }\n`)).toHaveLength(1);
  });
});

/** (g) The numbers in the watch's `val RPE = listOf(...)`; null = there is no such line. */
const watchEfforts = (code: string): number[] | null => {
  const m = /\bval RPE = listOf\(([^)]*)\)/.exec(code);
  return m ? m[1].split(',').map((n) => Number(n.trim())) : null;
};

describe('(g) "How hard was it?" has the same choices on both sides (R-1170, X1)', () => {
  it('the watch has the list of the phone (rpe.ts RPE_CHOICES), in its order', () => {
    expect(watchEfforts(watch['WatchLog.kt'])).toEqual([...RPE_CHOICES]);
  });

  it('finds a list without 9.5, and a list that is gone', () => {
    expect(watchEfforts('  val RPE = listOf(6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 10.0)\n')).not.toEqual([...RPE_CHOICES]);
    expect(watchEfforts('  val RPE = listOf(6.0, 6.5, 7.0, 7.5, 8.0, 8.5, 9.0, 9.5, 10.0)\n')).toEqual([...RPE_CHOICES]);
    expect(watchEfforts('  val EFFORTS = 9\n')).toBeNull();
  });
});
