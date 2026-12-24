/**
 * R-1132 (data-holds-full-phone, design D2 and D3): a read that failed is not "nothing is there".
 *
 * It reads each file under src (not src/engine, src/db/seed, src/db/schema.ts) and counts two shapes:
 *  1. a read of the database whose `.catch` answers null, false, undefined, [], 0 or '';
 *  2. a function that reads a mark or the account and answers null, false, undefined or [] from a catch block.
 * A read that may do so says why: `// unread-ok: <reason>` in its line or in the line above.
 * LEFT holds what was there on 24 Dec 2026, one number for each file. It only gets smaller.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../src');

/** How many are left in each file: never more; when there are fewer, write the lower number. */
const LEFT: Readonly<Record<string, number>> = {
  'cloud/account.ts': 1,
  'cloud/appleSignIn.ts': 1,
  'cloud/backupStopped.ts': 1,
  'cloud/copySync.ts': 1,
  'cloud/session.ts': 1,
  'cloud/sessionStore.ts': 1,
  'lib/appUpdate.ts': 1,
  'lib/layoutHints.ts': 1,
  'lib/pendingPick.ts': 1,
  'lib/whatsNew.ts': 2,
  'lib/workoutNotices.ts': 1,
  'onboarding/joinAtStart.ts': 1,
  'onboarding/pendingGym.ts': 3,
  'onboarding/straightInNote.ts': 1,
  'onboarding/welcomeResume.ts': 1,
  'plan/plusServer.ts': 2,
  'shop/gymAddedYouApi.ts': 4,
  'shop/gymJob.ts': 1,
  'shop/machineBusySync.ts': 1,
  'shop/termsTickRun.ts': 2,
  'shop/useTermsAgreement.ts': 1,
  'store/backupStore.ts': 1,
  'tracker/phone/healthConnect.ts': 1,
  'tracker/phone/reminders.ts': 1,
  'tracker/services/routineOffer.ts': 2,
  'tracker/services/shareText.ts': 1,
  'tracker/services/strengthLevelData.ts': 1,
  'tracker/services/watchUpdateCard.ts': 2,
  'tracker/store/activeWorkoutStore.ts': 1,
};

function sourceFiles(dir: string = SRC, under = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const rel = under ? `${under}/${d.name}` : d.name;
    if (rel === 'engine' || rel === 'db/seed' || rel === 'db/schema.ts') return [];
    return d.isDirectory() ? sourceFiles(join(dir, d.name), rel) : /\.tsx?$/.test(d.name) ? [rel] : [];
  });
}

const READ_CATCH = /(getMeta|getStoredAccount|getItem|getAllAsync|getFirstAsync|originalStarts)\b[^;]*?\.catch\(\s*\(?[^)=]*\)?\s*=>\s*(null|false|undefined|\[\]|0|'')/g;
const FUNCTION = /^(?:export )?(?:async )?function (\w+)|^(?:export )?const (\w+)/gm;
const CATCH_BLOCK = /\bcatch\s*(?:\([^)]*\)\s*)?\{|\.catch\(\s*\(?[^)=]*\)?\s*=>\s*\{/g;

/** The line numbers (from 0) of the reads whose failure is told as "nothing". */
function unreadAsEmpty(raw: string): number[] {
  const text = raw.replace(/\r\n/g, '\n');
  const lines = text.split('\n');
  const lineAt = (i: number): number => text.slice(0, i).split('\n').length - 1;
  const ok = (from: number, to: number): boolean => lines.slice(Math.max(0, from - 1), to + 1).some((l) => /\/\/ unread-ok: \S/.test(l));
  const hits = new Set<number>();
  for (const m of text.matchAll(READ_CATCH)) {
    const from = lineAt(m.index as number);
    const to = lineAt((m.index as number) + m[0].length);
    if (!ok(from, to)) hits.add(to);
  }
  const cuts = [...text.matchAll(FUNCTION)];
  cuts.forEach((c, i) => {
    if (c[1] === undefined) return;
    const start = (c.index as number) + c[0].length;
    const part = text.slice(start, cuts[i + 1]?.index ?? text.length);
    if (!/\b(?:getStoredAccount|getMeta)\(/.test(part)) return;
    for (const b of part.matchAll(CATCH_BLOCK)) {
      let end = (b.index as number) + b[0].length;
      const from = end;
      for (let open = 1; open > 0 && end < part.length; end++) open += part[end] === '{' ? 1 : part[end] === '}' ? -1 : 0;
      if (!/\breturn (?:null|false|undefined|\[\])/.test(part.slice(from, end))) continue;
      const line = lineAt(start + (b.index as number));
      if (!ok(line, line)) hits.add(line);
    }
  });
  return [...hits].sort((a, b) => a - b);
}

describe('a read that failed is not "nothing is there"', () => {
  it('no file has more of them than LEFT says, and LEFT is never too high', () => {
    const wrong: string[] = [];
    const seen = new Set<string>();
    for (const file of sourceFiles()) {
      const hits = unreadAsEmpty(readFileSync(join(SRC, file), 'utf8'));
      const left = LEFT[file] ?? 0;
      if (left > 0) seen.add(file);
      if (hits.length > left)
        wrong.push(`${file}: ${hits.length} (LEFT says ${left}), lines ${hits.map((n) => n + 1).join(', ')}: let the failed read throw, or write // unread-ok: <reason> above it`);
      if (hits.length < left) wrong.push(`${file}: ${hits.length} (LEFT says ${left}): write the lower number`);
    }
    for (const file of Object.keys(LEFT)) if (!seen.has(file)) wrong.push(`${file}: the file is gone, take its line out`);
    expect(wrong).toEqual([]);
  });

  it('the one-time repairs, the import and the folder merge have none', () => {
    const files = ['importClockRepair.ts', 'linkFolderRepair.ts', 'hevyImport.ts', 'routineMerge.ts'].map((f) => `tracker/services/${f}`).concat('tracker/db/importKeys.ts');
    expect(files.filter((f) => unreadAsEmpty(readFileSync(join(SRC, f), 'utf8')).length > 0)).toEqual([]);
  });

  it('the rule itself: it finds the lines that were in the three repairs before', () => {
    expect(unreadAsEmpty("  if ((await getMeta(CLOCK_REPAIR_KEY).catch(() => null)) === '1') return 0;")).toEqual([0]); // old words on purpose
    expect(unreadAsEmpty('  const stored = folders.length > 0 ? readMarks(await getMeta(ROUTINE_MARKS_KEY).catch(() => null)) : {};')).toEqual([0]); // old words on purpose
    expect(unreadAsEmpty('  const all = parse(await getMeta(KEY).catch(() => null));')).toEqual([0]); // old words on purpose
    expect(unreadAsEmpty("async function on() {\n  try {\n    return (await getMeta('k')) === '1';\n  } catch {\n    return false;\n  }\n}")).toEqual([3]);
    expect(unreadAsEmpty('  // unread-ok: this run is skipped\n  const all = parse(await getMeta(KEY).catch(() => null));')).toEqual([]);
    expect(unreadAsEmpty('  const all = parse(await getMeta(KEY));')).toEqual([]);
  });
});
