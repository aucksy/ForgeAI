# Review of stopped-coming-alert

Reviewer: goldfish-critic, 29 Dec 2026, about 21:02 IST. 14 finds. All answered below; the plan is changed where it says so.

| # | Find | Answer |
|---|---|---|
| 1 | A gym where only some members scan the QR gets "90 members" on day 14 | Repaired in the one rule of the page (calm-today, `fewAreCheckedIn`), so the list and the alert are both right. SQL holds it too (D2); this gym is a named case |
| 2 | The desk stops writing visits for a week, two members still scan: all regulars look away | Repaired, D5 step 4: the alert waits when the last 3 days together have less than a third of the visits of 3 usual days. Visits at another branch do not count |
| 3 | The alert row can fail and the members are saved as told | Repaired, D5: after `_alert` the row must exist, else the gym's block is taken back. Test with a forced fault |
| 4 | "New" followed the list, not a visit: a missed alert after "Never", a repeated one after a renewal | Repaired, D4: count again only with a visit after `told_on`, and 7 days or more after it. `left_on` is gone. Both cases are scenarios |
| 5 | All gyms ring at 10:00 through about 10 pop-ups in a minute; a member at the poster waits | Repaired, D5: gyms are spread from 10:00 to 10:55, a few each 5 minutes, and at most 5 gyms in one step. The promise is "between 10 and 11" |
| 6 | One slow run takes back all gyms, and the second run stops at the same place | Repaired by the same step: a run every 5 minutes does at most 5 gyms that are not done, the one that waited longest first |
| 7 | The number of an older line and the word on the list disagree | Repaired, D6 and D8: an older line of this kind goes away when a new one comes; the list marks all members told in the last 7 days |
| 8 | "New" on Today already means "joined lately" | Repaired, D8: the word on Visits is "Just added" |
| 9 | "Message" on Visits opens an empty chat | Repaired, D8 and task 2.3: the ready message of Today is used there too |
| 10 | "Once a week, on Monday" can ring on Thursday | Repaired, D9: the first alert after the change is the next Monday |
| 11 | One odd date silences a gym for good | Repaired, D5: days are read with `_iso_day`, an odd one skips only this person; faults are kept in `gym_stopped_runs` and one total says how many |
| 12 | "Never" also stops the clean-up | Repaired, D3: keep rule 'gym_fn' with an own small tidy function each night |
| 13 | Four places where a builder must guess | Repaired in tasks.md: the same-list test, ci.yml, how the cases get into the database, the sentence in Settings |
| 14 | The reason for "panel first" was not right | Corrected, D10 |
