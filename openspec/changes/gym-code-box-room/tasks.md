# Tasks

All paths are under `apps/mobile/`.

- [x] 1.1 `apps/mobile/test/components/ui/aboveKeyboard.test.ts` first, red: `keyboardCover` (covered, not covered, never under 0), the target for the
      box with its button on an iPhone and at his Android settings, a window too short for both, and the wiring of Screen and JoinGymCard.
      Negative: `ScreenReveal` itself asks for no room. Proof: the test, red before 1.2, green after.
- [x] 1.2 `apps/mobile/src/lib/screenBottom.ts` (`keyboardCover`), `apps/mobile/src/components/ui/useAboveKeyboard.ts`,
      `apps/mobile/src/components/ui/Screen.tsx`, `apps/mobile/src/components/settings/JoinGymCard.tsx`, as D1 and D2. Proof: the test
      `apps/mobile/test/components/ui/aboveKeyboard.test.ts` and `apps/mobile/test/lib/f438RevealScroll.test.ts`.
- [x] 1.3 Flows `apps/mobile/qa/uat-gym-tab-join.yaml` and `apps/mobile/qa/ios-gym-tab-join.yaml`: a new member taps "Type a gym code" in the Gym tab: picture `0c`
      before any scroll, a short code sent with the button (picture `0d`), iPhone: the keyboard closed (picture `0e`). With a remembered gym: picture `8a`,
      then the keyboard opens a second time and the button is tapped with it open. Proof: both flows in the try-out.
- [x] 2.1 Try-out: `apps/mobile/qa/uat-gym-tab-join.yaml` (part u1131g) on the default and the owner setting, `apps/mobile/qa/ios-gym-tab-join.yaml` (trial
      ios-r1131-gym). Proof: read the pictures 0c, 0d and 8a of all three, and 0e of the iPhone. Done 25 Dec 2026: try-out of e3d14c913, all green: Android u1131g default 51756687267 and owner setting 51756714892, iPhone ios-r1131-gym 51756730761. Pictures 0c, 0d and 8a: box and button above the keyboard. Picture 0e shows the page after the keyboard closed, but not its end: "no empty space" at the end is still OPEN in verify.md.
- [ ] 2.2 `docs/OWNER-INBOX.md` row R-1156: this part done, the other iPhone pages stay open. Proof: the landing run of the whole phone set, Android and iPhone, is green (test and picture).

## Open from build

- none. Answer: nothing is open.
