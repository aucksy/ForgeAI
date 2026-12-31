# Design: challenge-seen-in-app

"Answer" = what the server says in `member_board`. "Phone count" = the workouts on this phone inside the dates of the challenge, by the rule of `boardDays` (at least one working set, at most 3 a day, a day above 60,000 kg not at all).
"Free days" = the prize. "The end" = the end of the last day. "The deadline" = 12 noon on the day after the end: then the server fixes the winners (0236 D5). Both in India time, on each phone. "Step 2" = Admin's next database file (D10).
"Covered" = the membership answer of this phone has a running or booked membership whose last day is after the last day of the challenge. "Give" comes on the day after the end at the earliest, and needs a membership that ends on that day or later (0025, `_offer_plan`).
Three servers: **S0** = today. **S1** = with 0236 and 0237. **S2** = with step 2. The app is right with each of them; no key of S1 or S2 is needed. Only the noon is a fact of S1: so the version goes to the stores after 0236 is live (Order of going live).

## The promise, walked from day 1 to the end
The message of 30 December: "Get 7 days free when you log 12 workouts in a month." The challenge after the owner's "Replace": 12 workouts, 30 December to 29 January, 7 free days. The later one ("Easy start", 5 workouts, 2 free days) starts on 6 February (D10 row 2). The table walks the harder case, that it starts on 30 January. New app, S2. Words C1 to C15: table "Words".
| Day | Verified, covered | Not verified (also an unverified Fitpass member) | Fitpass or Cult only | Membership ended, or ends before 30 January | 0.87.0 and 0.89.0, first column |
| --- | --- | --- | --- | --- | --- |
| Until the owner replaces it | C2 with 3 free days: true for the challenge that runs. The message says 7: only "Replace" repairs that | C2b with 3 | C3 | C2b with 3 | The count, no word about a prize. **Missing** |
| Day of the replace, workouts since 30 Dec count | C2: "Do 7 more workouts and get 7 free days on your gym membership." | C2b: "Do 7 more workouts. The prize is 7 free days on a gym membership." | C3: "Do 7 more workouts to reach the goal." | C2b | **Missing** |
| 11 of 12 | C2: "Do 1 more workout and get ..." | C2b: "Do 1 more workout. The prize is ..." | C3 | C2b | **Missing** |
| Goal reached on 20 Jan | F3 after the workout, C5 on the card | F3 (second form), C6 with the button | F3 (third form), C14 | F3 (second form). Runs until 25 Jan: C5 with "a gym membership", then C8. Ended: C8 | "Show this screen at the desk". **Wrong** |
| 29 Jan, the last day | C5. Not sent: C4 with the noon | C6 | C14 | C8 | **Wrong** |
| 30 Jan, 00:00 to 12:00 | C9. Not sent: C4 with the noon | C6 | C14 | C8 | **Wrong** |
| 30 Jan, 12:00: "Easy start" runs | Two cards: C9 for the old one, C2 for the new one. Not sent in time: C10 for the old one | C6 and C2b | C14 for 7 days, and C3 | C8 and C2b | "0 of 5 workouts"; the 7 days are gone. **Missing**; with D10 row 2 the old one stays until 5 Feb |
| The owner taps Give | C11 and the message of today. M1 when the membership card shows that end date | After the verify: C9, then the same. A Fitpass member: C14 | - | After the renewal: C9, then the same | The message comes. Right |
| The owner taps Skip | C12, no message | The same | - | The same | Nothing |
| 14 days after Give | The card and M1 go. The end date stays | The same | - | The same | Right |
| 30 Jan, only 9 of 12 | C15 for 7 days beside the new one | C15 | C15 | C15 | The count until noon. Right |

The same walk with the other two servers, where it differs:
| Moment | S0 | S1 |
| --- | --- | --- |
| Fitpass or Cult only | C3 and C14 from the membership answer. In the first seconds, while no answer is known: C2b, a true sentence | As S2 |
| What is missing | From the membership answer | The same |
| New phone on 15 Jan, with 5 done | The gym's own number falls to what the new phone has, as today (0037, line 318). Nothing is promised | 5 stay (0236 D3) |
| 30 Jan before noon | The winners can be fixed earlier. No case: 0236 is live first | As S2 |
| 30 Jan, 12:00: the next one runs | The record of the phone (D4): C9, or C10, until 12 Feb | The same |
| Give, and Skip | C9 stays until 12 Feb: its words are true before and after both. The message and the end date tell the rest. No M1 | The same |
| 9 of 12, the next one runs | No card for the old one | The same |

A member who is not in the gym in the app sees nothing: the app does not know the person. The WhatsApp message must say "Join our gym in MettleUp first" (for MAIN and the video).
A member who joins the gym in the app on 20 January with workouts since 30 December on the phone: all count (31 days are sent), so the card shows the right number at the first look.

## Every pair of sources of one fact
| Fact | Source 1 | Source 2 | Who wins |
| --- | --- | --- | --- |
| The count | The answer | The phone count | The answer, when it came after the newest send and nothing waits to be sent. Else the higher one of the two, by the formula of D2 |
| Goal reached | The answer (`hit`) | This phone is at the goal | Only the answer says "You reached the goal". The phone alone says C4, C10 or F4, or C5 to C9 without that sentence |
| Free days | `prize` | `prizeDays`, and what this phone knows of the membership | `prize` when the key is there, also 0. Else D1 |
| "Your" or "a" gym membership | `mine.need` | The kept membership answer | Both must say yes: nothing is missing, and covered. Else "a gym membership", which is true for everybody |
| What is missing | `mine.need` | The kept membership answer | `mine` when the key is there. Else D3 |
| The challenge that ended | `earlier` | The record of this phone (D4) | `earlier` when the key is there, also when it is empty; then the record is deleted |
| New end date of the membership | The membership card | `mine.endsOn` | The membership card. M1 stands only when both are the same day. No other place writes a date |
| The gift line after a workout | The challenge | Plus for life | The challenge; the other one is not drawn and not noted as drawn (D7) |

## How it works
- **D1. Reading the answer** (`leaderboard.ts`). `BoardChallenge` gets `prizeKnown: boolean` and `mine: ChallengeMine | null`; `Board` gets `earlier: BoardChallenge[] | null` (null = the server has no such key) and `daysFrom: string | null`. `prizeDays` is: `prize` when it is a whole number of 0 or more (`prizeKnown` = true), else `prizeDays` as sent (`prizeKnown` = false). The cut at 60 goes.
  No upper limit for the goal, the free days or the length: a value above a limit would hide the challenge or say a wrong number. A `mine` with an unknown `state` is read as null. One bad entry in `earlier` is left out, the rest stays.
  **One rule for each sentence about free days,** on the card and after a workout: `prizeFor(c, membership, today)` gives the first row that fits.
  | Result | When | Words |
  | --- | --- | --- |
  | 'none' | `prizeDays` is 0; or `prizeKnown` is false and the person comes with a pass only: the membership answer is `ok`, has `pass`, no `current`, no `next`, and `lastEndedOn` is empty or before the first day of the challenge (the rule of 0236 D6) | No free days |
  | 'yours' | Nothing is missing (D3), and covered | "... on your gym membership" |
  | 'prize' | Everybody else: not verified, not on the list, membership ended or not covered, a personal training plan only, no membership answer known yet | "The prize is {d} on a gym membership." |

  A `current` with `ptSessions` never covers: "Give" leaves such plans out (0025, `_offer_plan`), and the answer does not say if a gym membership stands beside it. A `current` counts until its last day, also when the kept answer is old. `covers(membership, day)` holds this rule; the plan offer-counts-right-app uses it too. `readKeptMembership` is read at each draw of the card and after each save.
- **D2. One count** (new `challengeCount.ts`, pure).
  `countIn(rows, c, today)`: rows of `getLiftedTotalsBetween`, day from `startsOn` to the earlier one of `endsOn` and today; through `boardDays` with its new optional third value `from`, so the rule stands in one place. Workouts: the sum of `w`. Kg: the sum of `kg`. Each row gets `endedAt` (one more field of `LiftedTotals`, from `workout_sessions.ended_at`).
  **own = max(phone count, the gym's number + new - gone).** `cut` = the start of the newest good send of this phone before the answer; without one, the moment of the answer. `new` = `countIn` of all rows minus `countIn` of the rows that ended at or before `cut`. `gone` = how much `countIn` of those older rows fell since the answer came (`phoneAt` holds the number of that moment), never below 0.
  Workouts that a backup or an import brings have an old end time, so they raise only the phone count.
  | Example, goal 12 | Phone count | Gym + new - gone | Shown |
  | --- | --- | --- | --- |
  | New phone, the gym has 9; one workout without internet | 1 | 9 + 1 - 0 | 10 |
  | New phone, the gym has 9; the backup brings the 9 back | 9 | 9 + 0 - 0 | 9 |
  | After that one workout without internet | 10 | 9 + 1 - 0 | 10, never 19 |
  | The gym has 9; one is deleted without internet, then one is done | 8, then 9 | 9 + 0 - 1, then 9 + 1 - 1 | 8, then 9 |

  `challengeValue(...)`: the answer's `myValue` when (a) the challenge counts visits, or (b) it has ended and nothing waits to be sent, or (c) the phone holds the sample data, or (d) nothing waits to be sent and the answer came after the newest good send. In all other cases: own.
- **D3. The card** (`ChallengeCard.tsx`, words in the new `challengeWords.ts`). From top to bottom: the title; the progress ("5 of 12 workouts"); the note about kg (as today, only while it runs); the bar; the sentences of the first state that fits; the button of C6 or C10; the present offline line.
  "At the goal" = `hit`; or own is at the goal, nothing waits to be sent, and the answer of the gym did not come yet (also a record with `inTime`, D4). Without `hit` the sentence "You reached the goal." is left out in C5 to C9 and C14: the progress says "12 of 12 workouts".
  | State, the first that fits | Words |
  | --- | --- |
  | The first day is still to come | C1 |
  | Not `hit`, own is at the goal, something waits to be sent, before the deadline | C4; from the last day on its second form, with the noon |
  | Not `hit`, own is at the goal, the deadline has passed, there are free days (not 'none'), and it is no record with `inTime` | C10 |
  | `mine.state` = added | C11 |
  | `mine.state` = none: why = skipped / same | C12 / C13 |
  | At the goal, 'none' (D1) | C14 |
  | At the goal, something is missing: verify / desk / renew | C6 / C7 / C8 |
  | At the goal, before the end | C5 |
  | At the goal, after the end | C9 |
  | After the end | C15 alone: from here nothing asks for more workouts |
  | 'yours' / 'prize' / 'none' | C2 / C2b / C3 |

  **What is missing, without `mine`** (S0, S1): `missingFrom(membership, firstDay)`, from the membership answer of this phone.
  | Membership answer | Missing |
  | --- | --- |
  | NO_PHONE | verify |
  | NOT_ON_ROSTER, GYM_NOT_ONLINE, NAME_MISMATCH, SHARED_NUMBER | desk; C7 has its own true sentence for each |
  | `ok`, no `current`, no `next`, and: no `pass`, or a `pass` and `lastEndedOn` on `firstDay` or later | renew |
  | `ok` with a `pass` only; with a `current` or a `next`; no answer known | nothing |

  With `mine` (S2) `need` decides, and the membership answer only picks the sentence of C7 and C8; when it does not name one, C7 has its general sentence. C8 has two forms: `lastEndedOn` known = "Renew it ..."; not known = the form for a person who never had a membership here.
  The button of C6 is the quiet `NamedGhost` "Verify with WhatsApp" to `/verify-gym?from=gym`: the big button for the same step stands on the membership card right above it. The button of C10 is the `NamedGhost` "Message your gym" to `/shop/message`, shown when `messageSides(...)` has 'gym', the test of `GymTalkRow.tsx`. Without that page C10 names the front desk.
  The whole card is one element for the screen reader, the button is its own.
  **Under 18:** while the hold is on (`under18Held()`; also in the first moment of a start, until the age is read) there is no card, no line, no read and no record. `setUnder18Hold` tells `useGymChallenge`, so the card comes by itself when the age is fine. `forgetChallenge()` runs only where the answer is "under 18": `runTermsCheck` and `afterUnder18Confirmed`.
  A paused gym refuses the sends, so C4 stays until the gym is on again, and after the deadline C10 says it (known limit).
  **The switch of the packs** (`PLAN_GATE_ON`, off today) hides the card and the kept record of a gym without the ranking pack. Before anybody switches it on: a challenge that runs or waits for "Give" must stay to its end, else a gym that changes its pack breaks a promise. This stands as a condition in the row of that switch; nothing is built for it here.
- **D4. After the end.** With `earlier` (S2): one card for each entry, newest first, above the card of `challenge`. At most 2.
  Without the key: this phone keeps the ended challenge itself. When a new answer has another challenge or none, the kept one has ended, `prizeFor` is not 'none', and it had `hit` or own is at the goal, it goes into the record `ended`. It shows as a card above the other one, until 14 days after its `endsOn`: C9 (or C6 to C8) with `hit` or `inTime`, else C10. A challenge that disappears before its end was cancelled or replaced: no record.
  `inTime` = a good send that began before the deadline carried enough for the goal. It is noted at that send. So the record stands also when the app was closed before the winning answer came.
  C9 is true before and after "Give" and "Skip", because S0 and S1 never tell this phone what the owner did. The message of today and the new end date do.
- **D5. No workout is lost on the way.** The server drops a send that comes less than 15 seconds after another one with the same name switch, and answers `ok` (0037, 0236). Repair in the app, for each server (`leaderboardPush.ts`):
  New record on the phone `forgeai-board-sent`: `{memberKey, at, owed, from}`; `at` = when the newest send ended, good or not. `owed` = a workout was saved, changed or deleted, and no good send began after it. `from` = the first day of the newest good send.
  No record (the first start of the new version, a new phone) counts as `owed: true`.
  1. The trigger 'workout' writes `owed: true` before anything else.
  2. A send never begins less than 16 seconds after `at`: it waits for the rest, and reads the days after the wait. An `at` in the future (the clock was corrected) counts as long ago. The wait stands before `inFlight`, and all triggers share one wait. When it is over and nothing is owed any more, nothing goes.
  3. Only the trigger 'setting' does not wait, also while another one waits: the server takes a changed name switch at once. That send carries the newest days too.
  4. A good send that began after the newest 'workout' trigger writes `owed: false` and `from`.
  5. While `owed` is true, the moments start, active and focus do not wait for the 10 minutes. After a failed send their 1 minute stays.
  6. 'internet is back' while the app is open is one more moment (new trigger 'online' from a `NetInfo` listener in `phoneSync.ts`), only when `owed` is true. It skips the 1 minute and the 10 minutes, and keeps the 16 seconds.
  7. An answer whose `daysFrom` is before `from` writes `owed: true` and sends again: so the older days of a long challenge go at the first look, not 10 minutes later.
  8. In `pushBoardLater` the shares with gym mates and the busy machines wait for this send today. They stop waiting: the send of the day totals runs beside them. Else the 16 seconds would hold them too, and a closed app would lose them.
  Another gym (another `memberKey`): the record is not used, and is written new.
- **D6. The days that are sent.** Without `daysFrom` in the newest answer: today-30 to today, as now, never more (S0 and S1 refuse more than 40 days, and nothing would count). With `daysFrom` = D: from the earlier one of D and today-30, never before today-366, and the call carries `p_from` = that first day. Only days with a workout are in the list, so a year is about 200 lines, 8 KB.
  When a call with `p_from` comes back as "no such function" (the server went back a step): at once one more call without `p_from` with 31 days, and `daysFrom` is forgotten. Today that answer would stop all sends until the next start.
  Android and iPhone the same. The name switch and everything else of the send stay.
- **D7. The line after a workout** (new `ChallengeFinishLine.tsx`, on `session/finish.tsx` in the place of the line of Plus for life, same style, testID `challenge-line`).
  When: this workout made the phone count of the challenge higher (count with and without it), the measure is workouts or kg, the first day is not in the future, the deadline has not passed, no hold, no sample data, the kept answer is not older than 48 hours (`FRESH.gymFacts`), and the goal was not reached before this workout.
  1. The number is own (D2), drawn as soon as the page has the workout. Under the goal: F1 with the form of `prizeFor`, or F2. After the end (a workout of the last day that is finished after midnight) always F2: it asks for nothing. The server's answer changes the number only when it differs.
  2. At the goal: first only the sentence "You did 12 of 12 workouts in the gym challenge." Then, when the answer says `hit`: F3 takes its place. When the send failed, or is not confirmed after 25 seconds (16 seconds of D5 and one slow call): the second sentence of F4 joins it, from the last day on with the noon. When the send was good and only the answer is missing, the first sentence stays alone. An answer after that still brings F3.
  3. **One gift line only.** The page asks the challenge first. Its reading takes at most 1 second; a failure counts as "no line". Only when the challenge has no line, the present code for Plus for life runs; so `lifeLineDrawn` is not called for a line that nobody saw. The workout offer has no line on this page today. The page "MettleUp Plus is yours." comes as before.
  Not on the page: a past workout that is typed in, an import, a workout that only the watch saved. They have no such page; the card counts them.
- **D8. The membership card.** M1 is one more small line, the first of its lines, when: an entry of `challenge` or `earlier` has `mine.state` = added, `givenAt` is less than 14 days ago, and `mine.endsOn` is the very day that the card shows as its end: the answer is `ok` without `pass`, and `current.endsOn` is that day. "Give" adds the days to the membership that ends last (0025, `_offer_plan`: lines 172 to 185). So with a booked renewal, a pass or a mark by hand the date on the card did not change: there is no sentence, and C11 on the challenge card says it. No date of its own: the date stands in the card.
- **D9. The place, and landing without the feed.** The card stands under `MembershipCard` in "My gym" (gym-feed D3.1). `LeaderboardCard.tsx` loses its challenge block, so the challenge stands in one place, also when the feed comes in a later version. Task 3.1 of gym-feed is done here and is taken out there. When the feed is not in the next version, MAIN says so, and the branch is made from main with `ChallengeCard.tsx` taken from lab/gym-feed-2; `ShopScreen.tsx` has the card at the same place.
  The card reports to the gate of the Gym tab (`gymReady.ts`, key `challenge`) after its first answer, or at once when a kept answer is there. The gate has its limit of today.
- **D10. What the server must give.** Admin builds it; Mobile puts this table on the board. In the examples Riya has 12 of 12 on 20 January 2027 in "12 workouts in a month" (30 December to 29 January, 7 free days), and her membership ends on 26 February.
  | # | When | Where | Name | Type and rule | Example | Without it the app |
  | --- | --- | --- | --- | --- | --- | --- |
  | 1 | In 0236, before it goes live | `member_board_push` | - | A send inside 15 seconds is ignored only when its days are the same as the kept ones. Else it is taken. Helps 0.87.0 and 0.89.0 | 9 Jan, 18:40:00: a send with 5 workouts. 18:40:08: a send with 6. Now the gym keeps 5 and says ok; then it has 6 | waits 16 seconds itself (D5) |
  | 2 | In 0237, before the owner taps "Replace" | `owner_replace_challenge` and the panel's box | `do: 'move'` | The first day of a moved challenge = the last day before it + 8 days (now + 1), same length; the next one in the way again + 8. The panel shows these days, and "Cancel the later challenge" is picked first. Why: `member_board` shows an ended challenge for 7 days, and only when no other one runs | The new one ends on 29 Jan. "Easy start" (22 Jan to 4 Feb, 14 days) moves to 6 Feb to 19 Feb. Riya with 0.89.0 reads her result until 5 Feb. With + 1 it is gone on 30 Jan at noon | keeps the ended one itself (D4) |
  | 3 | 0237 (is there) | `member_board.challenge.prize` | - | whole number 0 to 365; 0 = pass member or no prize | Riya: 7. Arjun, Fitpass only: 0. A challenge with 100 free days: `prize` 100, `prizeDays` 0 | uses `prizeDays` and the membership |
  | 4 | Step 2 | `member_board.challenge.mine` | `{state: 'running'|'waiting'|'added'|'none', why: null|'skipped'|'same'|'pass', days: int, endsOn: 'YYYY-MM-DD'|null, givenAt: epoch ms|null, need: null|'verify'|'desk'|'renew'}` | The rules under this table | Riya on 25 Jan: running, days 7, need null. 30 Jan 12:05: waiting. Give on 31 Jan 10:00: added, days 7, endsOn '2027-03-05', givenAt 1801369800000. Arjun, on each day: none, why 'pass', days 0 | C9, and the membership answer |
  | 5 | Step 2 | `member_board.earlier` | list of 0 to 2, same form as `challenge` with `prize` and `mine`, newest end first | Never the one in `challenge`, never a cancelled one. (a) this person's state is waiting and the end is at most 60 days ago; (b) added at most 14 days ago; (c) ended at most 7 days ago and this person has at least one workout or visit in it | 30 Jan 13:00, "Easy start" runs: one entry for Riya. She waits: until 30 Mar. Given on 31 Jan: until 14 Feb. Skipped, or 9 of 12: until 5 Feb | its own record |
  | 6 | Step 2 | `member_board.daysFrom` | 'YYYY-MM-DD' | The first day of the running or not settled challenge that counts workouts or kg, never later than today-30, never before today-366. Always sent. A new value needs no call from the server: the app compares it with the first day of its newest good send and sends again (D5.7) | A challenge 30 Dec 2026 to 29 Jun 2027. On 20 May the answer says '2026-12-30'. A phone that sent from 20 Apr sets `owed` and sends all days since 30 Dec. No challenge: '2027-04-20' | sends 31 days |
  | 7 | Step 2 | `member_board_push` | new value `p_from date default null` | With it: all that 0236 does from today-30 on, it does from `p_from` on (never before today-366), with at most 400 days in the list. So days without a kept number are replaced. A day with `kept_workouts` is never deleted and never goes under it; the kept number goes when the phone sends as many workouts for that day. Without it: exactly as 0236. One function, not two with the same name | 10 Mar 2027: Riya's new phone. The gym has 40 workouts of 30 Dec to 9 Mar as kept numbers. The phone sends `p_from` '2026-12-30' and one day, 10 Mar with 1. The gym has 41, not 1 | never sends it |
  | 8 | Step 2 | `gym_challenges`, `_board_cleanup` | - | Length 7 to 366 days. The days of a member are kept until 62 days after the end of the newest challenge they are in | A challenge 30 Dec 2026 to 29 Jun 2027: its days go on 30 Aug 2027, not from 2 Mar on | - |
  | 9 | Step 2 | privacy notice, English and Hindi, `data-flows.json` | - | "each day of the last 31 days" gets "or, while your gym runs a longer challenge, each day since its first day", and "62 days" gets "or until 62 days after a longer challenge has ended" | - | - |

  **Row 4, the first rule that fits.** The line = the best line of all entries of the person (`_challenge_entries`): added, then waiting, then none. `can` = the answer of `_challenge_line`, or of `_challenge_can_add` when there is no line.
  1. The challenge has no free days: none, why null, days 0.
  2. Line `added`: added; `days` = reward_days, `endsOn` = new_end (null for a mark by hand), `givenAt` = given_at.
  3. `can` = pass: none, why 'pass', days 0. With and without a line, before and after the end. When the person buys a membership, `can` is ok and the next rules fit.
  4. `can` = same, or line `none` with reason same_person: none, why 'same'.
  5. The winners are not fixed yet: running.
  6. Line `confirm`; `pending` (a paused gym: the owner tapped Give, the days come when the gym is on again); or `by_hand` with reason no_plan or no_match: waiting.
  7. Line `none` with reason skipped: none, why 'skipped'. All others (`by_hand` with left, no line): none, why null.
  `need`, in each state: `can` no_plan = 'renew'; no_match = 'verify' when `_offer_identity` says NO_PHONE, else 'desk'; all others null. Example: Meera, not verified, 12 of 12: 25 Jan running with need 'verify'; 31 Jan waiting with need 'verify'; she verifies on 1 Feb: waiting, need null.

  The numbers of the workout offer (365 and 366) and the visit of 7 days stand in the plan offer-counts-right-app.
- **D11. Plus for life on "Your plan"** (`plus.tsx`, under the card of the plan, over the prices; testID `plus-life-open`). P1 shows when `lifeOpenLine` (new, pure, in `plusForLife.ts`) says so: the kept answer is of this account, says open and promise, and is less than 24 hours old; `access.why` is not gym, staff, gift or off (off = iPhone without Plus); not bought for life; 0 to 3 workouts count. It uses the same tests as `lifeLineFor`, moved into one helper `lifeOpen`, so the page and the line after a workout can never say two things. No new call: the page reads what the app start asked. A person who pays monthly reads it too: it is true and saves money. The line goes when the last place is taken, at the next answer.
- **D12. Dates.** `challengeDay(iso, c, today)`: "29 Jan", with the year when the end is in another year than today or the challenge is longer than 60 days: "29 Jan 2027". In a sentence with "after" or "noon": the long form "29 January", same rule. New pure `longDay(iso, withYear)` in `lib/date.ts`.
  To come, running, last day, ended, deadline passed: `challengeTime(c, now)` in `challengeWords.ts`, in India time, as the server. The day of a workout is the phone's day, as today.
- **D13. What the phone keeps** (new `challengeKept.ts`): `forgeai-challenge-kept` = `{memberId, at, cut, phoneAt, inTime, challenge, earlier, daysFrom, ended}` in the form of the server, checked again when it is read. No names of other members and no ranking. `CHALLENGE_STORAGE_KEYS` holds this key and `forgeai-board-sent`. `forgetChallenge()` deletes both, in `forgetBoardChoice()` of `gymActions.ts`: leaving, changing the gym and being removed by the gym all pass there. Erase and the under-18 delete have their own place. A late answer of the old gym never writes it back: the write asks `stillMine` of `gymJob.ts` first. The backup of the MettleUp account does not carry them.
  The card reads the kept answer first. It shows it, with the present line `keptLine` ("No internet. As of ..."), while no answer comes. There is no age limit for the card, because the line says the age and the count comes from the phone; the end rules of D3 and D4 work with the phone's date. The line after a workout has the limit of 48 hours: after that the gym may have replaced the challenge.
  New reads: `readBoard` also after a good send of start, active and workout. That is one call more per app start and per workout. `useGymChallenge` (small store) gives the same answer to the card, the membership card and the page after a workout.
- **D14. The versions of today.** Read in the tags. The challenge never disappears and nothing crashes.
  | Challenge | 0.87.0 and 0.89.0 say | What is not good |
  | --- | --- | --- |
  | 2 or 6 months | "5 of 60 workouts · ends 28 Feb" | No year. They send 31 days; the server of step 2 keeps the older ones, so a member who opens the app one time in 31 days is counted in full |
  | 12 months | "5 of 144 workouts · ends 29 Dec" on 30 December | Reads as if it ended one day ago. The panel should tell the owner (Admin, step 2): "Members with an older app do not see the year." |
  | 100 free days | "You hit the goal. Show this screen at the desk." with no number (0237 sends 0) | No number |
  | 200 workouts | "5 of 200 workouts" | Nothing |
  | Not opened for more than 31 days | The days before that are missing | After the update to the new version the whole time is sent, and they count |

## Words
Written with the rules of member-words (Gemini has no credits; a fresh reader gets them alone, task 7.2). {n} = still to do, {d} = "7 free days" or "1 free day", {day} = D12. Workouts, visits and kg each have their own verb. The numbers use the present `groupInt`; kg in lb for a member who counts in lb.
| No. | Words |
| --- | --- |
| Progress | {v} of {goal} workouts / visits / kg. Goal 1: "0 of 1 workout" |
| C1 | The challenge starts on {day}. |
| C2 | Do {n} more workouts and get {d} on your gym membership. The challenge ends on {day}. (1: Do 1 more workout and get ... / visits: Make {n} more visits and get ... / kg: Lift {n} kg more and get ...) |
| C2b | Do {n} more workouts. The prize is {d} on a gym membership. The challenge ends on {day}. (Do 1 more workout. / Make {n} more visits. / Lift {n} kg more.) |
| C3 | Do {n} more workouts to reach the goal. The challenge ends on {day}. (Make {n} more visits ... / Lift {n} kg more ...) |
| C4 | Your gym does not have all your workouts yet. Keep MettleUp open with internet, so that they count. / From the last day on: Your gym does not have all your workouts yet. Keep MettleUp open with internet before 12 noon on {long day after the end}, so that they count. |
| C5 | You reached the goal. The prize is {d} on your gym membership. Your gym decides after {long day}. You get a message when the days are added. ('prize': on a gym membership / 1 day: when the day is added) |
| C6 | You reached the goal. The prize is {d} on a gym membership. Verify your number with WhatsApp, so that your gym knows who you are. Button: Verify with WhatsApp |
| C7 | You reached the goal. The prize is {d} on a gym membership. Then one of: NOT_ON_ROSTER: Your gym does not have your number on its list yet. Ask the front desk to add it. / NAME_MISMATCH: Your gym's list has another name for your number. Ask the front desk to correct it. / SHARED_NUMBER: More than one member of your gym has your number. Ask the front desk to give each person their own. / GYM_NOT_ONLINE: Your gym does not keep its member list in MettleUp yet. Ask at the front desk how you get the prize. / General: Ask the front desk to look for you on its list. |
| C8 | You reached the goal. The prize is {d} on a gym membership. Your membership has ended. Renew it, so that your gym can add them. (1 day: add it) / No membership before: You reached the goal. The prize is {d} on a gym membership. Ask at the front desk how to get a membership. |
| C9 | You reached the goal. The prize is {d} on your gym membership. Your gym decides about it after the challenge. You get a message when the days are added. ('prize': on a gym membership / 1 day: when the day is added) |
| C10 | Your gym did not get all your workouts before 12 noon on {long day after the end}. Then: Write to your gym about it. Button: Message your gym / Without that page: Ask at the front desk about it. |
| C11 | You reached the goal. Your gym added your {d} to your membership. |
| C12 | You reached the goal. Your gym did not add free days. Ask at the front desk if you have a question. |
| C13 | You reached the goal. You got the free days of this challenge already. |
| C14 | You reached the goal. |
| C15 | The challenge ended on {day}. |
| F1 | You did {v} of {goal} workouts in the gym challenge. Do {n} more and get {d} on your gym membership. / 'prize': You did {v} of {goal} workouts in the gym challenge. Do {n} more. The prize is {d} on a gym membership. (kg: You lifted {v} of {goal} kg in the gym challenge. Lift {n} kg more ...) |
| F2 | You did {v} of {goal} workouts in the gym challenge. |
| F3 | You reached the goal of the gym challenge. The prize is {d} on your gym membership. Your gym decides after {long day}. / 'prize': You reached the goal of the gym challenge. The prize is {d} on a gym membership. Open Gym, then My gym, to see what to do next. / 'none': only the first sentence. |
| F4 | You did {goal} of {goal} workouts in the gym challenge. Open MettleUp when you have internet, so that your gym gets this workout. / From the last day on: ... Open MettleUp with internet before 12 noon on {long day after the end}, so that your gym gets this workout. |
| M1 | The end date includes your {d} from the gym challenge. |
| P1 | You did {n} of 4 workouts. Do {4-n} more and MettleUp Plus is yours, free for life. This offer is for the first 200 members. (0 done: Do 4 workouts and MettleUp Plus is yours, free for life. ...) |
| Ended states C5 to C14 | when the challenge has ended, C15 stands before them as its own line |
| What's new | Your gym's challenge now shows how many workouts you still need, and what the prize is. Open Gym, then My gym. Button: Open My gym |

## Who sees what
| Who | Card | After a workout | Can do | Why |
| --- | --- | --- | --- | --- |
| Verified, covered | C2, C5, C9, C11 | F1, F3 | Train | The promise is for this person |
| Not verified | C2b, then C6 | F1, F3 ('prize') | Verify | The gym does not know who it is. It can be a pass member |
| Verified, but not on the list, other name, shared number, or a gym without a list | C2b, then C7 | the same | Ask the desk | A second verify does not help |
| Membership ended or none; a pass member whose membership ended during the challenge | C2b, then C8 | the same | Renew, ask the desk | Days need a membership |
| Membership ends before the winners are fixed; personal training plan only | C2b, then C5 or C9 with "a gym membership" | the same | Train, renew | "Give" may find no membership |
| Fitpass or Cult, no membership | C3, C14 | F2, F3 ('none') | Train | Never a promise that nobody can keep |
| Fitpass or Cult and a membership | As the first row; M1 never, that card shows no end date | As the first row | - | The days go on the membership |
| Two phones | Both show the same number after a look with internet | own (D2) | - | The server counts the person |
| New phone, from S1 on | The number of before | the same | - | own (D2), and the kept numbers of 0236. On S0 the gym's number falls, as today |
| Workouts that came after the deadline | C10 | No line | Write to the gym, ask the desk | Only the gym can still decide |
| No internet | The kept challenge, own, `keptLine` | F1; at the goal F4 | Open the app with internet | The gym does not have it yet |
| Offline for more than 48 hours | The same | No line | - | The gym may have changed the challenge |
| In a gym without a challenge, a gym without the ranking pack, or in no gym | No card, no call | No line | - | Nothing to say |
| Left the gym | Nothing, the kept record is gone | No line | - | - |
| Under-18 hold | No card | No line | - | Nothing goes to the gym, so nothing is promised |
| Sample data on the phone | The answer | No line | - | Not real workouts |
| Signed out, but in the gym | As their row above | the same | - | The gym's key is enough, as today |
| Place for Plus for life open | - | The present line, when the challenge has none | - | One gift at a time |

## Other side
| When this happens | Who must know | What they see | How they are told | How fast |
| --- | --- | --- | --- | --- |
| A workout is saved | The owner | The list on Challenges | Not told, reads it | 20 seconds with internet; else at the next opening with internet |
| A workout is deleted | Owner and member | Both numbers go down | - | The same |
| The goal is reached | The member | F3, C5 | The page after the workout | About 3 seconds; up to 25 |
| The winners are fixed | The owner | Admin's alert, Today | Alert | 12:00 to 12:10 the next day |
| Give, Skip, a mark by hand | The member | C11, C12; M1 when the card shows that date. S0, S1: C9 stays | The message of today after Give; nothing after Skip and after a mark by hand | Message 60 seconds; the card when "My gym" opens, or at the next look of the app |
| Workouts come after the deadline | The member, then the owner | C10 | The card; the member writes or asks | At the next look |
| Replace or cancel | Members | The new card, no old one | The message of today | At the next look, 10 minutes in use |
| The member verifies or renews | The owner | "Give" comes back (F673) | Line on Today | 60 seconds |
| A server without the new keys | - | S0 and S1 rows | - | - |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
| --- | --- | --- | --- |
| `volumeService.ts` (`getLiftedTotalsBetween`, one more field) | The day totals; the volume charts read the same rows | still works: day totals (the volume charts too) | leaderboard.test.ts, the present volume tests |
| `leaderboardPush.ts` (16 seconds, owed) | The name switch; the numbers of the ranking; the panel's list | still works: the name switch; still works: day totals (ranking and the panel's list) | leaderboardPush.test.ts, boardNameChoice.test.ts; 0037 database test |
| `phoneSync.ts` `pushBoardLater` | Shares with gym mates; busy machines: both wait for the send of the day totals today | still works: shares and busy machines after a workout | f675-push.test.ts, present mateShare and machineBusy tests |
| `leaderboard.ts` (`boardDays`, `challengeFrom`) | The two lists of the ranking; the sample of the feed | still works: the ranking lists | leaderboard.test.ts, the picture flow lab-gym-feed.yaml with the feed's sample |
| `leaderboardSync.ts` (`readBoard`, `peekChallenge`) | The QR offer after a workout (`nearHooks.ts`: the visit challenge in its words); Settings row "What my gym can see" | still works: the QR offer names a visit challenge; still works: the Settings row "What my gym can see" | drawnNearOffer.test.ts, leaderboardSync.test.ts |
| `LeaderboardCard.tsx` without the challenge | Tab "Ranking" on main until the feed lands | still works: the ranking lists | leaderboardCardWords.test.ts, uat-leaderboard-kg.yaml, ios-leaderboard-kg.yaml |
| `MembershipCard.tsx`, one line | Settings, Your gym (the same card); verify, desk, renew | still works: the membership card (My gym and Settings, Your gym; the buttons verify, ask the desk, renew) | present membership tests; uat-1a-more.yaml |
| `session/finish.tsx`, the place of the line | Plus for life; feed line; saved visit; QR offer; routine card | still works: Plus for life after a workout; still works: the page after a workout (feed line, saved visit, QR offer, routine card) | finishFlow.test.ts, f438FinishCopy.test.ts, the present plusForLife tests, .maestro/ios/plus-gift-quiet.yaml |
| `plus.tsx`, one line | The page of plus-meets-gym (F674) | still works: Your plan (the page as plus-meets-gym makes it) | tests of F674 (`r674-*`), present planWords tests |
| `eraseDevice.ts`, `forgetBoardChoice` | Join, change, leave, removed by the gym, erase, delete the account | still works: leave and erase (join, change, removed by the gym, delete the account) | offerErase.test.ts, slowGymStop.test.ts |
| Old gym answers on the phone | The rule of R-763 | still works: old gym facts (the rule of R-763) | d24Freshness.test.ts, with `challengeKept.ts` in its list and the reason of D13 |
| `member_board`, `member_board_push` | 0.87.0, 0.89.0 | still works: old versions | database tests of 0037, 0223, 0236, 0237 (Admin) |

Source of truth: the server for who wins and for free days; the phone's own workouts for the count until the gym has them; the membership answer for the end date. Refresh: "My gym" opens, pull down, back in the app, internet is back, a workout is saved.
Android and iPhone: the same code and words. Only P1 is not on an iPhone while Plus is off there.

## Pictures for the owner (cloud, branch lab/f675-design, dark, 360 x 800, text 1.0)
Made with the test link `mettleup://qa-challenge?state=<name>&to=<gym|finish|plan>` (test builds only, the same guard as `qa-plan.tsx`), sample answers in `challengeQaSample.ts`. The card always with the real membership card above it.
1 running 5 of 12. 2 one more. 3 goal reached. 4 not verified, with the button. 5 not on the list. 6 membership ended. 7 pass, running. 8 pass, reached. 9 ended and waiting, with the next challenge under it. 10 days added, with M1 above. 11 ended with 9 of 12. 12 no internet. 13 not sent yet. 14 visits. 15 kg. 16 twelve months with the year, 100 free days, 200 workouts. 17 after a workout, 6 of 12. 18 goal reached after a workout. 19 at the goal without internet. 20 after a workout, pass. 21 "Your plan" with 2 of 4. 22 not verified, running, 5 of 12. 23 workouts came too late, with the button "Message your gym".
Pictures 1, 9, 10, 17 and 18 also at his text size 1.3 (the present picture script sets it). No other text size.
Design call: no new page; one card with more words, one line in a present place. A board is still made, because he agreed to the feed's card with the old words.

## Order of going live
1. Admin: 0236 with D10 row 1, 0237 with D10 row 2, the panel. The owner replaces the challenge. 2. The app version (his "release"), after 0236 is live, because the words name its noon. 3. Admin's step 2, before any gym may make a challenge longer than 31 days; the panel offers the longer time only when the server answers that it can.
Way back of step 2: `earlier`, `mine`, `daysFrom` and `p_from` go, and the app works as with S1 (D6, last part). The app version does not wait for step 2.
