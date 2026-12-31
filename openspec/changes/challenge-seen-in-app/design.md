# Design: challenge-seen-in-app

"Answer" = what the server says in `member_board`. "Phone count" = the workouts on this phone inside the dates of the challenge, by the rule of `boardDays` (at least one working set, at most 3 a day, a day above 60,000 kg not at all).
"Free days" = the prize. "Settled" = the server has fixed the winners: at the first look after the end with the server of today, at 12 noon on the day after the end with 0236. "Step 2" = Admin's next database file (D10).
Three servers: **S0** = today. **S1** = with 0236 and 0237. **S2** = with step 2. The app is right with each of them; no key of S1 or S2 is needed.

## The promise, walked from day 1 to the end
The message of 30 December: "Get 7 days free when you log 12 workouts in a month." The challenge after the owner's "Replace": 12 workouts, 30 December to 29 January, 7 free days. The later one ("Easy start", 5 workouts, 2 free days) moves to 30 January. New app, S2. Words C1 to C16: table "Words".
| Day | Verified, membership runs | Not verified | Fitpass or Cult only | Membership ended | 0.87.0 and 0.89.0, first column |
| --- | --- | --- | --- | --- | --- |
| Until the owner replaces it | C2 with 3 free days: true for the challenge that runs. The message says 7: only "Replace" repairs that | The same | C3 | C2 | The count, no word about a prize. **Missing** |
| Day of the replace, workouts since 30 Dec count | C2: "Do 7 more workouts and get 7 free days on your gym membership." | The same: true, the days go on a membership | C3: "Do 7 more workouts to reach the goal." | C2 | **Missing** |
| 5 of 12 | C2, "The challenge ends on 29 Jan 2027." | C2 | C3 | C2 | **Missing** |
| 11 of 12 | C2: "Do 1 more workout ..." | C2 | C3 | C2 | **Missing** |
| Goal reached on 20 Jan | F3 after the workout, C5 on the card | C6 with the button | C14 | C8 | "Show this screen at the desk". **Wrong** |
| 29 Jan, the end | C5 | C6 | C14 | C8 | **Wrong** |
| 30 Jan, morning | C9. A workout that was not sent yet: C4 | C6 | C14 | C8 | **Wrong** |
| 30 Jan, 12 noon: "Easy start" runs | Two cards: C9 for the old one, C2 for the new one | C6 and C2 | C14 for 7 days, and C3 | C8 and C2 | "0 of 5 workouts"; the 7 days are gone. **Missing** |
| The owner taps Give | C11, the membership card M1, and the message of today | After the verify and "Give": the same | - | After the renewal and "Give": the same | The message comes. Right |
| 14 days after Give | The card and M1 go. The end date stays | The same | - | The same | Right |
| 30 Jan, only 9 of 12 | C15 for 7 days beside the new one | C15 | C15 | C15 | The count until noon. Right |

A member who is not in the gym in the app sees nothing: the app does not know the person. The WhatsApp message must say "Join our gym in MettleUp first" (for MAIN and the video).
A member who joins the gym in the app on 20 January with workouts since 30 December on the phone: all count (31 days are sent), so C2 shows the right number at the first look.

## Every pair of sources of one fact
| Fact | Source 1 | Source 2 | Who wins |
| --- | --- | --- | --- |
| The count | The answer | The phone count | The answer, when it came after the newest send and nothing waits to be sent. Else the phone count + `gap` (D2) |
| Goal reached | The answer (`hit`) | The phone count is at the goal | Only the answer says "You reached the goal". The phone alone says C4 or F4 |
| Free days | `prize` | `prizeDays`, and what this phone knows of the membership | `prize` when the key is there, also 0. Else D1 |
| What is missing | `mine.need` | The kept membership answer | `mine` when the key is there. Else D3 |
| The challenge that ended | `earlier` | The record of this phone (D4) | `earlier` when the key is there, also when it is empty; then the record is deleted |
| New end date of the membership | The membership card | `mine.endsOn` | The membership card. No other place writes a date |
| The gift line after a workout | The challenge | Plus for life | The challenge; the other one is not drawn and not noted as drawn (D7) |

## How it works
- **D1. Reading the answer** (`leaderboard.ts`). `BoardChallenge` gets `prizeKnown: boolean` and `mine: ChallengeMine | null`; `Board` gets `earlier: BoardChallenge[] | null` (null = the server has no such key) and `daysFrom: string | null`. `prizeDays` is: `prize` when it is a whole number of 0 or more (`prizeKnown` = true), else `prizeDays` as sent (`prizeKnown` = false). The cut at 60 goes.
  No upper limit for the goal, the free days or the length: a value above a limit would hide the challenge or say a wrong number. A `mine` with an unknown `state` is read as null. One bad entry in `earlier` is left out, the rest stays.
  **A pass on S0** (`prizeKnown` false): `challengePrize(c, membership)` gives 0 when the membership answer of this phone is `ok`, has `pass`, has no `current`, and `lastEndedOn` is empty or before the first day of the challenge (the rule of 0236 D6). While no membership answer is known on this phone (none kept, none read), the words are those without free days. `readKeptMembership` is read at each draw of the card and after each save.
- **D2. One count** (new `challengeCount.ts`, pure).
  `countIn(rows, c, today)`: rows of `getLiftedTotalsBetween`, day from `startsOn` to the earlier one of `endsOn` and today; through `boardDays` with its new optional third value `from`, so the rule stands in one place. Workouts: the sum of `w`. Kg: the sum of `kg`.
  `gap` = the workouts that only the gym has (a new phone): `max(0, myValue - phone count)`, worked out when an answer comes and nothing waits to be sent; when something waits, the kept `gap` of the same challenge stays (another challenge: the same formula). A deleted workout never makes a gap, because both numbers go down.
  `challengeValue(...)`: the answer's `myValue` when (a) the challenge counts visits, or (b) it has ended and nothing waits to be sent, or (c) the under-18 hold is on, or (d) the phone holds the sample data, or (e) nothing waits to be sent and the answer came after the newest good send. In all other cases: phone count + `gap`.
- **D3. The card** (`ChallengeCard.tsx`, words in the new `challengeWords.ts`). From top to bottom: the title; the progress ("5 of 12 workouts"); the note about kg (as today, only while it runs); the bar; the sentences of the first state that fits; the button of C6; the present offline line.
  | State, the first that fits | Words |
  | --- | --- |
  | The first day is still to come | C1 |
  | Not `hit`, the phone count + `gap` is at the goal, something waits to be sent, and it is not later than the day after the end | C4 |
  | Ended, not `hit` | C15 |
  | Not `hit`, free days > 0 | C2 |
  | Not `hit`, no free days | C3 |
  | `hit`, `mine.state` = added | C11 |
  | `hit`, `mine.state` = none: why = skipped / same / else | C12 / C13 / C14 |
  | `hit`, no free days | C14 |
  | `hit`, something is missing: verify / desk / renew | C6 / C7 / C8 |
  | `hit`, not ended | C5 |
  | `hit`, ended, `mine.state` = waiting or running | C9 |
  | `hit`, ended, no `mine` | C10 |

  **What is missing, without `mine`** (S0, S1), from the membership answer of this phone: problem NO_PHONE = verify; NOT_ON_ROSTER, NAME_MISMATCH, SHARED_NUMBER = desk; GYM_NOT_ONLINE = nothing; `ok` with no `current`, no `next` and no `pass` = renew; no answer known = nothing.
  C8 has two forms: `lastEndedOn` known = "Renew ..."; not known = the form for a person who never had a membership here.
  The button of C6 is the quiet `NamedGhost` "Verify with WhatsApp" to `/verify-gym?from=gym`: the big button for the same step stands on the membership card right above it.
  The whole card is one element for the screen reader, the button is its own.
  C4 on the day after the end: with S0 the winners can be fixed earlier than noon. 0236 goes live before this version, so that is no case in practice. A paused gym refuses the sends, so C4 stays until the gym is on again (known limit).
  **The switch of the packs** (`PLAN_GATE_ON`, off today) hides the card and the kept record of a gym without the ranking pack. Before anybody switches it on: a challenge that runs or waits for "Give" must stay to its end, else a gym that changes its pack breaks a promise. This stands as a condition in the row of that switch; nothing is built for it here.
- **D4. After the end.** With `earlier` (S2): one card for each entry, newest first, above the card of `challenge`. At most 2.
  Without the key: this phone keeps the ended challenge itself. When a new answer has another challenge or none, and the kept one has ended (`endsOn` before today), the answer had said `hit`, and its free days are above 0, it goes into the record `ended`. It shows as a card above the other one (C10, or C6 to C8 when something is missing), until 14 days after its `endsOn`. A challenge that disappears before its end was cancelled or replaced: no record.
  C10 is true before and after "Give", because S0 and S1 never tell this phone that the days were given. The message of today and the new end date do.
- **D5. No workout is lost on the way.** The server drops a send that comes less than 15 seconds after another one with the same name switch, and answers `ok` (0037, 0236). Repair in the app, for each server (`leaderboardPush.ts`):
  New record on the phone `forgeai-board-sent`: `{memberKey, at, owed}`; `at` = when the newest send ended, good or not. `owed` = a workout was saved, changed or deleted, and no good send began after it.
  No record (the first start of the new version, a new phone) counts as `owed: true`.
  1. The trigger 'workout' writes `owed: true` before anything else.
  2. A send never begins less than 16 seconds after `at`: it waits for the rest, and reads the days after the wait. A start of the app inside these 16 seconds waits too. Only the trigger 'setting' does not wait: the server takes a changed name switch at once.
  3. A good send that began after the newest 'workout' trigger writes `owed: false`.
  4. While `owed` is true, the moments start, active and focus do not wait for the 10 minutes. After a failed send the 1 minute stays.
  5. 'internet is back' while the app is open is one more moment (the trigger 'active' from a `NetInfo` listener in `phoneSync.ts`), only when `owed` is true.
  6. In `pushBoardLater` the shares with gym mates and the busy machines wait for this send today. They stop waiting: the send of the day totals runs beside them. Else the 16 seconds would hold them too, and a closed app would lose them.
  Another gym (another `memberKey`): the record is not used, and is written new.
- **D6. The days that are sent.** Without `daysFrom` in the newest answer: today-30 to today, as now, never more (S0 and S1 refuse more than 40 days, and nothing would count). With `daysFrom` = D: from the earlier one of D and today-30, never before today-366, and the call carries `p_from` = that first day. Only days with a workout are in the list, so a year is about 200 lines, 8 KB.
  When a call with `p_from` comes back as "no such function" (the server went back a step): at once one more call without `p_from` with 31 days, and `daysFrom` is forgotten. Today that answer would stop all sends until the next start.
  Android and iPhone the same. The name switch and everything else of the send stay.
- **D7. The line after a workout** (new `ChallengeFinishLine.tsx`, on `session/finish.tsx` in the place of the line of Plus for life, same style, testID `challenge-line`).
  When: this workout made the phone count of the challenge higher (count with and without it), the measure is workouts or kg, the first day is not in the future, no hold, no sample data, the kept answer is not older than 48 hours (`FRESH.gymFacts`), and the goal was not reached before this workout.
  1. The number is the phone count + `gap`, drawn as soon as the page has the workout. Under the goal: F1 or F2. The server's answer changes the number only when it differs.
  2. At the goal: first only the sentence "You did 12 of 12 workouts in the gym challenge." Then, when the answer says `hit`: F3 takes its place. When the send failed, or after 25 seconds without an answer (16 seconds of D5 and one slow call): the second sentence of F4 joins it. An answer after that still brings F3.
  3. **One gift line only.** The page asks the challenge first. Its reading takes at most 1 second; a failure counts as "no line". Only when the challenge has no line, the present code for Plus for life runs; so `lifeLineDrawn` is not called for a line that nobody saw. The workout offer has no line on this page today. The page "MettleUp Plus is yours." comes as before.
  Not on the page: a past workout that is typed in, an import, a workout that only the watch saved. They have no such page; the card counts them.
- **D8. The membership card.** M1 is one more small line, the first of its lines, when: an entry of `challenge` or `earlier` has `mine.state` = added, `givenAt` is less than 14 days ago, `mine.endsOn` is a day (the owner's mark "given by hand" changed no plan, so it has none), and the membership answer is `ok` with a `current` or `next` plan. A pass member without a membership has none, so never reads it. No date of its own: the date stands in the card.
- **D9. The place, and landing without the feed.** The card stands under `MembershipCard` in "My gym" (gym-feed D3.1). `LeaderboardCard.tsx` loses its challenge block, so the challenge stands in one place, also when the feed comes in a later version. Task 3.1 of gym-feed is done here and is taken out there. When the feed is not in the next version, MAIN says so, and the branch is made from main with `ChallengeCard.tsx` taken from lab/gym-feed-2; `ShopScreen.tsx` has the card at the same place.
  The card reports to the gate of the Gym tab (`gymReady.ts`, key `challenge`) after its first answer, or at once when a kept answer is there. The gate has its limit of today.
- **D10. What the server must give.** Admin builds it; Mobile puts this table on the board.
  | # | When | Where | Name | Type and rule | Without it the app |
  | --- | --- | --- | --- | --- | --- |
  | 1 | In 0236, before it goes live | `member_board_push` | - | A send inside 15 seconds is ignored only when its days are the same as the kept ones. Else it is taken. Helps 0.87.0 and 0.89.0 | waits 16 seconds itself (D5) |
  | 2 | On the day of "Replace" | The owner's choice in the panel | - | "Cancel the later challenge", or a start on 6 February or later (the server shows an ended challenge for 7 days, and only when no other one runs). Else members with an old version lose sight of the 7 days at noon on 30 January | keeps the ended one itself (D4) |
  | 3 | 0237 (is there) | `member_board.challenge.prize` | whole number 0 to 365; 0 = pass member or no prize | | uses `prizeDays` and the membership |
  | 4 | Step 2 | `member_board.challenge.mine` | `{state: 'running'|'waiting'|'added'|'none', why: null|'skipped'|'same'|'pass', days: int, endsOn: 'YYYY-MM-DD'|null, givenAt: epoch ms|null, need: null|'verify'|'desk'|'renew'}` | running = not settled; waiting = line `confirm` or `by_hand`; added = line `added` (`days` = reward_days, `endsOn` = new_end, null for a mark by hand); none = no line, skipped, same person, pass. need = `_challenge_can_add`: ok = null; no_plan = renew; no_match = verify when `_offer_identity` says NO_PHONE, else desk. By the person, not by the entry | C10, and the membership answer |
  | 5 | Step 2 | `member_board.earlier` | list of 0 to 2, same form as `challenge` with `prize` and `mine`, newest end first | Never the one in `challenge`, never a cancelled one. (a) this person's line waits and the end is at most 60 days ago; (b) added at most 14 days ago; (c) ended at most 7 days ago and this person has at least one workout or visit in it | its own record |
  | 6 | Step 2 | `member_board.daysFrom` | 'YYYY-MM-DD' | The first day of the running or not settled challenge that counts workouts or kg, never later than today-30. Always sent | sends 31 days |
  | 7 | Step 2 | `member_board_push` | new last value `p_from date default null` | With it: replaces the days from `p_from` (never before today-366), takes at most 400 days. Without it: exactly as 0236. One function, not two with the same name | never sends it |
  | 8 | Step 2 | `gym_challenges`, `_board_cleanup` | length 7 to 366 days | The days of a member are kept until 62 days after the end of the newest challenge they are in | - |
  | 9 | Step 2 | privacy notice, English and Hindi, `data-flows.json` | - | "each day of the last 31 days" gets "or, while your gym runs a longer challenge, each day since its first day", and "62 days" gets "or until 62 days after a longer challenge has ended" | - |

  The numbers of the workout offer (365 and 366) and the visit of 7 days stand in the plan offer-counts-right-app.
- **D11. Plus for life on "Your plan"** (`plus.tsx`, under the card of the plan, over the prices; testID `plus-life-open`). P1 shows when `lifeOpenLine` (new, pure, in `plusForLife.ts`) says so: the kept answer is of this account, says open and promise, and is less than 24 hours old; `access.why` is not gym, staff, gift or off (off = iPhone without Plus); not bought for life; 0 to 3 workouts count. It uses the same tests as `lifeLineFor`, moved into one helper `lifeOpen`, so the page and the line after a workout can never say two things. No new call: the page reads what the app start asked. A person who pays monthly reads it too: it is true and saves money. The line goes when the last place is taken, at the next answer.
- **D12. Dates.** `challengeDay(iso, c, today)`: "29 Jan", with the year when the end is in another year than today or the challenge is longer than 60 days: "29 Jan 2027". In a sentence with "after": the long form "29 January", same rule. New pure `longDay(iso, withYear)` in `lib/date.ts`. The day is the phone's day, as everywhere on this card today.
- **D13. What the phone keeps** (new `challengeKept.ts`): `forgeai-challenge-kept` = `{memberId, at, challenge, earlier, daysFrom, gap, ended}` in the form of the server, checked again when it is read. No names of other members and no ranking. `CHALLENGE_STORAGE_KEYS` holds this key and `forgeai-board-sent`; both go when the member leaves the gym, erases the data, or the under-18 hold begins. The backup of the MettleUp account does not carry them.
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
| C3 | Do {n} more workouts to reach the goal. The challenge ends on {day}. (Make {n} more visits ... / Lift {n} kg more ...) |
| C4 | Your gym does not have all your workouts yet. Keep MettleUp open with internet, so that they count. |
| C5 | You reached the goal. Your gym adds your {d} after {long day}. (1 day: Your gym adds your free day after ...) |
| C6 | You reached the goal. The prize is {d} on a gym membership. Verify your number with WhatsApp, so that your gym can add them. (1 day: add it) Button: Verify with WhatsApp |
| C7 | You reached the goal. Your gym does not have your number on its list yet. Ask at the front desk, so that your gym can add your {d}. |
| C8 | You reached the goal. Your membership has ended. Renew it to get your {d}. / No membership before: You reached the goal. The prize is {d} on a gym membership. Ask at the front desk how to get a membership. |
| C9 | You reached the goal. Your gym looks at the winners now. Then it adds your {d}. (1 day: your free day) |
| C10 | You reached the goal. The prize is {d} on your membership. Your gym adds them after it looks at the winners. (1 day: adds it) |
| C11 | You reached the goal. Your gym added your {d} to your membership. |
| C12 | You reached the goal. Your gym did not add free days. Ask at the front desk if you have a question. |
| C13 | You reached the goal. You got the free days of this challenge already. |
| C14 | You reached the goal. |
| C15 | The challenge ended on {day}. |
| F1 | You did {v} of {goal} workouts in the gym challenge. Do {n} more and get {d} on your gym membership. (kg: You lifted {v} of {goal} kg in the gym challenge. Lift {n} kg more and get ...) |
| F2 | You did {v} of {goal} workouts in the gym challenge. |
| F3 | You reached the goal of the gym challenge. Your gym adds your {d} after {long day}. / No free days: only the first sentence. / Something is missing: You reached the goal of the gym challenge. Open Gym, then My gym, to see what to do next. |
| F4 | You did {goal} of {goal} workouts in the gym challenge. Open MettleUp when you have internet, so that your gym gets this workout. |
| M1 | The end date includes your {d} from the gym challenge. |
| P1 | You did {n} of 4 workouts. Do {4-n} more and MettleUp Plus is yours, free for life. This offer is for the first 200 members. (0 done: Do 4 workouts and MettleUp Plus is yours, free for life. ...) |
| Ended states C5 to C14 | when the challenge has ended, C15 stands before them as its own line |
| What's new | Your gym's challenge now shows how many workouts you still need, and what you get. Open Gym, then My gym. Button: Open My gym |

## Who sees what
| Who | Card | After a workout | Can do | Why |
| --- | --- | --- | --- | --- |
| Verified, membership runs | C2, C5, C9, C11 | F1, F3 | Train | The promise is for this person |
| Not verified | C2, then C6 | F1, F3 (third form) | Verify | The gym cannot give days without the number |
| Verified, not on the gym's list | C2, then C7 | the same | Ask the desk | A second verify does not help |
| Membership ended or none | C2, then C8 | the same | Renew, ask the desk | Days need a membership |
| Fitpass or Cult, no membership | C3, C14 | F2 | Train | Never a promise that nobody can keep |
| Fitpass or Cult and a membership | As the first row | As the first row | - | The days go on the membership |
| Two phones | Both show the same number after a look with internet | Phone count + `gap` | - | The server counts the person |
| New phone | The number of before | the same | - | `gap` |
| No internet | The kept challenge, the phone count, `keptLine` | F1; at the goal F4 | Open the app with internet | The gym does not have it yet |
| Offline for more than 48 hours | The same | No line | - | The gym may have changed the challenge |
| In a gym without a challenge, a gym without the ranking pack, or in no gym | No card, no call | No line | - | Nothing to say |
| Left the gym | Nothing, the kept record is gone | No line | - | - |
| Under-18 hold | The answer as today, no C4 | No line | - | Nothing goes to the gym |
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
| Give, Skip, a mark by hand | The member | C11, C12; M1 after Give | The message of today after Give; nothing after Skip | Message 60 seconds; the card when "My gym" opens, or at the next look of the app |
| Replace or cancel | Members | The new card, no old one | The message of today | At the next look, 10 minutes in use |
| The member verifies or renews | The owner | "Give" comes back (F673) | Line on Today | 60 seconds |
| A server without the new keys | - | S0 and S1 rows | - | - |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
| --- | --- | --- | --- |
| `leaderboardPush.ts` (16 seconds, owed) | The name switch; the numbers of the ranking; the panel's list | still works: the name switch; still works: day totals (ranking and the panel's list) | leaderboardPush.test.ts, boardNameChoice.test.ts; 0037 database test |
| `phoneSync.ts` `pushBoardLater` | Shares with gym mates; busy machines: both wait for the send of the day totals today | still works: shares and busy machines after a workout | f675-push.test.ts, present mateShare and machineBusy tests |
| `leaderboard.ts` (`boardDays`, `challengeFrom`) | The two lists of the ranking; the sample of the feed | still works: the ranking lists | leaderboard.test.ts, the picture flow lab-gym-feed.yaml with the feed's sample |
| `leaderboardSync.ts` (`readBoard`, `peekChallenge`) | The QR offer after a workout (`nearHooks.ts`: the visit challenge in its words); Settings row "What my gym can see" | still works: the QR offer names a visit challenge; still works: the Settings row "What my gym can see" | drawnNearOffer.test.ts, leaderboardSync.test.ts |
| `LeaderboardCard.tsx` without the challenge | Tab "Ranking" on main until the feed lands | still works: the ranking lists | leaderboardCardWords.test.ts, uat-leaderboard-kg.yaml, ios-leaderboard-kg.yaml |
| `MembershipCard.tsx`, one line | Settings, Your gym (the same card); verify, desk, renew | still works: the membership card (My gym and Settings, Your gym; the buttons verify, ask the desk, renew) | present membership tests; uat-1a-more.yaml |
| `session/finish.tsx`, the place of the line | Plus for life; feed line; saved visit; QR offer; routine card | still works: Plus for life after a workout; still works: the page after a workout (feed line, saved visit, QR offer, routine card) | finishFlow.test.ts, f438FinishCopy.test.ts, the present plusForLife tests, .maestro/ios/plus-gift-quiet.yaml |
| `plus.tsx`, one line | The page of plus-meets-gym (F674) | still works: Your plan (the page as plus-meets-gym makes it) | tests of F674 (`r674-*`), present planWords tests |
| `eraseDevice.ts`, `leaveGym` | Leave, erase, delete the account | still works: leave and erase (also delete the account) | offerErase.test.ts, slowGymStop.test.ts |
| Old gym answers on the phone | The rule of R-763 | still works: old gym facts (the rule of R-763) | d24Freshness.test.ts, with `challengeKept.ts` in its list and the reason of D13 |
| `member_board`, `member_board_push` | 0.87.0, 0.89.0 | still works: old versions | database tests of 0037, 0223, 0236, 0237 (Admin) |

Source of truth: the server for who wins and for free days; the phone's own workouts for the count until the gym has them; the membership answer for the end date. Refresh: "My gym" opens, pull down, back in the app, internet is back, a workout is saved.
Android and iPhone: the same code and words. Only P1 is not on an iPhone while Plus is off there.

## Pictures for the owner (cloud, branch lab/f675-design, dark, 360 x 800, text 1.0)
Made with the test link `mettleup://qa-challenge?state=<name>&to=<gym|finish|plan>` (test builds only, the same guard as `qa-plan.tsx`), sample answers in `challengeQaSample.ts`. The card always with the real membership card above it.
1 running 5 of 12. 2 one more. 3 goal reached. 4 not verified, with the button. 5 not on the list. 6 membership ended. 7 pass, running. 8 pass, reached. 9 ended and waiting, with the next challenge under it. 10 days added, with M1 above. 11 ended with 9 of 12. 12 no internet. 13 not sent yet. 14 visits. 15 kg. 16 twelve months with the year, 100 free days, 200 workouts. 17 after a workout, 6 of 12. 18 goal reached after a workout. 19 at the goal without internet. 20 after a workout, pass. 21 "Your plan" with 2 of 4.
Pictures 1, 9, 10, 17 and 18 also at his text size 1.3 (the present picture script sets it). No other text size.
Design call: no new page; one card with more words, one line in a present place. A board is still made, because he agreed to the feed's card with the old words.

## Order of going live
1. Admin: 0236 with D10 row 1, 0237, the panel. The owner replaces the challenge with D10 row 2. 2. The app version (his "release"). 3. Admin's step 2, before any gym may make a challenge longer than 31 days; the panel offers the longer time only when the server answers that it can.
Way back of step 2: `earlier`, `mine`, `daysFrom` and `p_from` go, and the app works as with S1 (D6, last part). No step of the app waits for a server step.
