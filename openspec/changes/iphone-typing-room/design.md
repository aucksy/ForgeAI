# Design

## D1. What the iPhone part of React Native 0.85.3 does

Read in `RCTScrollViewComponentView.mm` (`_keyboardWillChangeFrame:`, `scrollToOffset`, `prepareForRecycle`) and
`RCTTextInputComponentView.mm` (`didMoveToWindow`, `reactUpdateResponderOffsetForScrollView:`). With
`automaticallyAdjustKeyboardInsets`, at each "keyboard will change" message of iOS the scrolling part:
1. works out how far the keyboard covers it: its own lower edge in the window minus the top of the keyboard, never under 0;
2. asks the box with the cursor where it is; when it ends below the top of the keyboard, the page moves up by the difference;
3. sets that cover as the room at the end of the page, with the keyboard's own animation. A page that scrolls sideways is left alone.

| Case | What happens |
|---|---|
| The box takes the cursor by itself (autoFocus) | It does so when it comes on the screen; the keyboard message follows, so step 2 finds it. Right. |
| An empty box | No cursor place is known, so the whole box counts: it ends at the top of the keyboard. |
| A box with text, one line | The line of the cursor plus 15 points counts. |
| A box with more lines | Only the line of the cursor counts, so the lower lines of the box can stay covered. D3 shows the whole box when it fits. |
| Page above the bottom tab bar | The cover is measured from the page's own lower edge, so the tab bar is not counted twice. On the iPhone the tab bar stays under the keyboard (`useKeyboardFrame` answers on Android only), so the page does not change its height after the message. Right. |
| Page inside a pop-up or a pushed page | The place is measured in the window, so it is right in a full-height page. |
| Another page is in front and has the box | Every open page hears every keyboard message. A box with no bar: the page behind only gets room at its end. A box with a "Done" bar (the number pad of a set, a phone number box): React Native adds the way that the keyboard travels to the page behind, so it stays scrolled down. D2 repairs this. |
| A sheet over the page has the box | As the row above. No sheet of ours over such a page has a number pad with a "Done" bar today, so the page behind does not move. |
| The keyboard closes | The keyboard's top is at the lower edge of the screen: the cover is 0, the room goes, and the page is held inside its length. |
| "Prefer Cross-Fade" of iOS is on | When the keyboard closes with no height, React Native puts the page at its top. Its own work-around; accepted. |
| `scrollTo` and the reveal of F438 | They still work; the page's end is just further down while the keyboard is open. The reveal reckons with the full height, as before. |
| Content above the box grows while the keyboard is open | NOTHING happens: iOS sends no new message. The box can go under the keyboard. D3 repairs this. |
| The cursor goes to the next box, keyboard already open | iOS may send no message. iOS itself brings a one-line box into sight in its scrolling part; this cannot be read in the source, so the cloud owes the picture. |
| Page inside a KeyboardAvoidingView | Two rooms for one keyboard. Never do this; the test refuses it. |

Android: the property is read by iOS only. We write `Platform.OS === 'ios'` so that a reader sees it.

## D2. One shared hook, on only for the page in front

`src/components/ui/useTypingRoom.ts`, used by the one ScrollView of `src/components/ui/Screen.tsx` and by 4 ScrollViews of pages that use
`Screen scroll={false}` and scroll on their own: `src/shop/GymTalkScreen.tsx`, `src/shop/ShopScreen.tsx` (the page of a joined gym, which
can hold the gym code box), `src/app/library/new.tsx`, `src/app/routines/[id].tsx` (the page itself, not its sheet).
- The property is on only for the page in front (`PageInFront`, set by `src/components/ui/PageFront.tsx` round each screen of the Stack and of the
  tabs). A tab under a pushed page is not in front. Outside the navigators (welcome, restore) a page counts as in front.
- A page that goes behind while a keyboard is open keeps the property until that keyboard has closed; else iOS never takes the room
  at its end away (`typingRoomOn`).

## D3. The box stays in sight when the page changes

Real cases: the card of the remembered gym comes in above the open code box; a message or a routine note grows by a line. iOS sends
no message then. The hook looks for the box with the cursor when the keyboard has opened and at each new page length, and scrolls
only when the box ends under the keyboard (`typingBoxTargetY`). It never scrolls up.
A box taller than the free space: when the keyboard opens, its top stays in sight; when it grows, the page follows its bottom, where
she types. Limit: when she adds lines at the START of such a long text, the page follows the bottom too.
`revealTargetY` (the card that opens, F438) is not changed. A box of another page is not inside this page, so nothing happens. A box in a sheet
that is drawn inside a page IS measured, because for React it is a part of that page; the sheet lifts its box above the keyboard by itself, so it
shows already and the page does not move.

## D4. Truth and refresh

No data. The place of the box and of the keyboard are read at each call and not kept.

## D5. Every page with a text box

Repaired through `Screen`: Gym tab with no gym (code box), Gym check-in, Join your gym and Verify your membership, Find my gym, Your
profile, Nutrition, Import (main page and "Import routines"), first routine (steps with boxes), Workout complete (save as routine), and
the settings pages Help and feedback, Plates, Coach keys, Gym sync, Backup (phone number).
Repaired on their own ScrollView: Message your gym and Ask a trainer, the joined Gym tab, New exercise, Edit routine.
Own keyboard room already: Coach, live workout, sign-in after a restore, sign-in after an update, welcome, Done sheet, hold timer sheet,
and all boxes in `Sheet` (body entry, finish, names, rest time, plate sheet).

Different, not in the code (for the main chat):
- Search lists: Calendar search, Pick exercises, and the exercise list (library, add exercise, avoid, pick a lift, merge). The box
  stands at the top and is never covered. The last results can lie under the keyboard until it closes.
- `PlateCalcSheet` is a Modal of its own with a box and no keyboard room; it needs its own picture first.
- A box with text: React Native shows the line of the cursor, then the hook shows the whole box, so the page can move twice. Judged in the pictures; no code now.

## Who sees what

| Who | Sees |
|---|---|
| Member on an iPhone, any state (new, no gym, in a gym, paused, offline) | the box above the keyboard |
| Member on Android | no change |
| Desk, owner, trainer, HQ | no change |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A member types on a page | nobody | none | nothing new is sent | as now |
| A member sends a code or a message | the gym, as today | as today | as today | as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| Screen.tsx | body part card reveal, page end above the bottom bar | still works: the body part card reveal and the page end above the bottom bar | test/lib/f438RevealScroll.test.ts, test/components/ui/r934ScreenEnd.test.ts |
| useTypingRoom.ts, PageFront.tsx in both navigators | Workout tab behind the live workout | still works: the Workout tab behind the live workout | test/components/ui/typingRoom.test.ts, qa/ios-f420-save-routine.yaml (04b, 04c) |
| ShopScreen.tsx, GymTalkScreen.tsx | joined Gym tab, message your gym | still works: the joined Gym tab and Message your gym on Android | test/shop/gymMessages.test.ts, qa/uat-gym-tab-join.yaml |
| library/new.tsx, routines/[id].tsx | new exercise, edit routine | still works: new exercise and edit routine | test/library/r702-limit-note.test.ts, qa/ios-f420-save-routine.yaml |
