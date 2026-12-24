# A new terms date goes live in the right order (R-1242)

## Owner summary

**What is wrong:** when the MettleUp terms change, two things must go live in the right order: first the gym database, then the gym panel. If the panel goes first, every gym owner stops at the page "Please accept the new terms", and the button does not work. Only a note in the code says this order. Nobody is stopped today.

**What we do:** the check that runs before each panel deploy now says NO when the database does not know the terms date of the panel yet.

**Questions for you:** none. No screen changes.

## Mentor view

Right and small. It cannot happen often, but when it does, every owner is stopped at once. A test in the check costs nothing. We do not change the page itself.

## Agreed-behaviour lock

- 0033, 0067, 0157: an owner accepts each new date one time. Kept.
- R-931: the deploy check reads the cards and files of the commit that goes live. Kept.

## Out of scope

Reading the live database from the check itself (the list `docs/release/live-db.json` is written after each live change).

## Removed or hidden

Nothing.

## Gate

Lane: Light
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit find FN-B-time-panel-auth-data-04
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: light lane, one function in a tool of ours; own review in openspec/changes/terms-go-live-in-order/review.md
No new design: no screen
Preview: no: no change in the Android app
