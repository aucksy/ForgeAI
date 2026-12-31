# Code review of small-true-parts (R-1303)

A fresh reader, 30 Dec 2026, about 04:50, on the code before its commit. The question: "Can a member read or hear a line that is not true, above all about money?" No serious find.

| # | Find | Answer |
|---|---|---|
| 1 | The widget said "It shows here when enough members check in" also when the app had not asked the gym yet | Repaired: "It shows here as soon as we know", true in both cases |
| 2 | A gym plan with a PT pack beside it comes with the PT sessions, so "No joining fee." is missing | Kept: a missing line is not untrue. The plan and the spec say it now |
| 3 | An old "due" mark of a first setup that failed could stay, so the note could still show | Repaired: a saved profile writes "done". Test: the pounds case of unitsAndGymComeBack.test.ts starts with such a mark |
| 4 | After a join that failed and the return of the internet, "We found you ..." is said again | Kept: the reason goes from the page and the found gym is the news again. The line is true |
| 5 | A person who pays a first plan online read nothing about a fee, and the desk adds it when it approves | Repaired: "The desk may add a joining fee.", the words of the desk list (R-1301) |

Checked and right: the 7-day count is the desk's own; cancelled, unpaid and paused plans; the shared text and the routine page have one rule; the routine file is unchanged; no line is said two times by a live region; both buttons of the note; imports and callers.

Not checked by reading: two lines close together on an iPhone, and the calendar with TalkBack on a real phone.
