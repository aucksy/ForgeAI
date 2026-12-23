# Pass visits keep their company (R-829, with audit rows C-16 and A-68)

## Owner summary

**What you asked:** "Editing a pass member never moves or wipes their old pass visits" (tracker R-829), and on
23 Dec 2026 your yes to plan, build and put into the main code the open data problems.

**What goes wrong now.** Riya trains on FITPASS and scans your QR 12 times in November. On 28 November the desk changes
her company to cultpass. Visits > Pass visits then shows FITPASS 0 and cultpass 12, and you claim from the wrong company.
If the desk unticks "Comes with a pass", all 12 visits disappear.

**My view:** build it. It is claim money, and it is small.
- The panel will remember which pass company a member had, and from which day to which day.
- Each new visit will also save its own company, wherever it was made (QR, desk, another branch, door machine).
- I cut three things from the 9 December plan: a one-time rewrite of old visits (a guess), a "Fix today's visit"
  button (today's visit now corrects itself), and a separate door-machine step.

**What changes for each person**

| Who | What they see |
|---|---|
| Owner | Past months stop moving when a member is edited. If the company was picked by mistake, the owner can move the earlier visits, on purpose, while editing the member. |
| Front desk and trainers | The same edit form. One line says the earlier visits stay with the old company. They cannot move them. |
| Member | Nothing changes in the app. |
| HQ | Nothing changes. |

**New words** (all on the member's edit form and the Pass visits page; full list in the design)
- Edit form, owner: "Earlier visits": "Keep with FITPASS" or "Move to cultpass". Keep is already picked.
- Edit form, under it: "Riya has 12 earlier FITPASS visits. They stay with FITPASS. cultpass counts from today."
- Pass visits page, only when a month has such visits: "3 of these visits were saved without a pass company. We count
  them for the company on the member's page, so match them with the company's statement."

**Who is told, and how fast**

| Action | Who must know | What their screen shows | How fast |
|---|---|---|---|
| The desk changes a member's pass company | The owner, on another device | Today's visit under the new company, all earlier visits where they were | 15 seconds |
| A pass member scans the gym's QR | Desk and owner | "FITPASS visit" beside the name in the register, one more on Pass visits | 15 seconds |
| The owner moves earlier visits | The desk, on another device | The same new counts | 15 seconds |

**Old visits with no company saved.** They stay as they are. We do not write a company into them. They count for the
company on the member's page, and the page says so in one line. Visits already lost by an earlier edit stay lost.

**Needs your yes later, by name:** one live database change (number 0181), "each visit saves its own pass company". The
panel fix works without it. It protects visits when an old panel page is still open on a gym computer.

**Questions:** none.

## Mentor view

- Right problem? Yes. The owner matches a company's payment against this count once a month. A count that moves after the
  month ends cannot be trusted.
- Do most gyms need it? Only gyms with pass members. For those gyms every edit of a pass member is a risk, and real
  members have been joining through the gym QR since 23 December 2026, so real visits are now being saved without a company.
- Simpler way? The 9 December plan edited four server functions and added a third kind of value on each visit. Today's
  code allows one server rule for every writer, and a dated record on the member. That is less code and works offline.
- What not to build: a one-time fill of old visits (it would write a guess as a fact), a log with typed reasons, a
  button on each visit, and a "merge two companies" tool.
- What it costs: about one build day, no monthly cost, one live database change.
- Recommendation: build the panel part first, then ask for the live database yes.

## Agreed-behaviour lock

| Agreed | Where |
|---|---|
| "Editing a pass member never moves or wipes their old pass visits" | tracker R-829, T168 |
| "I don't do words": words are decided by me, the second reader improves them, I finalise | his answers 9 Dec 2026 ~20:45 IST, point 7 |
| "I approve it if you have ensured everything is good" (the words of this change) | 9 Dec 2026, docs/designs/R-829.md "Words: final" |
| After a switch, visits from that day count for the new company; earlier ones stay | docs/designs/R-829.md S-a |
| Unticking keeps earlier pass visits in their month and company | docs/designs/R-829.md S-b |
| The member tile counts only the company named under it | docs/designs/R-829.md S-g, Q3 |
| A day before the pass began is not a pass visit | docs/designs/R-829.md N-b, Q4 |
| One visit per person per day, the same count in the table, the people list and the Excel file | docs/designs/R-829.md K1, S-j |
| The company on a visit made today may still change; after the day ends only the owner may correct it | docs/designs/R-829.md K2, Q-a |
| No one-time fill of old visits | docs/designs/R-829.md K6 |
| Every live database change needs his yes that names it | MettleUp rules |

## Root cause

Found by the audit (finding FN-A5-panel-logic-2-2-01), not by him or a gym.
- What was wrong: the member's page held only the pass company of now, with no dates, and three of the four ways a visit
  is saved did not save the company. So the past was worked out from the present.
- Stage that missed it (4 Nov 2026, pass members): the user-state check had no "edited later" state.
- Type: a record of the past read from a setting of today. The user states in this design carry "changed later",
  "stopped" and "came back" as their own rows, and the tests start from those rows.

## What Changes

- The member's record keeps the pass companies they had before, each with its first and final day.
- A visit counts for its own saved company; with none saved, for the company the member had on that day.
- Today's visit follows the member's page until midnight. After midnight it changes only by the owner's correction.
- The edit form asks the owner one question when the company changes and earlier visits exist.
- A back-dated check-in takes the company of that day.
- The Pass visits table, people list, Excel file and member tile count one visit per person per day.
- A member edit made without internet carries the same rules when it is sent, and no longer puts back a pass company that
  another device changed.
- One server rule (0181) saves the company on every new visit and protects it.
- Help article, What's new and Hinglish words.

## Out of scope

- Per-visit rates or claim amounts.
- A name for the branch or the door machine in the Excel file (old note C1, C2).
- Privacy notice wording about pass companies (A-08 family).
- The member app, the watch, HQ and the website.

## Removals (his yes needed first)

None. No screen, button, number or line goes away.

One behaviour stops, and it is the bug itself: changing the company no longer moves every earlier visit without asking.
The owner can still do that on purpose with "Move to".

## Capabilities

### New Capabilities
- `pass-visits`: how visits by pass members are saved, counted, corrected and shown.

### Modified Capabilities
None.

## Impact

Panel (member form, member page, Visits, Pass visits, offline waiting list), the live database (0181), the help article,
What's new. No member-app file.

## Gate

- Lane: Full (member data)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: my find
- Preview: no: only the gym panel and the server change; nothing in the Android app changes
- Critic review: not yet
- No new design: one two-option question in the same chip style inside the pass part of the existing edit form, shown only
  when the company changes, and one line of text on the Pass visits page; the layout stays. Real pictures of both are taken in UAT.
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Not covered by that yes: the live database change 0181. It waits for his own yes that names it.
