# verify-late-answer (R-1329)

## Owner summary

A person verifies a number with WhatsApp. The message arrives, but the good answer gets lost on a weak signal, or the person comes back late. Then we say "This took too long", and the person must send a second message. R-1325 repaired the biggest part: the server gives the same answer again for 2 minutes. This change closes the rest. (1) The gym panel ("Forgot your PIN?" and "Set up a new gym") asks one more time when the 10 minutes are over, as the join page does. (2) A question that hangs on a weak signal ends after 15 seconds, and the panel asks again. (3) A person who sent the message in time can come back up to 17 minutes after the message arrived, in the app, on the join page and in the panel. (4) The locked number is always gone from our store within 30 minutes, as the privacy notice says. No new screen and no new words. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner or staff, forgot the PIN, back after the 10 minutes, message sent in time | "Verifying your number…" for at most 5 seconds, then the new PIN card (before: "This code has run out") | set the new PIN |
| Owner, new gym, same case | the next step of the set-up (before: "This code has run out") | go on |
| Same people, no message sent in time | "This code has run out. Tap "Verify with WhatsApp" to get a new one." (as before) | start again |
| Same people, weak signal | the waiting card stays, and the panel asks again after at most 15 seconds (before: it could hang for minutes) | wait |
| Member in the app, back within 17 minutes after the message arrived | her gym (with R-1325 alone: "This took too long" 5 to 15 minutes after the end of the code) | join |
| Person on the join page, same case | the green tick | go on |
| Member in the app, later than that | "This took too long. Tap Start again." (as before) | start again |
| A stranger who knows only the number | nothing | nothing |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| A late verification counts | the gym | the same as for a verification in time: the join request, or the new PIN notice | as before | as before |

## Mentor view

Good and small. Point (3) counts most: people send the message, read other chats, and come back later. My view: do not make the time longer than 17 minutes. More time means that we keep a locked phone number longer, and then the privacy notice must change.

## Agreed-behaviour lock

- One verification makes ONE proof; its end time never moves (R-1325).
- The proof comes only to the one who holds the id of that verification (R-1325).
- No question while the page or the app is in the background.
- No red error in the first 20 seconds after WhatsApp (R-658 L2).
- The locked number stays at most 30 minutes after the verification (privacy notice, section 4D).
- After "This code has run out" the panel stops to ask (whatsapp-verify-uat).

## Root cause

- Stage that missed it: the impact map of R-1325. It named the panel and the app as "same server part, still works", but nobody compared how long each of them waits: page 5 minutes, app 60 minutes, panel 0 minutes, server 5 to 15 minutes.
- Type: one time limit, set in four places with four numbers.
- Repair of the stage: the design has one table with all time limits of one journey (design.md, "One clock"), and a test holds the server and page numbers together.

## Out of scope

- The words "This took too long" in the app. They are true after this change.
- The member app: its half is R-1341, by the mobile chat (4 tests and one small repair).

Nothing that users see is removed.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: K4 of the fresh hunt in the join code, 26 Dec 2026; tracker card R-1329
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/verify-late-answer/review.md (not done yet; nothing is built before it)
No new design: no new screen, no new words
Preview: no: no change in the Android app
