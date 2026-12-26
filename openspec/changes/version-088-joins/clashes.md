# The 45 files that clashed, one by one

Side N = build/next-088 (the parts of the night). Side M = main with 0.87.0 and the test repairs. A script compared the result
with both sides, line by line: for each file it names the lines of N and of M that the result does not hold. "All kept" = no
new line of a side is missing. **CHOICE** = both could not stay, a person had to choose. Read those first.

## CHOICE: what a member or an owner reads, or what the app does

| File | Side N | Side M | What stays | Why |
|---|---|---|---|---|
| apps/mobile/src/shop/findGym.ts | a new answer NO_ANSWER: "MettleUp did not answer. Try again in a few minutes." | the answer SLOW: "MettleUp did not answer. Try again in a moment." | One answer, SLOW, with M's words. A 5xx answer of the server also gives it | M's words are live in 0.87.0. Two names for one thing is a trap. 5xx = N's rule (R-1145): before, it said that the feature was not open yet |
| apps/mobile/src/shop/findGymApi.ts | asks the phone whether it has internet before it says "No internet" | its own stop after 15 seconds said SLOW | N's question to the phone, with the name SLOW. The stop after 15 seconds stays | N's rule is true in more cases, also when the stop ended the wait |
| apps/mobile/src/shop/gymApi.ts | one helper for "no answer" in the number search and in the sign-in | the same two places, each with its own lines; a server in trouble gave "That did not work" | N's helper, with the name SLOW. "No internet" when the call reached no server, as in 0.87.0 | One rule in two places. The gym search after WhatsApp keeps its words of 0.87.0: a server error with a number of its own (5xx) still says "That did not work. Try again." |
| apps/mobile/src/onboarding/phoneSignIn.ts | words for NO_ANSWER | words for SLOW | M | The same answer has one name now |
| apps/mobile/src/cloud/client.ts, with apps/mobile/src/cloud/address.ts and apps/mobile/src/lib/fetchTimeout.ts | each call has an end after 30 seconds, the renewal of the sign-in after 15; the end covers the whole answer | the sign-in itself has its own end; it stopped the call, but did not cover an answer that comes half | Both, one inside the other. The end of M now covers the whole answer too, as N does | Without this the join lost a part of N: a sign-in with half an answer could wait for ever. Found by the critic; address.test.ts is red on the old code |
| docs/legal/privacy.body.html, docs/legal/privacy-hi.body.html, docs/legal/data-agreement.body.html, apps/dashboard/public/privacy.html, apps/dashboard/public/data-agreement.html | new parts (gym pop-ups on iPhone, a crash report that waits) under 26 December 2026 | the live notice of 26 December 2026 | M's list of 26 December word for word. N's parts under a new date, 1 January 2027. In the tables of sections 4B and 5 the pop-ups on iPhone start "after 12 January 2027", and until then "no code is made on iPhone", as the live notice says. Section 4B names the Settings page "Reminders", its real name in the app (M had "Notifications") | A notice that is live cannot get new parts under its old date. The two public pages are built from the three files |
| apps/dashboard/src/crm/logic/whatsNew.ts, apps/dashboard/test/crm/whatsNew.test.ts, apps/dashboard/test/crm/legalPages.test.ts | the news line on Apple, dated 25 December, "after 6 January" | the news of 26 December | Both entries. The line on Apple has the date of the new notice and "after 12 January" | Owners must hear it 7 days before |

## CHOICE: tests and tools (nobody sees them)

| File | Side N | Side M | What stays | Why |
|---|---|---|---|---|
| apps/mobile/qa/ios-r1140-link-late.yaml, apps/mobile/qa/ios-r1140-terms-first.yaml | an early repair for Apple's question "Open in MettleUp?" | the later repair of the same fault | M | M's repair passed in the cloud on the landing |
| .github/workflows/ios.yml | runs the two R-1140 flows one after the other in one step | runs them in one loop with the other join cases | M's step; the names of both sides in the lists | The loop holds N's two flows and more |
| scripts/ci/qa_shards.py | a tenth phone group with 14 parts | u1140 and u76 moved to other groups | N's ten groups, with every part of M in one group | Ten groups are shorter. Test: each part is in one group only |
| scripts/ci/test_ios_switches.py, scripts/ci/test_tryout_ios.py | counts the trial names of N | counts 30 names of M | N's lists, which hold M's 30 names and the new ones | The numbers in the tests follow the list |
| apps/mobile/test/onboarding/keptProof.test.ts, apps/mobile/test/shop/findGym.test.ts | expect NO_ANSWER; a stand-in for the desk | expect SLOW; another stand-in for the same desk | M's stand-in, with N's cases on it; SLOW | One name, one stand-in |

## Both sides kept

| File | Result |
|---|---|
| apps/mobile/src/lib/outboxSenders.ts, apps/mobile/src/onboarding/components/WelcomeGoogle.tsx, apps/mobile/src/shop/termsTickRun.ts, apps/mobile/src/shop/InviteScreen.tsx, apps/mobile/src/shop/gym.ts | All kept, of both sides |
| apps/mobile/qa/ios-gym-tab-join.yaml, apps/mobile/qa/ios-r942-backup.yaml (one comment has M's words), docs/changes/R-1140.json, scripts/ci/test_phone_gate.py, scripts/ci/test_r874_test_guards.py, scripts/ci/whole-run-allowlist.json | All kept, of both sides |
| .github/workflows/qa-device.yml, apps/mobile/qa/run-device-qa.sh, scripts/ci/flows_to_check.py | One list line of names; the new line holds the names of both sides. In run-device-qa.sh the pictures of R-1140 are copied by M's line |
| docs/system-map/features.json | One row for each id, 1363 rows. A row that both sides changed holds the facts of both |

## M is the newer copy of the same work

N had an older copy of these files. M's copy holds the same cases, some in other words, and more. M stays whole.

apps/mobile/test/shop/findGymClaimNote.test.ts, apps/mobile/test/shop/gymAddedYou.test.ts, apps/mobile/test/shop/gymApi.test.ts,
apps/mobile/test/shop/gymLinkOwed.test.ts, apps/mobile/test/shop/termsFirst.test.ts,
docs/changes/R-1296.json, openspec/changes/found-member-gets-linked/specs/gym-link-kept/spec.md,
openspec/changes/found-member-gets-linked/tasks.md, openspec/changes/join-one-journey/specs/join-start/spec.md

## The second join: build/first-rows (R-1340 units and gym on a new phone, R-1341 a lost answer says so)

52 files, 8 clashes, no real choice: each side changed other lines of the same place. "N" is this version, "F" is build/first-rows.

| File | Side N | Side F | What stays |
|---|---|---|---|
| apps/mobile/src/cloud/copySync.ts (the look for changes) | an error is noted, and the write is one step | the phone notes that it met the saved profile, and keeps its own unit after the safety rule | N's form with F's lines in it |
| apps/mobile/src/cloud/copySync.ts (the bring-back, two places) | a mark after the write; the note of the records is closed | the unit of the phone, the end of a profile-only read, the gym name | Both. The mark comes first, the gym name last |
| apps/mobile/src/shop/findGymApi.ts | no answer has one form (null) | the time of the first lost answer, also for "slow" | F's lines with N's one form. A slow answer is null too, so its time is noted as F wants |
| apps/mobile/test/onboarding/keptProof.test.ts | one more field in the reset | two more fields in the reset | All three |
| apps/mobile/qa/ios-r950-not-on-list.yaml | the safe way through "Open in MettleUp?" | a link with a lost list answer | N's steps with F's link |
| docs/system-map/features.json | card numbers and new facts | new facts in two rows | One row for each id, with the facts of both |
| PROGRESS.md | its waiting lines | its two waiting lines | Both |
| docs/qa/test-faults.jsonl, docs/TIME-LOST/time-lost-to-faulty-tests.md | the row TF-464 and later rows | the row TF-464 | N: the row stands one time |

Not a clash, but changed in the same commit (25949b755), because the checks of main ask for it: apps/mobile/qa/ios-f444-gym-push-page.yaml, apps/mobile/qa/ios-f444-gym-push.yaml, apps/mobile/qa/ios-leaderboard-kg.yaml, apps/mobile/qa/ios-r1152-photos.yaml, apps/mobile/qa/ios-r942-backup.yaml, apps/mobile/qa/ios-slow-line.yaml, apps/mobile/qa/uat-1a-signup.yaml, deploy/panel/helpArticles.js. The iPhone and Android flows open each link with the shared steps and read a typed number back. The help texts are shorter, to stay under their limit; no new sentence is in them.

## The third join: 6d3a8a9d4 (R-1270, "Erase all data" also clears the watch)

36 files, 2 clashes, both in papers, no real choice. build/small-repairs (R-1342, R-1343) joined before it with no clash.

| File | Side N | Side W | What stays |
|---|---|---|---|
| PROGRESS.md | the waiting lines of this version | one waiting line | Both |
| docs/system-map/features.json | another card number in the row of the start-up error screen | "the watch forgets its copy too" in the row of the erase | W's row of the erase, N's row of the error screen |
