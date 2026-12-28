# Design: pause-request-told

## Choices
- **D1 The pause is a fact of the server.** New helper `_plan_pause(gym, roster)` and one new key `pause` in the answer of `member_plan_requests`:
  `{"from":"YYYY-MM-DD","to":"YYYY-MM-DD"}` or null. Source: the approved pause request (`gym_plan_requests`, kind `freeze`) whose last day is
  today or later in India, and whose plan is still there and not cancelled. `seen_at` does not matter. Of several, the one that starts first.
  No table, column or saved data changes. The body is 0154's, word for word, plus this key. File 0199.
- **D2 An old app is safe.** It reads only the keys it knows, so `pause` is ignored. No new refusal code: an old app would show
  "Couldn't send it. Check your internet" for one, which is not true. So the server still accepts a second pause request; only the new app hides the button.
- **D3 A new app on a server without 0199 is safe.** No `pause` key reads as null; the card is then as today, apart from the new button and question.
- **D4 "Send now" for every desk call that a member waits for.** `PUSH_RPCS` gets `owner_decide_plan_request`, `owner_request_report`, `owner_set_order_status`, `owner_talk_reply`,
  `owner_save_diet_plan` and `owner_save_measurement`. All six write a note in `member_push_notes` in the same step. Four things stay with the run of each minute:
  a new challenge (one save can write 3,000 notes, 0073:212; it is news for the whole gym and nobody waits for it); saves of the gym records, `crm_push` (every desk calls it all day), so a workout plan, "you joined", "the desk added you",
  the answer to "add me", and a renewal that closes by itself through a sale by hand (0182) go within one minute; a fee request (HQ writes it in that same run).
  Known: a diet plan can go to everybody on a plan, up to 2,000 list entries (0073:93). That adds no load: a call only starts one run, a run has a fixed budget, and the rest goes with the next minute.
- **D5 A call that comes too soon, or meets a busy sender, is not lost.** HQ runs at most once in 3 seconds and today drops a second call; it now runs once more when the 3 seconds are over. When a run is still going (`busy`), it waits 3 seconds and tries once more. So a call waits
  at most 6 seconds before its run; after that the run of the next minute sends the note, as today.
- **D6 The open app reads again** on: the pop-up of a request (Android), a pull, a return to the app, and every 30 seconds while a request waits and the card is on screen (for iPhone and for a phone with alerts off). The 30-second read asks only for the requests, stops after 10 minutes on screen, and
  at once when nothing waits. Whichever read finds that a waiting request is answered, the plan is read again too, because its last day moved. One pop-up counts once (by its id). The newest read wins: an older one that ends later is thrown away.
- **D7 After "Take back", the fresh list and the answer of the call together say what happened.** Gone from the list and the call said "not taken back": the desk had answered. Gone, and the call said yes or nothing: taken back (a lost answer can still have worked).
  Accepted: a member who took it back on a second phone a moment before reads "The desk already answered this request."
- **D8 The panel tells "taken back" from "answered".** An answered request stays 14 days in the server's list; one that was taken back is deleted. So: row there and not waiting = answered at another desk (words as today); row gone = the new notice.
  Accepted: the list holds 150 rows (0044:276), waiting ones first. With more than that, an answered row can be missing and the notice then says "They may have taken it back."; the word "may" keeps it true.
  What was saved before the refusal has its own sentence: days given, or a plan sold with its fee due. "Yes, close the request" and Decline save nothing new.
- **D9 Language of the desk.** The kind and the name in the row and in "Needs you" stay English: their neighbours have no `t(...)`. The new notice goes through `t(...)` with its Hinglish, because the notice beside it (`stillArchived`) does.
- **D10 The pause line has one home, the membership card.** It draws the pause that is kept on the phone at once, and the first good read replaces it. The card alone writes the kept pause; a made-up answer of a test build never does.
- **D11 "Pause my plan" is hidden from the approval on**, not from the first day. A pause can be approved up to 90 days ahead, and a second approval would add days twice for one break. The card says how to change it.
- **D12 "Message your gym" takes the place of "Pause my plan"** (28 Dec 2026, his words: "pause my plan button goes away and something else comes in this place to keep the journey appropriate and logically correct"). It opens the page that the Gym tab has already, with a ready text. It has the name of that page and not "Message the front desk": a Question there goes to the gym owner or a trainer (0096), so the name says what is true. The desk's own phone number is not used: the server sends it only when no plan runs, and a change of the server is not needed for this.
  The ready text goes from the button to the page in memory, one time, for 15 seconds (`talkDraft.ts`); no link from outside can fill the box.

## Impact map
| touched part | also used by (screen, journey, other app, server) | still-works scenario | test or flow that proves it |
|---|---|---|---|
| `member_plan_requests` (0154) | "Renew my plan" and "Become a member" (plan list with prices), pay now, app versions in the shops | still works: renewing in the app | supabase/tests/0044, 0149, 0154, 0182 unchanged (app versions in the shops read this same list); new 0199 test |
| deploy/panel/proxy.js | every call of both apps goes through it | still works: messages, offers and answers go at once | deploy/panel/proxy.test.mjs (every call of both apps goes through it: the answer comes back unchanged) |
| deploy/hq/push.js `handlePushKick` | gym messages, offers, help replies, the alarm on failed alerts | still works: the sender is never called too often | deploy/hq/push.test.mjs (gym messages, offers, help replies, a busy sender), failedAlerts.test.mjs (the alarm) |
| logic/needsYou.ts `needsLines` | red number on Today, a tap on the line, "next request" | still works: a tap on the line opens the request | test/crm/needsYou.test.ts (red number on Today, "next request"), deskAskBell.test.ts; e2e join-answer-bell.spec.mjs |
| ui/PlanRequestsCard.tsx | money of a renewal, done-by-hand question, front desk without the right to give days | still works: the question before a second sale or pause | e2e request-done-by-hand.spec.mjs, desk-request-parts.spec.mjs; test/crm/renewPay.test.ts (money of a renewal) |
| app PlanRequestPanel.tsx, planRequest.ts | renew sheet, pay online, "Become a member" on "No plan yet" | still works: paying online for a renewal | test/shop/planRequest.test.ts, renewPay.test.ts, r1014Declined.test.ts |
| app MembershipCard.tsx | desk request card, front desk button, reports, fees | still works: the other cards of the Gym tab | test/shop/membership*.test.ts (desk request card, front desk button, reports, fees); pictures of task B7 |
| app push listener | rest alerts, gym messages during a workout | still works: gym messages during a workout | test/shop/r501FrontPush.test.ts, r590GymRing.test.ts; test/tracker/r720IphoneRestAlert.test.ts and r775HoldAlert.test.ts (rest alerts) |
| help article `my-membership` | in-app Help, Help on the website | none: words only, checked by the help tests | deploy/panel help tests |

## Who sees what
| Who, state | Sees | Can do |
|---|---|---|
| Owner | "Pause request from Ravi Kumar", dates, Approve and Decline | answer it |
| Front desk with no right to give days | the same line; "Only the owner can approve a pause." | decline |
| Trainer | the same as today | the same as today |
| Member, nothing asked | "Pause my plan", "Renew my plan" | ask |
| Member, pause request waits | the request, button "Take back my request" | take it back |
| Member, pause approved, starts later | "Your plan will be paused from 3 Nov to 9 Nov."; "Message your gym" in the place of "Pause my plan" | renew; message the gym; ask the front desk |
| Member, paused now | "Your plan is paused until 9 Nov.", also with no internet; "Message your gym" in the place of "Pause my plan" (not with no internet, as all request buttons) | renew; message the gym; ask the front desk |
| Member, pause over | no pause line; "Pause my plan" is back | ask |
| Member, declined | "The desk could not do this request. Please ask them.", "Got it" | ask again |
| Member, plan cancelled in the pause | no pause line | renew |
| Member with a pass, not on the list, or not verified | the card as today, no request part | as today |
| Member on an old app | as today, but the pop-up comes faster | as today |
| HQ | nothing new | nothing new |

## Other side
| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Member asks for a pause or a renewal | desk | "Pause request from Ravi Kumar" | Needs you, bell; phone alert by the gym's setting, at once when the plan ends within 3 days | panel open: 60 s |
| Desk approves | member | "The desk approved your pause. ..." and the pause line | pop-up (Android); open app changes by itself | pop-up 10 s; open app 5 s after the pop-up, 30 s without pop-ups |
| Desk declines | member | "The desk could not do this request. Please ask them." | the same | the same |
| Desk sells the renewal by hand | member | "Renewed: ..." | pop-up from the minute run | 60 s |
| Desk marks an order ready, asks for a report, replies, saves a diet plan or a measurement | member | as today | the same pop-up as today | 10 s (was up to 60 s) |
| Member takes the request back | desk | the row and its alert go; a desk that taps at that moment sees the notice | list read; bell line marked done | 60 s |

## Truth and refresh
Truth: `gym_plan_requests` and the plan in `crm_records`. Panel: reads the list each minute in view, and again before each answer. App: see D6; the pause line is
also kept on the phone, for this member only (D10).

## Android and iPhone
Same screens and words. The pop-up: Android now; iPhone with the change iphone-gym-alerts. Until then an open iPhone changes within 30 seconds, a closed one at its next opening.
PARITY.yaml keeps its line for iPhone pop-ups.

## Order of going live
1. Database 0199 (his yes names it), only after the live text of `member_plan_requests` was compared with 0154 (task A8). 2. HQ. 3. Panel. 4. The app, in the next release. Steps 1 to 3 change nothing bad for an old app. Way back: 0154's body of
`member_plan_requests` again, then drop `_plan_pause`; the former versions of the two Workers.
Order beside others: 0199 touches no function of 0196, 0197 or 0198.
