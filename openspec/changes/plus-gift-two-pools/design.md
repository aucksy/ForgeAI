# Design: two pools of 200 places for MettleUp Plus for life (F652, R-1409)

## Context (facts read from the code, main at 7afa33df5, 29 Dec 2026)

- 0228 is live since 29 Dec 2026, 20:04 IST: offer off, 0 taken, 0 gifts. `plus_life_offer` has one row (`places` 200, `taken`, `is_on`) and the rule `plus_life_never_over` (`taken <= places`). `member_plus_life` has `user_id`, `via`
  (`count` took a place; `number` and `test` did not), `given_at`, `shown_at`. It has no phone type.
- The app of 0.89.0 calls `member_plus_life_ask(p_workouts, p_shown)` and sends no phone type. iPhone members are counted too (plus-for-life D17).
- The phone reaches the server through `app.mettleup.fit/sb` (`deploy/panel/proxy.js`). `forwardHeaders` drops only cookies and Cloudflare's own headers, so the `user-agent` goes on. The gym server can read it with
  `current_setting('request.headers')` (used in 0011, 0026, 0178). React Native sets it itself: Android `okhttp/...`, iPhone `MettleUp/... CFNetwork/... Darwin/...`.
- `gym_members` has no link to a MettleUp account. The bridge is the coded number: `phone_backups.code` = `substr(encode(hmac('account:' || number, secret, 'sha256'), 'hex'), 1, 40)` (0143, 0145) with the secret in `phone_code_settings`.
- "My membership" (`member_membership`, 0055 and 0196) says when a gym plan runs: the member row is open, the number is on the gym's list one time, the first name is the same, and a sale covers today, or the person comes on a pass.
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
`user-agent` gains nothing: each pool has the same gift. The gift stays in its pool when the member changes the phone. `member_plus_life.phone` keeps it.

**D3. Asleep, counted at the ask.** No list and no job. `_plus_life_asleep(phone)` counts the gifts with `via = 'count'` of this pool whose account has a coded number that is also the number of an open gym member with a running plan.
`_plus_life_gym_plan(gym_members)` holds the same five conditions as `member_membership`: open member row (`left_at` empty) with a proved number (`phone_checked_at`), one live roster row with this number, the same first name, and a sale that covers today
and is not cancelled, or a pass. A plan that starts later, the 7 extra days after a plan, and staff Plus do not make a gift sleep: then the gift counts, which is the careful side.

**D4. It is counted only when it matters.** The ask counts the sleeping gifts only when fewer than 10 places look free. HQ always counts. The look codes one number for each open gym member; with 10,000 members it stays under 0.3 seconds
(measured in the test with made-up rows, task 1.3).

**D5. Waking up.** Nothing happens on the server: the count is made anew at each ask. The member keeps the gift row always, so the app shows Plus for life at once (plus-for-life D9: gym first, then gift). In use may then be over 200. No new gifts until it is under 200 again.

**D6. The limit.** `most` = 400 for each pool. At 400 given gifts the pool gives nothing more, also when gifts sleep. If the owner's answer is "no limit", the file writes `most int` with no default (empty), and the card has no "at most".
The rule `plus_life_never_over` becomes `taken <= most and iphone_taken <= most`.

**D7. The answers to the phone keep their form.** `given`, `open`, `full`, `off`, `since`, `promise`, `show`: the same names, for the pool of this phone. 0.89.0 needs no change. A phone that heard `full` asks again after 24 hours (plus-for-life D10), so a member with
4 workouts gets a place that came back at the next ask. The words "All 200 places for MettleUp Plus for life are taken." are true at the moment they show.

**D8. HQ's answer.** `hq_plus_life()` keeps `places`, `taken`, `on`, `changedAt`, so the HQ of 29 Dec still draws its card in the minutes before the new HQ is live. `places` = both pools together, `taken` = in use in both pools. New: `pools`, two rows
`{phone, places, given, most, asleep, inUse, free}`, Android first.

**D9. The HQ card** (title "Plus for life", the switch and its colours stay):
- "Android: 37 of 200 places in use, 163 free. 49 gifts given, at most 400."
- "iPhone: 3 of 200 places in use, 197 free. 3 gifts given, at most 400."
- Only when one or more sleep: "12 gifts sleep: these members have a running gym plan. Their places are free for others."
- State and buttons as today. The start question: "Start the offer? The next members with 4 workouts get MettleUp Plus for life: 200 places for Android and 200 for iPhone."
- An answer without `pools` (HQ live before the file): the present words of `places` and `taken`.

**D10. Alerts, for each pool.** Kept numbers: `alarm/plus-life-android` and `alarm/plus-life-iphone` in the store `BACKUP`; the old entry `alarm/plus-life` is not read any more (it was never written: the offer never ran). The first row that fits is sent:
| When | Told before | Subject | Text | At night |
| --- | --- | --- | --- | --- |
| given >= most | not "closed" | "Plus for life on Android: all 400 gifts are given" | "No new member on Android gets it any more. Take the offer out of the reel and the posts." | yes |
| free = 0 | not "full", not "closed" | "Plus for life on Android: all 200 places are in use" | "New members on Android do not get it now. Places come back when members join a gym. Change the reel and the posts." | yes |
| free >= 30 | "full" | "Plus for life on Android: 30 places are free again" | "You can put the offer back in the reel and the posts." | no |
| free <= 20 | nothing | "Plus for life on Android: 180 of 200 places are in use" | "20 places are left. Change the reel and the posts soon." | no |
| free >= 30 | "few" | nothing is sent; the note goes back to "nothing" | - | - |
The note holds one word: `few`, `full` or `closed`; no entry = nothing told. After "30 places are free again" the note is empty, so the next 180 and 200 are told again. The gap between 20 and 30 stops a row of alerts when members come and go.
Both numbers in the words come from the answer. No alert when the offer is off, only the state is not touched. An answer without `pools`: nothing is told.

**D11. The public answer for the page.** `GET /plus-life/status` answers `{open, iphone}`: `open` = the offer is on and 10 or more Android places are free (the page of R-1408 reads this name); `iphone` = the same for the iPhone pool. No numbers go out.
An answer without `pools`: `open` as today, `iphone` false. `plusCards` in `deploy/panel/appLink.js` takes `iphone` from this answer; the constant `PLUS_ON_IPHONE` goes away.

**D12. Privacy.** New kept fact: the phone type of the gift. New use: the coded number is compared with the coded numbers of gym members to count how many gifts sleep. The result is a number, never a name, and it is not kept. Terms 3a and privacy 4A say it before it is live.

**D13. A limit that stays.** A member who signs in with Google and never added the number to the account has no coded number. That gift never sleeps, so its place does not come back. The member loses nothing. The next app version could send the gym link; that is a later choice.
A member who deletes the account while the gift sleeps: the place counts as used (plus-for-life D4).

**D14. Order.** Database file → HQ → gym panel (page, terms, privacy). Before "Start the offer": then no iPhone gift stands in the Android pool. If the offer starts first, the gifts that exist at that moment count as Android (MAIN).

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
| Gift member whose gym plan ended | "MettleUp Plus, free for life" | nothing to do |
| Member, all places of the own pool in use | nothing, or one time "All 200 places ... are taken." | asks again by itself each day |
| Visitor on an iPhone, "Get the app", iPhone places free | "iPhone members get their own 200 places. Finish 4 workouts when the app is out." | - |
| Aakash in HQ | both pools | start or stop the offer for both |
| Gym owner, staff, trainer | nothing | - |

## Other side

| Action | Who must know | Their screen | Told by | Target |
| --- | --- | --- | --- | --- |
| A gift member joins a gym with a running plan | HQ | "asleep" goes up by 1 | the card | at the next opening of System |
| 180, 200, 400 | Aakash | the card | phone alert, email | 600 seconds (180 waits for 08:00) |
| 30 free again | Aakash | the card | phone alert, email | 600 seconds (waits for 08:00) |
| He starts or stops the offer | visitors | the page's cards | - | 600 seconds |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `member_plus_life_ask` | app 0.89.0, Android and iPhone | still works: the app of 0.89.0 | `supabase/tests/0228_plus_for_life.sql` |
| `plus_life_offer` row and rule | race test, access matrix | still works: two phones for one place | `scripts/ci/plus_life_race.sh` |
| `hq_plus_life` | HQ of 29 Dec (card, alarm, page status) | still works: the HQ of today with the new file | `0231` test, block 6; `deploy/hq/plusLife.test.mjs` |
| `hq_plus_life_set` | HQ switch and HQ log | still works: the switch and its log line | `0228` test, block 13 |
| `member_membership` rules (copied, not changed) | "My membership", gym Plus | still works: my membership | `supabase/tests/0055_pass_members.sql`, `0196_member_told_right.sql` |
| account deletion trigger | delete my account | still works: delete my account | `0228` test, block 12 |
| `plusLifeStatus.js`, `appLink.js` | "Get the app" on Android and computer | still works: the Android card on the page | `deploy/panel/appLink.test.mjs`, page pictures |
| `plusLifeAlarm.js` | the other HQ alarms in `worker.js` | still works: the other HQ alarms | `deploy/hq/plusLifeAlarm.test.mjs` |
| terms and privacy text | gym panel pages, app links | still works: the legal pages in English and Hindi | the copy check in Actions |

Read and not touched: `deploy/panel/helpArticles.js` (names no number of places), the app's words, `docs/legal/refund.body.html`.

## Android and iPhone

The server treats both the same. The iPhone app shows nothing about Plus until `IPHONE_PAYMENTS_LIVE` is on (plus-for-life D17).

## The server file (exact text for `supabase/migrations/0231_plus_gift_two_pools.sql`)

The file itself is the text; see `supabase/migrations/0231_plus_gift_two_pools.sql` in this branch.
