# The nightly safety copy still works when the gyms grow (F560, R-1229)

## Owner summary

**What is wrong today.** Each night at 03:00 the server makes one safety copy of all gyms. It makes the whole copy in one step, and that step
is cut after 8 seconds. When all gyms together are too big for 8 seconds, **no gym gets a copy that night**. It happened on 18 to 21 December.

| | Today | After |
|---|---|---|
| Last good night (22 Dec) | 4.6 MB: 2.1 seconds in the server, 4.1 with the download | the same copy, in 1 piece |
| Room | about 9 MB is safe: 70 to 150 more members with a photo | up to 96 MB, about 20 times the copy of now (a cloud test with 100 MB says the exact number) |
| One very big gym | can stop the copy of all gyms | only makes more pieces |
| HQ warns you | at 60% and 80% of the time | at 60% and 80% of the time and of the pieces, and when a night had to use the old way |
| Bringing a copy back | works | the same way; a big copy too (before, 105 MB needed twice the memory of our server) |

**Cost:** nothing. **Questions for you:** none. It needs your yes for one database change (0188) and one HQ deploy.

## Mentor view

Right problem, and it is urgent: new members with photos come now. The better way is not a longer time limit: on 21 December the limit was 55
seconds, and the whole server restarted, because the copy was built in its memory. So the copy must be made in small pieces.
What not to build: a paid server or a copy for each gym alone (a payment and its member could then come from two different moments).
My recommendation: build it now, before the bigger member photos (F584).

## Out of scope

- Photos and files in the file store: they are not in the copy today and are not in it after this.
- More than 96 MB: HQ warns at 60% of it. The next step then is bigger pieces or the paid plan.

## Removed or hidden

Nothing.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: main manager, ANSWERS 23 Dec 2026, 22:34 and 23:33 ("0188 = the nightly copy in small pieces; first item now"); F463 (the lasting fix)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: a server job; HQ's "Needs you" can show one more line of the kind it has
Preview: no: no change in the Android app
Critic review: openspec/changes/nightly-copy-in-pieces/review.md (goldfish-critic, 23 Dec 2026 23:50: 15 finds, all answered in the plan)
