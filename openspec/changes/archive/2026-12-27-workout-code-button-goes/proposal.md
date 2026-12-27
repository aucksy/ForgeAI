# The dead button "Check workout code" goes (R-1321)

What people see: the page of a member in the gym panel has one button less. Nothing else moves.

Why: the button asked for a code from the member's app. The app shows no such code since 2 November 2026 (R-279). So the desk could type nothing, and an owner could think that the member does something wrong. The workout offer in the app counts the workouts by itself.

Cost: none. No database step. Way back: the old panel version.

## Mentor view
Good idea. A button that can never work costs trust each day. Repairing it (R-1257) was withdrawn, because nobody needs the code any more. This also closes finding FN-L19-panel-ui-shell-01 (the same code could earn extra days again and again).

Root cause: when the app lost the code (R-279), nobody looked at the other side, the panel.

## Who sees what
| Who | Before | After |
|---|---|---|
| Owner, member's page | "Training pattern" with the button under it | "Training pattern" without the button |
| Front desk, member's page | the same button | no button |
| Owner, page Offers, server without the offers | a sentence that sends to the button | "Until then, you can give a member free days by hand: open the member, then Freeze / extra days." |
| Member | nothing | nothing |

## Still works
- Free days by hand: Freeze / extra days, reason "Gift - Extra days".
- The workout offer in the app, its rewards and their undo.
- The visits, the training pattern, the machine number card under it.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: evening list of 25 Dec 2026, question 5; finding FN-L19-panel-ui-shell-01
Owner yes: "Yeah, the fifth is also good." (25 Dec 2026, 19:59 IST), to: remove the button "Check workout code"; live in the evening of 27 December
Critic review: openspec/changes/workout-code-button-goes/review.md
No new design: one button less, no new part
Preview: no: no change in the Android app
