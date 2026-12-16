# MettleUp (formerly ForgeAI): Claude Code working agreement

**Read `CONTEXT.md` first (session entrypoint), then `PROGRESS.md` (live status — read the
last few entries).** Those two hold status only: what is done, what runs, what is next. Rules live
in only two places: this file (MettleUp rules) and `~/.claude/CLAUDE.md` (global rules). If a status
file states a rule, this file wins: move the rule here or delete it (owner, 14 Dec 2026).

## What this is
A premium Android fitness app on a **B2B2C SaaS pivot** (gym-management platform + the existing
member app + an AI upgrade layer). Monorepo (npm workspaces): the Expo member app is in
**`apps/mobile/`**, the owner web dashboard in `apps/dashboard/`, shared code in `packages/`.
Any `src/…` or `android/…` path is under `apps/mobile/`.

## ⭐ MettleUp rules (moved here from the global list, 13 Dec 2026)
Global core rules: `~/.claude/CLAUDE.md`.
Full text of each: `D:\Brain\How I Like Things\<name>.md` (home: mettleup).
- Claude makes UX, UI and major-impact decisions and keeps fixing, logged on the Project Tracker's Release approval tab; every new or changed design (UI and UX) still gets his yes before it is built: 9am-10pm IST he reviews it first; when he says away or nightly routine, build it and put it on Release approval for his morning review. Legal, privacy and long texts: decide yourself. He picks what is built next; never start a new tracker row by yourself (14 Dec 2026).
- Before building a requested feature: research whether most users need it, then the best way to build it and how to make it better; personal-only ideas go to his own variant.
- Before planning a change, read its rows in the system map (`docs/system-map`: features, surfaces, journeys) and update them in the same push.
- Every improvement he sends while testing (e.g. in the gym) goes into the plan queue at once; the queue is built in rank order.
- Anything one side does that the other side must see or act on (member -> admin, admin -> member, HQ -> gym) raises a notification; questions and feedback come as a batched digest with a setting for when.
- Never read a gym's member records straight from the database; only inside a support window the gym opened, or a test gym with his named yes.
- Never say "Last" or "Today" for workouts: always "Previous" and "Next" (set lines, goals, Profile, finished lines, watch, store pictures, mocks). A member VERIFIES a phone number with WhatsApp: never write "check" or "checked" for it.
- HARD (15 Dec 2026): keep `docs/TIME-LOST/` current: every faulty test (red because the test was wrong, not the app) gets a row in `time-lost-to-faulty-tests.md` the same day, with its cause and cost (owner, 15 Dec 2026); every test or release day adds an `other-time-lost.md` entry for other delays; each month adds a history file measured from GitHub run records (note keep-the-time-lost-log-current).
- HARD (16 Dec 2026): `time-lost-to-faulty-tests.md` holds ONLY faulty tests and wrong test setup; real app bugs (proven or suspected) go to the tracker to be fixed, cloud and process delays go to `other-time-lost.md` (owner, 16 Dec 2026).

## ⭐ Talk in plain English
The owner is **not a developer**. In chat, lead with what changed for them and why. All technical
detail goes in `PROGRESS.md`, commit messages, and code comments — not chat.
**Owner rule (24 Oct 2026, R-98): every word a member, gym owner or visitor reads** (What's new, buttons, pop-ups,
errors, landing page, messages) goes through the global `member-words` skill before it ships: write for someone who
has never seen the screen, say where and what it does for them, one short line each, and get Gemini's second opinion
when GEMINI_API_KEY is set (else a fresh-reader subagent). What's new notes carry a `go` button where one helps.

## ⭐ Project Tracker = the owner inbox (`docs/OWNER-INBOX.md` + his private page, renamed 21 Oct)
The page and the file's title say "Project Tracker"; the file path stays. It also
holds "## Claude's tasks" (my own work, in priority order; its own tab): keep it current, mark Done.
**Owner rule (18 Oct 2026):** the inbox holds ONLY (1) **questions and answers** between him and you,
(2) **his pending decisions**, (3) the **feature backlog** and what is **built**. Nothing else.
- **His instructions, requests and feedback** ("build X", "change Y", "do it this way"): write them
  FIRST into YOUR notes, `docs/CLAUDE-NOTES.md` (newest on top, `## R-<n>. <title> — <date>`, what he
  said + what you did), commit + push, then work. Never put them in the inbox. Chat gets compacted;
  your notes survive it.
- **⭐ Owner rule (20 Oct 2026, R-36): add NOTHING to the inbox unless he says so.** Answer his questions
  in chat and keep the answer in your notes (`docs/CLAUDE-NOTES.md`). An answer goes into the inbox
  ONLY when he tells you to put it there ("save this in my inbox"). **Owner rule (28 Nov 2026): every issue, idea or improvement HE shares
  goes into the feature backlog at once** (Planned, or Idea for research), even if it also sits in an audit plan or
  docs/OWNER-OBSERVATIONS.md. Features I suggest myself go in only when he confirms them. Ideas and research stay in your
  notes. When he does ask for an inbox entry: `## <n>. <title> — <date>`, a `**Chat:** <chat name> —
  <session link>` line, `**Status:**`, "You asked" in short + your plain-English answer.
- **A decision only he can make** (his say: global rule 4): `**Decide:** <question>` + `- A: <option>`
  lines (mark one "(recommended)") in the entry, plus a row in the "Waiting for your decision" table;
  when he decides, write `**DECIDED (date):** ...`, drop the `**Decide:**` lines and the table row.
- **⭐ Owner rule (22 Oct 2026, R-81): the tracker is THE plan: use it always, keep it true.** **Planned =
  good to go: pick it and build it without asking.** A row sits in **Waiting for you** only when nothing can be built until he
  acts (money, his details, a gym visit, hardware, or a finished build needing only his live yes; name the #). If I can build
  first and only the final live switch or word check needs him, it is Planned (R-169).
  After every release or deploy, check EVERY row not Live/Done in the same turn. He moves features between
  statuses on the page ("Move to"); `--absorb` writes his moves into the .md and they win.
- **⭐ Owner rules (29 Oct 2026, R-172/R-173): threads and one-topic-one-place.** His follow-up goes into the entry as
  `**YOUR REPLY (date):**` with `**My answer (date):**` under it, and the `**READ` line is deleted: the page then puts the
  entry on top of Q&A ("New answer · reply N") for 3 days. A question about a feature is linked by writing `#n` in that
  backlog row's Details; if the row is "Waiting for you", the question shows only under Waiting for you. Every feature
  that came from a Q&A topic must carry its `#n`, or the page says "still a discussion".
- **⭐ Owner rule (29 Oct 2026, R-182): don't disturb him while he types.** Every publish reloads his open page. Publish the
  tracker AT MOST ONCE per reply, at the end, after one final read + --absorb; never several times while working. (The page
  also keeps unsent reply text and his place across a reload, but fewer reloads come first.)
- **Feature backlog** (`## Feature backlog` near the top: `### <group>` + `| Feature | Status | Details | How it will work |`,
  Status one of Live / Next release / Planned / Idea / Waiting for you / Not doing, one short plain
  sentence each; every row not built yet also fills "How it will work" in 1-4 plain sentences, R-52):
  his map of every feature; the page splits it into "Feature backlog" (not built)
  and "Built" (Live + Next release). Add a row only when he confirms a feature; move it when it ships.
- **A task waiting on HIM** (a setup step, a key to make, a phone check, anything in a chat "Needs
  you" block): in the SAME turn, an inbox entry with `**Status:** WAITING FOR YOU` and one
  `**Your task:** ...` line per step. The page lists it under "Waiting for you" with an "I have done
  it" button; when he says it is done (page or chat), add `**TASK DONE (date)**`. Owner, 18 Oct:
  "tasks pending on me will also go here.... do not make me repeat this."
- Never post build news, progress or "BUILT" updates in the inbox: those go in PROGRESS.md / HANDOFF,
  your notes, and chat.
**The page:** its builder is NOT in this repo (R-970, owner 10 Dec 2026: "a project tracker we can use for any app"):
it lives in **aucksy/project-tracker** (`D:/Apps/project-tracker`), outside MettleUp CI and the land robot; this repo
keeps only the data (`docs/OWNER-INBOX.md`, `docs/review-approval.json`, `docs/tracker.json`) and the helpers it
loads (`scripts/ci/store_truth.py`, `scripts/shipped_by_card.py`, `scripts/trim_notes.py`). Page code changes go there.
After every inbox change, rebuild and republish it so it matches the file, from this checkout:
`python D:/Apps/project-tracker/tracker_page.py <file>.html`, then the Artifact tool with
`url: https://claude.ai/artifact/9dAdwmTA8rNXiw5BHX1SJT` (never make a new page). Before EVERY
rebuild: read the page (Artifact read; it saves the full HTML to a file), then run
`python D:/Apps/project-tracker/tracker_page.py --absorb <that file>`: it writes his "Mark as read" taps into the
.md as `**READ (date)**` lines and his chat renames into the `**Chat:**` lines (a rebuild without this loses them) and prints his answers and his
feature comments to act on. Answers come back two ways: (1) the page's "Send to Claude" saves them
INTO the page (the watching session is woken by that republish); (2) the desktop mod `/inbox`
(mod/owner-inbox in aucksy/project-tracker) posts "Owner inbox #N (...): ..." into the chat as his own words. A reply to an
entry goes into it as `**YOUR REPLY (date):** ...` with your answer under it. A feature comment is
feedback: log it in your notes and act; answer in the inbox only if it asks a question. When you add
news to an entry he has read, delete its `**READ` line so it shows under "To read" again.

## ⭐ Owner rule (6 Dec 2026, R-924): data problems are the top of the fix list
When he asks what to fix next, show these first, in this order, until each is fixed: R-808 one person split into two
records or losing workouts; R-861 personal data reaching the AI; R-844 nightly backup gaps (no real restore); R-829
editing a pass member moves old pass visits; R-850 one person's help questions shown to the next on a shared computer;
A-08 data kept longer than the privacy notice says. Then D-09, D-14, D-20. Build none until he says so.

## ⭐ Audits and release QA must test what a real workout shows
Two full audits missed what the owner found in one gym session (13 Oct 2026). Every audit/QA:
behaviour checked against the REAL Hevy app (owner's screen recordings → a behaviour table; any
deliberate difference listed for his approval, never silently encoded in a test); the QA phone set
to HIS phone (Pixel dp width, large display size, font scale) on a Monday and a 1st of the month
with a ~500-workout history; one full "real workout" journey (warm-ups, drops, RPE, superset,
every rest, notification shade after ticks); every interaction tried (tap, hold, release, again);
every number on a screenshot read against its label. Lesson: D:/Brain/Lessons/forgeai-audits-missed-what-a-real-workout-shows.md

## Frozen files (read-only — import and TEST them, never edit)
`src/engine/*`, `src/components/ui/*`, `src/db/schema.ts`, and existing
`src/db/repos/*` / `src/services/*` signatures. Any schema change is **additive only** (a new
`initTracker…`-style migration; never edit `schema.ts`). See `docs/CONTRACTS.md`.
**Unlocked 8 Nov 2026 (owner said "Yes"): `src/components/charts/*` may be edited** so every chart taps, picks and opens the same way (D:/Brain/How I Like Things/every-chart-behaves-the-same.md). Any chart change must be checked on every screen that uses that chart.
**Unlocked 6 Dec 2026 (owner: "Ok unlock the shared page frame"): `src/components/ui/Screen.tsx` may be edited** so every page leaves room for the phone's bottom bar (R-917 finding: about 30 pages put their last button under it). Any change must be checked on every screen that uses it.

## Build & ship
- **Releases:** global rule 6 and `D:\Brain\Playbooks\release.md`. Quote his "release" message with its date and time, and name what it covers; one "release" = one version. Until then push each change to `main` (code through a `land/` branch), keep the waiting list in PROGRESS.md and the What's new draft current, and never bump the version or tag.
- **⭐ Owner rule (5 Nov 2026, R-363/R-364; sized by risk 13 Dec 2026): every feature and fix gets UAT, never skipped; the lane sets how much.** Light (words, colours, one screen's spacing): happy path with a picture read. Standard (normal features and fixes): happy path, negative (assertNotVisible: no false pop-up or number), regression (every reported bug stays a test), his phone size. No largest-text tests (owner 13 Dec 2026, hard: no-large-text-tests). Full (money, member data, login, workout logging, notifications, watch sync, upgrades): every type: also setting changes mid-history, edit/undo, interruptions (call, app killed, offline, background), edge (empty, ~500 workouts, long names), time (midnight IST, Monday, 1st), phone+watch, install over the old version. Report which types ran with run ids.
- **⭐ Owner rule (3 Nov 2026, R-314): UAT for every change before release, on ANY screen** (member app, watch, owner dashboard, website, admin panel; he said "not just app but any UI of this system"). Web pages: click through in a real browser at phone and desktop width and read the screenshots. Each app item on the waiting list gets a flow in the qa-device "uat" part when it is built (real app, cloud emulator, exact words asserted, pictures read). Before a release, list every waiting change with its UAT result and run id; a change without UAT blocks the release. What the cloud cannot test (a paired watch) is named, with a short check for him right after release.
- **⭐ Owner rule (3 Nov 2026, R-313): Play "What's new" every release.** The release run sends this version's in-app What's new lines to Play internal testing (phone and watch, 500 characters max). Other tracks only when he names them (global rule 6). Write them as simple, complete sentences, most useful first, so the whole set fits. After the release, quote the play-upload log's "Release notes" block in chat.
- **⭐ Owner rule (5 Nov 2026, R-333): every deploy tells its users.** Before ANY admin-panel deploy, add an ADMIN_NEWS entry (apps/dashboard/src/crm/logic/whatsNew.ts) for every owner-visible change since the last one; before any app release, the member What's new. Nothing switched off goes in.
- **⭐ Owner rule (5 Nov 2026, R-337): the tracker page is updated after every release, deploy, live change and finished task.** Go through EVERY backlog row not Live and EVERY Claude's task not Done, fix each status against what really happened, then absorb + rebuild + publish. A Stop hook (~/.claude/hooks/tracker_guard.py) blocks the reply when the page is older than the newest release tag or the inbox file.
- **⭐ Owner rule (5 Nov 2026, R-335): fresh-eyes review before anything ships.** Before each release or deploy, one review covers every changed screen in the batch (Full-lane cards also get their own): after UAT, a fresh subagent that did NOT build it gets ONLY pictures of each changed screen and its neighbours (menu, screen before/after), once per role (owner, desk, trainer, member), and answers: what would confuse, surprise or annoy you; what looks duplicated, misnamed or out of place. Fix every real finding first. Checks against my own plan cannot catch my own wrong idea ("My members" next to "Members").
- **Cloud builds only.** Never run Gradle locally (the local toolchain is deleted; low-RAM machine
  crashes on builds). Ship by pushing a **`v*` tag** → GitHub Actions builds a signed APK+AAB and
  publishes a Release. A plain push to `main` does **not** build.
- **Release keystore and Actions secrets are the owner's** (he provides them). Never create, print or
  hardcode them, and never make a keystore in a GitHub workflow: workflow logs can be read by others.
- **Ship gate, never reversed:** tests + typecheck green in GitHub Actions (never run on this laptop) → adversarial review by a review subagent
  → apply fixes → update `PROGRESS.md` → bump `apps/mobile/app.json` version → commit → tag → push
  → **paste the direct `.apk` URL in chat** (`releases/download/<tag>/mettleup-<tag>.apk`; 0.56.0 on.
  Never publish a phone APK named `forgeai-<tag>.apk` again: old ForgeAI phones would offer it as an
  "update" and install a second, empty app).
- No `expo prebuild` regen unless a new native module truly needs autolinking (committed `android/`
  uses dynamic autolinking).

## Tests (Phase O1)
- Pure-TS **vitest** lane. It runs in GitHub Actions (`npm test` from `apps/mobile`); never run the whole suite on this laptop, at most one small test file. Config `apps/mobile/vitest.config.ts`;
  tests in `apps/mobile/test/**` mirror `src/`. CI runs it before the Gradle build, so a broken
  tag can't ship. Add tests for new logic; keep it green.
- Native packages (expo-sqlite / expo-secure-store / expo-crypto→react-native / async-storage) are
  aliased to a throwing Proxy stub so pure fns in DB/service modules can be imported. If a new
  import breaks test collection, add that leaf to the alias list.

## Environment & git
- Node is **not** on the default PATH: prepend `%LOCALAPPDATA%\nodejs` in PowerShell. `npm run typecheck`
  (apps/mobile) must stay at exit 0 in GitHub Actions; do not run it on this laptop.
- Git author: **simpleapps108@gmail.com** (global identity already set). Commit with
  `git commit -F <file>` (inner double-quotes break `-m` on PowerShell).
- ⭐ Review subagents have previously auto-installed eslint and rewritten `package-lock.json`.
  After ANY review agent runs, re-check `git status`, revert anything you didn't author, and stage
  **path-scoped** (never `git add -A`). The untracked `forgeai-apk/` folder is a build artefact —
  keep it out of commits.
