# MettleUp (formerly ForgeAI): project rules

**MettleUp only** (repo aucksy/ForgeAI): loads in every chat via ~/.claude/CLAUDE.md (copy D:/Brain/MettleUp-CLAUDE.md,
refreshed from main). Status: CONTEXT.md (read first), PROGRESS.md (search). Rules: only here and globally. Max 100 lines.

## System map (full map: docs/system-map - read its rows before a plan, update them in the same push)
- Member app: apps/mobile (Expo; Android com.mettleup.app, iPhone build via ios.yml, Wear OS in
  apps/mobile/android/wear). Member data in local SQLite; cloud copy via src/cloud/client.ts (Supabase). Any src/...
  or android/... path is under apps/mobile/.
- The app calls the panel API at app.mettleup.fit/api/... (join links, phone code, payments, help, feedback, crashes).
  It refreshes when it comes to the front; find-gym polls every 3 seconds.
- Gym panel (owner, staff, trainer): apps/dashboard, served by deploy/panel/worker.js (Worker forgeai-panel), which also
  serves the website, gym pages, join pages /j/... and help pages. Crons: daily 21:30 UTC and every 10 minutes.
- HQ: apps/hq + deploy/hq (hq.mettleup.fit, Google sign-in). Data: Supabase (supabase/: migrations, RLS, RPCs) and
  Cloudflare D1 forgeai-web. Messages (WhatsApp, email, web push, FCM) go out from the Workers. Shared: packages/.
- CI: .github/workflows (ci.yml, qa-device.yml with Maestro flows in .maestro/, nightly.yml, ios.yml, wear-build.yml).
- Every plan traces both sides: member acts -> what the panel shows and who is told; panel or HQ acts -> what the
  member app shows, when (app to front, push, poll) and how the member is told.
## How a change runs (OpenSpec, since 16 Dec 2026)
Plain English starts the OpenSpec skills; fresh worktree of origin/main. Effort (HARD): steps 1-4 extra high,
5 medium in a fresh build chat (Full lane: high), 6 high (quality playbook).
1. His issue or idea -> a tracker row the same turn; proposal "## Mentor view" first (push back as an expert PM).
2. openspec-propose (openspec/config.yaml): owner summary, lock, impact map (D:/Brain/tools/openspec/impact_scan.py,
   docs/system-map, openspec/specs), "Who sees what"/"Other side" tables, WHEN/THEN per user state, handoffs,
   "still works" neighbours, tasks a medium builder follows with no decision (exact files, words, proof).
3. goldfish-critic gets the change, the system map, openspec/specs and the code; save review.md; fix the plan.
4. Design (HARD, 19 Dec 2026): real cloud pictures of the actual build on lab/<row>-design, never drawn (product-ux 4,
   360x800 dark text 1.0). He reads the owner summary; his yes goes in the Gate: Owner yes: "<his words>" (date time).
5. openspec-apply-change in a fresh build chat given only the change folder; a Gate "Preview: yes" change goes to
   preview/<id> first, reaches land/ only with his "Preview yes" line (normal rule); CI; UAT by lane.
6. Before any link (normal, 19 Dec): a fresh high agent proves each scenario and neighbour on the built app + live test
   gym (picture or dated live read, numbers vs labels); PASS rows only. HARD (21 Dec): its panel/DB parts go live first.
7. openspec-archive-change: openspec/specs and docs/system-map now say how the app works; the next plan reads them.
His decisions go into the specs the same turn (openspec-update-change). openspec_guard refuses skipped steps.

## MettleUp rules
- I make UX, UI and major-impact decisions and keep fixing, logged on the tracker's Release approval tab; every new or
  changed design still gets his yes before it is built (away or nightly: build it, list it for his morning review).
  Legal, privacy and long texts: mine. He picks what is built next; never start a new tracker row by myself.
- Every improvement he sends while testing goes into the plan queue at once; the queue is built in rank order.
  Personal-only ideas go to his own variant. In chat, lead with what changed for him; technical detail goes in
  PROGRESS.md, commits and code comments.
- Anything one side does that the other must see or act on (member -> admin, admin -> member, HQ -> gym) raises a
  notification; questions and feedback come as a batched digest with a setting for when.
- Gym data (hard): never read a real gym's member records straight from the database; only via
  public.hq_gym_records / hq_access_log while the gym's support window is open. Crispy Curves (gym id
  7990a942-57f3-4154-bbaf-935bab0aa342) has his standing yes for direct reads; another test gym only with his yes
  naming it (say it was a direct read). Counts and schema checks with no member rows are fine. Every live database
  CHANGE needs his yes naming it. Supabase only in the browser, never the MCP (supabase-guard enforces it).
- Words: never "Last" or "Today" for workouts: "Previous", "Next", "Done" or "This workout" (set lines, goals,
  Profile, watch, store pictures, mocks). A member VERIFIES with WhatsApp ("verify your number with WhatsApp",
  "verify your gym membership", "verified"), never "check"; "check in" is only for gym visits (words_guard blocks it).
  Every word a member, owner or visitor reads goes through the member-words skill.
- No large-text tests (hard): no Android font scale 2.0 or iPhone largest Dynamic Type flows, checks, pictures or gate
  parts. His own phone's settings stay tested. At 100 active users, remind him and ask if they come back.
- Time lost (hard): no cloud run ever goes red from a faulty test (HARD goal, 17 Dec 2026). A new or changed phone flow
  first runs in a try-out round (lab/<topic>, all faults in one run, target 2 rounds), then in the fence until 2 clean
  runs in a row; time_lost_guard.py holds a chat until its faulty reds are on main, in the gap register, and told to him.
  Test time (HARD, 20 Dec 2026): the least cloud time that keeps accuracy. Run the tests a change can affect (code, words
  a phone test reads, connected journeys); a shared part (database, native patch, package, app settings, shared parts)
  runs the whole set, as do every night on main and every release. Reuse kept builds; never wait for runs a change cannot
  affect; never gain speed by skipping a test that could catch the bug or by lowering a lane.
- R-924: when he asks what to fix next, show the data problems first: R-808, R-861, R-844, R-829, R-850, A-08, then
  D-09, D-14, D-20. Build none until he says so.
- Every deploy tells its users: an ADMIN_NEWS entry (apps/dashboard/src/crm/logic/whatsNew.ts) before a panel deploy,
  the member What's new (with a go button where one helps) before an app release, the help article
  (deploy/panel/helpArticles.js) in the change's commit. Nothing switched off goes in. Any AI change updates
  docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md in the same commit.

## Audits and UAT test what a real workout shows
Check behaviour against the real Hevy app (his recordings -> a behaviour table; differences listed for his yes). Set
the QA phone to HIS phone (Pixel width, large display size, his font scale), on a Monday and a 1st of the month, with
about 500 workouts. Run one full real workout (warm-ups, drops, RPE, superset, every rest, the notification shade).
Try every interaction (tap, hold, release, again). Read every number against its label. Each built app item gets a
flow in the qa-device "uat" part (real app, cloud emulator, exact words, pictures read).
## Frozen and shared files
- Frozen: src/engine/* and src/db/schema.ts (import and test them, never edit). Schema changes are additive only (a
  new initTracker-style migration). See docs/CONTRACTS.md.
- Open since 16 Dec 2026 (his reset prompt): src/components/ui/*, src/components/charts/*, and additive changes to
  src/db/repos/* and src/services/* (never change an existing signature). Check every screen that uses a changed part.
## Build and ship
- Releases: global rule 10 and the release playbook. Until his "release": push each change (code via a land/ branch),
  keep PROGRESS.md's waiting list and the What's new draft current; no version bump, no tag.
- Ship gate, never reversed: tests + typecheck green in GitHub Actions -> review by a fresh helper -> fixes ->
  PROGRESS.md -> bump apps/mobile/app.json -> commit -> tag -> push -> paste the direct APK link
  (releases/download/<tag>/mettleup-<tag>.apk; never forgeai-<tag>.apk: old ForgeAI phones would install a 2nd app).
- A v* tag builds the signed APK + AAB in GitHub Actions; a plain push to main does not build. The release keystore
  and Actions secrets are his: never create, print or hardcode them, never make a keystore in a workflow. No expo
  prebuild unless a new native module truly needs autolinking.
- In the same task, fix only the tracker rows it touches, found by number; rebuild the page only when he asks. Before
  each release or deploy, the picture review (step 6) of every changed screen.
## Tests, environment and git
- vitest: `npm test` from apps/mobile, in GitHub Actions only (locally at most one small test file); tests in
  apps/mobile/test/** mirror src/. Native packages are aliased to a throwing stub; if a new import breaks test
  collection, add that leaf to the alias list in apps/mobile/vitest.config.ts.
- Node is not on the default PATH: prepend %LOCALAPPDATA%\nodejs in PowerShell. Git author simpleapps108@gmail.com.
  Commit with `git commit -F <file>` (inner quotes break -m in PowerShell).
- After any review helper runs, check git status and revert what you did not author (they have rewritten
  package-lock.json). Stage path-scoped, never `git add -A`. Keep forgeai-apk/ out of commits.
- Never edit D:\Apps\ForgeAI\Codebase (stale, guard-enforced). Old worktrees in D:\Apps\ForgeAI may hold unmerged work.
