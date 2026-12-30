# True words when our server has a problem, and sharing switches that are always there

## Owner summary
**What you asked (23 Dec 2026, 17:23, and "clear the audit issues"):** repair the faults of the audit list. This is card R-1302: three small ones in the phone app that need no new decision from you.

| Moment | Before | After |
|---|---|---|
| Our server has a problem while a member's workouts are being saved | "3 changes are waiting for the internet": the internet works | "3 changes are not saved to your account yet. They are safe on this phone, and MettleUp tries again by itself." |
| "Bring back my workouts" while our server has a problem | "Check your internet, or try again in a few minutes" | "MettleUp has a problem right now, so your workouts are not back yet. Try again in a few minutes." |
| The gym asks for a member's workout report | the question names exercises, sets, weights, reps and notes, and says "The gym owner and desk can see it" | it names all that is in the file, also names, dates and times, cardio, the type, time and effort of each set, and says "The gym's owner and staff can open and download it for 30 days" |
| Settings, "Your gym", while the gym's leaderboard has not answered (no internet, a slow server) | the row "What my gym can see" is not there, so nobody can switch off "Share my workouts with my trainers" | the row is always there, and the switches too. The app keeps the change and sends it later |

**My view:** build them. Two matter most: a person must know everything that they send to the gym before they tap yes, and must always find the switch that stops the sharing.

**Who it reaches:** the row: each member of a gym, at a moment with no answer. The report line: members whose gym asks for a report. The others: few people, on a bad day of our server.

**Cost:** 3 small tasks, code runs in the cloud. No database, no new screen, nothing removed.

**Not here:** the app that goes on asking our server after a WhatsApp check ended (four screens, no member sees it), the line "Your phone and watch buzz" (the app never draws it), and a line on "My membership" when our payment server gives no answer (it would show an error about fees to each member of a gym that never uses them).

## Mentor view
- **Right problem?** Yes. A wrong cause sends a person to repair their own internet, and an incomplete question is not a real yes.
- **Is the report line too long?** It grows by about 20 words. It is read one time, before a yes that sends personal data. The privacy page says the same: "Gym staff", 30 days.
- **Could the server words be wrong too?** They show only when our server gave an answer that is an error. With no answer at all the line of today stays ("waiting for the internet"). A server that is silent looks like no internet to a phone, and the app cannot tell the two apart.
- **Could a switch promise what it cannot do?** The app keeps each change and sends it again until the gym has it. That works so today, for a change made with no signal.
- **Risk:** low. No change to what is saved, when it is sent, or what goes in the report.

## Root cause
Found by our own audit (Nov 2026), not by a member.

| Fault | Priority | What went wrong | Stage that missed it, and why | Gap type |
|---|---|---|---|---|
| A server fault reads as "no internet" | P3 | Each error that the code did not know fell into "offline" | User states: "our server is up but answers with an error" was not a state | STATE-NOT-LISTED |
| The report question leaves out parts | P2 | The words were written from the idea, not from the columns of the file | Test cases: no test compares the words with the file's columns | WORDS-BEHIND-THE-CODE |
| The sharing switches hide behind the leaderboard | P2 | R-133 made the page for one leaderboard switch; the trainer and machine switches came later on the same page and kept its door | Design: the door of a page was not looked at again when a new thing moved in | STATE-NOT-LISTED |

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | A change that waits is never lost, and "refused" ones wait the longest | R-942 | not touched |
| L2 | Changes that wait go at once when the internet comes back | R-764 | kept, also for changes that failed on a server fault |
| L3 | A bring-back line never says that the workouts are on this phone | R-1145 | kept |
| L4 | The report holds only workouts from the join day on; the member says yes or no | F121 | not touched |
| L5 | The words of each switch and the first paragraph of the page | Owner, R-910, R-551, F137 | not touched |
| L6 | "Your gym's leaderboard is not switched on yet." | R-133, the time before each gym had a leaderboard | replaced: it is not true when the gym only did not answer |
| L7 | No large-text tests | Owner's rule | none here |

## Who and what
- **Roles:** member. **Surfaces:** the Android and iPhone app.
- **iPhone:** the same shared code.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (the words before a person sends personal data)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb, 9590f02e-b3e7-4cf6-b396-f38b60197bd3 (new Watch chat since 30 Dec 2026)
- Source: new work (the audit list, small words of the phone app)
- Critic review: done 30 Dec 2026 04:05 (goldfish-critic, fresh reader): 16 finds, 2 blockers and 9 major; each has its answer in review.md
- Preview: no: each change is a line of words, or a row that exists, on a screen that exists
- No new design: words, and rows that members see today; before and after are in the owner summary
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
