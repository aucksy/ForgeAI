/**
 * R-1132 (data-holds-full-phone, design D3): work that writes more than once is one step, or it says here why not.
 *
 * It reads each file under src (not src/engine, src/db/seed, src/db/schema.ts), cuts it at each top-level function or
 * const, and looks at three rules:
 *  1. a function that writes two times or more, or writes in a loop, stands in one step (src/db/oneStep.ts) or in ALLOWED;
 *  2. records are cleared and rebuilt only in the named places; every other place calls rebuildRecordsSoon;
 *  3. the one step itself, and the step for each exercise, never queue (a job that queues waits for itself for ever).
 *
 * What it can NOT see: a wrong order of two steps, a call that ends in another file, and the steps inside the workout
 * store. Those are proven on the real test database (test/db/allOrNothingReal.test.ts).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '../src');

const T = 'its caller holds the transaction';
const A = 'a second run gives the same result, or it writes marks only, or each round of its loop is one whole step';
const B = 'one write in each call (two branches, a list of columns, or a loop that ended before)';
const Q = 'test builds only';

/** File, functions, reason. Each line was read on 24 Dec 2026. A line that is not needed any more is red: take it out. */
const ALLOWED: readonly (readonly [string, string, string])[] = [
  ['ai/tools.ts', 'logWorkoutCore', 'the coach is switched off; make it one step before it is switched on'],
  ['app/qa-backup.tsx', 'oldCopyOnNewPhone', Q],
  ['lib/whatsNew.ts', 'qaForgetWhatsNew', Q],
  ['backup/backupRestore.ts', 'setMetaTx, wipeForReplace, photoRowsInTransaction, restoreInTransaction', T],
  ['backup/backupRestore.ts', 'restoreWithProfile', B],
  ['backup/restoreLeftovers.ts', 'writeNames', B],
  ['cloud/account.ts', 'adoptSignIn, forgetAccountHere', A],
  ['cloud/copyCounting.ts', 'takeCounting', T],
  ['cloud/copyLocal.ts', 'initCloudCopySchema, markSent, markFailed', A],
  ['cloud/copyLocal.ts', 'remember, forget, queueOps, forgetCopiedState, applyInTransaction, ensureExercise, deleteWorkout, deleteFolder, applyOne, applyEmptyWorkout, applyRoutineFrom, removeOne', T],
  ['cloud/copySync.ts', 'scanCopy, drainOnce, bringBackCopy, copyOnce, restoreMarks, restoreGoesFirst, watchCloudCopy', A],
  ['cloud/restoreAsk.ts', 'resumeRestoreAsk', A],
  ['cloud/snapshot.ts', 'batchInsert, replaceAllInTransaction', T],
  ['cloud/under18Run.ts', 'runUnder18Job', A],
  ['db/index.ts', 'initDb', A],
  ['db/repos/prRepo.ts', 'upsertSessionPr', B],
  ['db/repos/userRepo.ts', 'updateProfile', B],
  ['db/repos/workoutRepo.ts', 'addSets, deleteSession, deleteSessions', T],
  ['lib/appUpdate.ts', 'findReleaseNews', B],
  ['onboarding/db/catalog.ts', 'insertExerciseCatalog', T],
  ['onboarding/db/dataActions.ts', 'stripDemo, wipe', T],
  ['onboarding/db/dataActions.ts', 'loadDemoData', A],
  ['onboarding/db/dataActions.ts', 'isDemoData', 'only an app from before version 0.20 gets there'],
  ['onboarding/db/importSafety.ts', 'writeDemoMeta', T],
  ['onboarding/db/memberSchema.ts', 'initMemberSchema', A],
  ['onboarding/welcomeBackMark.ts', 'finishWelcomeBack', A],
  ['shop/termsTickRun.ts', 'runTermsCheck', A],
  ['shop/useTermsAgreement.ts', 'saveTermsAgreed', A],
  ['tracker/catalog/catalogSync.ts', 'insertCatalogEntries, applyCatalogSync', T],
  ['tracker/catalog/catalogSync.ts', 'syncExerciseCatalog', A],
  ['tracker/db/bodyEntries.ts', 'saveDayEntries', B],
  ['tracker/db/exerciseManage.ts', 'rebuildRecordLog', T],
  ['tracker/db/exerciseManage.ts', 'mergeExercise', A],
  ['tracker/db/folderRepo.ts', 'insertRoutines', T],
  ['tracker/db/historyIndexes.ts', 'ensureHistoryIndexes', A],
  ['tracker/db/importWrite.ts', 'legacyImportWriter, fastImportWriter', T],
  ['tracker/db/routineRepo.ts', 'duplicateRoutineUnqueued, syncRoutineRows', T],
  ['tracker/db/routineRepo.ts', 'ensureActivePlanId', 'no app code calls it'],
  ['tracker/db/trackerSchema.ts', 'initTrackerSchema, ensureTrainingChanges', A],
  ['tracker/db/trackerSets.ts', 'addSetsWithMeta', T],
  ['tracker/db/workoutPhotoRepo.ts', 'initWorkoutPhotoSchema, deleteOrphanWorkoutPhotoRows', A],
  ['tracker/phone/healthRead.ts', 'readOnce', B],
  ['tracker/services/balanceCheck.ts', 'moveOldQuiet', B],
  ['tracker/services/exerciseMedia.ts', 'clearMissingExerciseMedia', A],
  ['tracker/services/hevyImport.ts', 'exerciseIdsCreating', 'its writes stand in findOrMake, which runs in one step when something is new'],
  ['tracker/services/linkFolderRepair.ts', 'repairLinkFolders', B],
  ['tracker/services/photoBackup.ts', 'syncNow', B],
  ['tracker/services/prRebuild.ts', 'reconcilePrsForExercises', T],
  ['tracker/services/prRebuild.ts', 'rebuildEach, deleteInOneStep, fixSingleE1rmRecords, fixLongSetE1rmRecords, fixLighterSetE1rmRecords', A],
  ['tracker/services/saveFirstRoutine.ts', 'saveFirstRoutine', A],
  ['tracker/store/activeWorkoutStore.ts', 'persistDraft', B],
];

const RECORD_PLACES: Readonly<Record<string, readonly string[]>> = {
  'reconcilePrsForExercises(': ['tracker/services/prRebuild.ts deleteInOneStep', 'tracker/services/prRebuild.ts rebuildEach', 'tracker/services/prRebuild.ts fixSingleE1rmRecords'],
  'rebuildRecordLog(': [
    'tracker/services/prRebuild.ts reconcilePrsForExercises',
    'tracker/services/prRebuild.ts fixLongSetE1rmRecords',
    'tracker/services/prRebuild.ts fixLighterSetE1rmRecords',
    'tracker/db/exerciseManage.ts mergeExercise',
    'tracker/db/recordStart.ts setRecordsFrom',
  ],
};

const WRITE = /\b(?:runAsync|execAsync|setMeta|markSignIn|createExercise|deleteSession|deleteSessions|deleteSessionRow|checkAndRecordPrs|createRoutine|syncRoutineToWorkout|ONE_STEP)\(/g;
const LOOP = /\b(?:for|while) \(/;
const STEP = /\b(?:withTransactionAsync|withExclusiveTransactionAsync|exclusiveWrite|inOneStep)(?:<[^>]*>)?\(/;

function sourceFiles(dir: string = SRC, under = ''): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const rel = under ? `${under}/${d.name}` : d.name;
    if (rel === 'engine' || rel === 'db/seed' || rel === 'db/schema.ts') return [];
    return d.isDirectory() ? sourceFiles(join(dir, d.name), rel) : /\.tsx?$/.test(d.name) ? [rel] : [];
  });
}

const plain = (text: string): string => text.replace(/\r\n/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');

interface Part {
  file: string;
  name: string;
  isFunction: boolean;
  text: string;
}
function partsOf(file: string, text: string): Part[] {
  const cuts = [...text.matchAll(/^(?:export )?(?:async )?function (\w+)|^(?:export )?const (\w+)/gm)];
  return cuts.map((m, i) => ({
    file,
    name: m[1] ?? m[2],
    isFunction: m[1] !== undefined,
    text: text.slice((m.index as number) + m[0].length, cuts[i + 1]?.index ?? text.length),
  }));
}

/** Each transaction block becomes the one word ONE_STEP(): a write beside it counts, the writes inside it do not. */
function stepsCut(text: string): string {
  let t = text;
  for (;;) {
    const m = STEP.exec(t);
    if (!m) return t;
    let i = m.index + m[0].length;
    for (let open = 1; open > 0 && i < t.length; i++) open += t[i] === '(' ? 1 : t[i] === ')' ? -1 : 0;
    t = `${t.slice(0, m.index)}ONE_STEP()${t.slice(i)}`;
  }
}

function writesMoreThanOnce(text: string): boolean {
  const t = stepsCut(text);
  const writes = [...t.matchAll(WRITE)];
  if (writes.length === 0) return false;
  const loop = LOOP.exec(t);
  return writes.length > 1 || (loop !== null && loop.index < (writes[0].index as number));
}

const parts = sourceFiles().flatMap((f) => partsOf(f, plain(readFileSync(join(SRC, f), 'utf8'))));

describe('work that writes more than once is all or nothing', () => {
  it('rule 1: each function that writes more than once is one step, or stands in ALLOWED with its reason', () => {
    const allowed = new Set(ALLOWED.flatMap(([file, names]) => names.split(', ').map((n) => `${file} ${n}`)));
    const hits = new Set(parts.filter((p) => p.isFunction && writesMoreThanOnce(p.text)).map((p) => `${p.file} ${p.name}`));
    const wrong = [...hits].filter((h) => !allowed.has(h)).map((h) => `${h} writes more than once outside one step: use inOneStep (src/db/oneStep.ts)`);
    const old = [...allowed].filter((a) => !hits.has(a)).map((a) => `${a} does not need its line in ALLOWED any more: take it out`);
    expect([...wrong, ...old]).toEqual([]);
  });

  it('rule 2: records are cleared and rebuilt only in the named places', () => {
    const wrong = parts.flatMap((p) =>
      Object.entries(RECORD_PLACES)
        .filter(([call, places]) => new RegExp(`\\b${call.slice(0, -1)}\\(`).test(p.text) && !places.includes(`${p.file} ${p.name}`))
        .map(([call]) => `${p.file} ${p.name} calls ${call.slice(0, -1)}: use rebuildRecordsSoon`),
    );
    expect(wrong).toEqual([]);
  });

  it('rule 3: the one step and the step for each exercise never queue', () => {
    expect(existsSync(join(SRC, 'db/oneStep.ts'))).toBe(true);
    expect(plain(readFileSync(join(SRC, 'db/oneStep.ts'), 'utf8'))).not.toContain('enqueueWrite');
    const each = parts.find((p) => p.file === 'tracker/services/prRebuild.ts' && p.name === 'rebuildEach');
    expect(each?.text).toContain('inOneStep(');
    expect(each?.text).not.toContain('enqueueWrite');
  });

  it('the rule itself: a write beside a step counts, the writes inside it do not', () => {
    expect(writesMoreThanOnce('() { await inOneStep(async () => { await runAsync("a"); await runAsync("b"); }); }')).toBe(false);
    expect(writesMoreThanOnce('() { await inOneStep(async () => { await runAsync("a"); }); await setMeta("k", "1"); }')).toBe(true);
    expect(writesMoreThanOnce('() { for (const x of xs) await runAsync("a"); }')).toBe(true);
    expect(writesMoreThanOnce('() { await runAsync("a"); for (const x of xs) read(x); }')).toBe(false);
  });
});
