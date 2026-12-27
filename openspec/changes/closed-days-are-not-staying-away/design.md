# Design: closed-days-are-not-staying-away

Paths under apps/dashboard/src/crm.

## D1. The days when nobody came
logic/attendance.ts, new pure `quietDays(visits, today): ReadonlySet<DateISO>`.
1. `days` = all days up to `today` with a visit of anybody AT THIS GYM: a visit with `atGymId` (the member trained at another branch) does not count. A location check-in counts: somebody was there. No day: empty set.
2. A stretch = `MIN_QUIET_STRETCH_DAYS` (3) or more days in a row without such a day, after the first of `days`, up to and with yesterday. Today never counts: the day is not over.
3. For each stretch, look at the days before it: from `max(first day ever, stretch start - 56)` to the day before the stretch. The stretch counts only when the register was kept there: at least `MIN_REGISTER_DAYS` (5) of these days have a visit, AND at least half of them (`have * 2 >= length`), AND at most 1 other stretch starts in them. The days of a stretch that counted before are left out of `length` (code review, 27 Dec: 4 closed days soon after a closure of 5 weeks).
4. All days of the stretches that count and that end in the last 366 days go into the set.

Worked out by hand (gym comes every day but Sunday, 60 days or more of history):
| Case | In the set |
| --- | --- |
| A usual week with a closed Sunday | nothing |
| Closed Monday to Saturday between two Sundays (8 days) | 8 days |
| Closed Sat, Sun, Mon | 3 days |
| Closed Sat, Sun | nothing |
| Closed 35 days for repairs | 35 days: the look is at the 8 weeks before it, so there is no edge where the rule jumps off |
| Today is the first day after 7 closed days, 6 am, nobody in yet | 7 days; and the same after the first check-in |
| A register kept Monday to Thursday only (each Fri, Sat, Sun empty), for months | nothing: more than 1 other stretch before each |
| A register kept on 1 day of 3 | nothing: less than half |
| A new gym: 4 visit days, then 5 empty days | nothing: fewer than 5 |
| One visit on day 3 of a 7-day closure | days 4 to 7 (4 days). Accepted: somebody was there |

**The empty list** (code review, 27 Dec: a broken entry machine must not read "everybody is coming as usual"). New pure `justQuiet(visits, today)`: the last such stretch, while it goes on or ended less than a week ago. Then Visits, Today and "Your numbers" say: "Nobody is on this list now" / "Nobody checked in from {from} to {to}. These days do not count as staying away. If members did come, add their visits." (Hinglish too).

## D2. The one rule reads it
`awayFacts(member, memberships, days, today, quiet)`: `quiet` is a needed argument, not an optional one, so no caller can forget it. Tests that call it get an empty set; no expected number changes.
- `awayDaysN` = days from `countFrom` to `today`, less the days d in `quiet` with `countFrom < d <= today`; never below 0. During a freeze 0, as today.
- `freezeDaysInWindowN` counts a covered day of the window also when it is in `quiet`; each day one time. With no freeze only the quiet days are looked at, so a big gym stays fast. So a new member is not "Not settled in" for the closed days. Its comment says so.
- `attendanceProfile(member, memberships, visits, today, quiet, windowDays?)`. `atRiskList` works out `quiet` one time from all `visits` that it gets. ownerNumbers.ts gives it the visits up to an older day, so it stays right for that day.
- assistant/answer.ts `awayDays(..., quiet)`: the caller (`membersInGroup`) and assistant/suggestions.ts work it out one time for a list.
- ui/screens/MemberDetail.tsx: `quietDays(snapshot.visits, today)` in a useMemo of its own.
- `daysSinceVisit` and each sentence stay the true number.
- The assistant's headline "Running plan, no visit in {days} days": when a quiet day lies in the last 56 days, it is "Running plan, no visit in {days} days. Days when nobody came to the gym are not counted." (member-words; Hinglish too). suggestions.ts: its count line stays ("Not seen for 10+ days" is true for each person in it).

## D3. "Last visit" on the member's page
New pure `lastVisitIsLate(profile, planRuns)` in logic/attendance.ts. `planRuns` = `coverageStartsOn(gymTerms(memberships), today) !== null`.
- No visit ever: false. On a freeze: false.
- `planRuns`: true when `riskBandFor(profile)` is 'slipping' or 'gone_quiet', or 'settling_in' with `awayDaysN >= 14`.
- No plan runs: true from 14 days on, as today.

## Each state
| State | After |
| --- | --- |
| Member came the day before a 7-day closure; the gym opens, 8 days since the visit | 1 day away: on no list |
| The same, 9 more days without a visit | 10 days away: judged as everybody |
| Day 1 and 2 of a closure | As today: a member who was away 9 days before can come on the list for these 2 days, and leaves it on day 4. "Your numbers" can show this small bump for these days. Accepted: on day 2 nobody can know that it is a closure |
| After a closure of 10 days or more, a regular member who did not come yet | On no list; the label on their page is "Not back yet" (grey), as after a freeze. True, so it stays |
| Freeze ends inside the closure | Counts from the end of the freeze, less the closed days after it |
| Pass member, archived member, plan ends within 7 days | As today |
| A gym with no register | No list, as today |
| Two branches: A is closed, some members of A train at B | A's closed days count as closed for all members of A; those who trained at B have their visit |
| Weekly member (gap 7, limit 18), 15 days since the visit | "Training", and the tile is not red |
| Member with no rhythm, 12 days since the visit | "Slipping", and the tile is red (before: from day 14) |
| New member, 1 visit 16 days ago, "Not settled in" | The tile is red, as today |

## Cost
One pass over all visits for each list (about 75,000 rows in a year for 500 members) and one small sort of at most 366 days. MemberDetail and each list keep it in useMemo.

## Neighbours that must still work
freezeDays.test.ts, attendance.test.ts, demo.test.ts, awayIdea.test.ts, audience tests, Your numbers (six months back), the Monday summary if it reads atRiskList, the Excel file of the list, the menu count (CrmApp), WhatsAppSheet's "Haven't seen you".
