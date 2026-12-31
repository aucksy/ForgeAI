# Six small repairs on the servers (R-1249)

Six faults from the audit list. No new screen, no database step, no cost.

What people see:
- A member who asked for help: when the pop-up for the team's reply fails for a moment, HQ tries once more, and the team can try again. The same reply never stands two times.
- MettleUp's team in HQ: the Log says "Not saved: ..." when a change was refused or failed. After a reply HQ says what happened: we sent a pop-up, the pop-up did not go out (the words stay in the box for the next try), or the app was probably removed.
- A gym owner who speaks to the AI Assistant: when the assistant is paused, rests till next month, or the requests of the day are used, the owner reads that at once, not after seeing the spoken words. We do not pay for that speech.
- Nobody sees the last two: the server log keeps the status and a short code of a refused call, and the cloud check of Razorpay tries again when Razorpay says "too many requests" in the middle of the check.

## Mentor view
Good idea. Each fault is small, but each one makes us say something that is not true or pay for nothing. They stand in the same two servers, so one review and one cloud run cover all six.

Root cause: an action was written down, counted or forgotten before its result was known. The repairs look at the result first.

No new button: "Send reply" itself tries the pop-up again, and the words above it say so.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: tracker card R-1249; audit list C-93, C-75, D-31, D-43; cloud run 51568336017; one log line of the voice routes
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (23 Dec 2026, 17:23 IST)
Critic review: openspec/changes/server-small-repairs/review.md (fresh critic, 24 Dec 2026)
No new design: words in HQ, no new part on any screen
Preview: no: no change in the Android app
