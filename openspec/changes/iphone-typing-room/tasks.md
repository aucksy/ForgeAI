# Tasks: iphone-typing-room

All paths are under apps/mobile. Read design.md first.

## 1. Member app, iPhone

- [x] 1.1 `src/components/ui/Screen.tsx`: the property on the one ScrollView, and `showTypingBox` (D2, D3). Proof: test `test/components/ui/typingRoom.test.ts`.
- [x] 1.2 `src/shop/GymTalkScreen.tsx`, `src/shop/ShopScreen.tsx`, `src/app/library/new.tsx`, `src/app/routines/[id].tsx`: the property on the page's ScrollView (D2). Proof: the same test.

## 2. Tests

- [x] 2.1 `test/components/ui/typingRoom.test.ts`: every page that scrolls and holds a box has iPhone keyboard room, with a short named list of exceptions; no page has two rooms; negative cases. Red on the old code, green after.
- [x] 2.2 `test/lib/f438RevealScroll.test.ts`: follows the new line that runs the reveal and the typing box together. Proof: the test is green and still asks for the reveal.

## 3. Phone tests, iPhone

- [x] 3.1 `qa/ios-gym-tab-join.yaml` step 7: a picture at once when the code box opens, then one tap and one try to type, with no second try. Proof: picture `ios-r1131g-8a-code-box-as-it-opens`.
- [x] 3.2 `qa/ios-r862-help.yaml`: the typed words show in the feedback box, then a picture of Send above the open keyboard. Proof: picture `ios-71b-settings-help-send-over-keyboard`.
- [ ] 3.3 CI on the land/ branch, then iPhone runs `ios-r1131-gym` and `ios-r862-help`; read the pictures 8a, 8, 71 and 71b.
- [ ] 3.4 verify.md by a fresh agent, one row for each scenario, with the run id and picture.

## Open from build

- Does the exercise search list get the same property? Answer: no, its box is never covered; it is on the list in design.md D5.
