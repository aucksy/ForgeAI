# Design: other-whatsapp-number

Base: main after build/next-apps is in it (F580 changed the same card). Paths are under apps/mobile/ if not said.

## D1. How the card knows
`src/shop/findGym.ts`: export `OTHER_NUMBER_LINE` = "Your message came from another number.", the sentence that `stateWords('wrong_number')` returns. New pure `isOtherNumber(error: string | null): boolean` = `error === OTHER_NUMBER_LINE`. In `stateWords` the hint 'no_code' is tested BEFORE 'wrong_number': a message from the right number with no code must not blame the number. No new state: each of the 4 screens already keeps the line as its error and gives it to the card.

`deploy/panel/phoneInbound.js`, the update of a wrong message: also `no_code = 0`, so the newest message decides. An old app reads the same answers as today.

## D2. The card
`src/onboarding/components/WaCheckWaiting.tsx`: new props `typedNumber: string | null` (10 digits), `accountCheck?: boolean`, `onUseAnother: () => void`. The new branch stands right after `busyLine` and before `phase === 'opening'` (test/onboarding/waCheckPhase.test.ts cuts the source there). It draws when `isOtherNumber(error)` and the phase is 'send':

| Part | Words |
|---|---|
| Title, testID `wa-check-other-number`, spoken by `useAnnounce` (no live region) | "Your message came from another number"; after WhatsApp was opened again and the right message is still not here: "There is still no message from your number" (true also when she sent nothing) |
| Line 1 | "The number in the app is {98765 00171}. Send the message from the WhatsApp with this number." (`shownNumber`, verifyMembership.ts); with no number: "Send the message from the WhatsApp with the number that you typed." |
| Line 2 | "Does your gym have your other number? Tap “Use another number” and type it." |
| Line 2 when `accountCheck` (welcome sign-in and phone backup) | "Is your MettleUp account on your other number? Tap “Use another number” and type it." |
| Line 3 | "If the wrong WhatsApp opens, hold the message below to copy it. Then send it to MettleUp from your other WhatsApp." |
| Two lines; only the value is `selectable` | "Send to: +91 ..." and "Message: MettleUp code ..." |
| Primary button, testID `wa-check-waiting-open` | "Open WhatsApp again" |
| Ghost button, testID `wa-check-use-another` | "Use another number" -> `onUseAnother` |

The words go in `WA_CHECK_WORDS` (`waCheckPhase.ts`). The red line is not drawn here.

## D3. She sent it again from the right number
`waCheckTrack.ts` keeps `lineAt`: when the line of the other number first showed for this check. `waCheckPhase.ts`: when the problem is the other number and WhatsApp was opened after `lineAt`, the phases are as in a normal check: 'opening', then 'checking' for `CHECK_MS` after she is back. When the state is still the other number after that, the card shows again. So the card never blames the message that she just sent, and "Use another number" is not under her finger while the right message is on its way. Every other problem shows the 'send' look at once, as today. The exact call in waCheckPhase.test.ts:92 changes with it.

## D4. "Use another number"
Empties the number box and gives it the focus (as the "taken" card of find-gym.tsx does). Never `selectTextOnFocus`: the app bans it (r709SlowKeys.test.ts), and a full box ignores an 11th digit.

| Screen | Its box |
|---|---|
| Join by QR, link or code | the card is in `VerifyMembership.tsx`, but the box is in `src/onboarding/components/JoinQuiet.tsx`. New store action `askAnotherNumber()` in `gymFirstApi.ts`: as "Start again", with the typed number empty and `askNumber` true |
| "Verify your gym membership" on its own page | the box of `VerifyMembership.tsx`, the same action |
| Welcome sign-in, `WelcomePhone.tsx` | its own `restart()`, then the empty box |
| Find my gym, `find-gym.tsx` | its own `restart()`, then the empty box |
| Phone backup, `PhoneBackup.tsx` | its own way back, then the empty box |

Each box gets a ref (none has one today). `JoinQuiet` and `VerifyMembership` focus in an effect on `askNumber`; the other three in an effect on a local counter.

## D5. What stays the same
- The check goes on: a right message that comes after the wrong one still verifies, with the same code.
- 5 wrong messages: "Too many messages came from other numbers. Tap Start again." with "Start again".
- A closed app: as today, the saved check goes when a message came from another number; she verifies again with a new code. (Keeping it was looked at and not built: it opens an old card by itself up to 70 minutes later.)

## D6. The web page
`apps/dashboard/public/join-online.html`, `wrong_number`:
- English: "Your message came from another WhatsApp number. Send it from the WhatsApp on {phone}, or change the number above and verify again."
- Hindi: "यह मैसेज किसी दूसरे WhatsApp नंबर से आया। इसे {phone} वाले WhatsApp से भेजें, या ऊपर नंबर बदलकर फिर से वेरिफ़ाई करें।"

The hint 'no_code' is read before 'wrong_number' (line 1180). When the member changes the number, the red line goes (`unsay('phone-err')` where `S.wa` is cleared).

## Privacy
The server answers 'wrong_number' with no number. Nothing new is sent, kept or logged.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| WaCheckWaiting.tsx, waCheckPhase.ts, waCheckTrack.ts | welcome number check, find my gym, Verify your gym membership, phone backup in Settings | still works: a normal check | test/onboarding/waCheckPhase.test.ts, test/onboarding/otherNumberCard.test.ts (find my gym, phone backup in Settings), qa/uat-r658-wa-check.yaml, qa/uat-1a-signup.yaml (welcome number check), qa/uat-verify-tap-answers.yaml, qa/ios-verify-tap-answers.yaml (Verify your gym membership) |
| JoinQuiet.tsx, VerifyMembership.tsx | the first join by QR, link or code; Start again | still works: Start again keeps the typed number | test/onboarding/joinQuiet.test.ts (the first join by QR, link or code; Start again), qa/ios-r917-join.yaml |
| findGym.ts stateWords | the other lines of the check: time ran out, too many, no code | still works: the other lines | test/shop/findGym.test.ts (time ran out, too many, no code) |
| gymFirstApi.ts | a check that is kept over a closed app | still works: a closed app during a normal check | test/onboarding/r917CheckSurvivesKill.test.ts (a check that is kept over a closed app) |
| phoneInbound.js | the check of the gym owner's sign-in and of the web join | still works: web join with the right number | deploy/panel/phoneInbound.test.mjs (the check of the gym owner's sign-in and of the web join) |
| join-online.html | web join in English and Hindi | still works: web join with the right number | the present tests of the page (web join in English and Hindi) |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member, message from another number | the new title and lines, the typed number | send again, or use another number |
| Member, message from the right number | no change | go on |
| Web joiner, message from another number | one longer line | send again, or change the number above |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Message from another number | nobody | none | as now | as now |
| Number verified in the end | the gym desk, as in each join | as now | as now | as now |
