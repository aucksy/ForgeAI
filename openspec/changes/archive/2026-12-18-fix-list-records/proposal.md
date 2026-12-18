# Proposal: the fix list really records flaky tests (F406 part 5)

## Owner summary

**What you asked (16 Dec 2026, typed):** "I just do not want to say that a cloud test run failed because of a faulty
test ever again ... So you have my permission to make changes to achieve this goal." And that night (relayed by the
main chat): "keep working on that all night. You guys make the best decisions."

**What I found (17 Dec 2026, proven).** The fix list of flaky phone tests (your R-1050 rule, 13 Dec) has saved
nothing since it started. The script that reads each run's test results sends the GitHub key on to GitHub's file
store, and the file store refuses it (error 401). The script then reads "nothing", and the list stays empty. In that
time protected tests (login, workout logging, member data, tests with no area) passed only on their second try. One of
them, u482, did that twice on 13 Dec. Your rule says that blocks the next release until someone finds the cause;
release 0.85.0 went out on 16 Dec without that check.

**My view, in 4 lines.**
1. Fix the download so the key stays with GitHub (the release check's own download code already does this).
2. The list names each flaky test by its own file, so it knows the test's area (protected or not).
3. When the results cannot be read, the job turns red and names the run, instead of reading "nothing was flaky".
4. Add the missed results of 13 to 17 Dec once, right after it lands, so your rule counts them.

**What changes for each role.**
- You: the fix list starts to work. A protected test that passes only on its second try twice in 7 days blocks the
  next release until the cause is found; so does a protected test red in two runs on the release commit (your 13 Dec
  rules). The missed results of 13 to 17 Dec are added once after landing. A dry run on the real runs found 10 protected tests that passed only on a second try, and no unprotected flaky test. Effect: one block. u482 (uat-rel-r482-d-swap) was flaky twice on 13 Dec, so it blocks any release until 20 Dec; the block clears by itself on 21 Dec.
- Claude chats: the fix-me job says what it read from each run ("labels of run N: x red rows, y second-try passes").
- Test runs: a run that failed only because of the cloud machine now runs its failed jobs once more by itself (the
  agreed R-884 rule, which was blind until now). For iPhone runs this takes a Mac slot.
- Members, gym owners, HQ: nothing.

**Time and money.** About 1 hour of build and checks in the cloud. Rs 0. Releases can now be blocked by the rules you
agreed on 13 Dec; each block names the test and what to do.

**Who sees what and the other side:** see design.md. No screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Your yes above covers this change. Two decisions are listed for your morning review: the missed
results are added once after landing, and the job turns red when it cannot read a run.

## Why

Measured 17 Dec 2026 (read-only, with the fixed reader; the back-fill dry run is in design.md D4):

| Since 13 Dec | Count |
|---|---|
| Phone test runs (qa-device.yml) | 94 |
| Runs that finished green or red, each with a results file (qa-labels) | 72 |
| Protected test reds kept by the fixed reader | 77 (67 red on the first try only; 10 passed on a second try) |
| Protected tests that passed only on a second try | 10, all protected (no unprotected flaky test) |
| Protected test flaky twice in 7 days (blocks per R-1050) | u482 (uat-rel-r482-d-swap.yaml, no area): runs 49088208127 and 49112342583, 13 Dec |
| Entries on docs/qa/fix-me.json today | 0 |

Proof of the cause: the same download with the key sent on to the file store answers 401; without it, 200. The
fix-me job's log for run 49652586959 (which had "FLAKY U1023") printed only "nightly 49652586959: 0 red flow(s)".

## What Changes

- `scripts/ci/qa_label.py`: downloads follow GitHub's redirect without the GitHub key (a redirect handler drops it
  when the host changes). This fixes every qa-labels read (the fix-me list, the run summary's 7-day fix list, the
  release check's red-flow reader) and qa_label's job-log reads. A cut download is a read error; a re-run run's
  newest results are read.
- `scripts/ci/qa_label.py`: `labels_of_run(..., strict=True)` tries 3 times and then raises, naming the run; None
  means only "this run has no results file".
- `scripts/ci/fix_me.py`: reads the results strictly; names each flow by its own file (never an information-only
  check, never a whole-job row); a red run whose red rows do not all name a flow stays "not known" (the release check
  blocks naming it, as today); one red run counts once; a job the cloud machine broke never counts; prints what it
  read; ends with code 2 or 3 when a read failed; new `backfill --since` command.
- `apps/mobile/qa/run-device-qa.sh`: a flaky part's first-try reason comes only from that part's own first try.
- `.github/workflows/fix-me.yml`: the job ends red when a read failed (after it saved what it could); no concurrency
  group, so no waiting record is cancelled.
- `.github/workflows/ci.yml`: test_qa_label.py runs on every push.
- Tests for each (test_qa_label.py, test_fix_me.py), built from the real results of run 49652586959.

## Mentor view

- Right problem: yes, and urgent. A safety rule you agreed for money, login and workout tests has been off for 4
  days without anyone seeing it. Every other F406 change leans on this list.
- Better way considered: switching every script to one shared download helper (phone_gate.api_bytes). Bigger, and it
  touches the release check that change 4 rewrites; the one-class fix here is safe and builds now, side by side
  with changes 2 to 4 (no shared edit text, checked 17 Dec).
- What not to build here: one list for every kind of test (iPhone, admin panel): change 6, after change 4, because
  it needs change 4's iPhone reader.
- The critic changed my plan: I first planned not to add the missed results. Skipping them would waive your 13 Dec
  rule, and that is your call, not mine. So they are added once; say "skip the back-fill" before it lands if you
  want the list to start empty.
- Risk: once the list works, a release may be blocked by a protected test that is flaky twice in 7 days. That is the
  rule as agreed; the block line names the test and its runs.
- My recommendation: build it now, in its own build chat; it does not wait for changes 2 to 4.

## Agreed-behaviour lock

- 13 Dec 2026, R-1050 (owner "Yes, build it"): the fix-me list; 7 days then block; red two nights then block; a
  protected flow red then green twice in 7 days blocks; protected flows never go on the list; one retry, then block.
  Kept exactly; this change only makes the list read its input.
- 4 Dec 2026, R-884 (T-05): a run red only because of the cloud machine runs its failed jobs once more; a machine
  fault never counts against the app. Kept; it starts to work.
- 16 Dec 2026, his words above: least time, accuracy kept.
- 16 Dec 2026, R-1066 (flaky-fence): second tries and FLAKY lines: kept, untouched.

## Root cause

What happened: the fix list never saved a flaky test (13 to 17 Dec); a protected test flaky twice did not block
0.85.0. Stage that should have caught it: the R-1050 build's verify. Why it missed: the list's tests used fake
results; nobody ran the real reader against a real run; the job printed success while it read nothing (its pipe also
hid a failed exit code); nobody looked at whether the list ever filled. Gap type: CHECKER-READS-NOTHING (a safety check
that cannot read its input and quietly passes; new in D:\Brain\Dev-Framework\gap-register.md). Fix to the stage: (1)
the reader fails loudly when it cannot read, and the job keeps that failure (this change); (2) this change's proof
replays the real reader on a real run (task 1.4) and back-fills from real runs (task 3.2); (3) proposed for his yes:
every new reader of cloud data gets one live replay on a real run before it lands (quality playbook). Proof: task 1.4
on run 49051917125 (new code keeps uat-rel-r439-b-same-set.yaml; old code keeps nothing, as measured on 17 Dec).

## Out of scope

- One list for iPhone and admin-panel tests, and their own release checks: change 6.
- The release check (phone_gate.py): untouched; it already reads the list.

## Removals

None that anyone sees. The fix-me job's concurrency group goes (design.md D7): it cancelled waiting records.

## Capabilities

### New Capabilities

- `fix-list`: the fix list of flaky tests reads every run's results, names each test by its own file, never reads
  "could not read" as "nothing was flaky", and records the runs missed from 13 to 17 Dec once.

### Modified Capabilities

None.

## Impact

See design.md, "Impact map".

## Gate

- Lane: Standard
- Source: my find (F406 overnight work, 17 Dec 2026)
- Chat: 934d14cf-54bc-4a3a-b0ea-42336fae3446
- Critic review: done (review.md: goldfish-critic 4 A, 7 B, 6 C, plus 1 own find; every one answered in review.md)
- Owner yes: "So you have my permission to make changes to achieve this goal." (16 Dec 2026 16:58 UTC)
- No new design: no screen changes; scripts only
