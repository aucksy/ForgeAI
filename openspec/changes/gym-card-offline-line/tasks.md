# Tasks: gym-card-offline-line

Builder: medium effort, fresh chat, this folder only. Work in a fresh git worktree of origin/main (never
D:\Apps\ForgeAI\Codebase). Nothing heavy on the laptop: no npm install, builds, suites or dev servers; every test runs
in GitHub Actions. Stage files by path, never `git add -A`; commit with `git commit -F <file>` as
simpleapps108@gmail.com. Every code change below is exact: copy it. A surprise goes under "Open from build" and you
stop.

## 1. Tests first (apps/mobile): his case runs red on today's code

- [x] 1.1 Create apps/mobile/test/shop/u1014OfflineLine.test.ts with exactly the code below (proof: the CI run in 1.2
  shows the two tests in "U1014 his case" red; serves "His case: made-up "declined", the server says "Verify your
  membership"" and "The save order no longer matters").

```ts
/**
 * U1014 (change gym-card-offline-line): in a test build the gym reminders' read keeps the same "My membership" answer
 * the Gym tab card shows (the made-up answer, else the found or pass stand-in), so the offline card always has a usable
 * kept copy and shows "No internet. As of ...". Store builds keep the server answer unchanged.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mem = new Map<string, string>();
vi.mock('@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => mem.get(k) ?? null,
    setItem: async (k: string, v: string) => void mem.set(k, v),
    removeItem: async (k: string) => void mem.delete(k),
  },
}));

const api = vi.hoisted(() => ({ plan: null as unknown }));
vi.mock('@/shop/gymApi', () => ({
  apiAutoReminders: async () => ({ ok: false, missing: true }),
  apiMembership: async () => api.plan,
}));

import { useGymShop } from '@/shop/gymStore';
import { setGymNotificationsForTest, syncGymReminders } from '@/shop/gymReminders';
import { isJoinDeclined, membershipFromRow, staleAfterVerify, type MembershipAnswer } from '@/shop/membership';
import { keepMembership, readKeptMembership } from '@/shop/membershipKept';
import { qaMembershipAnswer, setQaMembership } from '@/shop/membershipQa';

const GYM = 'QA UAT Gym';
const LINK = { memberKey: 'k1', memberId: 'm1', gymId: 'g1', gymName: GYM, joinCode: 'QAGYM1', name: 'Asha Rao', brand: null };
// The test member's real server answer on the U1014 run (qa/uat-rel-r917-found.yaml lines 48 and 58).
const noPhone = (): MembershipAnswer => membershipFromRow({ error: 'NO_PHONE', gymName: GYM })!;

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 9, 23, 8, 0));
});
afterAll(() => vi.useRealTimers());

beforeEach(() => {
  mem.clear();
  api.plan = { ok: true, data: noPhone() };
  setGymNotificationsForTest(null);
  useGymShop.setState({ link: LINK });
});
afterEach(() => {
  setQaMembership({ mship: 'off' }, true);
});

describe('U1014 his case: the reminders read keeps what this build shows', () => {
  it('made-up "declined" in a test build, the server says NO_PHONE: the kept copy is "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await syncGymReminders();
    const kept = await readKeptMembership('m1');
    expect(kept).not.toBeNull();
    expect(isJoinDeclined(kept!.answer)).toBe(true);
    // A kept NO_PHONE is thrown away offline (R-917), which is what hid "No internet. As of ...".
    expect(staleAfterVerify(kept!.answer)).toBe(false);
  });

  it('the race: the card keeps "declined", then the reminders read lands last: still "declined"', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await keepMembership('m1', qaMembershipAnswer(GYM)!);
    await syncGymReminders();
    expect(isJoinDeclined((await readKeptMembership('m1'))!.answer)).toBe(true);
  });
});
```

- [x] 1.2 Fail-first CI proof for u1014OfflineLine.test.ts. Commit only that test file (message: "U1014 fail-first: the reminders read keeps the raw server answer
  (gym-card-offline-line task 1.1)") and push it to a new branch `red/gym-card-offline-line`; read its ci.yml run
  (`gh run list --branch red/gym-card-offline-line --workflow ci.yml --limit 1`, then `gh run view <id> --log-failed`).
  Proof: exactly the two "U1014 his case" tests fail, each on `expect(isJoinDeclined(...)).toBe(true)`. Write the run
  id under 1.2 here. This red is a real app bug (tracker row F410), not a faulty test: no time-lost row. Any other
  red test in that run goes under "Open from build" and you stop.

## 2. Member app code (apps/mobile), Android and iPhone share it

  - Built 17 Dec 2026: CI run 50069496029 on red/gym-card-offline-line (eba8059e4): in all 3 unit-test steps (UTC, Asia/Kolkata, America/New_York) exactly 1 file failed, 622 passed: the two "U1014 his case" tests, each "expected false to be true" on isJoinDeclined. No other red.
- [x] 2.1 apps/mobile/src/shop/membership.ts (proof: the 4.1 tests): append the code below at the end of the file, after `withQaPassStandIn`
  (proof: tests 4.1 "store-build inputs return the very same answer" and "the made-up answer wins"; serves "Store-build
  inputs return the very same answer").

```ts
/**
 * U1014 (change gym-card-offline-line): the test-build inputs that turn a server answer into what this build shows.
 * Store builds: madeUp null, passStandIn false, found null.
 */
export interface QaMembershipLens {
  /** The phone tests' made-up answer (membershipQa.ts qaMembershipAnswer), or null. */
  madeUp: MembershipAnswer | null;
  /** This build carries the F123 'passMember' stand-in (hasQaPassStandIn). */
  passStandIn: boolean;
  /** The made-up "found" gym after a verify (findGymApi.ts qaFoundStandIn), or null. */
  found: { endsOn: string | null } | null;
  memberName: string;
  today: string;
}

/**
 * U1014: the ONE answer this build shows on the Gym tab and keeps on the phone for offline: the made-up QA answer when
 * set, else the R-917 found and F123 pass stand-ins, else the server answer itself (the same object). Every writer of
 * the kept copy (MembershipCard, gymReminders, PlanEndsCard) keeps this, so they never disagree. PURE.
 */
export function membershipThisBuildShows(server: MembershipAnswer, lens: QaMembershipLens): MembershipAnswer {
  if (lens.madeUp) return lens.madeUp;
  return withQaFoundStandIn(withQaPassStandIn(server, lens.passStandIn), lens.found, lens.memberName, lens.today);
}
```

- [x] 2.2 apps/mobile/src/shop/membershipQa.ts (proof: the 4.1 pass test): insert the code below right after the line
  `const QA_DESK = { phone: '+919000000001', whatsApp: false };` (proof: test 4.1 "pass stand-in build"; serves
  "Pass stand-in build" and "still works: app start sets the test flags").

```ts

/**
 * U1014 (change gym-card-offline-line): this build carries the F123 pass stand-in (app.json extra.qaStandIns has
 * 'passMember'). Set once by planSync.startPlanSync before the first screen draws, so this file and the gym reminders
 * stay free of expo-constants (the unit tests cannot load it). False until set; always false in store builds.
 */
let passBuild = false;
export function setQaPassStandInBuild(on: boolean): void {
  passBuild = on;
}
export function qaPassStandInBuild(): boolean {
  return passBuild;
}
```

- [x] 2.3 Create apps/mobile/src/shop/membershipThisBuild.ts with exactly the code below (proof: tests 1.1 and 4.1 run
  through it; serves "Every save of the offline copy keeps what this build shows").

```ts
/**
 * U1014 (change gym-card-offline-line): what this build shows and keeps for a "My membership" server answer. The Gym
 * tab card, the gym reminders' read and the Workout tab's "Your plan ends" card all keep THIS, so in a test build the
 * kept copy never flips between the made-up answer and the server's own (the flaky offline step of phone test U1014).
 * Store builds: the server answer, unchanged. No expo-constants here (the pass flag is set at start, membershipQa.ts),
 * so every unit test that loads gymReminders still loads.
 */
import { todayISO } from '@/lib/date';

import { qaFoundStandIn } from './findGymApi';
import { membershipThisBuildShows, type MembershipAnswer } from './membership';
import { qaMembershipAnswer, qaPassStandInBuild } from './membershipQa';
import type { GymLink } from './types';

export function membershipForThisBuild(server: MembershipAnswer, link: Pick<GymLink, 'gymName' | 'name'>): MembershipAnswer {
  return membershipThisBuildShows(server, {
    madeUp: qaMembershipAnswer(link.gymName),
    passStandIn: qaPassStandInBuild(),
    found: qaFoundStandIn(),
    memberName: link.name,
    today: todayISO(),
  });
}
```

- [x] 2.4 apps/mobile/src/shop/gymReminders.ts (proof: the 1.1 tests go green): add `import { membershipForThisBuild } from './membershipThisBuild';`
  on a new line right after `import { keepMembership, readKeptMembership } from './membershipKept';`, and replace the
  line `    if (plan.ok) await keepMembership(link.memberId, plan.data);` with the three lines below (proof: test 1.1 turns
  green in 4.4; serves "His case" and "The save order no longer matters").

```ts
    // U1014 (gym-card-offline-line): keep what this build shows (QA builds: the made-up answer or a stand-in), the
    // same answer the Gym tab card keeps, so the offline card never finds a different copy.
    if (plan.ok) await keepMembership(link.memberId, membershipForThisBuild(plan.data, link));
```

- [x] 2.5 apps/mobile/src/shop/MembershipCard.tsx: make these exact edits (proof: CI typecheck and lint green in 4.4,
  r917FoundShowsPlan.test.ts and r1014Declined.test.ts green; serves "still works: the Gym tab card online").
  (a) Delete the line `import Constants from 'expo-constants';`.
  (b) Replace `import { clockTime, todayISO } from '@/lib/date';` with `import { clockTime } from '@/lib/date';`.
  (c) Delete the line `import { qaFoundStandIn } from './findGymApi';`.
  (d) Replace the line that starts `import { hasQaPassStandIn, keptLine,` with
  `import { keptLine, membershipView, staleAfterVerify, type MembershipAnswer, type MembershipTone } from './membership';`.
  (e) Add `import { membershipForThisBuild } from './membershipThisBuild';` on a new line right after
  `import { QA_MEMBERSHIP_NOTE, qaMembershipAnswer, qaMembershipOn } from './membershipQa';`.
  (f) Inside `if (r.ok) {`, replace the two comment lines that start `// F123: QA builds only` and
  `// R-917: QA builds only` and the 6-line `const answer = withQaFoundStandIn(` ... `);` statement with:

```ts
          // U1014 (gym-card-offline-line): what this build shows and keeps (QA builds: the F123 pass and R-917 found
          // stand-ins), the same answer the gym reminders' read keeps (membershipThisBuild.ts).
          const answer = membershipForThisBuild(r.data, link);
```

  Leave the made-up branch above it (`if (qaAnswer && !noSignal) { ... }`) and every other line unchanged.

- [x] 2.6 apps/mobile/src/shop/PlanEndsCard.tsx (proof: planEnds.test.ts and uat8): add `import { membershipForThisBuild } from './membershipThisBuild';`
  on a new line right after `import { keepMembership, readKeptMembership } from './membershipKept';`, then replace the
  two lines `          show(r.data);` and `          void keepMembership(memberId, r.data).then(() => refreshGymReminders());`
  inside `if (r.ok) {` with the code below (proof: planEnds.test.ts and d24Freshness.test.ts green in 4.4; serves
  "still works: the Workout tab plan-ends card").

```ts
          // U1014 (gym-card-offline-line): the same answer the Gym tab card shows and keeps (QA builds: the made-up
          // answer or a stand-in; store builds: the gym's answer unchanged).
          const link = useGymShop.getState().link;
          // The member left or switched gym during the read: nothing to show or keep for the old link.
          if (!link || link.memberId !== memberId) return;
          const answer = membershipForThisBuild(r.data, link);
          show(answer);
          void keepMembership(memberId, answer).then(() => refreshGymReminders());
```

- [x] 2.7 apps/mobile/src/plan/planSync.ts (proof: r1058FreeMonthAtSignIn.test.ts green): add the two import lines `import { hasQaPassStandIn } from '@/shop/membership';`
  and `import { setQaPassStandInBuild } from '@/shop/membershipQa';` right after `import { useGymShop } from '@/shop/gymStore';`;
  in `startPlanSync`, add `    setQaPassStandInBuild(hasQaPassStandIn(Constants.expoConfig?.extra));` as the last line
  inside the `try {` (after the `setQaJoinProofBuild(...)` line), with the comment line
  `    // U1014 (gym-card-offline-line): the F123 pass stand-in, read once here so the gym reminders keep what the card shows.`
  above it, and add `    setQaPassStandInBuild(false);` as the last line inside the `catch {` (proof:
  r1058FreeMonthAtSignIn.test.ts, r721Keep.test.ts and d24Freshness.test.ts green in 4.4; serves "still works: app
  start sets the test flags").

## 3. iPhone (apps/mobile)

- [x] 3.1 iPhone parity in docs/ios/PARITY.yaml (proof: the 4.9 and 4.10 trials): no iPhone-only file changes; every file in section 2 is shared TypeScript in apps/mobile/src, and
  docs/ios/PARITY.yaml needs no row (no journey added or removed). Write "shared code, no parity row" in verify.md
  (proof: the land/ CI typecheck in 4.4 and the iPhone trials in 4.9 and 4.10).
  - Checked 18 Dec 2026: `git diff --stat origin/main...land/gym-card-offline-line` lists no iPhone-only file: the app code is 9 shared TypeScript files in apps/mobile/src (planSync.ts, MembershipCard.tsx,
    PlanEndsCard.tsx, findGymApi.ts, findGymQa.ts, gymReminders.ts, membership.ts, membershipQa.ts,
    membershipThisBuild.ts); the only iPhone file is the test flow apps/mobile/qa/ios-r917-join.yaml (TF-128 fix);
    docs/ios/PARITY.yaml is unchanged and needs no row. Typecheck green in land CI 50122667044 (4.4); iPhone trials
    green on both sizes: 50126127629 (4.9) and 50201804781 (4.10). The line "shared code, no parity row" goes in
    verify.md (task 5.7).

## 4. Tests and UAT

- [x] 4.1 apps/mobile/test/shop/u1014OfflineLine.test.ts: add the imports `import { readdirSync, readFileSync } from
  'node:fs';` and `import { join } from 'node:path';` above the vitest import, `import { noteQaFound, setQaFind } from
  '@/shop/findGymApi';`, add `QA_FOUND_PLAN_NAME` and `membershipThisBuildShows` to the `@/shop/membership` import,
  add `setQaPassStandInBuild` to the `@/shop/membershipQa` import, add the two lines `  setQaFind({ find: 'off' });`
  and `  setQaPassStandInBuild(false);` inside the existing `afterEach`, and append the code below at the end of the
  file (proof: all tests green in 4.4; serves "After the made-up "found" verify", "Pass stand-in build", "Offline or
  slow read saves nothing", "No made-up answer keeps the server answer", "A made-up link in a build that is not a test
  build is ignored", "Store-build inputs return the very same answer", "Only a test build can set a made-up answer").

```ts
const passPlan = (): MembershipAnswer =>
  membershipFromRow({
    ok: true,
    gymName: GYM,
    memberName: 'Asha',
    day: '2026-10-23',
    current: { planName: 'QA pass stand-in: FITPASS', startsOn: '2026-10-01', endsOn: '2026-12-31' },
    next: null,
    lastEndedOn: null,
    visitsThisMonth: 3,
  })!;

describe('U1014 family: the stand-ins are kept as shown', () => {
  it('after the made-up "found" verify: the stand-in plan is kept, not NO_PHONE', async () => {
    setQaFind({ find: 'found', findGym: GYM, findCode: 'QAGYM1' });
    noteQaFound();
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(kept.ok && kept.current?.planName).toBe(QA_FOUND_PLAN_NAME);
  });

  it('pass stand-in build: the stand-in plan is kept as the pass', async () => {
    setQaPassStandInBuild(true);
    api.plan = { ok: true, data: passPlan() };
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(kept.ok && kept.pass).toBe('FITPASS');
    expect(kept.ok && kept.current).toBeNull();
  });

  it('offline: the reminders read saves nothing over the card copy', async () => {
    setQaMembership({ mship: 'declined' }, true);
    await keepMembership('m1', qaMembershipAnswer(GYM)!);
    api.plan = { ok: false, error: { kind: 'offline' } };
    await syncGymReminders();
    expect(isJoinDeclined((await readKeptMembership('m1'))!.answer)).toBe(true);
  });
});

describe('U1014 negative: nothing made up keeps the server answer, unchanged', () => {
  it('no made-up answer: NO_PHONE is kept as NO_PHONE', async () => {
    await syncGymReminders();
    const kept = (await readKeptMembership('m1'))!.answer;
    expect(staleAfterVerify(kept)).toBe(true);
    expect(isJoinDeclined(kept)).toBe(false);
  });

  it('not a test build: the "declined" link is ignored and the server answer is kept', async () => {
    setQaMembership({ mship: 'declined' }, false);
    await syncGymReminders();
    expect(staleAfterVerify((await readKeptMembership('m1'))!.answer)).toBe(true);
  });

  it('store-build inputs return the very same answer', () => {
    const a = passPlan();
    expect(membershipThisBuildShows(a, { madeUp: null, passStandIn: false, found: null, memberName: 'Asha', today: '2026-10-23' })).toBe(a);
  });

  it('the made-up answer wins over the stand-ins', () => {
    setQaMembership({ mship: 'declined' }, true);
    const made = qaMembershipAnswer(GYM)!;
    const out = membershipThisBuildShows(noPhone(), { madeUp: made, passStandIn: true, found: { endsOn: null }, memberName: 'Asha', today: '2026-10-23' });
    expect(out).toBe(made);
  });

  it('store builds can never set a made-up answer: the only caller sits behind the test-build check', () => {
    const src = join(__dirname, '..', '..', 'src');
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []));
    const callers = files(src).filter((f) => !f.endsWith('membershipQa.ts') && readFileSync(f, 'utf8').includes('setQaMembership('));
    expect(callers.map((f) => f.slice(src.length + 1).replace(/\\/g, '/'))).toEqual(['app/qa-plan.tsx']);
    const qaPlan = readFileSync(join(src, 'app', 'qa-plan.tsx'), 'utf8');
    const gate = qaPlan.indexOf('if (applyQaPlan(p)) {');
    const call = qaPlan.indexOf('if (p.mship) setQaMembership(p, true);');
    const after = qaPlan.indexOf('} else if', gate);
    expect(gate).toBeGreaterThan(-1);
    expect(call).toBeGreaterThan(gate);
    expect(call).toBeLessThan(after);
    expect(qaPlan.split('setQaMembership(').length - 1).toBe(1);
  });
});
```

- [x] 4.2 Impact scan proof with impact_scan.py, run again on the files really changed:
  `python D:/Brain/tools/openspec/impact_scan.py . apps/mobile/src/shop/membership.ts apps/mobile/src/shop/membershipQa.ts apps/mobile/src/shop/membershipThisBuild.ts apps/mobile/src/shop/gymReminders.ts apps/mobile/src/shop/MembershipCard.tsx apps/mobile/src/shop/PlanEndsCard.tsx apps/mobile/src/plan/planSync.ts`
  and compare its "used by" and test lists with the design.md impact map (proof: no user of a changed file is missing
  from the map; a new one goes under "Open from build" and you stop).
  - Built: scan re-run on the 7 files. Used by (mobile): membershipQa.ts -> qa-plan, planSync, CheckInScreen, MembershipCard, PlanRequestPanel; membershipThisBuild.ts -> MembershipCard, PlanEndsCard, gymReminders; gymReminders.ts -> GymSettings, MembershipCard, PlanEndsCard; MembershipCard -> ShopScreen; PlanEndsCard -> workout tab; planSync -> root layout. All covered by the impact map rows (GymSettings only loads the reminders file: the "gymReminders.ts imports" row). No new user.
- [x] 4.3 Grep check, no build (proof: the grep output pasted under this task): `git grep -n "keepMembership(" -- apps/mobile/src`
  shows the definition in membershipKept.ts and exactly four calls: MembershipCard.tsx twice (the made-up branch with `qaAnswer`, the `r.ok` branch with
  `answer`), gymReminders.ts once with `membershipForThisBuild(`, PlanEndsCard.tsx once with `answer`; and
  `git grep -nE "from 'expo-constants'|require\('expo-constants'\)" -- apps/mobile/src/shop/membershipThisBuild.ts apps/mobile/src/shop/membershipQa.ts apps/mobile/src/shop/gymReminders.ts`
  prints nothing (the comments that name expo-constants do not match).
  - Built: `git grep -n "keepMembership(" -- apps/mobile/src`:
    MembershipCard.tsx:99 `void keepMembership(link.memberId, qaAnswer);`
    MembershipCard.tsx:108 `void keepMembership(link.memberId, answer).then(() => refreshGymReminders());`
    PlanEndsCard.tsx:66 `void keepMembership(memberId, answer).then(() => refreshGymReminders());`
    gymReminders.ts:178 `if (plan.ok) await keepMembership(link.memberId, membershipForThisBuild(plan.data, link));`
    membershipKept.ts:25 the definition. The expo-constants grep printed nothing (exit 1).
- [x] 4.4 CI proof on land/gym-card-offline-line: commit sections 2 and 4.1 (staged by path) on top of the 1.2 commit and push that head to
  `land/gym-card-offline-line`; read the GitHub Actions result (ci.yml: unit tests in 3 time zones, typecheck, lint). Proof: the run id written here; the
  new test file all green; the regression tests named in the design.md impact map green (gymReminders.test.ts,
  d24Freshness.test.ts, gymRemindersErase.test.ts, noticeAlertsRun.test.ts, trainerSince.test.ts,
  trainerJoinDay.test.ts, planEnds.test.ts, membership.test.ts, r966MembershipRecheck.test.ts,
  r917FoundShowsPlan.test.ts, r1014Declined.test.ts, r721Keep.test.ts, r1058FreeMonthAtSignIn.test.ts,
  r1063PlusWords.test.ts, r505AskPlan.test.ts, askReplyAlerts.test.ts, eraseCoverage.test.ts,
  erasePhoneCleanUp.test.ts, r917EraseForgetsGym.test.ts). A red test: label it with evidence (app bug or faulty
  test) under "Open from build" and stop.
  - Built 18 Dec 2026: land CI run 50122667044 on 13a7848f1 green: unit tests in 3 time zones (623 files passed, 1 skipped; u1014OfflineLine.test.ts 10 tests green in each), typecheck and lint green, dashboard tests green. Every regression test named here ran in that suite and passed. Earlier reds on this branch: 50087854602 (plan defect, task 2.3 import chain) and 50104567046 (plan defect, task 4.1 test import); both fixed under "Open from build".
- [x] 4.5 UAT, owner phone, 3 runs started together (the fault failed about half the time, so one pass proves
  nothing). Start phone runs only through scripts/ci/qa_dispatch.py (the phone-run guard refuses any other way; it
  also refuses two runs with the same parts on one commit, so each run names different parts):
  `python scripts/ci/qa_dispatch.py --ref land/gym-card-offline-line --only u1014,u917 --profile owner --api 34`,
  `python scripts/ci/qa_dispatch.py --ref land/gym-card-offline-line --only u1014 --profile owner --api 34` and
  `python scripts/ci/qa_dispatch.py --ref land/gym-card-offline-line --only u1014,ugym,u1023 --profile owner --api 34`.
  Proof: in all 3 runs part u1014's offline stage (uatr1014o) passes on its first try with no retry; each run's
  rel-r1014-4-offline-kept.png shows the declined card ("<gym> could not accept your request") and a line starting
  "No internet. As of"; rel-r1014-1-declined.png shows no "No internet" line (negative). Write the 3 run ids and
  what the pictures show here.
  - Built 18 Dec 2026 (head 13a7848f1): owner runs 50134499480 (u1014,ugym,u1023: 30 of 30 parts passed),
    50159253005 (u1014: 6 of 6) and 50162069896 (u1014,u917: 19 of 19), all green. In each, stage uatr1014o started
    once and passed on its first try: no retry, fail or start-state reset line, no try1 folder, no flaky.jsonl, labels
    and flaky lists empty. rel-r1014-4-offline-kept.png (airplane icon): the declined card "QA Test Gym could not
    accept your request" with "No internet. As of 02:36 today." (his settings, wraps fine), "No internet. As of 03:06
    today." and "No internet. As of 03:47 today." (on the last two runs each time is the last online read), between
    the test-build line and "Call the front desk"; nothing cut or overlapping. rel-r1014-1-declined.png (online): the
    same card, no "No internet" line. Not counted: 50134425346 and 50134461383 (same head) and the restart
    50159198329 died in the cloud APK build before any test (other-time-lost.md, 18 Dec); 50162069896 replaced them.
- [x] 4.6 UAT, default phone, 3 runs started together: the same script with `--profile default` and the parts
  `u1014,u917`, `u1014` and `u1014,ugym`; same proof and pictures; the 3 run ids here.
  - Built 18 Dec 2026 (head 13a7848f1): default runs 50134536673 (u1014,u917: 19 of 19), 50134577452 (u1014: 6 of 6)
    and 50134616924 (u1014,ugym: 25 of 25), all green; stage uatr1014o passed on its first try in each, no retry.
    rel-r1014-4-offline-kept.png (airplane icon): "QA Test Gym could not accept your request" with "No internet. As
    of 20:42 today.", "No internet. As of 20:27 today." and "No internet. As of 21:05 today."; rel-r1014-1-declined.png:
    no "No internet" line in any of the 3.
- [x] 4.7 UAT stop rule for uat-r1014-declined.yaml: any offline-stage retry or failure in the 6 runs of 4.5 and 4.6 means the fix is not proven: write the run
  ids and the failing step under "Open from build" and stop (proof: the uat run log).
  - Checked 18 Dec 2026: not triggered. In all 6 runs of 4.5 and 4.6 stage uatr1014o started once and passed. The
    "(try 2)" on the line "back online after offline part" is the script's network poll after the stage
    (run-device-qa.sh), not a test retry. No app crash, native crash or ANR in the 2 later owner runs (dropbox.txt
    empty).
- [x] 4.8 UAT regression, read from the runs of 4.5 and 4.6 (no extra run): part u917 green in both u917 runs (the
  found stand-in); part ugym green in both ugym runs, with uat8 (the Workout tab's "Your plan ends on <day>. Renew at
  the front desk.") and uat14 (the pass stand-in after make-pass) pictures read; part u1023 green in the owner run
  (made-up "found" join, then MettleUp Plus and the lock in the same session). Proof: the run ids and pictures named
  here. Serves "still works: the Workout tab plan-ends card", "Pass stand-in build" and "still works: MettleUp Plus
  follows the kept plan".
  - Built 18 Dec 2026: u917 green in both u917 runs: owner 50162069896 and default 50134536673 (all 13 U917/R966
    parts in each). ugym green in both ugym runs: default 50134616924, uat8 "Your plan ends on Monday, 21 Dec. Renew at
    the front desk." (its setup line ENDS=Monday, 21 Dec); owner 50134499480, uat8 "Your plan ends on Tuesday,
    22 Dec. ..." (ENDS=Tuesday, 22 Dec: the owner phone is on India time); uat14 shows the "FITPASS member" card in
    both. u1023 green in owner run 50134499480 (flows a, b, c1, c2 and c3 passed).
- [x] 4.9 iPhone UAT: `gh workflow run ios.yml --ref land/gym-card-offline-line -f only=ios-r1014` (it runs alone; the
  workflow refuses it with other trials). Proof: the trial green and its declined and no-plan pictures read; run id
  here. Serves "U1014 on iPhone".
  - Built 18 Dec 2026: the landing robot's trial 50126127629 (only=ios-r1014, head 13a7848f1, key 05710092669a) green
    on both iPhone sizes; its logs have no FAILED or retry line. Pictures read (big dark, small light): the declined
    card "QA Invite Gym could not accept your request", "Talk to the front desk if this is a mistake. You can still
    log your workouts in the app.", the test-build line and "Call the front desk", with no "No internet" line
    (online); the no-plan card "No plan yet", "QA Invite Gym has no plan for you on record. Ask the desk.", "Become a
    member" and "Call the front desk". The later commits change no app code (only the ios-r917 test and notes).
- [x] 4.10 iPhone UAT, second trial after 4.9 finished: `gh workflow run ios.yml --ref land/gym-card-offline-line -f only=ios-r917`.
  Proof: the trial green (the found stand-in on iPhone) with its pictures read; run id here. Serves "U1014 on iPhone".
  - 18 Dec 2026: the first trial 50161032353 (head 13a7848f1) proved nothing. Attempt 1: GitHub never gave the check
    job a Mac (cloud, other-time-lost.md). Attempt 2: red on both sizes in section 4, because the test tapped "Start
    again" just as the card changed on purpose at 20 s: a faulty test, TF-128, fixed in 51c5bf733 (the flow now
    waits for the changed card). New trial on the head with the fix (d213cda11): run 50201804781 (only=ios-r917,
    started 18 Dec 01:31 UTC). The landing robot also runs ios-r917 in its own iPhone batch.
  - Built 18 Dec 2026: run 50201804781 (only=ios-r917, head d213cda11) green: jobs build, checks (join) and screens
    all success. At 02:51 UTC the land robot rebased this branch onto main (d213cda11 is now 2aa3c88d2, the TF-128
    fix 51c5bf733 is now 46fec72f7); main brought no app code change (no file in apps/mobile/src). Step "R-917 gym join on the small and big iPhone" passed with "ok ios-r917-join (big)" (iPhone 17
    Pro Max) and "ok ios-r917-join (small)" (iPhone SE 3rd gen); verdict "Every flow ran and passed (second tries:
    0 FLAKY lines)"; join flows are on the no-retry list, so each size passed on its one try. Read from the job list
    and the job log only; the pictures were not downloaded (the build chat's brief, 18 Dec: the job list is enough
    here). Every step of the flow is a Maestro check, and all passed on both sizes.

## 5. Docs, map, release block, land and verify

- [x] 5.1 docs/system-map/features.json (proof: the 4.2 scan run again): in the line with `"id":"F-phone-313"`, replace
  `"entry":["apps/mobile/src/shop/MembershipCard.tsx:31"]` with
  `"entry":["apps/mobile/src/shop/MembershipCard.tsx:61","apps/mobile/src/shop/membershipQa.ts:38","apps/mobile/src/shop/membershipThisBuild.ts:15"]`
  after confirming each number with `git grep -n "export function MembershipCard" apps/mobile/src/shop/MembershipCard.tsx`
  (61), `git grep -n "export function qaMembershipAnswer" apps/mobile/src/shop/membershipQa.ts` (38) and
  `git grep -n "export function membershipForThisBuild" apps/mobile/src/shop/membershipThisBuild.ts` (15); a
  different number is written as printed (proof: the impact scan in 4.2 run again no longer prints "NOT IN THE MAP"
  for either file).
  - Built: the three numbers printed 61, 38 and 15 as planned; the scan re-run maps membershipQa.ts and membershipThisBuild.ts to F-phone-313 (no "NOT IN THE MAP").
- [x] 5.2 docs/qa/fix-me.json (proof: fix_me.py report): only after all 6 runs of 4.5 and 4.6 passed on the first try, remove every `protected_reds` row
  whose `"flow"` is `"uat-r1014-declined.yaml"` with
  `python -c "import json;p='docs/qa/fix-me.json';d=json.load(open(p,encoding='utf-8'));d['protected_reds']=[r for r in d['protected_reds'] if r.get('flow')!='uat-r1014-declined.yaml'];open(p,'w',encoding='utf-8',newline='\n').write(json.dumps(d,indent=1)+'\n')"`,
  then run `python scripts/ci/fix_me.py report` (proof: its output has no line naming uat-r1014-declined; commit
  message names the cause, this change and the 6 run ids of 4.5 and 4.6).
  - Built 18 Dec 2026: the command removed all 8 uat-r1014-declined rows (13 Dec: 49051917125, 49055792454,
    49055794410, 49062045374, 49062047107, 49112342583; 17 Dec: 49940420957, 49940423977); protected_reds 82 -> 74.
    `python scripts/ci/fix_me.py report` printed "Fix-me list: empty." and one block that is not this change
    ("protected flow uat-rel-r482-d-swap.yaml was red then green 2 times in 7 days (runs 49088208127,
    49112342583)"); no line names uat-r1014-declined. On the robot's rebase onto main (086933cda) the file equals main's
    copy minus those 8 rows, and the report prints the same two lines.
- [x] 5.3 docs/OWNER-INBOX.md (proof: the row names the 6 run ids): in the F410 row, set the status to "Live in the next build" and add the 6 phone run
  ids of 4.5 and 4.6 (proof: the row text; no What's new, help article or panel news, because no member, owner or
  visitor sees a change).
  - Built 18 Dec 2026: F410 status "Next release" (the tracker's word for built and waiting for the next release;
    the build chat's brief named it). Details add: built 18 Dec, the "no internet" step passed on its first try in
    all 6 cloud phone runs (his settings 50134499480, 50159253005, 50162069896; default 50134536673, 50134577452,
    50134616924), the iPhone checks passed on both sizes, and the old failures leave the release check's list. No
    What's new, help article or panel news.
- [x] 5.4 PROGRESS.md: add one line to the waiting list: "gym-card-offline-line: test builds keep the same My
  membership answer in every save (U1014 offline step); store builds unchanged" with the land/ run id (proof: the line).
  - Built 18 Dec 2026: new block "### Next phone release after 0.85.0 (nothing tagged)" at the top of "## Waiting
    for release" (0.85.0 is the newest tag and is inside this branch's base), with the line and land CI run
    50122667044.
- [ ] 5.5 Push sections 5.1 to 5.4 (staged by path) to `land/gym-card-offline-line` and read the ci.yml result (proof:
  the run id, green).
- [ ] 5.6 Fresh-eyes review: a fresh helper (worker, high effort) reads the diff of `land/gym-card-offline-line`
  against origin/main and this folder only and answers: does any store-build path now save or show a different
  answer? Is any writer of the kept copy left on the raw answer? (proof: its review answer pasted here, every real
  finding fixed and pushed).
- [ ] 5.7 A fresh agent (not the builder) runs openspec-verify-change and writes verify.md with one row per scenario
  in specs/gym-membership-card/spec.md, using each scenario's exact title, saying built, the proof (run id, picture
  or test name) and PASS (proof: verify.md with no NOT BUILT, FAIL or PENDING row).

## Open from build

- Gate Chat line named the plan helper session local_153621e5-bc1c-4403-a324-863b23bb5158, not the owner's chat; the build chat 934d14cf-54bc-4a3a-b0ea-42336fae3446 took the change over and wrote its own id there (the gate needs the building chat's id). Answer: the owner's yes is quoted in the Gate from his main chat (17 Dec 2026 evening IST) and repeated in the build brief; the plan helper never held his yes itself, so the takeover changes nothing the owner agreed.
- STOP at task 4.4 (17 Dec 2026, build chat 934d14cf). land/ CI run 50087854602 on 208e5b047 is red in all 3 time zones: 11 test files, 13 tests (u1014OfflineLine, gymReminders, d24Freshness, gymRemindersErase and trainerSince fail at load; askReplyAlerts x4, c6LeavePending, noticePush, offerErase, shopErase, trainerJoinDay x5 lose their reminders or erase keys). Label: PLAN DEFECT in task 2.3, not a faulty test and not a member-facing bug. Evidence: the load error is `[vitest] No "apiFindGyms" export is defined on the "@/shop/gymApi" mock` (and `No "Platform" export ... async-storage mock` from the gym reminders); the new chain gymReminders.ts -> membershipThisBuild.ts -> findGymApi.ts pulls apiFindGyms/apiClaimPhone (gymApi) and memberPlanStore into every file that loads the gym reminders, and those 10 test files mock gymApi or async-storage only partly (right for today's code; their tests are unchanged). Fail-first run 50069496029 loaded the same test file fine because the old gymReminders never reached findGymApi. No time-lost row (not a faulty test). Suggested fix for the planning chat (my pick: A): (A) move the made-up find state (qaFind, qaFoundDone and setQaFind, qaFindAnswer, noteQaFound, qaFoundStandIn) out of findGymApi.ts into a new import-free findGymQa.ts that findGymApi.ts re-exports, and have membershipThisBuild.ts import qaFoundStandIn from './findGymQa' (no behaviour change, no test mock edits; 4.3 grep and 4.1 test unchanged); (B) add apiFindGyms/apiClaimPhone and the Platform export to the 10 tests' mocks (touches 10 test files that were right, hides the chain). Answer: A - move the made-up 'found' test state into a small new file with no imports; the shared file reads it from there; no test files change (testing chat, 17 Dec)
  - Built (fix A): new apps/mobile/src/shop/findGymQa.ts holds qaFind, qaFoundDone, setQaFind, qaFindAnswer, noteQaFound and qaFoundStandIn (moved word for word; its only import is the FoundGym type); findGymApi.ts re-exports the four functions so every caller is unchanged; membershipThisBuild.ts imports qaFoundStandIn from './findGymQa'. features.json F-phone-313 entry also names findGymQa.ts (the impact scan had it NOT IN THE MAP). No test file changed.
  - Fix A follow-up (17 Dec 2026): land CI 50104567046 on 473a5c2a8 went to 622 files green and 1 red: only this change's own new test file, which (task 4.1 code) imported noteQaFound/setQaFind from '@/shop/findGymApi'; loading findGymApi reads apiFindGyms from the test's partial gymApi mock (`export const findGyms = apiFindGyms`). The new test now imports them from '@/shop/findGymQa' (same functions, same state). The 10 existing test files stay unchanged; label: plan defect in task 4.1 code, not a faulty existing test, no time-lost row.
- Phone runs started on the red head 208e5b047 before the CI result (tasks 4.5/4.6): owner 50087921904 (u1014,u917), 50087959360 (u1014), 50088002905 (u1014,ugym,u1023); default 50088044777 (u1014,u917), 50088108721 (u1014), 50088152269 (u1014,ugym). They still show whether the device keeps the declined copy offline, but the fixed head needs its own 6 runs for 4.5/4.6. The landing robot also started its own runs on this head (Android 50088480104, 50088485939; iPhone 50088490866, 50088494982) and my iPhone trial 4.9 (50088196548) was cancelled. Answer: stop the 6 runs; they do not count as proof and hold runners change 8 needs (testing chat, 17 Dec). Done: all 6 stopped with gh run cancel, 17 Dec 2026.
- Phone runs on 13a7848f1 (18 Dec 2026, build chat 934d14cf), first pass; the pictures and the "first try, no retry" check of stage uatr1014o are NOT read yet:
  - owner: 50134499480 (u1014,ugym,u1023) green; 50134425346 (u1014,u917) and 50134461383 (u1014) red at the cloud before any test: the APK build step could not install NDK 27.1.12297006 ("Archive is not a ZIP archive"), the same cloud fault as the robot's owner run 50126119201. Cloud delay (other-time-lost.md), not a test fault. Started again: 50159198329 (u1014,u917) and 50159253005 (u1014).
  - default: 50134536673 (u1014,u917), 50134577452 (u1014), 50134616924 (u1014,ugym) all green.
  - iPhone (the landing robot's runs on its land commit 05710092669a): ios-r1014 50126127629 green (task 4.9 candidate, pictures not read). Batch 50126122604 (ios-gate-qr, ios-r783-cards, ios-r899-plus, ios-r917) red: checks (join) and checks (plus) failed, the verdict names ios-r899-plus (step r899_plus); checks (gym) cancelled. Whether ios-r917 itself passed is not read yet. Answer: labelled TF-126 (UNKNOWN, docs/qa/test-faults.jsonl). The Plus red (ios-r899-plus, plus-life): a suspected app bug, not proven, and not this change (it touches no Plus, Plan page or navigation code): iOS ended the app while it was in the background. If it happens again it gets its own app bug card on the tracker; nothing to do in this change. The join red in the same batch (ios-r917): small iPhone only (slow simulator start, first welcome step), the big iPhone passed; ios-r917 alone then went red on the faulty test TF-128 (fixed in 51c5bf733, 46fec72f7 after the robot's rebase) and passed on both sizes in run 50201804781 (task 4.10). (build chat brief, 18 Dec 2026)
