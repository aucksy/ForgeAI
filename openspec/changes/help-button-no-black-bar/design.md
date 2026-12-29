# Design

## What makes the bar today

1. Tab pages: `TrackerTabBar.tsx` draws a 64 dp spacer on top of itself (`tabSpacer`).
2. Other pages: `ButtonStrip` in `app/_layout.tsx` draws a 64 dp strip plus the phone's bottom inset (`screenStrip`).

## What changes

1. **A page says that it fills.** `usePageFill()` (components/ui/PageFill.tsx) returns `onScroll` for the page's own scroll and,
   in the commit that draws the page, tells the frame around it: no strip. `ui/Screen.tsx` calls it when it scrolls. 17 pages
   with their own list call it themselves: Profile, Gym, exercise page, Edit routine, Records, Hidden exercises, Progress photos,
   Diet plan, Gym timings, Messages, My orders, a gym mate's page, Message your gym, the steps of the routine import, Exercises,
   Any exercise, Add exercise to a routine. A page that does not call it keeps the strip (test bubbleListRoom holds the list).
2. **The room moves to the end of the list.** `BubbleRoom` / `useBubbleRoom()` gives 64 dp (the same number) when the button
   rests on the page and the page fills; 0 where the strip is drawn, where the button never shows, when it is switched off,
   and in a sheet (`NoPageFill`). So the end of each page looks as today. The phone's own bottom inset: the page adds it itself
   (R-934), as it already does today with the button off.
3. **The button steps aside.** `buttonAfterScroll` (pure): 8 dp down = away; 8 dp up, the very top or the very end = back. A
   bounce past an edge counts as the edge. State: `aside` in feedbackButtonStore, false on every new page and when a list goes
   away. Away means: faded out in 160 ms, no touch, not read aloud. With "Remove animations": at once.
4. Only the page in front moves the button (`PageInFront`), and each page that comes to the front starts with it in place.
5. With a screen reader on the button never steps aside.
6. Scroll events come every 16 ms: Android drops an event inside the set time, also the last one of a scroll.

## States

| State | Strip | Room at the end | Button |
|---|---|---|---|
| Page scrolls, button on | none | 64 dp | floats, steps aside |
| Page scrolls, button off | none | 0 | none |
| Button off, unread answer | none | 0 | floats, steps aside; may lie over the last row (as today) |
| Pinned bar | as today | 0 | as today |
| Page where the button never shows | none | 0 | none |
| Keyboard open | none | stays | hidden, as today |
| A page shorter than the screen | none | 64 dp | always there |
| iPhone | the same code | the same | the same |

## Impact map

| Place | What it does with the strip | Change |
|---|---|---|
| apps/mobile/src/tracker/components/TrackerTabBar.tsx | draws the strip over the tabs | only for a tab that does not fill |
| apps/mobile/src/app/_layout.tsx | draws the strip under every other page | only under a page that does not fill |
| apps/mobile/src/components/BubbleRoom.tsx | room at the end of a list | 64 where the page fills, else 0 |
| apps/mobile/src/components/ui/Screen.tsx | the page frame of 43 pages | says that it fills, gives its scroll |
| apps/mobile/src/components/ui/Sheet.tsx | lists inside sheets | no room inside a sheet |
| apps/mobile/src/components/feedback/FeedbackButton.tsx | the button | steps aside, comes back |
| apps/mobile/qa/uat-rel-r872-strip.yaml, uat-rel-r482-*.yaml | phone tests that look for the strip and the button | changed with it |
| Undo bars, minimised workout bar, demo strip | stand over the tabs | none: their place is the one they have with the button off |

## Other side

No one else sees or gets anything: member app only.
