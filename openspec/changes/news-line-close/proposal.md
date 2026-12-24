# A news line on Today can be removed (F588, R-1191)

## Owner summary

**What you told us (23 Dec 2026, 22:39 IST):** "there was a scenario on the today section of the admin app where there was a
card that just kept sitting there about a user who joined in the app or did some action. I'm not sure what was that. And
there was no way to remove it."

**What it is:** the lines under "Latest from your members". A news line, for example "Vikram joined your gym in the MettleUp
app", goes away when you open it, when you leave Today and come back, or after 24 hours. With the panel open on Today for the
whole day, it stays the whole day, and it has no X. This fits your words best. It is read from the code, not seen on your screen. If you meant a request, that line goes away when the request is done or declined.

**My view:** a small fix, worth it. The bell already has an X with "Undo" for each line. Today gets the same.

| | Before | After |
|---|---|---|
| A news line on Today | No X. It stays up to 24 hours | An X. One tap takes it off Today and out of the bell, with "Undo" for 7 seconds |
| A request ("asked to join", a question) | Stays until it is done | The same. No X: it still waits for you |

**Questions for you:** none.

## Mentor view

Right problem. What not to build: an X on requests. A person who waits would then be forgotten.

## Agreed-behaviour lock

- Owner, 15 Nov 2026 (R-593): what is handled leaves Today. Kept.
- Owner, 16 Nov 2026 (R-604): the X in the bell never makes a request done, and Today still shows it. Kept.

## Out of scope

The bell itself. "Joined online" with a running free trial: that row has its own actions.

## Removed or hidden

Nothing.

## Gate

Lane: Standard
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: new work
Owner yes: "And there was no way to remove it." (23 Dec 2026, 22:39 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). He asked us to look into it and to rank it by our own rules; the main manager ranked it P2
No new design: the X and the "Undo" bar of the bell, at the end of a line that exists; he gets real pictures (f588-*.png) before the live deploy
Critic review: done, review.md
Preview: no: the gym panel only, no change in the Android app
