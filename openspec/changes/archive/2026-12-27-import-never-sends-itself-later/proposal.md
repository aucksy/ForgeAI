# import-never-sends-itself-later (R-1261)

## Owner summary

An import saves many plans and receipts. When the internet stops during it, the page tells the owner: tap "Undo this import", then import the same file again. After this change the panel also keeps to that: nothing of the stopped import is sent later by itself, so every plan and receipt comes in once.

The cancel of a receipt is different: nobody has to do it again. When the internet stops during a cancel, it waits on the device and arrives later, with its reason.

The desk sees no new screen and no new button. If an import from before this change still waits on a device, one line on the bar says how to finish it, one time. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, import stopped by the internet | the import page's own words, without the sentence about "this payment" | Undo, then import again |
| Owner, one time, with an import that waits from before this change | "An import from this device did not finish. Open “Import members” and tap “Undo this import”. Then import the same file again. If you did this already, you are done." | the same; OK hides it |
| Owner, a cancel stopped by the internet | "not sent yet" on the bar, as today; then the receipt is cancelled on every device | as today |
| Front desk (also with the Trainer tick), one time, with an import that waits from before this change | the same line on the bar | OK hides it; the owner does the undo and the import |
| Member | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| The cancel is sent | the other devices of the gym | the receipt as cancelled | their next look at the records | as today |

## Mentor view

Right problem: yes, it is money. First idea: send the whole import later by itself. A fresh critic showed that this gives everything two times when the owner follows the page. So the simple rule wins: one way to finish an import, and it is the one on the page. Not to build: a second way.

## Agreed-behaviour lock

- The import page's words "Undo this import", then "import the same file again" stay.
- A payment or a sale without an answer waits on the device and is sent once (review MUST 1). This stays, also for a member who came from an import.
- The first reason of a cancelled receipt stays.

## Root cause

- What happens: the waiting list took an import for a payment, because both hold receipts.
- Stage that missed it: the impact map of the import. It did not name the waiting list as a neighbour, and no test had an import without an answer.
- Type: code for one thing meets a list of things. Same family, read: members, member changes, visits and offline sales wait one by one, so they are right.

## Out of scope

- An import that stops still needs an undo by hand.
- A payment that waits for a member who was removed on another device. Rare; it has its own row in our list of open work.
- A later payment for a plan that waits for another person. It has its own row in our list of open work.

Nothing that users see is removed, other than the sentence about "this payment" after an import.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find; tracker card R-1261
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Critic review: openspec/changes/import-never-sends-itself-later/review.md
No new design: no screen changes; one line on the bar that exists
Preview: no: no change in the Android app
