# Design

## What is on the screen, welcome join page (times of a slow answer, 8 s)

| Time after the tap | Today | After |
|---|---|---|
| 0 s | the page jumps to its top; button and spinner are below the screen | same place; button: spinner, "Opening WhatsApp…" |
| 0.5 s and 3 s | the top of the page, no sign | the same button |
| the server answers | the waiting card replaces the page | the same button |
| WhatsApp opens | WhatsApp | WhatsApp; behind it the waiting card is ready |
| the return | "Verifying your number…", "Start again" | the same |
| 4 s and WhatsApp did not open | "Open WhatsApp", "Start again" | the same |

Fast answer (under 1 s): the same rows, shorter. No answer: first try today = the top of the page, the words under the
number box; second try = no visible words at the button. After = the words above the button, the button ready again. A
phone that goes offline during the wait gets the offline card, as today. The other doors have no jump today; the button
keeps its words with a small spinner, and the card replaces the page before WhatsApp.

## D1. One shared button: `src/onboarding/components/VerifyTapButton.tsx` (new)

Props: `label`, `busy`, `opensWhatsApp`, `error`, `onPress`, `testID`, `icon?`. It draws, in this order:
`<InlineError message={error} />`, then `<PrimaryButton label={busy && opensWhatsApp ? WA_CHECK_WORDS.opening : label}
icon={icon} loading={busy} onPress={onPress} testID={testID} />`. `useAnnounce(busy && opensWhatsApp ? WA_CHECK_WORDS.opening :
null)` says it out loud. `loading` turns the button off, so a second tap does nothing. All test names and icons stay.

`busy` = the page's own busy flag OR `here` (D2). Never the busy flag of something else.
`opensWhatsApp` is a state of the page, `false` at the start of each tap. It turns `true` only AFTER the name, number and
18+ tick are right, and only when this tap will ask WhatsApp:

| Page | `opensWhatsApp` after the checks |
|---|---|
| JoinQuiet | not `verified`, and no kept proof for this gym and this number (new pure reader `joinAsksWhatsApp(code, number)` in `gymFirstApi.ts`: the same proof rule as `startJoinVerify`, which only reads; both hosts), and the held join is not joined yet |
| VerifyMembership, find-gym, WelcomePhone | true |
| PhoneBackup | true from its own `starting` flag; the account's own `busy` keeps the usual label with the spinner |

## D2. The page stays until the app has left: ONE tracker for each check

Today each page that draws the waiting card has its own tracker (`useWaCheckPhase`, React state). Two pages can then
disagree. So the state moves out of React:
- `src/onboarding/waCheckTrack.ts` (new): one module-level record `{ id, away: Away, gone: boolean }` for the check that runs
  now (`id` = `start.id`), one `AppState` listener (added at the first check, kept), `trackFor(id)` (starts a new record only
  for a new id, and reads `AppState.currentState` one time at that moment: background or inactive counts as left),
  `subscribe` and `snapshot` for `useSyncExternalStore`. `gone` turns true at the first 'background' and stays true for this id.
- `WaCheckWaiting.tsx`: `useWaCheck(start: CheckStart | null, problem, openedAt)` returns `{ phase, here }` from that record.
  `phase` = `waCheckPhase(...)` with the rules of today, not changed. `here` = `phase === 'opening' && !gone`. The two timers
  (20 s, 4 s) stay in the hook. `useWaCheckPhase` goes away; its callers use `useWaCheck`.
- 'inactive' (iPhone's question) keeps the page. 'inactive' and then 'active' = "Verifying your number…", as today, on
  every page, because the record is shared.
- Pages of the join store (WelcomeScreen, InviteScreen, VerifyMembership) read `here` through one hook `useVerifyHere()` in
  `WaCheckWaiting.tsx` (start, error and openedAt from the store). What they DRAW: `shownStep = here ? 'form' : step`.
- Everything that is not drawing keeps the store's own step: Back, the swipe, the effects, "Back waits", the resume of a
  check. In `InviteScreen` that means two names: `progress` (store's step: Back and effects, as today) and `shownProgress`
  (only for what is drawn). In `WelcomeScreen` Back does what it does today for the store's step.
- The store and the join steps in `gymFirstApi.ts` do not change (only the new reader of D1 and the test link of task 2.1).

## D3. The jump

`WelcomeScreen.tsx` 531-538: the effect runs when the VERIFY PAGE comes on the screen or its gym changes, never because a join
is held. The verify page is on the screen in two branches: `!started && joined && joinView !== 'quiet'`, and welcome back
with no gym code when the shown step is not 'form' (the critic: this branch never went to its title). The words that it says
out loud stay.

## D4. Errors stand where she looks

- `JoinQuiet` gets one ref `tapped`, false when the page opens, true at each tap of the button.
- An error that is there when the page opens (a refused join, no answer after the check) stays under the number box, as today.
- After a tap (`tapped`), the error stands above the button (D1). One line, never two.
- A missing name: the words stand under the name boxes, the boxes open, and the first empty box gets the focus; the phone then
  brings it into view. They do not stand at the button.
- A wrong number or a missing 18+ tick: above the button.
- `JoinQuiet.join` and `PhoneBackup.goOnce` set busy BEFORE the 18+ tick is read, inside the `try` that clears it.

## Who sees what

| Who | Sees |
|---|---|
| New member, member who comes back, member who switches | the table above |
| Reader for blind members | "Opening WhatsApp…" at the tap; the title of the verify page when that page comes |
| Desk, owner, trainer, HQ | no change |

## Truth and refresh

The button says "Opening WhatsApp…" while the app asks for the code. A retry asks the server again. The poll is as today.

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| She taps the button | nobody | none | nothing new is sent | as now |
| Her WhatsApp message arrives and she joins | the desk | requests and members | as now | as now |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| JoinQuiet.tsx, VerifyTapButton.tsx | welcome join page, welcome back page, join page in the set-up app | still works: join from the welcome and from a gym link | qa/uat-1a-signup.yaml (welcome join page), qa/uat-verify-tap-answers.yaml (welcome back page), qa/uat-join-start-killed.yaml (join page in the set-up app) |
| VerifyMembership.tsx, InviteScreen.tsx | switch gym, verify from the Gym tab card | still works: switch gym and verify from the Gym tab | test/shop/r1059SwitchOrders.test.ts (switch gym), qa/ios-r917-join.yaml (verify from the Gym tab card) |
| find-gym.tsx | Find my gym, scan button, gym code | still works: Find my gym with a scan or a code | qa/ios-r1023-join.yaml (Find my gym, gym code), qa/uat-r658-wa-check.yaml (scan button) |
| WelcomePhone.tsx, PhoneBackup.tsx | sign in with the phone number, backup with the phone number | still works: sign in and backup with the phone number | test/onboarding/verifyTapPages.test.ts (sign in and backup pages use the shared button) |
| WaCheckWaiting.tsx, waCheckTrack.ts | return from WhatsApp, WhatsApp did not open | still works: the return and the 4 second card | test/onboarding/waCheckPhase.test.ts (return from WhatsApp, WhatsApp did not open) |
