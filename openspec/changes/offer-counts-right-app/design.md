# Design: offer-counts-right-app

"Offer" = the workout offer of the gym. "Answer" = what the server says in `member_offers`. "Counted day" = a day that the gym has matched: a workout of the offer's size and a check-in of that day. "Missing day" = a day with such a workout on this phone, inside the member's window, that is not in `me.days`.
"Permission" = the record `forgeai-offer-consent` on this phone, for this member and this offer.
Three servers, as in challenge-seen-in-app: **S0** = today (0234 live or not makes no difference here). **S1** = with 0236 and 0237. **S2** = with Admin's file of D10. S0 and S1 are the same for everything in this plan. The app is right with each of them; no key of S2 is needed.

## One trained day, walked
A member is in an offer of 10 workouts in 30 days for 3 free days, and trains at the gym. New app.
| What happens that day | The app of today | New app |
| --- | --- | --- |
| Checks in by QR, then saves the workout | Counts at the save. Right | The same |
| Saves, then scans the QR | **Counts one day later** | Counts a few seconds after the scan (D5) |
| Saves, then the desk checks the member in | **Counts one day later** | Counts at the next look at My gym (D5) |
| Location: the phone was near | Counts after the save. Right | The same |
| Location: the desk had checked the member in after the save | **Counts one day later** | Counts after the save (D5) |
| Location: the phone did not find a regular member | **No visit, no word** | The card with "Scan QR" (D7), then as row 2 |
| No internet, the app opens on the next day | Counts, on the right day | The same |
| No internet, the app opens 5 days later | **Visit lost in silence** | S2: counts. S0: "Ask the front desk to add it." (D8, D9) |
| New phone, same sign-in, then trains | **Never counts, no word** | "Keep counting on this phone", then every day counts (D3) |
| New phone, other sign-in, verifies later | **The count is deleted at the gym** | S0: "Join the offer" while it is open, and the days of this phone go again. S2: the count stays (D10) |
| Offer of 100 workouts for 45 free days | **No card at all** | The card with the bar (D1, D2) |

## Every pair of sources of one fact
| Fact | Source 1 | Source 2 | Who wins |
| --- | --- | --- | --- |
| The count | `me.counted` | The workouts of this phone | Always `me.counted`. The phone never shows its own count |
| May this phone send | The permission | `canJoin` = JOINED | Both must say yes |
| Is there something to send | `me.days` | The workouts of this phone | Missing days = the second one minus the first one |
| Was there a visit | `me.days` | `visitsThisMonth` of the membership answer | `me.days` decides. A changed number of visits is only a reason to send again |
| Free days given | `me.given`, `me.newEnd` | The membership card | Each shows its own answer, both come from the same record |
| How long a visit may wait | `visitDays` of the server | The 7 days of this phone | The phone keeps it 7 days. The words use `visitDays`, or 2 without that key |

## How it works
- **D1. No upper limit in the app** (`offer.ts`). `workouts`, `windowDays`, `rewardDays` and `givenDays` are whole numbers of 1 or more. `minMinutes` and `minSets` too. `counted` is a whole number of 0 or more. The server alone says what a gym may choose, so a later higher number needs no new app. (D7 of the brief said 365 and 366. A limit of our own is what hides offers today.)
  Dates: new pure `offerDay(iso, windowDays, today)` in `offer.ts`: `tinyDate`, with the year when the day is in another year than today or `windowDays` is above 60. The same rule as `challengeDay`.
- **D2. The card, joined** (`OfferCard.tsx`). Title "6 of 10 workouts". Up to 30 workouts: the dots of today. Above 30: the bar of `ChallengeCard` (height 8, radius 4, `surfaceSunken` and `accent`), with the same accessibility label as the dots. Then O2, then O3, then the button.
- **D3. A new phone.** New pure `offerHere(consent, answer, memberId, leaveWaits)` gives the first row that fits:
  | Answer | Permission | Result |
  | --- | --- | --- |
  | A leave of this member waits to be sent (`OFFER_LEAVE_KEY`), whatever the kept answer says | any | 'none', and no card: the member left. So the screen stays as it is right after "Leave the offer" without internet |
  | JOINED, not left, not earned, not given | fits | 'counts' |
  | JOINED, not left, not earned, not given | none, or of another member or offer | 'keep' |
  | `canJoin` = 'yes', `me` is there with `counted` above 0, not earned, not given | any | 'keep' |
  | everything else | any | 'none' |

  The third row: the person counted on another entry of the app. S0 answers so while joining is open, S2 also after it (D10). A person who left the offer has no counted days, so reads the usual offer to join.
  **'keep', window running:** the title, the dots or bar, K1, the button K2, and under it "Leave the offer" when `canJoin` is JOINED. No O2 and no O3.
  **'keep', window over:** the server takes dates for 7 days more. When this phone has missing days: the words of the ended offer, then K3 with the button K4. No missing days: only the words of the ended offer.
  The button calls the new `keepCounting(link, answer)` in `offerActions.ts`:
  1. JOINED: remove `OFFER_LEAVE_KEY` before anything else (`syncOfferDates` sends a waiting leave first, and then the gym deletes all days), write the permission with `OFFER_NOTICE_VERSION`, remove `OFFER_SENT_KEY`, then `syncAfterRunning(link)`. It never calls `member_join_offer`, which says CLOSED after the last day to join.
  2. 'yes': `joinOffer(link, offer)`, as the button "Join the offer". A refusal shows the present words of `joinErrorWords` under the button, and the permission goes again.
  **`syncAfterRunning(link)`** is new in `offerActions.ts`: it waits for a sync that runs and then starts a new one. `syncOfferDates` alone hands back the one that runs, which may have read the old permission or the old number of visits. It is the loop of `sendOfferDatesAgain`, which uses it too.
  While it runs the button shows "…" and a second tap does nothing. Good answer: the card with O2 and O3. No internet in case 1: the permission stays, and K5 stands under the title until an answer comes.
  Until the permission is read from the phone, the card draws as 'counts', so the button never flashes.
  The consent page does not open again: the member agreed to the same words, the server has that record, and K1 says what goes out.
- **D4. Only missing days, in lots** (`offer.ts`, `offerActions.ts`). Checked in 0025: `_offer_me_json.days` holds all counted days, with no limit. New pure `missingDates(rows, me, today, minMinutes, minSets)`: all missing days, oldest first. New pure `dateLots(days)`: lots of at most 60, the newest lot first. They take the place of `datesToSend`.
  `syncOfferDates` sends the lots one after another, at most 7, and stops at the first answer that is no answer, or says earned, given or left. Normally there is one lot. More than one happens only when more than 60 trained days have no visit, or a new phone is allowed late in a long offer.
  The server allows 20 sends a day. Highest number here: 3 new workouts, 1 QR, 1 location, 2 changes of the number of visits, 7 lots = 14.
- **D5. A visit that comes after the save** (C6, B10, and the desk).
  1. `checkInAtGym`: after each answer with `ok`, new or already in, `sendOfferDatesAgain(link)` in the background, in the way of `noteScanQuietly`. The check-in page never waits for it.
  2. `afterAnswer` in `nearCheckIn.ts`: `alreadyIn` gets `datesAgain: true` too.
  3. The desk: the record `forgeai-offer-sent` gets `visits: number | null` = `visitsThisMonth` of the kept membership answer at the send. `shouldSendDates` says yes also when that number is another one now. After `keepMembership`, `MembershipCard` calls `syncAfterRunning(link)` when `visitsThisMonth` differs from the kept answer of before: the offer card on the same screen has started its own sync a moment earlier.
  4. After an answer the record keeps the days that are still missing, not the days that were sent. Else a send that matched some days would be followed by a second one without a reason.
  5. New `onOfferKept(f)` in `offerActions.ts`: the open card draws an answer that another part has fetched. One listener, taken away when the card leaves the front.
- **D6. Under 18.** `syncOfferDates` reads `profileUnder18()` before it sends. True: no date goes out, the answer is only shown, and 'keep' becomes 'none'.
- **D7. The phone did not find the member (C5)** (`nearCheckIn.ts`, `nearCheckInRun.ts`). Today the kind 'far' of the QR card comes only while the phone was never near, and at most 3 times ever.
  New rule: `farSaid` counts how often the card was shown **in a row** without use. It goes back to 0 when a look is near, or when a QR scan works. 'far' shows while `farSaid` is under 3. `nearOnce` stays in the record and decides nothing any more.
  A member who loses something always gets it: `scanOffer` gets a fourth value `needsVisit`, true when `handReason` says 'offer', 'challenge' or 'desk'. The three rules of today stay: once a day, not when the day has its visit, not for a person outside this feature.
  `handReason` needs the board, the kept offer and the permission. `boardOnce` and the reading go from `nearHooks.ts` into the new `handReasonRead.ts`, used by the hook and by `offerScan`. So there is no circle of imports.
  Words Q1. The card, its button and its place stay. It is no new design.
- **D8. A visit waits for 7 days (C4)** (`nearCheckInRun.ts`). `KEEP_MS` = 7 days, `MOST_WAITING` = 8 (7 days can touch 8 dates). `member_checkin_spots` may carry `visitDays`; it is kept in `near_spots` beside the spots. The line on the page after the workout is V1 with `visitDays`, or 2 without the key. The server of today refuses after 48 hours, so the words are true with each server.
  **Known limit:** a late visit does not count for the offer when its window has ended and the gym already runs a newer offer: `member_offers` names the newest offer only, so the phone cannot send the date for the older one. The visit itself is saved. V1 and V2 speak of the visit, and never of the offer.
- **D9. A visit that waits, or is lost, is told** (`MembershipCard.tsx`). It stands in "My gym" and in Settings, Your gym.
  V2 shows when a visit waits and the card stands on the kept answer (no internet). With internet the visit goes within a second, so no line flashes.
  V3 shows for lost visits: new record `near_lost` = list of days, at most 8, in `NEAR_KEYS`, so it goes with the gym and with an erase. A day enters it when (a) the server says TOO_OLD, (b) it waited more than 7 days, or (c) the server says SPOT_OFF, OTHER_GYM or NOT_SURE for a day before today. For the same day the page after the workout offers the QR scan, as now.
  A small text button "Got it" clears the list. A day leaves the list by itself 14 days after its date. The desk can add a visit of an earlier day in the panel (Visits, "Another day"), so the words name a way that works.
  Order of the small lines of the card: the lines of today, M1 of F675 before them, then V2, then V3.
  A paused gym takes no visit, as today, and no line comes: the desk cannot add one either (known limit).
- **D10. What the server and the panel must give.** Admin builds it; Mobile puts this table on the board.
  | # | Where | Name | Type and rule | Without it the app |
  | --- | --- | --- | --- | --- |
  | 1 | `gym_offers` checks, `owner_save_offer` | `workouts`, `windowDays`, `rewardDays` | int 2 to 366, int 2 to 366, int 1 to 365; workouts never above windowDays; `joinUntil` as today (90 days) | shows what comes |
  | 2 | Panel, form of the offer | the warning | When workouts > 60, window > 90 or free days > 30, under the numbers and again in the question before the start: "Members with MettleUp 0.89.0 or older do not see this offer. They see it after they update the app." | nothing to do |
  | 3 | `member_check_in_near` | `p_minutes_ago` | int 0 to 10080 (today 2880); older = `TOO_OLD` as today | V3 after 48 hours |
  | 4 | `member_checkin_spots` | `visitDays` | int, 7; beside `spots`, also when `spots` is empty | V1 says 2 days |
  | 5 | `member_offers`, `member_join_offer` | the way back | A person with a row in this offer that is not earned, whose window ended at most 7 days ago, and whose row was left with "new phone" (the newest `left` line of `offer_log`, row 6) or stands on another entry: `canJoin` 'yes', `offer.open` true, `me` with its days, also after the last day to join and after "Stop offer". `member_join_offer` takes that person back, keeps window and days, and asks for no running plan | "Keep counting" for JOINED only |
  | 6 | `_member_join_into` | the old entry's offers | Not earned: `left_at` = now, `offer_days` stay, `offer_log` 'left' with `{"why":"new phone"}`. Earned or given: only `member_id` = the new entry | the count is gone (find 1) |
  | 7 | `_member_fresh_install` | the same person on a new install | As row 6, not earned. It helps 0.87.0 and 0.89.0: they show "Join the offer" in place of a dead count | "Keep counting" for JOINED |
  | 8 | privacy notice, both languages, `data-flows.json` | - | The lines about the dates of the offer and about a visit by location: Admin reads them against the longer window and the 7 days, and changes what is not true | - |

  Rows 5, 6 and 7 are one file, live at the same moment. `member_offer_days` keeps its 60 dates and 20 sends. A list `me.days` without a limit stays as it is.
  `_offer_tidy` needs no change: it counts from the window of the offer.
- **D11. A membership that has ended, and a pass.** While the window runs: O2 stands only when `missingFrom(membership, joinedOn)` of F675 says nothing and `covers(membership, windowEndsOn)` is true; else O2b, which is true for everybody (the same rule as F675 D1). Goal reached, days not given, and `missingFrom` says 'renew': E1 in place of "The desk will add 3 days to your membership." The desk cannot add days to a membership that has ended.
  `canJoin` = NO_PLAN and the membership answer has `pass` and no `current`: E2. NO_PHONE: E3; the button for it stands on the membership card above.
- **D12. The page after a workout.** The offer has no gift line. The rule of F675 stays: the gym challenge first, then the workout offer when a later plan gives it a line, then Plus for life. The QR card (Q1) is no gift line and keeps its own place under it.
- **D13. The versions of today** (0.87.0, 0.89.0), read in `offer.ts` of this branch; the audit read the same in the tags.
  | Offer | They show |
  | --- | --- |
  | Up to 60 workouts, 90 days, 30 free days | Everything as today |
  | Above one of these numbers | No card and no word. A member who joined with the new app and goes back to an old one sees nothing; the count at the gym stays |

## Words
Written with the rules of member-words. A fresh reader gets them alone (task 6.2). {n} = still to do, {d} = "3 extra days" or "1 extra day", {day} = D1.
| No. | Words |
| --- | --- |
| O1 | Train {n} times in {w} days, get {d}. (1: Train 1 time in ... / in 1 day) |
| O2 | Do {n} more workouts by {day} and get {d} on your membership. (1: Do 1 more workout by ...) |
| O2b | Do {n} more workouts by {day}. The prize is {d} on a gym membership. (1: Do 1 more workout by {day}. ...) |
| O3 | Counts on days you check in at the gym. (as today) |
| K1 | Your workouts on this phone do not count for the offer yet. Tap the button and they count. Your gym gets only the dates of your workouts. |
| K2 | Button: Keep counting on this phone |
| K3 | This phone has workouts that your gym does not have yet. Tap the button to send their dates. |
| K4 | Button: Send my workouts |
| K5 | No internet. Your workouts go to your gym when you open MettleUp with internet. |
| E1 | {n} of {n}. Your membership has ended. Renew it to get your {d}. |
| E2 | This offer is for members with a gym membership. Ask at the desk. |
| E3 | Verify your number with WhatsApp to join this offer. |
| Q1 | Your phone did not find you at the gym during this workout. At the gym? Scan the QR to check in. / In a running offer or a visit challenge the second part is the present sentence: For your gym's workout offer, check in by hand: scan the QR at your gym. / To take part in your gym's challenge, check in by hand: scan the QR at your gym. / Offer that counts only the desk: the present sentence, no scan. Button: Scan QR |
| V1 | Your visit at {gym} is not sent yet. Open MettleUp with internet in the next {7} days, so that your gym gets it. |
| V2 | Your visit on {day} is not sent yet. MettleUp sends it when there is internet. (more: {n} visits are not sent yet. MettleUp sends them when there is internet.) |
| V3 | Your visit on {day} was not saved. Ask the front desk to add it. (more: Your visits on {day} and {day} were not saved. Ask the front desk to add them.) Button: Got it |
| What's new | Your gym's workout offer now shows how many workouts you still need, and what you get. It also goes on when you change your phone. Open Gym, then My gym. Button: Open My gym |

The consent page keeps its words and its version: for every number that a gym could choose until now, no word changes.

## Who sees what
| Who | Offer card | After a workout | Can do | Why |
| --- | --- | --- | --- | --- |
| Not joined, plan runs, verified | O1, "Join the offer" | - | Join | The offer is for this person |
| Not joined, not verified | O1, E3 | - | Verify on the card above | The gym does not know the person |
| Not joined, plan ended | O1, the words of today | - | Ask the desk | Days need a membership |
| Not joined, pass only | O1, E2 | - | Ask the desk | No membership to add days to |
| Joined on this phone | Count, O2, O3 | Visit line, or Q1 | Train, leave | - |
| Joined, new phone, same sign-in | Count, K1, K2 | As before | Keep counting, leave | This phone has no permission |
| Joined on another entry | S0 while joining is open, and S2: count, K1, K2. S0 after it: no card | - | Keep counting | The same person, another entry |
| Two phones from one backup | The same card on both | - | - | Both have the key; a day counts one time |
| Joined, plan ended before the goal, or ends before the window | Count, O2b, O3 | - | Train, renew | Days still count, as today; the days need a membership |
| Joined, left without internet | No card | - | - | The leave goes out with the next internet |
| Goal reached, plan ended | E1 | - | Renew | The desk cannot add the days |
| Goal reached | The words of today | - | - | - |
| Days given | "Added: your plan now ends on ..." | - | - | - |
| Window over, everything sent | The words of today | - | - | - |
| Window over at most 7 days, new phone | The words of today, K3, K4 | - | Send | The server still takes them |
| No internet | The kept card up to 48 hours, then none, as today | V1 | - | The gym may have changed the count |
| GPS off, refused, rough, not asked | - | The present QR card, its present words | Scan, allow, open settings | - |
| Regular member, phone says far | - | Q1 | Scan QR | A visit is missing |
| Trains at home, no offer, no visit challenge | - | Q1, at most 3 times in a row | Scan QR, or nothing | Never a daily reminder without a reason |
| Checked in by QR or location that day | - | No QR card | - | The day has its visit |
| Checked in by the desk that day | Counts at the next look at My gym | Q1 can show | Scan: "You were already checked in" | The phone does not know the desk's check-in |
| Left the gym, erased | No card | - | - | Every record goes |
| Under 18 | The answer, no K2 | - | - | Nothing goes to the gym |
| Gym without the pack for offers | No card, no call | As above | - | - |

## Other side
| When this happens | Who must know | What they see | How they are told | How fast |
| --- | --- | --- | --- | --- |
| A trained day counts | Owner, desk | "7 of 10" in the list of the offer | Not told, reads it | 60 seconds after the send |
| "Keep counting" is tapped | Owner | The count goes up when days match | Not told: the person was in the offer all the time | The same |
| The goal is reached | Owner, desk | "Ready for reward" on Today | The line of today | 60 seconds |
| The desk checks in after the save | Member | The count goes up | - | When My gym opens |
| The desk takes a check-in back | Member | The count goes down (0224) | - | When My gym opens |
| A visit arrives 5 days late | Owner, desk | The visit on its real day, tag "Location" | Not told | When it is sent |
| A visit is lost | Member, then the desk | V3; the desk adds it with "Another day" | The line on the card | At the next look |
| The owner stops the offer | Members in it | Their window goes on, as today | - | - |
| The owner starts an offer above the old limits | Owner | The warning of D10 row 2 | In the form | Before the start |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
| --- | --- | --- | --- |
| `offer.ts` (`offersFromRow`, `offerView`) | The gym reminders: offer ending, almost there, days added (`gymReminders.ts`, `autoReminders.ts`) | still works: the reminders of the offer (offer ending, almost there, days added) | gymReminders.test.ts, autoReminders.test.ts |
| `offer.ts` (`mayShareDates`, permission) | The desk-only line and the reason to check in by hand (`nearCheckIn.ts`) | still works: the desk-only offer | nearCheckIn.test.ts, nearLine.test.ts |
| `offerActions.ts` (`syncOfferDates`) | After a save (`phoneSync.ts`), the hourly gym check, join, leave | still works: join and leave the offer; still works: after a save (and the hourly gym check) | offerActions.test.ts, u1422-offer.yaml |
| `offerWords.ts` | The consent page; the phone flow of offer-numbers-free | still works: the consent page | offer.test.ts, u1422-offer.yaml with the new sentence |
| `gymActions.ts` (`checkInAtGym`) | The poster by the phone's camera, `/scan`, the check-in page | still works: the QR check-in (the camera, `/scan`, the check-in page) | checkIn.test.ts, r152CameraOnlyCheckIn.test.ts, xj-4-checkin.yaml |
| `nearCheckIn.ts` (`scanOffer`, words) | The five other kinds of the QR card | still works: the other reasons to scan (the five other kinds of the QR card) | nearCheckIn.test.ts, drawnNearOffer.test.ts, u1208d-near.yaml |
| `nearCheckInRun.ts` (send, keep) | The visit by location on the same day; forget at leave, erase and "Delete my account" | still works: a visit by location; still works: leave and erase | nearCheckInRun.test.ts, nearForget.test.ts, offerErase.test.ts |
| `gymApi.ts` (`apiCheckinSpots`) | The Gym tab's "Check in" row (`NotByLocation.tsx`) | still works: the Gym tab row | nearGymTab.test.ts, nearCheckInApi.test.ts |
| `nearHooks.ts` | The visit line on the page after a workout | still works: the desk-only offer | drawnNearOffer.test.ts |
| `MembershipCard.tsx` | Settings, Your gym; M1 of F675; verify, desk, renew | still works: the membership card (My gym and Settings, Your gym; the buttons verify, desk, renew) | membership.test.ts, r966MembershipRecheck.test.ts, f675-membership.test.tsx |
| `member_offers`, `member_check_in_near` | 0.87.0, 0.89.0 | still works: old versions | database tests of 0025, 0208, 0224, 0234 (Admin) |
| `session/finish.tsx` | The QR card with new words; the page itself is not changed | still works: the page after a workout (the QR card, the page itself) | finishFlow.test.ts, f675-finish.test.tsx |

Source of truth: the gym's register for visits and counted days, this phone for its own workouts, the membership answer for the plan. Refresh: My gym opens, a workout is saved, a check-in works, the app asks the gym (start, once an hour).
Android and iPhone: the same code and words. No difference.

## Pictures for the owner (cloud, branch lab/f673-design, dark, 360 x 800, text 1.0)
Made with the new test link `mettleup://qa-offer?state=<name>&to=<gym|finish>` (test builds only, the guard of `qa-plan.tsx`), sample answers in `offerQaSample.ts`. The card always with the real membership card above it.
1 not joined, 100 workouts, 180 days, 45 free days. 2 joined, 6 of 10, dots. 3 joined, 120 of 200, bar, date with the year. 4 new phone, "Keep counting". 5 the same without internet after the tap. 6 window over, "Send my workouts". 7 goal reached. 8 goal reached, membership ended. 9 pass only. 10 not verified. 11 days added. 12 after a workout, Q1. 13 Q1 with the reason of the offer. 14 after a workout, V1. 15 membership card with V2. 16 membership card with V3.
Pictures 2, 4, 12 and 14 also at text size 1.3. No other text size.
Before and after stand side by side for 2, 4 and 12.
Design call: no new page. One card gets a bar, one button and two sentences; the membership card gets one line. A board of real pictures is still made, because it is a new state that a member must understand.

## Order of going live
1. challenge-seen-in-app, then this change, in one app version (his "release"). 2. Admin's file of D10. No step of the app waits for it. 3. Only after both: offers above 60, 90 or 30 in the panel.
Way back of D10: the app works as with S0.
