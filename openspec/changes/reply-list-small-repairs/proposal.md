# reply-list-small-repairs (R-1323)

## Owner summary

Six small repairs after two fresh reviews (R-1320 replies reach the person, R-1254 gym delete). Our reply still shows when the gym server is down. A tap on "Did this solve it?" is not lost just after the first sign-in. Two English lines get Hinglish. HQ says "says it is gym X" for a question from the gym panel, because the browser tells us that. In HQ the delete button goes away after a gym is deleted. No new screen. It costs nothing. No question for you.

### Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner or staff, gym server down | our replies to the questions of this browser | as before |
| Owner or staff, panel in Hinglish | the empty list and the bell's spoken label in Hinglish | as before |
| Our team in HQ | "says it is gym IRON42"; "Deleted" in place of the delete button | as before |
| Member | no change | no change |

### Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| "Did this solve it?" just after the first sign-in | our team in HQ | the answer Yes or No | the feedback list | at once |

## Mentor view

Right, but small: none stops a gym. So they go with the next panel after 26 Dec 2026, not before. Not to build: a login check of the gym code in HQ. Words are enough, because nobody acts on that list alone.

## Agreed-behaviour lock

- After a sign-out, or in another branch, no late list is written (R-1320).
- Only the browser or person that sent a question can rate it, one time.
- A person's own number is never accepted as an "old number".

## Root cause

- Stage that missed it: the first review looked at the good way only (server answers), not at "the new way fails, the old way still works".
- Type: a new path without the old path as its fallback.

## Out of scope

- A page that was open before a deploy and does not know the new answer of the gym delete: a reload ends it.

Nothing that users see is removed.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: fresh reviews of 25 Dec 2026; tracker card R-1323
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/reply-list-small-repairs/review.md
No new design: no screen changes
Preview: no: no change in the Android app
