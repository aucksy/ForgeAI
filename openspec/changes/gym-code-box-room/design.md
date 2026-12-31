# Design

## D1. The card asks the page for room

`src/components/ui/useAboveKeyboard.ts` (new), used by `src/components/settings/JoinGymCard.tsx`.
- JoinGymCard puts the code box, its error line and its "Next" button in one View with the same gap as today (`space.lg` in the Gym tab,
  `space.md` else), `collapsable={false}`.
- The hook asks the page to show that whole View when: the keyboard has opened while the box has the cursor; the box takes the cursor
  while the keyboard is open; the View changes its size while the box has the cursor (an error line comes in).
- When the box lets go of the cursor, the ask ends.
- "Next" with a right code: the box lets go of the cursor and the keyboard closes before the join page opens.
- No ask when the box has no cursor or no keyboard is open. Then the page never moves.

## D2. The page shows it

`src/components/ui/Screen.tsx` gives a second context, `ScreenTypingReveal`. `ScreenReveal` (F438) does not change.
- Android: `KeyboardRoom` makes the page shorter when the keyboard opens. The reveal of F438 then runs with the shorter height. The page
  also looks again when its own height changes (a slow phone gets its new height after 300 ms).
- While the box has the cursor, the page looks again at every new page length: the card "Your gym added you" can come in above the box when
  the server answers. The 1 second window of F438 stays for the opened cards.
- iPhone: the keyboard lies over the page and the page keeps its height. The page works out how far it is covered
  (`keyboardCover` in `src/lib/screenBottom.ts`: the page's lower edge minus the keyboard's top, never under 0), puts that room at its end,
  and reckons with the height above the keyboard. When the keyboard closes, the room goes. No place given for the keyboard (0): no room.
  The page moves when the keyboard is fully open, so she sees two short movements. Accepted: the wide iPhone part of the next batch moves with it.
- The target is `revealTargetY`: only down, never so far that the box goes under the clock. When box and button do not both fit (a very
  short window), the box keeps its place at the top.
- "Reduce motion" on: the page jumps and does not slide, as today.

**Joined with openspec/changes/iphone-typing-room (25 Dec, night landing).** On the iPhone the room at the page's end now comes from `ui/useTypingRoom.ts` only; `Screen.tsx` adds no second room and only measures the covered part. While the code box has the cursor, the rule for box AND button wins over the rule for the box alone.

## D3. Where it does not reach

- A page with its own scroll gives no such context, so the hook does nothing: the joined gym's page (ShopScreen) and a sheet.
  Case: her request was declined, she taps "Join a different gym" on "My gym", then "Type a gym code". Android brings the box into sight by itself;
  the first tap on "Next" now counts there. The room on that page comes with the wide part (third batch).
- Message your gym, New exercise, Edit routine and all other iPhone pages: plan iphone-typing-room (third batch). There Screen gets the
  wide room; this ask then only adds the button.

## D4. Truth and refresh

No data. The places are read at each ask and not kept.

## Who sees what

| Who | Sees |
|---|---|
| New member with no gym, member after "Join a different gym" on the page of a remembered gym, member after "Type a gym code" on Find my gym; online or offline | box and "Next" above the keyboard |
| Member whose request was declined, "Join a different gym" on "My gym" | no room yet (D3); the first tap on "Next" sends the code |
| Member in a gym, owner, trainer, HQ | no change |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A member types a gym code | nobody | none | nothing new is sent | as now |
| A member taps "Next" with a right code | the gym, as today, only after she joins | People in the panel, as today | as today | as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| Screen.tsx | every scrolling page; the body part card of the Workout tab | still works: the body part card, and pages with no such ask | test/lib/f438RevealScroll.test.ts, test/components/ui/aboveKeyboard.test.ts |
| JoinGymCard.tsx | Gym tab (ShopScreen), My membership card (MembershipCard) | still works: joining with a code; still works: My membership card | qa/uat-gym-tab-join.yaml, qa/ios-gym-tab-join.yaml |
| screenBottom.ts | page end room | still works: the body part card, and pages with no such ask | test/lib/f438RevealScroll.test.ts |
