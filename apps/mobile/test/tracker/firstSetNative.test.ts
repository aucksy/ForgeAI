/**
 * R-1164 (openspec watch-first-sets, design.md section 8, list G): what the phone's native part must keep saying,
 * read as text, because Kotlin builds only in the cloud. The rules themselves are tested in OfflinePlanTest.kt.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { DONE_MAX_AGE_MS, LATE_MAX_AGE_MS } from '@/tracker/services/restDone';

const DIR = path.join(__dirname, '../../modules/forge-rest/android/src/main/java/com/forgeai/rest/');
const read = (file: string): string => fs.readFileSync(path.join(DIR, file), 'utf8');

/** The body of `Function("<name>") { ... }` in the module: up to the closing brace at the same depth. */
function moduleFunction(src: string, name: string): string {
  const at = src.indexOf(`Function("${name}") {`);
  expect(at, name).toBeGreaterThan(-1);
  const end = src.indexOf('\n    }', at);
  expect(end, `${name} ends`).toBeGreaterThan(at);
  return src.slice(at, end);
}

/** The body of `fun <name>(...) { ... }` of a Kotlin object: up to the closing brace at the same depth. */
function kotlinFunction(src: string, name: string): string {
  const at = src.search(new RegExp(`^  (?:private |internal )?fun ${name}\\(`, 'm'));
  expect(at, name).toBeGreaterThan(-1);
  const end = src.indexOf('\n  }', at);
  expect(end, `${name} ends`).toBeGreaterThan(at);
  return src.slice(at, end);
}

/** The number of `const val <name> = 3L * 60L * 60_000L`. */
function constant(src: string, name: string): number {
  const text = new RegExp(`const val ${name} = ([\\d_]+L?(?: \\* [\\d_]+L?)*)\\s*$`, 'm').exec(src)?.[1];
  expect(text, name).toBeDefined();
  return (text ?? '').split(' * ').reduce((n, part) => n * Number(part.replace(/[_L]/g, '')), 1);
}

describe('how long a Done counts (F12, F14)', () => {
  it('the plan places a Done as long as the app still saves it: 3 hours', () => {
    expect(constant(read('OfflinePlan.kt'), 'PLAN_MAX_MS')).toBe(LATE_MAX_AGE_MS);
    expect(LATE_MAX_AGE_MS).toBe(3 * 60 * 60_000);
  });

  it('a second Done corrects the first one for 45 seconds', () => {
    expect(constant(read('OfflinePlan.kt'), 'FIX_MS')).toBe(45_000);
  });

  it('the note "Open it within 10 min to log this set" goes away after 10 minutes', () => {
    const card = read('RestCard.kt');
    expect(kotlinFunction(card, 'postNote')).toContain('b.setTimeoutAfter(DONE_MAX_AGE_MS)');
    expect(constant(card, 'DONE_MAX_AGE_MS')).toBe(10 * 60_000);
    expect(DONE_MAX_AGE_MS).toBe(10 * 60_000);
  });
});

describe('which row the watch gets', () => {
  it('N12: the rest screen of the watch never gets a row with no numbers', () => {
    // R-1172: the row is made in WearWire.restRow (WearWireTest runs it); an open row goes only with the changed numbers.
    expect(kotlinFunction(read('WearSync.kt'), 'restDone')).toContain('WearWire.restRow(RestCard.doneTarget(ctx), r.next, r.endsAt)');
    const body = kotlinFunction(read('WearWire.kt'), 'restRow');
    const refused = body.indexOf('if (t == null || (t.open && t.log == null)) return ""');
    expect(refused).toBeGreaterThan(-1);
    expect(body.indexOf('JSONObject()')).toBeGreaterThan(refused);
  });

  it.each(['settingsChanged', 'resendWorkout'])('L28: %s sends the workout again with its row', (name) => {
    expect(kotlinFunction(read('WearSync.kt'), name)).toContain('workout(ctx, a.active, a.title, a.text, a.done, a.lines, a.saved)');
  });

  it('L24: the card gives the watch the row of the rule, and not its own', () => {
    const body = kotlinFunction(read('WorkoutCard.kt'), 'keep');
    expect(body).toContain('val row = WearWire.watchRow(doneJson, lines)');
    expect(body).toMatch(/WearSync\.workout\(ctx, true, [^\n]*, text, row, lines\)/);
  });
});

describe('K9: the Done that waits can be looked at', () => {
  const mod = read('ForgeRestModule.kt');
  const card = read('RestCard.kt');

  it('looking gives the same map as taking, with every key that the app reads', () => {
    expect(moduleFunction(mod, 'takePendingDone')).toMatch(/RestCard\.takePending\(c\)\?\.toMap\(\)\s*$/);
    expect(moduleFunction(mod, 'peekPendingDone')).toMatch(/RestCard\.peekPending\(c\)\?\.toMap\(\)\s*$/);
    const at = card.indexOf('fun toMap(): Map<String, Any?> = mapOf(');
    expect(at).toBeGreaterThan(-1);
    const map = card.slice(at, card.indexOf('\n    )', at));
    const steps = JSON.parse(fs.readFileSync(path.join(__dirname, '../fixtures/first-set-path.json'), 'utf8')) as { tap1: object };
    expect([...map.matchAll(/"(\w+)" to /g)].map((m) => m[1]).sort()).toEqual(Object.keys(steps.tap1).sort());
  });

  it('looking clears nothing, and it does not read the launch intent', () => {
    expect(moduleFunction(mod, 'peekPendingDone')).not.toMatch(/captureDoneIntent|currentActivity|takePending\(/);
    expect(card).toMatch(/@Synchronized\s*\n\s*fun peekPending\(ctx: Context\): PendingDone\? = pending\(ctx\)\s*\n/);
    expect(kotlinFunction(card, 'pending')).not.toMatch(/\.edit\(\)|\.clear\(\)|\.remove\(|cancel\(/);
    // Taking still clears it: the app gets each Done once.
    expect(kotlinFunction(card, 'takePending')).toContain('.edit().clear().commit()');
  });
});

describe('F10, F16: a correction while the app is closed changes the numbers and nothing else', () => {
  const run = kotlinFunction(read('OfflineTick.kt'), 'run');
  const from = run.indexOf('if (queued == Queued.FIXED) {');
  const branch = run.slice(from, run.indexOf('return true', from));

  it('the watch hears the next set again, the card gets the new numbers, and no second rest starts', () => {
    expect(from).toBeGreaterThan(-1);
    expect(branch).toContain('WearSync.sendNextAgain()');
    expect(branch).toMatch(/WorkoutCard\.keep\(ctx, [^\n]*, next\.text, [^\n]*, next\.doneJson\)/);
    expect(branch.indexOf('WearSync.sendNextAgain()')).toBeLessThan(branch.indexOf('WorkoutCard.keep('));
    // R-1172: the rest that runs is read, and its button gets the corrected numbers; nothing else of the rest changes.
    expect(branch).not.toMatch(/RestCard\.(?!load\(|setDoneTarget\()|clockJson|restStart/);
    // The rest of the first Done starts after this branch only.
    expect(run.indexOf('RestCard.show(')).toBeGreaterThan(from + branch.length);
  });

  it('F9, F13: the Done that waits is chosen by the rule (OfflinePlan.place), and that one is written and named', () => {
    const body = kotlinFunction(read('RestCard.kt'), 'keepPending');
    expect(body).toContain('val kept = OfflinePlan.place(pending(ctx), d, entry)');
    expect([...body.matchAll(/\.put\w+\("\w+", (\w+)\./g)].map((m) => m[1])).toEqual(Array(9).fill('kept'));
    expect(body).toMatch(/return kept\s*$/);
  });
});

describe('F15: a set that he unticked may be logged again', () => {
  const mod = read('ForgeRestModule.kt');

  it.each([
    ['showWorkoutCard', 'WorkoutCard.show(c, title, text, image, done, plan, clock)'],
    ['hideWorkoutCard', 'WorkoutCard.hide(c, title, text, image, done, plan, clock)'],
  ])('%s forgets the taken sets of the new plan, after the card gave its lock back', (name, card) => {
    const body = moduleFunction(mod, name);
    const posted = body.indexOf(card);
    expect(posted).toBeGreaterThan(-1);
    expect(body.indexOf('OfflineTick.forgetTaken(c, plan)')).toBeGreaterThan(posted);
  });

  it('the card never asks for it: OfflineTick.run takes the two locks in the other order, so the app would freeze', () => {
    expect(read('WorkoutCard.kt')).not.toContain('forgetTaken');
    expect(read('OfflineTick.kt')).toMatch(/@Synchronized\s*\n\s*fun forgetTaken\(ctx: Context, plan: String\?\)/);
  });
});
