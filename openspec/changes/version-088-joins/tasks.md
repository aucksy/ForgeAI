# Tasks

Areas that the join carries: .github, .maestro, apps/dashboard, apps/hq, apps/mobile, deploy/hq, deploy/mail, deploy/panel, scripts, supabase.

- [x] 1.1 Take the "Balance check" part out (a4e6ab2d8). Join 1858c43ed (0.87.0 and the test repairs, land/fix-count) into build/next-088; solve the 45 clashes as clashes.md says. Proof: no clash mark, tests of 1.2
- [x] 1.2 Run each phone test file that main changed (34 files under apps/mobile/test) and the 3 tests of the notification question. Proof: test lines in design "The checks" step 2; termsFirst, joinAgreement and address have the same red in the small runner on main, so the cloud decides in task 1.4. The small runner does not see a doubled function (the critic found one, now gone), so check 1 of the design is a script too
- [x] 1.3 Save the join as one commit (38ceec1bd). The files outside the clash list come unchanged from main or from a plan of part 1 (deploy/hq: log-reader-reads-less and iphone-gym-alerts). Proof: test by `git diff 1858c43ed -- .github .maestro apps/hq deploy/hq deploy/mail packages scripts supabase`: each line that is gone belongs to a plan of part 1
- [x] 1.4 Quick cloud check of the saved join: done with 2.1 and 2.2 in one run, 52014579668 on 4dabf1f86. Proof: test, type check and 267 test files green; one red, a fixed date in a new test, repaired in the next commit
- [x] 2.1 (the cloud check of 2.2 covers it) Join a236177b6 (docs/legal/privacy.body.html, docs/legal/privacy-hi.body.html); run scripts/legal_pages.py. The hourly count stays a correction line of 27 December and changes neither the list of 26 December nor the date at the top; docs/legal/no-tick-needed.json keeps two entries. Quick cloud check. Proof: test files legalPages, termsReask, and the page builder's own check
- [x] 2.2 (joined 27 Dec 2026, 25949b755 and 005fd26a6; cloud check 52014579668: type check and 267 test files green) Join build/first-rows after its neutral words stand (openspec/changes/new-phone-keeps-units-and-gym). Quick cloud check. Proof: test files unitsAndGymComeBack, cloudCopy, phoneBackupLostAnswer
- [ ] 2.3 Join build/r1208-main (openspec/changes/checkin-by-location). Quick cloud check. Proof: test files nearCheckIn, nearCheckInRun, nearCheckInApi, nearForget
- [x] 2.4 Join build/small-repairs (openspec/changes/small-true-repairs), merge 9df1cfda4, no clash. Proof: test files launchLink 19 of 19, r942BackupStoppedCard 16 of 16, backupCardAtOnce 8 of 8, unitsAndGymComeBack 50 of 50; the cloud check is task 4.1
- [x] 2.5 Join Watch's repair (openspec/changes/erase-clears-the-watch, 6d3a8a9d4). Two clashes in papers only: PROGRESS.md keeps both sides; docs/system-map/features.json takes the longer line of the erase and keeps our line of the start-up error screen. Proof: test files eraseClearsWatch, eraseQuietRetry, onboardingStore, notifAudit, watchContract: the small runner cannot run some of their tests (the same ones on 6d3a8a9d4 itself), so the cloud check of task 4.1 decides, with the watch and module tests
- [x] 2.6 A fresh critic reads the joins of 2.2, 2.4 and 2.5 (review.md, third read: SAVE yes) and the quick cloud check runs on 603f6a365. Proof: run 52021488709 green, type check and 267 test files
- [x] 2.7 Join f26f5749c, the new number of the landing. Proof: test by `git diff --name-only 1858c43ed f26f5749c`: only docs/release/store-truth.json
- [ ] 3.1 docs/OWNER-INBOX.md: rows F490 and F491. PROGRESS.md: the waiting list. The What's new draft of the app. Proof: test scripts/ci/card_check.py with 0 problems
- [ ] 4.1 Quick cloud check on the last joined commit: type check, all unit tests, database job. Proof: run id in verify.md
- [ ] 4.2 One whole phone round on both Android profiles and the iPhone after MAIN's word, with the iPhone trial ios-update and the Android workflow .github/workflows/update-proof-try.yml. Proof: run ids and read pictures in verify.md
- [ ] 4.3 A fresh agent reads verify.md against specs/version-joins/spec.md: one PASS row for each scenario. Proof: verify.md

- [ ] 5.1 On the day of the panel deploy, in its commit: the deploy day replaces 1 January 2027 in docs/legal/privacy.body.html, docs/legal/privacy-hi.body.html, docs/legal/data-agreement.body.html, apps/mobile/src/shop/joinTerms.ts and in the id of the news entry in apps/dashboard/src/crm/logic/whatsNew.ts, with the tests joinAgreement, termsReask, legalPages and whatsNew; then scripts/legal_pages.py. Proof: test page builder check
- [x] 1.5 Answer the second critic read (13 finds) in review.md. The end of a sign-in covers half an answer: apps/mobile/src/cloud/address.ts, apps/mobile/src/lib/fetchTimeout.ts. Proof: test apps/mobile/test/cloud/address.test.ts, red on the old code
- [ ] 5.2 Hand-over to the Admin chat: panel first, on or before 5 January 2027, with the leaderboard line out of the waiting list of apps/dashboard/src/crm/logic/whatsNew.ts; then a live read; then the app. Proof: review of the live page, noted in verify.md

## Open from build

- The question to the phone in useBackOnline.ts has no time limit (noAnswer.ts has one). Answer: not in a join; a small repair of its own after 0.88.0 is joined.
- The gym search after WhatsApp: a server error should say "MettleUp did not answer", as the start does. Answer: not in a join; the same small repair.
