# second-tap-stays: a quick second tap never reaches the page behind a closing pop-up (R-1353)

## Owner summary

On Profile, a member opens the menu of a workout, taps "Save as routine" and taps "My routines" two times very quickly.
The routine is saved one time, but the second tap also opens the workout page behind the pop-up. After "Done" the member
is on the workout page and not on Profile. Nothing is lost. After this change the second tap does nothing. The same is
true for each pop-up list of the app, on Android and iPhone.

## Mentor view

Worth a small fix: people tap twice when a phone is slow, and then the app seems to jump by itself. One rule in one place
covers each pop-up, so we do not repair page after page. The cost: for 0.3 seconds after a pop-up closes, while it
still slides away, the page behind takes no tap and no swipe. A person needs longer than that to see the page.

## Root cause

A pop-up list is a window of its own. When a row is tapped, Android takes the window away at once and only its picture
slides out. A second tap in that moment goes to the page behind. R-1141 made two quick taps save one routine, but it looked
only at the save and not at what lies behind the list. Stage that missed it: the plan of R-1141 (no line for "what is under
the finger when the pop-up goes"). Gap type: a tap that lands on the next thing. Found by the phone round after the tag of
0.89.0 (run 52691893959, U436, 2 of 2 tries at the large text size), TF-612.

## What changes

- New `apps/mobile/src/components/ui/TapShield.tsx`: a plain view around the pages that takes a tap for itself while a
  pop-up is on its way out.
- `apps/mobile/src/components/settings/SettingRow.tsx`: an on/off switch does not flip in that moment.
- `apps/mobile/src/app/_layout.tsx`: the shield goes around the pages (`Stack`).

## Gate

- Lane: Standard
- Source: red phone test after the tag of 0.89.0 (TF-612, U436)
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3, f53e6344-7efc-43bd-8093-a9f1de8f4dfd (the new Mobile Apps chat took it over, swap of the chats, 30 Dec 2026)
- Critic review: done (review.md)
- Preview: no: nothing new to look at; one wrong jump goes away
- Owner yes: "So you do not have to ask me to fix something. That is wasting our time" (28 Dec 2026, 08:54:18 IST)
- No new design: no page, word or picture changes
