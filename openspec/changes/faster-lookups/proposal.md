# faster-lookups (R-1268)

## Owner summary

A check-in or a receipt makes the database read all plans or receipts of the gym to find one member's. Today nobody feels it: the biggest gym has less than 100 records. With 2,000 members it becomes slow. This adds 12 indexes: like the index at the end of a book, they let the database go straight to the right line. No screen, no answer and no record changes. It uses about 6 MB of our 500 MB for a gym of 2,000 members after a year. Rs 0. It waits for your yes for file 0207; there is no hurry.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, desk, member, HQ | the same as today | the same as today |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| none | nobody | no change | not told | - |

## Mentor view

Worth it only because it is small and safe. Do it on a quiet evening with other database files, never alone and never in a hurry. Left out: an index for HQ's "last desk activity", because it costs about 14 MB for a big gym each year and a small function change can do the same.

## Agreed-behaviour lock

Every function gives the same answer as before.

## Root cause

- Stage that missed it: the review of each database file did not ask how a function finds its rows when a gym is big.
- Type: works for a small gym, slow for a big one.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit list D-37
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/faster-lookups/review.md
No new design: no screen
Preview: no: no change in the Android app
Live: 0207 waits for the owner's yes that names it
