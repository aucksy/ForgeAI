# Tasks: two pools of 200 places for MettleUp Plus for life (F652, R-1409)

Part 1 needs nothing. Part 2 starts when R-1408 ("Get the app") and version 0.89.0 are on main. Nothing goes live without his yes.

## 1. Server (part 1)

- [x] 1.1 (supabase) New `supabase/migrations/0231_plus_gift_two_pools.sql` (D1 to D8). Proof: test 1.2 in the database job.
- [x] 1.2 (supabase) New `supabase/tests/0231_plus_gift_two_pools.sql`: pools by phone type, one pool full, 13 states of a gym member each held against "My membership", two gyms, no-place gifts, 200 and 2 sleeping, wake-up at 201, place back, limit 400, no limit, HQ answer, rights. Red before: without 0231 it ends in "0231 not there".
- [x] 1.3 (supabase) Same file, block 9: 10,000 made-up gym members and 200 gifts: the count ends in under 3 seconds; the message shows the milliseconds. Target of D4: under 300 ms on the live server.
- [x] 1.4 (supabase) `supabase/tests/0228_plus_for_life.sql` (three lines that name the old rule and the old totals), `security.sql` 4e and `uat_access_matrix.sql`: the 4 new functions. `scripts/ci/plus_life_race.sh` stays as it is and must stay green.
- [ ] 1.5 (.github) Database job on a try-out branch: red without 0231, green with it. Write both run numbers here.
- [ ] 1.6 (deploy/panel) `deploy/panel/proxy.test.mjs`: one check: a request with `user-agent: MettleUp/89 CFNetwork/1568.200.51 Darwin/24.1.0` reaches the gym server with the same `user-agent`.

## 2. HQ (part 2)

- [ ] 2.1 (deploy/hq) `deploy/hq/plusLifeAlarm.js`: the table of D10, for each row of `pools`. Keys `alarm/plus-life-android`, `alarm/plus-life-iphone`; values `few`, `full`, `closed`; "nothing told" = the entry is deleted. One call to the gym server for both pools (`PLUS_LIFE_CALLS` stays 1). The entry is written only after a send that worked. `deploy/hq/plusLifeAlarm.test.mjs`: each scenario of "HQ rings for each phone type", and an answer without `pools` tells nothing.
- [ ] 2.2 (apps/hq) `apps/hq/public/logic.js` `plusLifeWords(p)`: answers `lines` (a list) in place of `places`; the words of D9; "at most 400" only when `most` is a number; without `pools` the present words. `apps/hq/public/app.js` `plusLifeCard`: one `p` for each line. Tests: the present test of `plusLifeWords` plus the scenarios of "HQ shows both pools".
- [ ] 2.3 (deploy/hq) `deploy/hq/plusLifeStatus.js`: `{ open, iphone }` of D11, the same 10-minute memory. Test: both on, only one, off, without `pools`, failed look.

## 3. Page and papers (part 2)

- [ ] 3.1 (deploy/panel) `deploy/panel/appLink.js`: `plusCards` takes `iphone` from HQ's answer (`iphone === true`); the constant `PLUS_ON_IPHONE` goes away. `deploy/panel/appLink.test.mjs`: iPhone card on, off, no answer, an older HQ without `iphone`. The words in `apps/dashboard/public/get-app.html` are there already and do not change.
- [ ] 3.2 (docs/legal) `docs/legal/terms.body.html` 3a, the list item "Free for life for the first 200 members.": title "Free for life for the first 200 members on Android and the first 200 on iPhone."; first sentence "Members who finish 4 workouts get MettleUp Plus free for life while places are free: 200 places on Android and 200 on iPhone."; after "The place is taken when our server receives the 4th workout." add "The phone that sends it decides between Android and iPhone. While you have a running plan at a MettleUp gym, your place is free for another member. Your gift stays yours for life, also when all places are taken on the day your gym plan ends. We give at most 400 of these gifts for each phone type."; "We can stop the offer before 200 places are given" becomes "We can stop the offer before all places are given". A new line in "Last updated". Copies by the present copy script. Proof: the copy check in Actions.
- [ ] 3.3 (docs/legal) `privacy.body.html` 4A: after "when the app showed it to you" add ", and whether you got it on Android or iPhone"; after "so one person takes one place." add "To know how many places are free, our server counts how many members with this gift have a running plan at a gym. We keep no list of this." `privacy-hi.body.html` the same: "और वह Android पर मिला या iPhone पर" and "कितनी जगहें ख़ाली हैं, यह जानने के लिए हमारा सर्वर गिनता है कि यह गिफ़्ट पाने वाले कितने मेंबर का किसी जिम में प्लान चल रहा है। हम इसकी कोई सूची नहीं रखते।" One line in both "What changed" lists. `docs/legal/data-flows.json`, row `plus-for-life`: the phone type and the count.
- [ ] 3.4 (docs) `docs/system-map/features.json`: the new file and its test at the features of plus-for-life. PROGRESS.md.

## 4. Tests, live step, end

- [ ] 4.1 Run `python D:/Brain/tools/openspec/impact_scan.py` on the changed files again; a new neighbour goes into design.md and the specs.
- [ ] 4.2 Push to a `land/` branch; read all jobs in GitHub Actions: database, HQ, panel, browser tests, the race test. No phone test is needed: the app does not change.
- [ ] 4.3 Pictures of "Get the app" with both cards on an iPhone, an Android phone and a computer, and of the HQ card at phone width; a fresh `fresh-eyes-screens` helper reads them; each real find is fixed.
- [ ] 4.4 A fresh reader (high) reads 0231 against 0228 and `member_membership` and writes GO or the finds.
- [ ] 4.5 Live, only after `Live yes 0231: "<his words>" (<date time>)` stands here: a look before (offer off, 0 given), the file, a look after (`hq_plus_life()` as totals, rights), HQ, gym panel. Live reads with date and time in verify.md: the HQ card, `/plus-life/status`, the terms and the privacy notice, and one ask from an iPhone and one from an Android phone that shows which `user-agent` each sends (counted by kind in the server's own log, no person).
- [ ] 4.6 A fresh agent writes verify.md with one row for each scenario (exact title, built, proof, PASS). Then archive.

## Open from build
