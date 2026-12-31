# Review: phone-small-faults-2

A fresh reader (goldfish-critic) read the plan of b46f6141e and the code on 28 Dec 2026. 12 finds.

| # | Size | Find | Answer |
|---|---|---|---|
| 1 | blocker | The new report question still left out the kind of set, exercises done together, speed, incline and level | Taken: the question names all; the table in design.md, part 3, says which word stands for which column |
| 2 | major | A Google Drive restore puts the settings back too, from two more places | Taken: one function, called from all four places |
| 3 | major | On the first pages the page closes after a restore, so a line on it is never read | Taken: a notice in the opened app, not a line on the page |
| 4 | major | "Add to what's here" restores no settings, and would ask and say something untrue | Taken: only the settings of the file raise the question, and Add reads none |
| 5 | major | Taking the team's pop-ups away can take an unread one (no internet, or the page open in a pocket) | Left out of this card: a right repair is larger than its use; a swipe removes the pop-up |
| 6 | major | The line "Rest alerts: On time" is never drawn | Left out |
| 7 | major | `notificationsGranted()` alone is a weak reading, and it misses one switched-off kind | Taken: `remindersBlockedBy()`, and a second sentence for the kind |
| 8 | minor | The cause was wrong: `refreshReminders` sets the reminders also with no permission | Taken: text corrected |
| 9 | minor | The iPhone has no workout reminders | Taken: written in "Who and what" |
| 10 | minor | A late pop-up stays | Left out with 5 |
| 11 | minor | A member who said yes to the old question sees "Try again" | Taken: scenario G1b; the new question stands above that button |
| 12 | minor | Decisions left to the builder | Taken: the function, the words, the names and the phone flows stand in design.md and tasks.md; no help article for members speaks of the report, so none changes |

Found by the builder: test/shop/gymReport.test.ts:86 allows 200 letters for one line. The question is two paragraphs; the limit stays.
