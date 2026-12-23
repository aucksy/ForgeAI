/**
 * R-1164 (openspec watch-first-sets, design.md section 8, list G): what the phone's native part must keep saying,
 * read as text, because Kotlin builds only in the cloud. The rules themselves are tested in OfflinePlanTest.kt.
 */
import fs from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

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
