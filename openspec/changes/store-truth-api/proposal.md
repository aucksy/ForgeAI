# Proposal: the store check reads Play's own list when the Play page shows no version (store-truth-api, F406 change 9, card R-1074)

## Mentor view

- Right problem: yes. The "Store truth" check has been red on every run since 10 Dec 2026 23:00 UTC (12 runs), not
  since 14 Dec. It is a check fault, not an app fault: Google Play's public page no longer shows one version number
  (its version slot is empty; Play shows "Varies with device"). Play's own API was read fine on every run.
- The asked fix is right in its aim: use Play's newest completed production release, marked "api only"; the page
  gives only a warning; the read is red only when the API cannot be read.
- One change to how (the critic proved the plain version unsafe): the API's number does NOT go into the field every
  reader trusts as "what members get" (phone_live). Under managed publishing Play says "completed" before Google's
  review ends or before Publish. Old copies of the store script sit in every chat's checkout, and the fix list reads
  that field too; with Play's number there, both would call a release Live before members get it, the exact fault
  R-667 fixed. So an api-only read keeps phone_live at the last version a page read proved (0.81.0, 10 Dec), and
  writes Play's number beside it as phone_production_completed, marked "api only".
- Cost of that: phone rows of releases after 0.81.0 move to Live by hand while the page shows no version. A chat checks
  Play Console's Publishing overview and writes "Published in vX (Play Console Publishing overview, D Mon YYYY).";
  the Live-claims check holds such a line to Play's production. The fix list keeps counting 0.81.0 as the newest
  phone version members surely have, which is true.
- What not to build here: a new page proof (for example matching the page's What's new text to our notes). That is a
  possible later change and would end the hand moves.
- Not proven: why the page lost its version. The watch was already in production at the last green read, so the cause
  may be the watch or a Google page change. The plan works in both cases and does not promise the page comes back.
- My recommendation: build it now in a fresh build chat. It does not touch the robot's files, so it runs beside
  change 8.

## Owner summary

**What you asked (17 Dec 2026, typed in the planning chat):** "I'm going to have to trust you on taking the right
decisions. I just want my goal to be achieved. Least amount of time spent on testing and no cloud runs or any kind
of testing ..." (decision 39: every decision on this item is Claude's).

**What I found (17 Dec 2026, proven).** The check that reads what Google Play gives members has failed every day
since 10 Dec. Play's public page stopped showing one version number. Play's own list of releases was read fine every
time. No member is affected; only the check and your tracker's "Live" moves stopped.

**My view, in 3 lines.**
1. When the page shows no version, the check reads Play's own release list, says "api only", and goes green.
2. It goes red only when Play's list itself cannot be read.
3. "Live" on your tracker still means members have it: a release Play's list calls done moves to Live after a chat
   checks Play Console, because Play's list can run ahead of members.

**What changes for each role.**
- You: the daily store check turns green again. Tracker rows of phone releases after 0.81.0 stay "Next release" until
  a chat checks Play Console and moves them; a row wrongly shown as Live is still caught.
- Claude chats: the run summary and the tracker build say "Play's production holds 0.xx.0 (api only)" and list the
  rows to move by hand, with the exact words to write.
- Members, gym owners, staff, HQ: nothing. No screen changes.

**Before and after (the run summary):**
- Before: "Store read FAILED: the public Play page did not show one version (page changed, or 'Varies with
  device')." and a red run.
- After: "Phone, last version proven on members: **0.81.0** (public Play page read 2026-12-10)." and "Play's
  production holds **0.xx.0** (api only: ...)", a green run with a yellow warning.

**Time and money.** About 1 hour of build and one cloud check run. Rs 0.

**Who sees what and the other side:** see design.md. No screen changes.

**Design:** no new design (no screen changes).

**Questions:** none. Decision 39 hands every decision on this item to Claude.

## Root cause

- What we saw: 12 red store checks in a row (48668086379 on 10 Dec to 49988680631 on 17 Dec), noticed on 17 Dec.
- Stage that should have caught it: the R-667 plan (29 Nov). It chose "page shows no single version -> unknown ->
  red" on purpose (test_varies_or_nothing_is_unknown) and had no way on when the page changes shape for good.
- Why it missed: no rule asks a plan what happens when a scraped public page stops giving its value, and a red
  scheduled run tells nobody (no one owns red scheduled checks).
- Gap type: a check that depends on one scraped source with no fallback (CHECK-ON-ONE-SCRAPED-SOURCE), and red
  scheduled checks that reach no one (RED-SCHEDULE-NOBODY-READS).
- Fix to the stage: the check falls back to Play's API with a clear mark and a warning, while the "members have it"
  value stays proven; the second type is a follow-up for the planning chat (a scheduled red should reach the fix list
  or the main chat).
- Proof the fixed stage flags it: test_store_truth.py replays the real page shape of 17 Dec (empty version slot)
  through the whole read: green with a warning, file written "api only".

## Why

| Fact (17 Dec 2026) | Value |
|---|---|
| Last green read | 10 Dec 03:17 UTC (run 48463174666): phone 0.81.0, Wear production 0.81.0 |
| Red runs since | 12, every one "the public Play page did not show one version" (the API read worked) |
| The page's version slot today | `"141":[[null,[]],...]` (empty), fetched 17 Dec |
| Highest "Released in" on a Live tracker row | 0.81.0 (so the first api-only read cannot make the claims check red) |

## What Changes

- `scripts/ci/store_truth.py`: build_state(..., prev) makes an api-only read when the page has no version:
  phone_live = the last page-proven version (never above Play's production), phone_live_proven_at, and
  phone_production_completed = Play's newest completed production release; do_read() is red only when the API cannot
  be read or holds no completed production release, and prints a warning for an api-only read; apply_live_truth()
  lists newer phone rows for a hand move with the exact words; check_claims() also holds "Published in vX" lines to
  Play's production; commit_line() writes the workflow's commit subject; the run summary says "api only".
- `.github/workflows/store-truth.yml`: the commit subject comes from commit_line(); the header says the new rule.
- `scripts/ci/test_store_truth.py`: classes ApiOnly, ApiOnlyTracker, ReadRun (26 tests).
- `docs/system-map/features.json`: a new feature row for the store read. Card `docs/changes/R-1074.json`.

## Capabilities

### New Capabilities
- `store-truth`: what the store read writes, when it is red, and how the tracker, the Live-claims check and the fix
  list use it.

### Modified Capabilities
- none (no store-truth spec in openspec/specs yet).

## Impact

The store check (store-truth.yml, every 6 hours), the tracker's Live moves (project-tracker tracker_page.py and
owner_inbox_page.py through apply_live_truth), the Live-claims step in ci.yml, the audit fix list (fix_queue.py reads
phone_live), play-upload.yml's --verify (no change). Out of scope: the watch (already moved by hand), the iPhone (no
App Store read), a page What's new match, routing red scheduled checks to someone (follow-up).

## Gate

- Lane: Standard
- Source: my find
- Chat: 64d15a49-a4f9-42b3-92ef-483b43b44008
- Critic review: goldfish-critic, 17 Dec 2026, 2 A / 6 B / 5 C, all A fixed (review.md)
- Preview: no: no change to what a member sees or does in the Android app
- Owner yes: "I'm going to have to trust you on taking the right decisions. I just want my goal to be achieved." (17 Dec 2026, chat 934d14cf-54bc-4a3a-b0ea-42336fae3446; decision 39)
- No new design: no screen changes; a cloud check script, its workflow and tests only
