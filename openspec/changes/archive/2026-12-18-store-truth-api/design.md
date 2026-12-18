# Design: store-truth-api (F406 change 9, card R-1074)

## Context

R-667 (29 Nov 2026) built `scripts/ci/store_truth.py` and `.github/workflows/store-truth.yml` (every 6 hours,
`'17 */6 * * *'`). A read takes two sources: the public Play page's version (slot "141" of the page data) and Play's
Developer API track list (an edit is opened read-only and deleted). `phone_live` = the lower of the page version and
the newest production release the API calls "completed". The page was the proof that members really get it, because
under managed publishing the API says "completed" before Google's review ends or before Publish (Google issue
208842993).

Facts (17 Dec 2026, proven):
- The page's slot "141" is now `[[null,[]],[[[35]],[null,[]]]]`: no version; Play shows "Varies with device".
  The cause is not proven: the last green read (10 Dec) already had wear_production 0.81.0, so the watch
  build or a Google page change are both possible (critic C10).
- store-truth.yml: last green run 48463174666 (10 Dec 03:17 UTC); every run from 48668086379 (10 Dec 23:00 UTC) to
  49988680631 (17 Dec) is red with "the public Play page did not show one version". The API read worked in every one.
- `docs/release/store-truth.json` on main: read_at 10 Dec, phone_live 0.81.0, wear_production 0.81.0. freshness()
  calls a read older than 7 days stale, so from about 17 Dec nothing moves to or from Live and the Live-claims step
  in ci.yml gives only a notice.
- Readers of the file and of store_truth.py: the tracker page builder (D:/Apps/project-tracker tracker_page.py,
  which imports this script as a helper and calls `load_truth(root)` and `apply_live_truth(text, truth, tag_for, now)`
  and reads rep keys line, flipped, back, held), ci.yml step "Live claims match the store" (`--check-claims`),
  scripts/audit/fix_queue.py (reads phone_live and wear_production), play-upload.yml (`--verify`, testing tracks,
  no file read).

## Goals and non-goals

Goals: the scheduled read is green again whenever Play's API can be read; the file says where its phone version came
from; no tracker row is called Live on API words alone; the Live-claims check works again.

Non-goals: a new page proof (What's new text match), the watch (stays hand-moved), the iPhone, the "red scheduled
check reaches no one" gap (a follow-up for the planning chat).

## Decisions

### D1. An api-only read keeps "members have it" proven; Play's number goes beside it

build_state(page_ver, tracks, read_at, page_reason=None, prev=None). With a page version: phone_live = the lower of
it and Play's newest completed production release, phone_live_source "public page and API", phone_live_proven_at =
this read (today's rule). With no page version: phone_live_source "api only", phone_live = prev's phone_live capped at
Play's production, phone_live_proven_at carried from prev (or prev's read_at for a file from before this change), and
phone_production_completed = Play's newest completed production release (written on every read). Rejected: Play's
number as phone_live (critic A1, A2): old copies of store_truth.py in every chat's checkout and fix_queue.py's
card_where read phone_live and would call a release Live before Publish. Rejected: phone_live empty on api-only
reads: fix_queue would then count no phone part as Live at all.

### D2. Red only when the API cannot be read

do_read loads prev first, then builds the read. Red (exit 1, nothing written) only when phone_production_completed is
empty: the API could not be read (WHY_API) or holds no completed production release (WHY_NO_PROD). A page with no
version, or not fetched (page_reason WHY_PAGE_FETCH), prints "::warning title=Store read: api only::..." and goes on.
A fetch failure after page reads carries the proven version, so reads no longer flip between sources (critic B6).
should_commit ignores phone_live_proven_at as well as read_at, so page reads do not commit every 6 hours.

### D3. Newer phone rows move to Live by hand, with fixed words

apply_live_truth flips phone rows up to phone_live, as today. On an api-only read, a row above phone_live and at or
below Play's production is held with the exact hand-move words "Published in vX (Play Console Publishing overview,
D Mon YYYY)." (a chat checks Play Console's Publishing overview first). Those words do not start with "Released in",
so no reader moves a hand-moved row back. An automatic Live row above phone_live still moves back (its line says api
only). The held lines print in the tracker build (project-tracker tracker_page.py prints rep["held"]).

### D4. Live claims: "Released in" against the proven version, "Published in" against Play's production

check_claims keeps its rule for "Released in vX" against phone_live (on an api-only read its line gives the hand-move
words) and adds PUBLISHED_RE: a Live row whose "Published in vX" is above Play's production is a problem. The highest
"Released in" on a Live row today is 0.81.0, the proven version, so the first api-only read cannot turn ci.yml red.

### D5. New fields only; no field changes meaning

New: phone_live_source, phone_live_proven_at, phone_production_completed. phone_live keeps its meaning (a version
members were proven to have); phone_production_waiting keeps "in production above phone_live, not proven"
(critic B5). The tracker builder, fix_queue.py and ci.yml read only old fields.

### D6. The workflow's commit subject comes from the script

store-truth.yml runs commit_line() (tested): "R-667: store read: Play production holds phone X (api only; proven on
members: Y)" or "R-667: store read: Google Play serves phone X". Its header comment gets the new rule.

## Code

All edits are in `build/c9_edit.py` (sha256 of the LF copy starts 40bba6f6a60eecdf), run from the worktree root. It is
all or nothing: every old text must be in its file once and every new text must not be there yet; it checks every
edit of the mode before it writes a file and stops with "STOP: ..." otherwise. `tests` mode edits
scripts/ci/test_store_truth.py (3 edits); `code` mode edits scripts/ci/store_truth.py (14 edits) and
.github/workflows/store-truth.yml (2 edits). Plan run on main 21702262f (17 Dec): tests mode, then the 3 new classes:
"FAILED (failures=9, errors=11)" (26 tests); code mode, then `python -m unittest test_store_truth`: "Ran 62 tests ...
OK"; commit_line() on an api-only read printed "R-667: store read: Play production holds phone 0.85.0 (api only;
proven on members: 0.81.0)"; a second run of a mode stops and writes nothing.

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| store_truth.py build_state() | do_read, tests | still works: a release waiting for Publish is not live; still works: a staged rollout is not live | test_store_truth.py LiveVersion (existing), ApiOnly.test_page_and_api_keep_the_lower_and_say_both |
| docs/release/store-truth.json read by old copies of store_truth.py | tracker builds in older checkouts | still works: old copies of the store script | ApiOnly tests: phone_live on an api-only read is always a page-proven version, capped at production |
| store_truth.py do_read() | store-truth.yml every 6 hours | still works: a page with a version | ReadRun.test_a_page_with_a_version_keeps_the_page_rule |
| store_truth.py apply_live_truth() | tracker page builder (project-tracker tracker_page.py), mark_shipped in owner_inbox_page.py | still works: a page read flips a row to Live; still works: watch and admin rows are held | ApiOnlyTracker.test_a_page_read_still_flips_rows_to_live, ApiOnlyTracker.test_watch_and_admin_rows_are_held_as_before, MarkShipped (existing) |
| store_truth.py check_claims() | ci.yml step "Live claims match the store" on every push | still works: the real tracker against the real read | Claims.test_real_inbox_against_real_truth (existing), task 3.2 ci.yml run |
| docs/release/store-truth.json (new fields) | scripts/audit/fix_queue.py live_refs | still works: the audit fix list reads the phone version | fix_queue.py reads only phone_live (still a proven version) and wear_production; task 3.3 |
| store-truth.yml commit message | git history readers | the commit says api only | ApiOnly.test_the_commit_line; task 3.1 (the run's commit subject) |
| store_truth.py --verify | play-upload.yml after each upload | untouched code path (testing tracks only) | Verify (existing tests) |

## Who sees what

| Role or reader | What they see | What they can do |
|---|---|---|
| Owner | the store check is green again; phone rows of a new release stay "Next release" until a chat moves them by hand | nothing new |
| Claude chats and the tracker builder | "R-667: Store read: phone X live, ... (api only ...)"; held lines "move it by hand after a check in Play Console's Publishing overview" | check Play Console's Publishing overview, then move the row by hand |
| A builder pushing a Live claim | ci.yml "Live claims match the store" red when the claim is above Play's production, with "(api only)" | put the row back to Next release |
| Members, gym owners, staff, trainers, HQ | nothing (no app, panel or HQ change) | nothing |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A read finds no page version | chats reading the run | a yellow warning "Store read: api only" in store-truth.yml; the run summary says api only | the run summary and the committed file | the next 6-hourly run |
| Play's API cannot be read | chats reading the run | a red store-truth.yml run "Play's track list could not be read" | the run status | the next 6-hourly run |
| A phone release reaches Play's production | the owner, through the tracker | its rows stay "Next release" with a "move by hand" line until a chat checks Publishing overview | the tracker builder's R-667 lines | the next tracker build after the read |

## Source of truth and refresh

Source: Play's Developer API (production track) and the public Play page, read every 6 hours by store-truth.yml,
written to docs/release/store-truth.json on main. Readers reload the file when they run (tracker builder: fetch of
origin/main, 20 s limit; ci.yml: the checkout). A read older than 7 days still moves nothing (unchanged).

## Risks

- Play's API says completed before Publish: phone_live never takes Play's number on an api-only read (D1); newer rows
  move only by hand after a check in Play Console (D3); the summary never says "what every member gets" for it.
- Old copies of store_truth.py (every chat's checkout) read the new file: they see phone_live, a page-proven version,
  so they move nothing wrongly; they ignore the new fields.
- Hand moves have no owner yet: the held lines print only in the tracker build (critic B4). Follow-up for the planning
  chat: send api-only "move by hand" rows to the fix list or the release checklist.
- The page shows a version again: the page rule comes back by itself; the tests keep both. Not promised (the cause
  of "Varies with device" is not proven).
- The edit script stops on a moved line: it writes nothing; the builder writes it under "Open from build" and stops.
