# full-space-said-at-the-desk (R-1322)

## Owner summary

The server can answer "this gym's space on MettleUp is full". The desk must then say so in plain words, lose nothing, and never take a member's money a second time. After this change each place that saves says the reason and who to write to. What waits on a device goes by itself when there is space. No new screen, no new button. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner or front desk, a save | "This was not saved, because your gym’s space on MettleUp is full. Everything saved before is safe. Write to contact@mettleup.fit and we will add space." | write to us; go on with other work |
| Owner or front desk, work done with no internet | one line on the bar: how many things wait, and that they go by themselves | Refresh sends them again at once |
| Front desk, new money for a member whose earlier payment waits | "An earlier payment of this member is kept on this device … Do not take it again." | nothing to take |
| Owner, an import that found no space | the reason above the rows, and to undo and import again after space is added | the same |
| Member | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| We add space for a gym | that gym's desk | the line goes away, what waited is saved | the panel's next try | at most 5 minutes, or at once with Refresh |

## Mentor view

Right problem: yes. Words like "try again" send the desk round in a circle and can make them take money again. Not to build: a new screen for space.

## Agreed-behaviour lock

- A payment or a sale without an answer waits on the device and is sent once.
- The cancel of a receipt waits too, and never stops the right payment after it (R-1261).
- A stopped import is finished in one way only: undo, then import again (R-1261).
- A plan refusal stops the waiting list at the first item, as today.

## Root cause

- What happens: "space is full" was read as "try again later" or as a plan refusal, so one waiting item held up all others.
- Stage that missed it: the list of server answers in the design of the waiting list did not have this answer.
- Type: one answer of the server without its own words. Same family, read: records, shop, diet plans, photos, gym page, sign-in, "Put gym online", import.

## Out of scope

- A page where the owner sees the used space.

Nothing that users see is removed.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find; tracker card R-1322
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Live yes: "Yes" (Aakash, 25 Dec 2026, 22:37 IST) to "May all gym panel, HQ and database updates on this list go live in the night of 26 December?"
Critic review: openspec/changes/full-space-said-at-the-desk/review.md
No new design: no screen changes; one line on the bar that exists, and the error places that exist
Preview: no: no change in the Android app
