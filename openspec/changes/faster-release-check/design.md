# Design

## Measured (GitHub Actions, 22 Dec 2026, version 0.86.0)

| Step | Time | Source |
|---|---|---|
| Whole Android run, default phone | 2 h 48 min | 51010032162 |
| Whole Android run, owner phone | 2 h 53 min | 51010075600 |
| Longest piece (4-workout) / shortest full piece (6-uat-c) | 161 / 127 min | jobs of 51010032162 |
| Journeys | 49 min | 51028438209 |
| iPhone whole run | 2 h 30 min | 50984956156 |
| Release run, tag to Play | 39 min | 51067922264 |
| ... of which repeats of CI (typecheck, unit tests, self-tests, watch unit tests) | 10.5 min | step times |
| ... of which the Gradle build | 19 min | step times |

The two waits to remove: a whole round on release day (use the night round), and the repeat of a group because one test
in it failed.

The hour: gate and build side by side 20 to 30 min, update proof and Play upload 6 min; one must-pass repair 10 to 40 min.

## Decisions

**D1. One list says what blocks.** New file `scripts/ci/must_pass.json`. It replaces `protected` in release_areas.json for
the RELEASE verdict. release_areas.json keeps its paths: they still say which parts a changed file must run.

| Heading | Android parts | iPhone trials |
|---|---|---|
| sign_up | u203 u1011 u1023 | ios-r866 ios-r998 |
| gym_join | u1014 u782 u782b u239 u917 | ios-gate-qr ios-r917 ios-r1014 ios-r1023 ios-r950 |
| workout | w a b link longrest u709 uf | ios-full-workout ios-rest-alert ios-r951 |
| saved_data | m ue ub ubk ud uh u942 u632 u704 | ios-r942 |
| money | u461, journey XJ8 (new, D11) | ios-r899-plus |
| member_and_desk | the journeys run (qa-journeys.yml), whole; inv invf | ios-gate-qr |
| gym_privacy | ci.yml's database job (D15) | the same job |
| app_updates | the release run's update-proof job (D12) | ios-update (new, D14) |
| crashes | the scan of every piece (D5) | a crash report of any group |

The lint `test_must_pass.py` reads the parts of a WHOLE round (qa_shards SHARDS + UAT_SPLIT + GATE_SPLIT), not
flows_to_check.expected_order (that one also lists run-alone parts, such as u336). iPhone names: the whole run or the
night set of D7. An unknown name or an empty heading fails. A new part is outside the list; it can join after 2 first-try greens in whole rounds (his point d).

**D2. A verdict per part, never per piece.** The old parts are inline blocks. Each gets two calls in run-device-qa.sh:
`oldpart_begin X` (saves and clears `status`) and `oldpart_end X` (writes `PART X PASSED on its first try` or `PART X
FAILED`, adds a red X to UPART_REDS, puts the saved status back). No second try is added. `uatc` ends the same way.
"status outside the u-parts" then holds only start-up, fixtures and the scan. A red must-pass chain part asks for that part
only; the runner walks the chain from A to it.

**D3. Red then green passes, but says why.** A red must-pass or release-item part (D16), also one that then passed, needs a
cause row in docs/qa/test-faults.jsonl before the tag. That costs minutes, no cloud time. Two UNKNOWN rows for such a part
in 7 days block until the cause is found. Any other red never blocks: with no row, or an UNKNOWN row, it goes on his list
as "cause not known" (hard rule, 23 Dec 2026). The rules "red then green twice in 7 days" and "7 days on the fix list" go out of
the release check; they stay as report lines and in the weekly review.

**D4. What clears a red.** One rule, no new proof field:

| Red part | Clears when |
|---|---|
| neither must-pass nor a release item | it never blocks; it goes on his list (D13) |
| must-pass or a release item (D16) | a cause row that is not UNKNOWN, and a green run of that part on the SAME phone on the release commit |

A picture is read before the row is written, as the fault log rules already ask. A row can say `fix: "open:R-<n>"` for a
real small bug that is not fixed yet. `serious` (true or false) is required on new APP_BUG rows. Serious means that a member loses data, money, access or
privacy: these are his major items, so it blocks wherever the test is. An old row with no value goes on his list.

**D5. Crashes.** The scan writes one line for each piece: `[qa] SCAN CLEAN` or `[qa] SCAN FOUND <type>: ...`. No line = the
piece is not proven, so its parts run again. These types block: a Java or native crash, not responding, and a caught
error of the database or of app start ([ForgeErr]; TF-138, TF-221, TF-224). "SERVER OR NETWORK DOWN" does not block with
a CLOUD row. A blocking find clears only by a fix commit in the release and a green run of that piece's parts that ran
before the find.

**D6. Release the night version.** Default release commit = the commit of the newest finished night round, plus notes,
What's new and the version line. The version line touches no test part (today it pulls in the update and watch areas and
chain part h, about 47 min); the update-proof job covers updates. When later app changes are wanted: every touched part must
have FINISHED on the release commit; a must-pass red blocks, another red is a report line. Never pick `uat` (the whole
set in one part); of the parts that run a flow, pick the shortest. `whole_run` files still ask for a whole round.
release_preflight passes `--no-affected`.

**D7. iPhone names that run only as trials.** ios-r998, r917, r1014, r1023, r950, r951 and r942 are not in a whole iPhone
run (ios.yml trial_only). nightly.py starts them each night as 3 more runs: r950 alone, r1014 alone, the other five
and ios-update together. The gate reads the newest result per name on an ancestor; a changed file that reaches the name asks for it again.

**D8. The release run repeats nothing.** release-apk.yml loses its typecheck and mobile unit tests; the gate's own
ci_ok blocks publish. The watch unit tests, test_release_checks and test_update_proof are NOT in ci.yml today: they move
into ci.yml first, then leave the release run. The Gradle build starts beside the phone gate; publish and Play upload need
both. 39 min becomes about 30.

**D9. Old code goes out.** `cover()` and its wait loop, PARTIAL_NEEDED, `parts_needed`, `unproven`, `owner_recheck`,
`protected_repeat`. Kept, because others use them: `green_runs` (journeys_lane), `only_paperwork` (ci_ancestor,
paperwork_heads, qa_dispatch). No line-count check.

**D10. Fault rows are read from origin/main** by preflight and by the release run, so a row written after the tag counts.

**D11. The amount to pay gets a real test.** uat-rel-f79-pay.yaml proves no amount: its test gym never asks for a payment.
A new journey XJ8 in qa-journeys.yml: the gym sets a UPI ID, the desk uses Collect payment and "Send to their app" for a
plan of a fixed price, the phone's plan card shows that exact amount and the gym's name; a second member of the same gym
sees no request. If the live server refuses this for a test gym: stop and report.

**D12. The update proof reads real data.** update_proof.py saves a workout in the old version, updates, opens the app and
reads the workout back. "The app is not running after the update" becomes a failure (today a warning).

**D13. He sees what is not working, and decides, before the tag.** `scripts/ci/not_working.py` prints one plain list for the
release commit. Sources: the red parts of the night round and their rows, and every open APP_BUG row (`fix: "open:..."`)
of docs/qa/test-faults.jsonl. A known bug that no test shows gets a row too (workflow "none"; the first one is F472, typed
numbers at the top of the iPhone weight and reps boxes). An APP_BUG row has three new fields: `member_sees`, `phone`,
`reach`. A row without them stops the list with its id, so nothing is left out silently.
- Each real bug: what a member sees, the phone, who and how many (`reach`), since when, and the chat's pick (go or stop)
  with the reason.
- Faulty tests and cloud faults: one line with the count. Unknown cause: its own line, "cause not known".
- The nightly run prints the list in its last step, so it is ready before he asks.
- List empty: the release goes on. List not empty: the tag message needs the line `Go with known problems <version>
  [<short code of the list>]: "<his words>" (date time)`. The check prints this line with the version and the code filled
  in. The code comes from the ids on the list: a new problem changes it, so an old go never fits a new list or another
  version. Words like "not go" or "stop" refuse, and so does a time before the last release or in the future (10 minutes
  allowed). The Android and the iPhone check each make a list, so a tag may need one line for each. What no test has
  proven yet (`_not_proven_yet` in must_pass.json) is always on the list. An "app not responding" find of the cloud phone
  clears with its CLOUD row and a later green run of the same parts, and is said on the list. The
  phone gate in release-apk.yml refuses the tag without the line. release.py gives both phone checks the message of the
  coming tag, so it stops before the tag is made. A must-pass red cannot be waved through by this line: that is the 6th item, which he has not approved.
- No guard on his laptop changes.

**D14. iPhone and the headings (the main chat's review, 23 Dec).**
| Heading | iPhone proof |
|---|---|
| app_updates | NEW trial `ios-update`: install the previous release's simulator app, save a workout, install the new app over it, open it, read the workout. ios.yml keeps the simulator app of each release as a release file; the first one is built once from the 0.86.0 tag. It runs in the night set (D7) |
| member_and_desk | ios-gate-qr joins a real online test gym and checks in through the QR with the desk's yes on the live server. The gym's screen is the same for both phones, so the journeys prove that side |
| money, paying the gym | the pay card has no iPhone-only code (PayPanel.tsx and memberPay.ts have no platform branch), so XJ8 on Android proves the amount. A platform branch added there later fails a small test, which then asks for an iPhone test |

**D15. Check-in by QR and gym privacy.** QR check-in blocks in three places: parts inv and invf (added to
member_and_desk), journeys XJ4b and XJ5b, and ios-gate-qr. Gym privacy is proven in ci.yml's database job: 135 files in
supabase/tests, 63 of them with a second gym or its member. The release needs that job green on the newest build check
that covers the supabase folder; a build check that skipped the job points to the run that ran it.

**D16. The items picked for this release block.** card_ready.py already finds the cards whose code is in the release since
the last tag (`code_ids`). For each of these cards the gate takes (1) the phone flows and journeys that the card's own
commits added or changed, as parts, and (2) each open APP_BUG row that names the card, or the tracker row in the card's
`findings`. A red in (1) or any row in (2) blocks, on every phone, also outside must_pass.json. The parts that a card only
touches through a shared file are NOT its items: they stay under D6. A card whose code is out of the release (reverted, or
switched off with its switch named in the card) is not an item. The check prints the items it read, so a missing one shows.

**Not in this change:** shorter pieces (its own change later: a whole round of about 90 minutes needs uatc split first).

## Replay against real bugs since 1 Dec (critic's list)

| Fault | Old check | New check |
|---|---|---|
| TF-161, TF-158 sign-up and join; TF-032 iPhone verify | stops | stops |
| TF-035 crash; TF-138, 221, 224 database errors at start | stops | stops (D5) |
| TF-088, 121, 216 gym card and join wrong offline | stops | stops: must-pass, same phone (D4) |
| TF-210 database locked after "Verify later" (green on the second try) | stops at the second time | stops: scan type database (D5), and needs a cause (D3) |
| TF-181 start button off screen | stops | stops: part link is on the list |
| TF-183 iPhone keyboard covers the set box | not in a whole run | stops only if ios-full-workout or ios-r951 reaches it; task 2.6 checks this |
| TF-213, 030, 085 wrong shortcut page, layout | stops | on his list before the tag; he decides |

## Impact map

| Place | Today | After |
|---|---|---|
| Android release (release-apk.yml phone-gate) | groups, 3 rule sets | parts, 1 list |
| iPhone TestFlight (phone_gate.py --ios) | names, fix list blocks | same list, iPhone column |
| release_preflight.py | starts missing runs | same, fewer runs |
| Landing robot (land.py, flows_to_check.py) | reads part_map | no rule change; still works |
| fix_me.py and the fix list | blockers() blocks | report lines only for releases; panel deploy unchanged |
| Nightly (nightly.py) | Android 2 phones, journeys, iPhone | the same, plus 3 iPhone runs (5 Macs at once) |
| ci.yml | no watch unit tests | runs them; the build check gets one more machine |
| card_ready.py, qa_dispatch.py, deploy_gate.py | import from phone_gate and fix_me | still import the kept functions |
| Panel deploy (deploy_gate.py) | own check | unchanged |

## Who sees what

| Role | Sees |
|---|---|
| Owner | after "release", before the tag: the plain list of what is not working, with my pick; he says go or stop (D13) |
| Claude chats | one line per part: passed, red and blocks, red and does not block (why) |
| Members, gyms, HQ | nothing new |

## Other side

| Action | Who must know | How | How fast |
|---|---|---|---|
| A must-pass part is red | the release chat | the check names the part and the one run to start | when the round ends |
| A real or unknown fault outside the list, or a known open bug | the owner | the list in chat; the release waits for his go | at once: the night run made it |

Source of truth: GitHub run logs, docs/qa/test-faults.jsonl, scripts/ci/must_pass.json. Android and iPhone use the same
rules; only the names differ.
