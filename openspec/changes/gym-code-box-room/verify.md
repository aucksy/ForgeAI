# Verify: gym-code-box-room (R-1156)

Fresh verifier, 25 Dec 2026, on commit 21bd08546. The code, the tests, the flows and the pictures were opened and read.

Short names for the proof:

- **Android** = part u1131g on e3d14c913, green: default 51756687267, owner phone setting (large display, text 1.3) 51756714892. Flow `apps/mobile/qa/uat-gym-tab-join.yaml`, pictures rel-r1131g-*.
- **iPhone** = trial ios-r1131-gym on e3d14c913, green: 51756730761. Flow `apps/mobile/qa/ios-gym-tab-join.yaml`, pictures ios-r1131g-*.
- **CI** = run 51764013594 on d5edab5e5, green. No file in apps, packages, deploy, scripts or .github changed after it. **box** = `test/components/ui/aboveKeyboard.test.ts` (16 tests).
- After e3d14c913 the only app source change is the order of one test link in `_layout.tsx`.
- "Code level" = tests and code reading only; not seen on a phone.

## Scenarios

| Scenario | Proof | Result |
|---|---|---|
| New member, Android, default settings | Android default, picture 0c, taken before any scroll: box and "Next" whole above the keyboard | PASS |
| Android, large display size and text 1.3 | Android owner setting, picture 0c: box and "Next" whole above the keyboard | PASS |
| iPhone | Box and "Next": seen in pictures 0c and 8a. Second part, no empty space at the END of the page after the keyboard closes: picture 0e shows the top of the page, not its end. box "the room goes when the keyboard has closed" only reads the source text. Missing: a picture scrolled to the end of the page after the keyboard closed | OPEN |
| A gym is remembered | Pictures 8a (Android default and owner setting, iPhone): the remembered gym's card above, box and "Next" above the keyboard | PASS |
| A wrong code | Pictures 0d (all three): "AB", the error line and "Next" above the keyboard. The flows tapped "Next" with the keyboard open | PASS |
| A card comes in above the box while she types | box "a card that comes in above the box later: the page looks again until the box lets go of the cursor" only reads the source text. The code looks right, but no run brings the card in while she types. Missing: a run or a picture of it | OPEN |
| Next with the keyboard open | Both flows, step 7: "Next" tapped with the keyboard open, then the join page. Pictures 9 (all three): no keyboard, no empty band. box ""Next" with a right code closes the keyboard before the join page opens" | PASS |
| Offline | Code level: useAboveKeyboard.ts and the ask in Screen.tsx use only the phone's keyboard and layout, no request | PASS |
| The window is too short for both | Code level: box "a window too short for both keeps the box under the clock" runs the real sum. The page stays a normal scrolling page | PASS |
| still works: joining with a code | Android: "Next" opens the join page (steps 2 and 7). iPhone: the go key (step 2) and "Next" (step 7) open it | PASS |
| still works: My membership card | No run or picture opens the code box from this card. By the code: same card, same gaps; its one page today (ShopScreen of a joined gym) gives no room, as design D3 says. Missing: a picture of the card there with the box open | OPEN |
| still works: the body part card | Code level: `test/lib/f438RevealScroll.test.ts`, "his case: the target shows the whole card with the margin under it", "no scroll once the page is at the target, and never a scroll up"; box "negative: the plain reveal of an opened card asks for no keyboard room". The whole phone set still runs | PASS |
| still works: pages with no such ask | Code level: only JoinGymCard uses the ask (searched all of src), and the room is 0 without it; box "negative: the plain reveal of an opened card asks for no keyboard room". The whole phone set still runs | PASS |

## Neighbours of the impact map

| Touched part | Rows above | Result |
|---|---|---|
| Screen.tsx | the body part card; pages with no such ask | PASS (code level) |
| JoinGymCard.tsx | joining with a code: PASS; My membership card: OPEN | OPEN |
| screenBottom.ts | the body part card; pages with no such ask | PASS (code level) |

## Tasks still open

| Task | What is missing | Result |
|---|---|---|
| 2.2 | the landing run of the whole phone set, Android and iPhone; it still runs | OPEN |

Task 2.1 says "0e: no empty space after it closed". The picture does not show the end of the page, so it does not prove that.
