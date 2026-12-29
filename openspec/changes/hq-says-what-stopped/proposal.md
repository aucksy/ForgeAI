# HQ says what stopped, and prices show the paise (change id: hq-says-what-stopped, card R-1416)

Read in the code of 30 Dec 2026 (78ada26e6). Nothing live was read. Source: the audit list.

## Mentor view

- **Right problem: yes.** Some jobs of our servers run by themselves. A line in HQ is the only way that you hear about them.
- **Simpler way:** an email for each fault. No: HQ has one list, "Needs you", with a sound and a number. The new lines use it.
- **What not to build:** a page with all jobs and their times. You would have to go there to look.
- **My recommendation:** build it.

## Owner summary

**What changes for you in HQ ("Needs you").** Four new lines. Each shows only when it is true, and goes away by itself:
1. The look at online payments (each 10 minutes) had no good end for an hour.
2. The nightly billing job did not finish.
3. The AI money for the month is used up, so Help or the trial gyms get no AI answers.
4. The AI cost more than ₹2,000 this month. Nothing stops.

**HQ also shows the paise** when an amount has some. A payment that is 50 paise short says "₹0.50 less", not "₹0 less".

**A gym's web page shows the price with its paise**, as the join page does.

**Each Monday** a robot asks a public list if one of our libraries (ready-made code of others) has a known hole. If yes, you get an email from GitHub with only a number. "Tell Claude: library look" starts the repair.

**Cost.** Rs 0. No database step, no app release. One HQ deploy and one panel deploy.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Aakash in HQ | The new lines and exact amounts | Tell Claude the words in the line |
| A visitor of a gym's page | ₹1,499.50 where it said ₹1,500 | Join at the same price |
| Gym owner, staff, trainer, member | Nothing new | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| The payment look stops | HQ | Line, number and sound in HQ | 60 minutes, then the next look of the open page (1 minute) |
| A billing night fails | HQ | The same | In the morning |
| The AI money is used up | HQ | The same | With the first question that gets no answer |

## Root cause

- **What was missed:** each job wrote its fault in the log of the server, and nobody reads that log.
- **First stage that could have caught it:** the plan, table "Other side" (it did not exist when these jobs were built).
- **Type:** SILENT-STOP. R-1236 repaired the nightly clean-up in the same way; this change does the rest of the family.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-475: a paying gym is never stopped by a money limit | assist.js | Unchanged |
| The limits of the AI money ($80 Help, $15 trial gyms) | help.js, assist.js | Unchanged |
| Online buying of MettleUp plans is off | billing.js | Unchanged |

## Out of scope

- An entry machine that is offline (a new line on Today: a design).
- An outage note that opens again; a look at the Hevy page.

## Gate

- Lane: Full
- Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes HQ and the gym page, not the Android app
- Critic review: review.md
- No new design: lines in a list that exists
- Needs his own yes later: the HQ deploy and the panel deploy
