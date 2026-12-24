# Tasks: welcome-comes-once

Read design.md first. Tests first: red, then green. Laptop: one small test file at a time; the rest runs in GitHub Actions. Code paths are under apps/mobile. No word that a user reads changes. Never edit: src/engine/*, src/db/schema.ts, deploy/*, supabase/*, apps/dashboard/*.

## 1. The red tests (apps/mobile)
- [x] 1.1 In `apps/mobile/test/shop/autoReminders.test.ts`: the three expectations with `welcome:m1` in the planner cases become `welcome`; the keys of the other one-offs end with `:m1` (one also in `apps/mobile/test/shop/d24Freshness.test.ts`); new case "a long-time member who joins in the app gets no welcome": appJoinedAt one day ago and joinedOn 2024-01-10 gives no welcome, joinedOn 6 days before the join gives one, also when it is planned again the next morning; joinedOn 2 days later gives one. Serves "a long-time member with a new phone" and "the gym did not give the joining day". Proof: red on the old code for the 2024 case.
- [x] 1.2 New file `apps/mobile/test/shop/r1144WelcomeOnce.test.ts` with the stand-ins of `apps/mobile/test/shop/gymReminders.test.ts`. Cases, one for each scenario of the spec: leave and join again (also with another member entry); leave before the morning; another gym; a change of gym and back; a leave and a join at the same moment; the old form of 0.86.0, then a leave and a new join; extra days added, leave, join, and another member entry; personal training the same; switch off and on; erase through `forgetGymReminders({ erase: true })` empties all seven keys; leave removes the other six; birthday set again after a new join. Proof: red on the old code for the once cases, green for the neighbours.

## 2. The repair (apps/mobile)
- [x] 2.1 `apps/mobile/src/shop/autoReminders.ts`: design D2, and the head comment. Serves "Only a new member is welcomed". Proof: test 1.1 green.
- [x] 2.2 `apps/mobile/src/shop/gymReminders.ts`: design D1; `apps/mobile/src/onboarding/eraseDevice.ts`: pass `{ erase: true }`. Serves "A gym welcomes a phone one time" and "The other one-time alerts come one time too". Proof: test 1.2 green.
- [x] 2.3 In `apps/mobile/test/shop/gymReminders.test.ts` the case "leaving the gym cancels every one and forgets what was kept" expects every key except the history to be gone. Proof: `apps/mobile/test/shop/gymReminders.test.ts` and `apps/mobile/test/shop/gymRemindersErase.test.ts` green (serves "still works: leave cancels" and "still works: erase all data").

## 3. Papers and proof
- [ ] 3.1 In `docs/system-map/features.json`, on the row F-phone-408 (the row F-phone-335 stays as it is): one-time notes live for each gym and stay after a leave; only Erase all data clears them; `wi` R-1144. In `PROGRESS.md`, waiting list: "R-1144 (F599): the welcome of a gym comes one time", with the What's new line "Your gym now welcomes you one time only, also when you leave and join again." Proof: the map test in CI.
- [ ] 3.2 A fresh helper reviews the change; repair each real finding. Proof: review lines in verify.md.
- [ ] 3.3 Join train 3 (or train 2 when it is ready in time and delays nothing); the CI run of that branch is green. Proof: the run id and the commit.
- [ ] 3.4 Phone proof, with the next phone round of that train: part u763 of `scripts/ci/qa_dispatch.py` (it reads the line "gym reminders set") stays green. Proof: the run id.

## Open from build

Nothing.
