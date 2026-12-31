# Tasks: challenge-days-right

Nothing heavy on the laptop: every test runs in GitHub Actions. All words are in design.md; copy them letter by letter.

## 1. Database (supabase)
- [ ] 1.1 Write `supabase/migrations/0236_challenge_days_right.sql`: header (NOT APPLIED, needs, undo), columns `told_at`, `active_days`, `kept_workouts`, `kept_kg`; reasons `same_person`, `by_hand` in the check of gym_challenge_hits; kind `challenge_winners` in the check of gym_alerts (the way of 0230). Serves D2, D3, D6, D7, D11.
- [ ] 1.2 In it: `_challenge_people`, and `_challenge_hitters`, `_challenge_value`, `_challenge_entrants` on top of it (D1). Scenarios: two phones in use; the workouts are on two phones; two people on one number.
- [ ] 1.3 In it: `_board_new_phone`, one line in `_member_fresh_install` and in `_member_join_into`, and `member_board_push` (D3, D4). Every scenario of "A new phone keeps the count", and the first day of a 31-day challenge.
- [ ] 1.4 In it: `_challenge_settles_at`, `_challenge_results`, and the swaps in `member_board` and `owner_challenges` (D5, D6, `settling`, `days`, `rosterId`, `reward.can`, `offerRuns`).
- [ ] 1.5 In it: `_challenge_can_add`, `_challenge_same_person`, `_challenge_waiting`, `_challenge_rewards` (swap, 0198 stays), `owner_confirm_challenge_reward`, `owner_challenge_prize_by_hand` (D2, D6, D8, D9, D11), and the closing of the alert.
- [ ] 1.6 In it: `challenge_winners_run(timestamptz)`, its cron job, and the two keys in `owner_offers` (D7, D12, D13). Rights: every helper closed; the run only for service_role.
- [ ] 1.7 Write `supabase/tests/0236_challenge_days_right.sql`: every server scenario of the spec, red without 0236 and green with it, and the case of the promise: 12 workouts from day 1 to day 31, one of them sent the next morning, 7 days on the plan one time. The speed limits of D1 in a gym of 1,000. The morning is made as D5 says (another body of `_challenge_settles_at` inside the transaction of the test).
- [ ] 1.8 Bring the older tests up to the noon rule: 0037, 0047, 0048, 0091, 0198, 0222, 0223 (the ended challenge ends 2 days ago where the time of the run can be before noon), 0075 (the kind and its urgency). Each change has its reason in the commit.

## 2. Admin panel (apps/dashboard)
- [ ] 2.1 `logic/challenges.ts` and `logic/readyChallenges.ts` (a settling one is left out, D10): read `settling`, `days`, `rosterId`, `reward.can`, `offerRuns`, the three reasons; the rule "waits"; the words of D10. Unit tests in `test/crm/challenges.test.ts`, `challengeConfirm.test.ts`.
- [ ] 2.2 `ui/screens/Challenges.tsx`: the card "Check the winners", the settling words, "Give" again, the question box, "Give all" (D10, D11), the question of D13 for the form and for "Turn on".
- [ ] 2.3 `logic/workoutOffer.ts` and `shop/OffersSection.tsx`: read `challengeWinners` and `challengePrize`; the question of D13.
- [ ] 2.4 `ui/TodayNeeds.tsx`: the line of D12.
- [ ] 2.5 `logic/gymAlerts.ts`, `bellGroups.ts` (band `today`, button `See who`), `alertHandled.ts`, `e2e/support.mjs`: the kind `challenge_winners`. It is a JOB on both sides (not in the news list of `_alert_needs`, not `info` in the app, not on the list of known differences in alertNeedsSameList.test.ts); it is done when Today has no winner to check.
- [ ] 2.6 `lang/hinglish.ts`: each new line, through the member-words skill.
- [ ] 2.7 `logic/whatsNew.ts` (ADMIN_NEWS) and `deploy/panel/helpArticles.js` (D23: one repaired, two new).
- [ ] 2.8 The promise lines of D6 and the lines of D14, everywhere: Challenges.tsx, readyChallenges.ts, hinglish.ts, helpArticles.js. A test finds no "Everyone who reaches" any more.
- [ ] 2.9 `logic/planRequests.ts` (D11, last line) and `handDaysFor` with `anyReason`; unit tests, red first.
- [ ] 2.10 The privacy lines of D22 in both languages and data-flows.json; the notice's own check runs.

## 3. Tests and proof
- [ ] 3.1 New `apps/dashboard/e2e/challenge-winners.spec.mjs`: every panel scenario, on phone and desk width, English and Hinglish; the wrong thing does not happen (no Give for a pass member, nothing given after "Cancel", no line for the desk).
- [ ] 3.2 Try-out round in the cloud: the new page red on the old code, green on the new; all neighbours of the impact map; pictures read.
- [ ] 3.3 Each "still works" scenario: its test of the impact map runs again.
- [ ] 3.4 Quick check, then the whole check, then the landing. The newest commit has the Phones-skip line.
- [ ] 3.5 A fresh reader looks at the pictures (fresh-eyes-screens) and a fresh agent writes verify.md, one row for each scenario.
- [ ] 3.6 docs/system-map: file 0236 and the new kind; gap register; the row F673.

## 4. Free numbers, a start in the past, replace (built together with 1 to 3)
- [ ] 4.1 Write `supabase/migrations/0237_challenge_free_numbers.sql`: the check of prize_days, the swaps in owner_save_challenge (D14, D17), member_board (D18), owner_challenges (`limits`, `canReplace`), `owner_replace_challenge` (D20) with its rights, and the unchanged first day in owner_save_challenge. Header: NOT APPLIED, needs 0236, undo (first cancel each challenge with more than 60 free days).
- [ ] 4.2 Write `supabase/tests/0237_challenge_free_numbers.sql`: every server scenario of the three requirements, with the case of the promise: replace on day 21, start 30 December, a later one moved, 12 workouts, 7 days given one time; the desk's key is refused; challenge-move-cases.json; the new function in the list of security.sql.
- [ ] 4.3 `logic/challenges.ts`: limits from the server; `numberInWords`; `bigPrizeQuestion`; `replacePlan(list, payload, today)` (old one, later ones, their new days); words of D14, D17, D19, D20. `logic/readyChallenges.ts` and `logic/ownForms.ts` keep working with them. Unit tests.
- [ ] 4.4 `ui/screens/Challenges.tsx`: the hints, the box and the choices, the button on the card, "Replace instead". `cloud/challengesApi`: the new call.
- [ ] 4.5 New `apps/dashboard/e2e/challenge-replace.spec.mjs`: every panel scenario on phone and desk width, English and Hinglish, and the wrong thing does not happen (nothing sent after "Cancel", no button for the desk, no button with the server of before).
- [ ] 4.6 Hinglish, What's new and the help article get these words too; every text that says "0 to 60" or "today or later" is found and changed.

## 5. Live (only with his Yes by name and a ticket of MAIN)
- [ ] 5.1 Panel, then 0236, then 0237. Goal 5 January, latest 20 January 2027. Crispy Curves: a dated read that the job ran and the new functions are there.

## Open from build
