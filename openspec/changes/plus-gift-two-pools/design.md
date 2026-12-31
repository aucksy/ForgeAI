# Design: two pools of 200 places for MettleUp Plus for life (F652, R-1409)

## Context (facts read from the code, main at 7afa33df5, 29 Dec 2026)

- 0228 is live since 29 Dec 2026, 20:04 IST: offer off, 0 taken, 0 gifts. `plus_life_offer` has one row (`places` 200, `taken`, `is_on`) and the rule `plus_life_never_over` (`taken <= places`). `member_plus_life` has `user_id`, `via`
  (`count` took a place; `number` and `test` did not), `given_at`, `shown_at`. It has no phone type.
- The app of 0.89.0 calls `member_plus_life_ask(p_workouts, p_shown)` and sends no phone type. iPhone members are counted too (plus-for-life D17).
- The phone reaches the server through `app.mettleup.fit/sb` (`deploy/panel/proxy.js`). `forwardHeaders` drops only cookies and Cloudflare's own headers, so the `user-agent` goes on. The gym server can read it with
  `current_setting('request.headers')` (used in 0011, 0026, 0178). React Native sets it itself: Android `okhttp/...`, iPhone `MettleUp/... CFNetwork/... Darwin/...`.
- Two bridges go from a gym member to a MettleUp account. (a) `gym_member_signins` (0151): the sign-in that the phone had when it joined or proved the number. (b) The coded number: `phone_backups.code` = `substr(encode(hmac('account:' || number, secret, 'sha256'), 'hex'), 1, 40)` (0143, 0145) with the secret in `phone_code_settings`.
- "My membership" (`member_membership`, live text = 0055 with 0103, 0104, 0105, 0121 and 0196) says when a gym plan runs: the member row is open, the number is proved or the desk named the person (`roster_id`), and a sale covers today or the person comes on a pass. A number that two people on the list share counts only for a person who is known. The first name is not compared any more (0103).
- Readers of `places` and `taken`: `deploy/hq/api.js` (System page and the switch), `apps/hq/public/app.js` `plusLifeCard`, `apps/hq/public/logic.js` `plusLifeWords`, `deploy/hq/plusLifeAlarm.js`, and from R-1408 `deploy/hq/plusLifeStatus.js`
  with `deploy/panel/appLink.js` `plusCards`.
- Tests that touch the row: `supabase/tests/0228_plus_for_life.sql`, `scripts/ci/plus_life_race.sh`, `supabase/tests/security.sql`, `supabase/tests/uat_access_matrix.sql`.

## Words

- **given** = gifts that ever took a place in this pool. Never goes down.
- **asleep** = given gifts whose member has a running gym plan at this moment.
- **in use** = given - asleep.
- **free** = the smaller of (places - in use) and (most - given), never under 0.

## Decisions

**D1. One row stays.** `places` and `taken` of `plus_life_offer` are the Android pool. New columns `iphone_places` (200), `iphone_taken` (0) and `most` (400, for each pool; empty = no limit). One row means one lock, so two phones at one moment
can never make one place too many, and the present race test stays true. A table with one row for each pool was the other way; it changes every test and gives nothing more.

**D2. Which pool.** The phone that sends the ask with 4 counted workouts. `_plus_life_phone()` reads the `user-agent`: with "Darwin", "CFNetwork", "iPhone" or "iPad" = iPhone; all else, also nothing = Android (MAIN). A person who writes a false
`user-agent`, or borrows an iPhone, gets the same gift from the other pool. That is a known limit: it matters only while one pool is full, and the 4 workouts must still be real. The gift stays in its pool when the member changes the phone. `member_plus_life.phone` keeps it.

**D3. Asleep, counted at the ask.** No list and no job. `_plus_life_asleep(phone)` counts the gifts with `via = 'count'` of this pool whose account is, by one of the two bridges, an open gym member with a running plan.
`_plus_life_gym_plan(gym_members)` follows the live rule of `member_membership` with the shared functions `_member_roster_pick` and `_checkin_plan_ok`, so a later change of these is followed too. The test holds each state against "My membership".
Where the app gives gym Plus and the gift still counts (the careful side; no member loses anything): a plan that is booked and starts later; the 7 extra days after a plan; a gym whose owner lets members keep all features after the plan ends (`lockAfterEnd` off); staff Plus.

**D4. It is counted only when it matters.** The ask counts the sleeping gifts only when fewer than 10 places look free. HQ always counts. The look codes one number for each open gym member. The test measures it with 10,000 members of whom 200 have a sleeping gift, and prints the milliseconds in its PASS line (task 1.3).
An ask that can win a place counts two times, the second time inside the lock; so the time must stay far under 1 second.
Measured: 362 ms with 10,000 gym members and 200 sleeping gifts (run 52571055951), nearly all of it the coding of 10,000 numbers. It runs only while fewer than 10 places look free. The time depends on fresh table counts: in run 52576523537 the same look took 6 seconds after the test wrote 10,000 members in one step and the database did not know it yet. The live server refreshes these counts by itself; the look before the live step reads when it did (task 4.5). When MettleUp has more than 20,000 gym members, keep the coded number with the member in place of coding it at each look.

**D5. Waking up.** Nothing happens on the server: the count is made anew at each ask. The member keeps the gift row always, so the app shows Plus for life at once (plus-for-life D9: gym first, then gift). In use may then be over 200. No new gifts until it is under 200 again.

**D6. The limit.** `most` = 400 for each pool. At 400 given gifts the pool gives nothing more, also when gifts sleep. Aakash: "A" (29 Dec 2026, 22:44:18 IST). HQ can change the number: `hq_plus_life_most(p_most, p_actor)`, at most 100000, never below the gifts that one pool gave already and never below its 200 places, which the page and the terms promise (`TOO_LOW`), one line in the HQ log with the old and the new number. An empty `most` (no limit) stays possible in the table; then the card has no "at most".
The rule `plus_life_never_over` becomes `taken <= most and iphone_taken <= most`.

**D7. The answers to the phone keep their form.** `given`, `open`, `full`, `off`, `since`, `promise`, `show`: the same names, for the pool of this phone. 0.89.0 needs no change. A phone that heard `full` asks again after 24 hours (plus-for-life D10), so a member with
4 workouts gets a place that came back at the next ask. The words "All 200 places for MettleUp Plus for life are taken." are true at the moment they show, with one exception: all 400 gifts are given while some sleep. Then the right words are "All gifts of MettleUp Plus for life are given." (list for the next app version).
The app line of 0.89.0 "First 200 members only." is true until the first gift sleeps and its place is given again. The next app version says "200 places." (list for that version). The page, the terms and the reel say "200 places" before this file is live.

**D8. HQ's answer.** `hq_plus_life()` keeps `places`, `taken`, `on`, `changedAt`, so the HQ of 29 Dec still draws its card in the minutes before the new HQ is live. `places` = both pools together, `taken` = in use in both pools. New: `pools`, two rows
`{phone, places, given, most, asleep, inUse, free}`, Android first.

**D9. The HQ card** (title "Plus for life", the switch and its colours stay):
- First, in bold: "The offer is on." or "The offer is off."
- "Android: 37 of 200 places in use, 163 free."
- "iPhone: 3 of 200 places in use, 197 free."
- Only when one or more sleep: "12 gifts are paused, because these members now have a gym plan. Their places are free for others."
- "Gifts given in all: Android 49 of 400, iPhone 3 of 400."
- New button "Change the gift limit": a number box "Most gifts in all, for each phone type", a line "The same number for Android and iPhone. The smallest number is 200.", "Save the limit" and "Cancel". A wrong number: "Type a whole number from 200 to 100,000." Nothing is sent then. A save that fails: "The limit is not saved. It is still 400. Try again." The terms say "at most 400 ... we can make this number bigger later".
- Buttons as today. The start question: "Start the offer? Members who finish 4 workouts get MettleUp Plus for life. People with a gym plan or pass, and gym staff, cannot get it until that ends: they have Plus from the gym. Free places now: 163 on Android, 197 on iPhone."
- An answer without `pools` (HQ live before the file): the present words of `places` and `taken`, and no "Change the gift limit".

**D10. Alerts, for each pool.** Kept numbers: `alarm/plus-life-android` and `alarm/plus-life-iphone` in the store `BACKUP`. The old entry `alarm/plus-life` is read for Android only while the new entry does not exist: 180 = `few`, more = `full`. The first row that fits is sent:
| When | Told before | Subject | Text | At night |
| --- | --- | --- | --- | --- |
| `most` is a number and given >= most | not "closed" | "Plus for life on Android: all 400 gifts are given" | "No new member on Android gets it any more. Take the offer out of the reel and the posts." | yes |
| `most` is a number and most - given <= 20 | not "last", not "last-full" | "Plus for life on Android: 20 of 400 gifts are left" | "After that no new member on Android gets it. Plan to take the offer out of the reel and the posts." | no |
| free = 0 | not "full", not "last-full" (after "last" the note becomes "last-full") | "Plus for life on Android: all 200 places are in use" | "New members on Android do not get it now. Places come back when members join a gym. Change the reel and the posts." | yes |
| places - in use >= 30 | "full" | "Plus for life on Android: 30 places are free again" | "You can put the offer back in the reel and the posts." | no |
| places - in use <= 20 | nothing | "Plus for life on Android: 180 of 200 places are in use" | "20 places are left. Change the reel and the posts soon." | no |
| places - in use >= 30 | "few" | nothing is sent; the note goes back to "nothing" | - | - |
The note holds one word: `few`, `full`, `last`, `last-full` or `closed`; no entry or an empty one = nothing told. A day-only row that must wait does not hold back a row that rings at night. When he makes the limit bigger, `last` and `closed` are not true any more: the note is empty again and the places count. After "last" come only "no place is free", one time, and "closed": the limit matters more than the places. Answer B (no limit, `most` empty): the rows of the limit never fit. After "30 places are free again" the note is empty, so the next 180 and 200 are told again. The gap between 20 and 30 stops a row of alerts when members come and go.
Both numbers in the words come from the answer. No alert when the offer is off, only the state is not touched. An answer without `pools` (HQ live before the file): the way of 0228 stays, one pool, 180 and all.

**D11. The public answer for the page.** `GET /plus-life/status` answers `{open, iphone}`: `open` = the offer is on and 10 or more Android places are free (the page of R-1408 reads this name); `iphone` = the same for the iPhone pool. No numbers go out.
An answer without `pools`: `open` as today, `iphone` false. `plusCards` in `deploy/panel/appLink.js` takes `iphone` from this answer; the constant `PLUS_ON_IPHONE` goes away.

**D12. Privacy.** New kept fact: the phone type of the gift. New use: the coded number is compared with the coded numbers of gym members to count how many gifts sleep. The sign-in that joined a gym (0151) is used for the same count. The result is a number, never a name, and it is not kept. Terms 3a and privacy 4A say it before it is live.

**D13. Limits that stay.** A member who joined the gym while signed out and has no number in the account has no bridge: that gift does not sleep, and the member loses nothing.
A member who deletes the account while the gift sleeps: the gift goes, and the place counts as used from then on (plus-for-life D4).

**D14. Order (changed by MAIN, 29 Dec 2026, 22:41).** The reel is public and gets paid reach, so the offer starts when 0.89.0 is on Google Play for everyone, with 0228 as it is. This change does not hold it back, so 0231 must be able to go live while the offer is ON.
HQ and gym panel first: both read the old and the new answer. The database file last, directly after the look at the panel and at most 30 minutes later, because the terms name the two pools from the panel on. If the file does not go on, the panel goes back to the version before. "deadlock" or "lock timeout" = nothing changed: run the file again. Every gift that exists then counts as Android (`phone` gets 'android').
Proof in the cloud: offer on, 60 gifts, 12 asleep, then 0231, counts right, new asks right, the undo, counts right, 0231 again (task 4.2a). Way back: `undo-0231.sql` (one pool again, no member loses a gift). The gym panel goes back in the same hour, because the terms and the privacy notice name two pools.
The name of an iPhone request is proved on the live server (29 Dec 2026, 22:09 to 23:10, counts only): the iPhone app of the cloud tests sent 585 member calls, all with "Darwin" and "CFNetwork"; Android sent 2,588 with "okhttp"; 75 had no name (they count as Android).

**D15. No offer while Plus comes from a gym (30 Dec 2026).** "my app is set up with the gym membership ... and after updation I got the banner for getting the plus membership for life. That doesn't make sense." (Aakash, 30 Dec 2026, 13:40 IST) This replaces plus-for-life D9 for new gifts.
- `_plus_life_by_gym(account)`: a plan that runs or is booked, or a pass, by one of the two bridges of D3 (the sign-in first; it needs no coding of numbers), or a live row in `gym_staff` with the number of the account. The count of sleeping gifts (D3) keeps to plans that run today. Not known here, so they get the offer as before: a trainer or owner whose app account has no number or another number, and a member who joined while signed out and has no number in the account.
- The answer is `{ok, since, state "off", promise false}`. 0.89.0 knows it: no line (`lifeLineFor` needs "open" or "full"), no page (it needs a gift), and it asks again at each start, each finished workout, and when it comes to the front after 1 hour, or after 1 minute when 4 workouts count (`lifeAskDue`). So the gift comes by itself after the plan.
- It comes before the second-account way, the test number and the count.
- A gift that was not shown yet answers "off" too, not "given, do not show": 0.89.0 keeps `giftTold` for the second one and then never asks again, so its page would never open.
- With the offer off, no test number and no second account the answer is "off" anyway: the gyms are not looked at.
- Time: every open gym member's number is coded once for an account with a number (measured with 5,000: test 9b). From 20,000 gym members on: keep the code with the member (D4). The next app version waits 1 hour also with 4 workouts while the state is "off".
- The 7 extra days after a plan: the server says "plan ended" on day 1, so the gift can come then. The next app version holds the page back while the app has Plus from the gym, at most until the end of these 7 days: a gym that switched the lock off gives Plus with no end, and the page would never open.

## Source of truth and refresh

| Data | Truth | Read by |
| --- | --- | --- |
| Places, given gifts, switch, limit | `plus_life_offer` | the ask; HQ |
| Phone type of a gift | `member_plus_life.phone` | HQ count |
| Sleeping gifts | counted at the read, from `gym_members` and `crm_records` | the ask (when under 10 look free); HQ |
| The page's cards | HQ's public answer, kept 10 minutes | `plusCards` |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Android member, Android pool has places, iPhone pool full | line and celebration as planned | gets the gift |
| iPhone member, iPhone pool has places, Android pool full | nothing yet | gets the gift, kept quietly |
| Gift member with a running gym plan | gym Plus, as today | nothing to do |
| Member with a running gym plan or a pass, no gift | gym Plus; no line, no page, no word about the gift | nothing to do |
| That member after the plan ended, places free | the page, at the next ask of the app | gets the gift |
| Gym owner, desk, trainer in the member app | Plus from the gym; nothing about the gift | nothing to do |
| Visitor of "Get the app" whose gym uses MettleUp | "Does your gym use MettleUp? Then you have Plus from your gym while your plan runs." | - |
| Gift member whose gym plan ended | "MettleUp Plus, free for life" | nothing to do |
| Member, all places of the own pool in use | nothing, or one time "All 200 places ... are taken." | asks again by itself each day |
| Visitor on an iPhone, "Get the app", iPhone places free | "iPhone members get their own 200 places. Finish 4 workouts when the app is out." | - |
| Aakash in HQ | both pools | start or stop the offer for both |
| Gym owner, staff, trainer | nothing | - |

## Other side

| Action | Who must know | Their screen | Told by | Target |
| --- | --- | --- | --- | --- |
| A gift member joins a gym with a running plan | HQ | "asleep" goes up by 1 | the card | at the next opening of System |
| 180, 200, 380, 400 | Aakash | the card | phone alert, email | 600 seconds (180 and 380 wait for 08:00) |
| 30 free again | Aakash | the card | phone alert, email | 600 seconds (waits for 08:00) |
| He starts or stops the offer | visitors | the page's cards | - | 600 seconds |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `member_plus_life_ask` | app 0.89.0, Android and iPhone | still works: the app of 0.89.0 | `supabase/tests/0228_plus_for_life.sql`; `0231` test, asks from an Android phone and from an iPhone |
| `gym_members`, `gym_member_signins`, `gym_staff` (read only) | joining, check-in, panel sign-in | still works: a member with no gym | `0231` test, blocks 8a to 8c, 9b; with 0231 in: joining `0217_joining_is_safe.sql`, check-in `0208_checkin_by_location.sql`, panel sign-in `0034_signin_pin.sql` (all green in run 52801104633, 30 Dec 2026) |
| `plus_life_offer` row and rule | race test, access matrix | still works: two phones for one place | `scripts/ci/plus_life_race.sh`; the access matrix `supabase/tests/uat_access_matrix.sql` |
| `hq_plus_life` | HQ of 29 Dec (card, alarm, page status) | still works: the HQ of today with the new file | `0231` test, block 6; `deploy/hq/plusLife.test.mjs` |
| `hq_plus_life_set` | HQ switch and HQ log | still works: the switch and its log line | `0228` test, block 13 |
| `member_membership` rules (copied, not changed) | "My membership", gym Plus | still works: my membership | `supabase/tests/0055_pass_members.sql`, `0196_member_told_right.sql` |
| account deletion trigger | delete my account | still works: delete my account | `0228` test, block 12 |
| `plusLifeStatus.js`, `appLink.js` | "Get the app" on Android and computer | still works: the Android card on the page | `deploy/panel/appLink.test.mjs`, page pictures |
| `plusLifeAlarm.js`, the call budget in `worker.js` | the other HQ alarms and the pop-ups | still works: the other HQ alarms | `deploy/hq/plusLifeAlarm.test.mjs` |
| terms and privacy text | gym panel pages, app links | still works: the legal pages in English and Hindi | the copy check in Actions; the links of the app: `apps/mobile/test/shop/joinAgreement.test.ts` |

Read and not touched: `deploy/panel/helpArticles.js` (names no number of places), the app's words, `docs/legal/refund.body.html`.

## Android and iPhone

The server treats both the same. The iPhone app shows nothing about Plus until `IPHONE_PAYMENTS_LIVE` is on (plus-for-life D17).

## The server file (exact text for `supabase/migrations/0231_plus_gift_two_pools.sql`)

The file itself is the text; see `supabase/migrations/0231_plus_gift_two_pools.sql` in this branch.
