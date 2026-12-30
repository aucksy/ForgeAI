# The black bar above the bottom tabs goes away (F653, R-1410)

## Owner summary

**What you told us (29 Dec 2026, 11:20 IST, with a picture of Profile):** "There is a persistent black bar right above the
navigation bar which does not go away.... For next release after the one tomorrow". Then at 11:28: "If its possible to out in
tomorrows release, do it".

**My view:** you are right. On 6 December we kept an empty strip at the bottom of every page for the round Help button, so it
never covers a row. That strip takes about 8% of the screen, all the time. The cost was not told to you then.

| What you see | Before | After |
|---|---|---|
| Workout, Gym, Profile and every page that scrolls | The page is cut 64 points above the tabs; under the cut it is black | The page runs down to the tabs, or to the edge of the phone |
| The round Help button | In the empty strip, always | Over the page. It goes away while you scroll down and comes back when you scroll up |
| The end of a page | The last row above the strip | The same: the list has that room at its end, so the last row is never under the button |
| Pages with a fixed button at the bottom (New exercise, a routine's page with Start, choosing exercises for a workout) | The strip under them | The same as today |

**Nothing goes away.** The button, its place, the drag and the switch in Settings stay.
**Questions for you:** none. Real phone pictures come before the release.

## Mentor view

Right problem, small change, no data. Cost: at the top of a page the button can lie over the right end of one row until the
member scrolls a little. That is how round buttons work in most apps. What not to do: take the button away. New members use it.

## Agreed-behaviour lock

- Owner, 6 Dec 2026 (R-935): the strip stays "if you have fixed the original issue". Replaced by his words of 29 Dec 2026.
- R-704, R-872: the last row of a list is never under the button. Kept, by the room at the end of the list.
- R-452: an unread answer brings the button back when it is switched off. Kept.
- R-704: the button hides while an Undo bar shows, and with the keyboard. Kept.
- R-934: the last row ends above the phone's own bottom bar. Kept.
- R-1156: a text box and its button stay above the keyboard. Kept.

## Out of scope

Pages with a pinned bottom bar, Coach (switched off). The watch, the gym panel, HQ.
F340 (no Help button in the set-up).

## Removed or hidden

The empty strip only. The button steps aside for the time of a scroll down.

## Impact map

| Journey | What can break | Still works, proven by |
|---|---|---|
| Every page that scrolls (43 through ui/Screen, 17 with their own list) | The last row under the button or under the phone's bar | test bubbleListRoom, bubbleStrip; phone part uat (r872, r934) |
| Tapping a control at the right end of a row | Help opens instead | the button is away after a scroll down; whole phone round |
| Typing on a page | Page jumps, box behind the keyboard | r1156 tests; the room does not change with the keyboard |
| Undo bar on Workout and Body | Bar in a new place | it already had this place with the button off |
| Sheets with an exercise list | Empty space at the end | test: a sheet has no room for the button |
| Help itself | Cannot be found | the button is there on every page at rest, at the end and after a scroll up; Settings, Help and feedback |
| Gym panel, HQ, server | Nothing | no code there |

## Gate

Lane: Standard
Chat: a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217
Source: new work
Owner yes: "If its possible to out in tomorrows release, do it" (29 Dec 2026, 11:28 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: the same button at the same place; one empty strip goes away; he gets real pictures of the build before the release
Critic review: goldfish-critic, 29 Dec 2026, answered in review.md
Preview: no: he asked for it in the version of 30 December, which he tests on Google's internal track first
