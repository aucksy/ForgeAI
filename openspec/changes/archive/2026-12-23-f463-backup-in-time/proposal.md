# f463-backup-in-time: the nightly backup works again (tracker F463)

## Owner summary

**What he asked (21 Dec 2026):** "Fix one serious bug: the nightly backup." The backup page says the last night
failed; the last good copy is from 17 Dec; copies are kept 6 days in the store, so from about 23 Dec 21:30 UTC
(3:00 am on 24 Dec in India) there is no backup at all.

**What broke (very likely; the database's own log line is read before the live change).** Every night the backup
asks the gym database for one full copy, and the database gives that request 8 seconds. The copy grew (12 MB on
15 Dec, 15 MB on 17 Dec) and the way it was put together was slow: 7.7 s, then 8.4 s, then 10.5 s (these include the
download). On 18 Dec it went over the limit, the database stopped it, and every night since failed the same way. The
backup's log only said "answered 500", so nobody could see why.

**My mentor view.**
- Right fix: make the copy itself fast again (it was rewriting the whole copy once for each of its 121 tables) and keep
  its time limit short, so a stuck copy can never take the server down. (The first plan gave it 55 seconds; on 21 Dec
  that let the server run out of memory and restart, so since 22 Dec it is 8 seconds: 0170.)
- The log will now say the database's own reason, so a future failure explains itself the same night.
- The bigger lesson: HQ warned "80% of its time limit" from 16 Dec and the outage alarm opened on 19 Dec, and nobody
  acted. I propose (for your yes) that every chat start shows open outage alarms first.

**What changes for each role.** Members, gym owners and staff: nothing they see. HQ (you): the backup line on
"Needs you" stops saying the night failed; the backup page turns green. The privacy clean-up that waits for a good
backup runs again.

| Who | Before | After |
|---|---|---|
| You on HQ / the backup page | "Last night failed", no reason given | A fresh copy each night; if a night fails, the reason is in the log |
| Members, gyms | Nothing visible (their data simply had no copy) | Nothing visible (their data is copied every night again) |

**Other side.** None: nothing a member or gym does changes, and nobody else is told anything new.

**Words before and after** (only in the HQ Worker log, read by Claude): before "gym server answered 500"; after
"gym server answered 500 (57014: canceling statement due to statement timeout)".

**Questions:** none. It is a clear bug. The live database change and the HQ update each need your yes (asked
separately, naming the file). The database change alone fixes tonight's copy.

## Mentor view

Is this the right problem? Yes: it is a launch blocker. Real gym data must not go live without a working backup.

Is it the right fix, and does it fix the whole family? Four parts:
1. The backup call gets its own limit: 55 s in 0169, cut to 8 s in 0170 after the 21 Dec restart (tasks.md section 6).
   The Supabase Data API applies a called function's own statement_timeout (documented; CI proves it on its own Data
   API, both for a longer and for a shorter own limit).
2. The copy is built in one pass. Today each of the 121 tables is added by rewriting the whole copy so far: the cost
   is about 121 times the copy's size, so every megabyte of growth costs about a hundred times over. CI measures old
   against new.
3. Same family: the privacy keep-for clean-up (runs after a good backup) tries to give itself 120 s from inside, which
   Postgres ignores; it has 8 s and a backlog of 4 nights. It gets 55 s (still so: 0170 did not change it).
4. The log keeps the database's own reason (code and message, never row details).

What not to build: no new HQ button to run a backup by hand, no change to what is copied, no new store. Tonight's
regular 03:00 IST run proves the fix.

Seen on the way, NOT in this change (I recommend each as its own tracker row, your pick):
- The nightly test-gym clean-up removes at most 100 test gyms a night, but the gym list grew from 1,108 to 1,452 in
  two nights. Most of the copy's growth looks like test data.
- Whole-copy design limits for later: the Worker's CPU per copy, and the database's memory near the 200 MB ceiling.

## Agreed-behaviour lock

- "Every night at 03:00 India time, HQ's existing Cron Trigger takes one copy of all gym data and keeps it for 7 days"
  (docs/BACKUP-RESTORE.md, owner yes 4 Nov 2026). Unchanged.
- "Every table and the sign-in accounts are read from one moment of the database" (0135, owner yes 9 Dec 2026, R-844
  "Yes for Nightly backup"). Kept: the build stays STABLE and is called once.
- Copies go to R2 in the second Cloudflare account; the Worker never deletes (owner's pick 1B, 2 Dec; G2 9 Dec).
  Unchanged.
- Keep-for clean-up runs only after a good backup (R-944, owner yes 10 Dec). Unchanged; it gets its own 55 s limit (0169).
- Monthly restore drill on staging, run by Claude (owner's pick 2B). The first real drill is part of this change.
- Every live database change needs his yes naming it (project rules). Asked separately.

## Roles and surfaces

Roles: HQ (the owner). Surfaces: the Supabase database (one function's body, two functions' time setting), the HQ
Worker (backup log words and the backup watch's time limit), CI (one new check). Members, gym owners, staff and
trainers: not touched. Member app (Android, iPhone, watches): not touched. Removals: none.

## Out of scope

The test-gym clean-up rate, copying Storage files, a "run backup now" button, a per-table or streaming copy.

## Root cause

**Gap 1: the copy's build was slow at real size, and nothing measured it there.**
- What he saw: the backup page red since 18 Dec; the launch check (R-1112) found it on 21 Dec.
- Stage that should have caught it: design and critic of R-844/0135 (9 Dec).
- Why it missed: tool blind. The cloud test database holds a few rows, so the build takes milliseconds there; the
  plan said the time limit would be "read from the database once at build (never guessed)" and that read never
  happened; no plan or critic question asks how a whole-database job's time grows at real and 10x size. Process cause:
  the critic brief has no "cost at real size" item.
- Gap type: GROWTH-UNTESTED (a job that reads all data is tested only on tiny data, with no time or size check at
  real or 10x size). New type in the register.
- Fix to the stage (proposed for his yes, rule changes are his): the goldfish-critic brief adds "for any job that reads
  or writes a whole table or the whole database, give its time at today's live size and at 10x, from a dated live
  read or a test at scale, and the limit it must stay under".
- Re-run proof: that question asked of the 0135 plan points at `tabs := tabs || ...` inside the 121-table loop and at
  the unread 8 s limit (17 Dec: 10.5 s read time including the download, against 8 s).

**Gap 2: three alarms fired and nobody acted for 3 days.**
- What he saw: nothing, until the launch check. HQ "Needs you" said "80% of its time limit" from the 16 Dec copy
  (7.7 s of 8 s), "night failed" from 19 Dec 03:00 IST, and the outage watch opened GitHub issue #1 on 19 Dec.
- Stage that should have caught it: operations after release (the watch). Why it missed: no rule. HQ lines and
  GitHub issues reach no chat: chats start from the tracker and notes, never from open alarms.
- Gap type: ALARM-WITH-NO-READER. New type in the register.
- Fix to the stage (proposed for his yes): the session-start brain hook lists open GitHub issues titled "Outage:" as
  serious finds, so the first reply of any MettleUp chat names them.
- Re-run proof: on 19 Dec the hook would have printed "Outage: Nightly backup not answering (#1, open since 19 Dec)".

## Gate

- Lane: Full (member data: the only copy of every gym's data)
- Chat: OpenCode session (21 Dec 2026, F463 backup fix)
- Source: my find (launch check R-1112, 21 Dec 2026; tracker F463)
- Critic review: goldfish-critic, 21 Dec 2026, review.md: 1 serious (S1), 5 A, 12 B, 3 C; answered in review.md
- Preview: no: nothing in the member app changes
- Owner yes: "Project: MettleUp (GitHub repo aucksy/ForgeAI). Fix one serious bug: the nightly backup." (21 Dec 2026, this chat's brief; the live database change and the HQ deploy each wait for a separate yes naming them)
- No new design: no screen changes; database functions, the HQ Worker's log words, the backup watch's limit, one CI check
