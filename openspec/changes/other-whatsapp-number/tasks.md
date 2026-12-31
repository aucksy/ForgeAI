# Tasks: other-whatsapp-number

Read design.md first. Tests first: red, then green. Nothing heavy on the laptop. Start only when build/next-apps is on main.

## 1. Code, apps/mobile
- [x] 1.1 D1, D2: `src/shop/findGym.ts`, `src/onboarding/waCheckPhase.ts` (words), `src/onboarding/components/WaCheckWaiting.tsx`. Proof: test/shop/findGym.test.ts (the line at :69 changes; no_code before wrong_number; `isOtherNumber` true only for its line); new test/onboarding/otherNumberCard.test.ts (source check: both test ids, `selectable`, `useAnnounce`, no live region on the title).
- [x] 1.2 D3: `src/onboarding/waCheckTrack.ts`, `src/onboarding/waCheckPhase.ts`. Proof: test/onboarding/waCheckPhase.test.ts, new cases: opened after the line -> 'opening', then 'checking' for 20 s, then 'send'; not opened -> 'send'; another problem -> 'send' at once; :92 follows the new call.
- [x] 1.3 D4: `src/onboarding/gymFirstApi.ts`, `src/onboarding/components/JoinQuiet.tsx`, `src/shop/VerifyMembership.tsx`, `src/onboarding/components/WelcomePhone.tsx`, `src/app/find-gym.tsx`, `src/components/settings/PhoneBackup.tsx`. Proof: otherNumberCard.test.ts: every `<WaCheckWaiting` under src has `typedNumber` and `onUseAnother`; `askAnotherNumber` empties the number and sets `askNumber`; "Start again" keeps the number. r709SlowKeys.test.ts stays green.

## 2. Server and web page, deploy/panel and apps/dashboard
- [ ] 2.1 (built by the Websites chat, R-1373, with the WhatsApp answer for this case) D1: `deploy/panel/phoneInbound.js`. Proof: deploy/panel/phoneInbound.test.mjs: wrong, then right number with no code -> hint no_code; then wrong again -> no hint. It may run on the laptop.
- [x] 2.2 D6: `apps/dashboard/public/join-online.html`. Proof: apps/dashboard/e2e/selfjoin-uat.spec.mjs:243 and r658-uat.spec.mjs:72 follow the new sentence; one new line for the Hindi sentence, and one that the red line goes when the number changes. Live with the next panel deploy: one line in D:/Brain/Handoffs/2026-12-23-new-setup/READY-FOR-MY-YES.md.

## 3. Phone tests, apps/mobile/qa
- [x] 3.1 The QA stand-in in `src/shop/findGymApi.ts` gets `find=other`: `checkStatus` says 'wrong_number' until the next `find=` link. QA builds only. `sub-verify-other-number.yaml`, called at the end of `uat-verify-tap-answers.yaml` (STEP=other, part u580 in `run-device-qa.sh`) and `ios-verify-tap-answers.yaml` (trial ios-f580 of .github/workflows/ios.yml): the card (picture), "Open WhatsApp again" and back = "Verifying your number…", then "Use another number" = empty box with the cursor (picture). Proof: run ids, pictures.

## 4. Close
- [x] 4.1 Help article "After you verify your gym membership" in deploy/panel/helpArticles.js ("Join your gym" is full) gets: "Do you have two WhatsApp numbers? Send the message from the number you typed." What's new draft: no line. docs/system-map/features.json: the entries of WaCheckWaiting.tsx. Proof: the help and map tests in CI.
- [ ] 4.2 member-words pass on all new lines, facts kept. CI, fresh review, pictures read, main. Proof: run ids.
- [ ] 4.3 A fresh helper writes verify.md, one row for each scenario with its exact title and PASS. Then archive. No version, no tag. Proof: verify.md.

## Open from build
- 27 Dec 2026: the words. Answer: "Your message" and not "This message", and line 2 names the reason to use the other number (the gym has it, or the account is on it), so nobody types a number that finds no gym.
- 1.2: does `lineAt` move when the page comes back? Answer: no. The page depends on the newest opening of WhatsApp only.
- 3.1: `find=right` for the phone flow. Answer: not built. drawnFindGym.test.ts proves that the same code still verifies after the wrong message.
