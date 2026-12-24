# The words on a screen match what happened (R-1145: A-69, D-26, D-30, B-30, A-36, C-37)

## Owner summary

Some lines in the app were written once, for the normal case. When something else happens, they are wrong: "Check your internet" when our server has the problem, or "get an answer at once" when no answer comes. This change corrects these lines. There is no new screen.

| Part | Where | Today | After |
|---|---|---|---|
| A, in a normal week | Help and feedback | "Ask a question and get an answer at once." | "Ask a question. You often get an answer in a few seconds. If not, the MettleUp team replies under \"Your questions\"." |
| A | A message, a question or a search that got no answer | "Check your internet" or "No internet", always | It names the internet only when the phone reached no server. Else it says that no answer came, and what to do. |
| A | "Write back" to the gym with no answer | "Check your internet and try again", and a second try can send the text two times | It says that we could not confirm it, and to look at the conversation first |
| A | "Take back my question" that fails | "Could not send. Check your internet and try again." | "We could not take your question back. Try again in a moment." |
| A | Settings, "Messages from my gym" | News and an offer. "It can take a few minutes to reach you." | News, an offer and replies. "It can sometimes take 15 minutes or longer." |
| A | The start-up error page | The line for help is out of date | The start-up error page names the right place for help |
| B, sometimes | "Pay your gym", when a fee shows and the next read fails | The fee disappears | The fee stays |
| B | "Pay for this order", when our payment server fails or says no | "Online payment is not set up at this gym yet." | It says that it did not work just now and the button stays, or "Ask the desk about this order." |
| B | A workout that stayed open since another day | "Workout in progress" | The same, with "Started 3 Mar" |
| B | Two photos a year apart | "400 days apart" | "1 year 1 month apart" |
| B | The gym widget (Android) with an old reading | "Last checked 6:05 pm" | "Last checked Mon 6:05 pm" |
| B | Hevy and Strong import, muscle tips, badges, two home programs, machine steps in pounds, first routine | A promise or a path that is not right | The true rule or the real path |
| C, rare | A screen that failed while saving also fails | "Your workout is safe." | "Your newest sets may not be saved yet. Tap \"Try again\" and keep the app open." |
| C | A Drive restore with one last step open, a Drive sign-in that ran out, and a failed bring-back | It names a button that does not exist, or the internet | It says what to do now |

Cost: no money, no server change, no database change. Old app versions keep their old words and keep working.

**My view:** build A and B now. C is short and can go at any time. In part A the lines that need no other work go first.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| A member with a gym, online | True lines about gym messages, replies and payments | Try again, or ask the desk |
| A member with no internet | "Check your internet" as today | Connect and try again |
| A member while our server fails | "did not answer" or "could not confirm", with the next step | Try again in a few minutes |
| A member that the gym removed | "This phone is no longer joined to the gym. Join again with its code." | Join again |
| A member with no gym | True lines about help, badges, programs and dates | As today |
| Gym owner, staff, trainer, HQ | No change | No change |

### Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| A member sends a new message or a question again after "did not answer" | The gym | One message (the once-only id), one question (the gym takes one open question at a time) | The bell, as today | As today |
| A member writes back again after "could not confirm" | The gym | The text one time, when she looks first. The same text two times, when she sends it again and the first one had arrived | The bell, as today | As today |

## Mentor view

Is this the right problem? Yes, but it is small. No member loses data through these lines. A wrong line sends her to the wrong place: she turns her Wi-Fi off and on while our server is down, or she looks for a Settings row that is not there.

The simple way: no new error system with many kinds. Three answers are enough: "the phone has no internet", "we got no answer" and "we could not confirm it". Where the app only reads a list, one neutral line is true in each case and needs no new code.

What not to build:
- No new name inside the shared routine file yet. Members have app 0.86.0, which refuses a file with another name. So this change only teaches the app to read the new name. Writing it comes later. Nobody reads that name in normal use.
- No change of the "In use" tick "Show after every set of this exercise". It is wrong only after the last set, his own rule covers that, and 7 phone tests and the store pictures read it.
- No warning on the Gym tab each time a list could not be refreshed.
- No line about payments on the Plan card when no fee is known. The app cannot tell "payments are off" from "a fault" there, and most members owe nothing.
- No error report about a failed payment read. Reports of this kind are switched off until the owner's yes (R-634).
- No line for rest alerts that are on time. The app never shows this row (R-720), so there is nothing to repair.

My recommendation: build the parts in this order. A builder can stop after any part.

## Root cause

- What people saw: a line that is not true for them.
- Stage that should have caught it: tests and the critic. The words were tested as a fixed text ("this constant has this text"), so the test passed while the line was wrong. No test asked "is this line true when the call fails, when the gym removed her, when the phone is new and empty, when the day is another day".
- Gap type: a sentence that states a fact but is not driven by that fact. The gap register holds this type already, so the repair is a rule for the stage: task 4.1 adds one test, `apps/mobile/test/words/wordsMatchState.test.ts`, that feeds each state to the function and reads the line. A new line that states a fact gets its row there.
- Proof of the repair: this test is red on the code of today for each part.

## Agreed-behaviour lock

- "In use" does not open after the last set of an exercise (his words, 3 Nov 2026). It stays.
- A failed payment read keeps the last answer, and a "Paid" never goes back within a visit (R-669, 29 Nov 2026).
- With payments off on the server, the app shows no payment part (R-328, 4 Nov 2026).
- "We could not confirm this was sent. Try again." stays for a sent question with no answer (R-946, 9 Dec 2026).
- Sending a new message again after a lost answer never makes a second message (R-946, the once-only id). A question cannot double: the gym takes one open question at a time. "Write back" has no such id, so its line tells her to look first.
- The privacy lines, the sharing lines and his approved trainer lines (3 and 14 Nov, 5 Dec 2026) are not touched.
- "Previous" and "Next", never "Last" or "Today" for workouts. "Last checked" on the widget is about the gym, not a workout, and stays.

## Already repaired, or with another change

| Item | State |
|---|---|
| "New" dots that light up again after a year (A-36) | Repaired: the dots read a full date |
| The help article about a card that was switched off (D-26) | Repaired: the page is held back |
| The wait for the WhatsApp message with no internet (D-30) | Repaired by R-1134 |
| A call that never ends (D-64) | Repaired by R-1142. This plan uses its answers |
| Quiet gym lists after a change in the gym | R-1136 |
| "Get your trainer's plan" on the join page | The join lane owns this page: handed over in the report |
| "Your trainer will get in touch" | The true repair is an alert to the trainer on the server. His approved words stay. Handed over in the report |
| The coach's words, MettleUp Plus "I already paid" | Both are switched off |
| The daily limit of the voice button | A server line. Handed over |
| A once-only id for "Write back" | The true repair is on the gym server (a database change). Handed over in the report |
| "Finding your gym by number is not open yet." when our own table cannot be read | The server itself says NOT_AVAILABLE then (deploy/panel/phoneInbound.js). A server line. Handed over |
| The words of the join boxes and the terms sheet about gym messages | iphone-gym-alerts, R15. This change writes only the line in Settings and the Android kind, and that plan has no text for these two |

## Scope

In: the member app on Android and iPhone, and the Android gym widget. Roles: member. Out: the gym panel, HQ, the server, the watch apps. Nothing that users see is removed.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: my find (audit rows A-69, D-26, D-30, B-30, A-36, C-37)
- Critic review: openspec/changes/words-match-what-happened/review.md
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- No new design: words, and one line with "Try again" in a style that the page has today; no new screen, card or page
- Preview: no: words with the same layout; the phone flows of section 4 prove them on both phones

The lane is Full for each part, also when a builder lands one part alone: part A touches the sign-in with a number and the kind of gym alert, part B touches the payment of an order, and part C touches the words after a failed save, restore and sign-in.
