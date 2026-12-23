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

Props: `label`, `busy`, `opensWhatsApp`, `error`, `onPress`, `testID`. It draws, in this order:
`<InlineError message={error} />`, then `<PrimaryButton label={busy && opensWhatsApp ? WA_CHECK_WORDS.opening : label}
loading={busy} onPress={onPress} testID={testID} />`. `useAnnounce(busy && opensWhatsApp ? WA_CHECK_WORDS.opening : null)`
says it out loud. `loading` turns the button off, so a second tap does nothing. `opensWhatsApp` is false for a join with a
kept proof and for the verified look: these keep "Join {gym}" with the spinner. All test names stay.

## D2. The page stays until the app has left

- `waCheckPhase.ts`: `openingHere(phase, inBackground)` = `phase === 'opening' && !inBackground`. PURE.
- `WaCheckWaiting.tsx`: `useWaCheck(active, problem, openedAt)` returns `{ phase, here }`; it is `useWaCheckPhase` plus one
  state `inBackground`, set by the same listener. Both `away` and `inBackground` START from `AppState.currentState`, so a
  page that is drawn behind WhatsApp never draws the button first. 'inactive' (iPhone's question) keeps the page.
- `shownStep.ts` (new): `useShownStep()` reads the join store and returns `{ step, phase, here }`; `step` is 'form' while the
  store says 'waiting' and `here` is true, else the store's own step. The store and `gymFirstApi.ts` do not change.
- `WelcomeScreen.tsx`: `welcomeJoinView` and the welcome-back branch (`joinStep !== 'form'`) take the shown step; `JoinQuiet`
  gets `opening={here}`. Android's Back on the join page works as during the wait: "Verify later".
- `InviteScreen.tsx`: only `inviteProgress` takes the shown step, and `JoinQuiet` gets `opening={here}`. The Back rules and the
  effects keep the store's step.
- `VerifyMembership.tsx`: `verifyShows` takes the shown step; the button is busy while `busy || here`.
- `find-gym.tsx`, `WelcomePhone.tsx`, `PhoneBackup.tsx`: the form shows while `form || here`, the card while `waiting && !here`.

## D3. The jump

`WelcomeScreen.tsx` 531-538: the effect runs when the VERIFY PAGE comes on the screen (`!started && joined != null &&
joinView !== 'quiet'`) or its gym changes, never because a join is held. The words that it says out loud stay.

## D4. The tap answers before anything is read

`JoinQuiet.join` and `PhoneBackup.goOnce` set busy BEFORE the 18+ tick is read, inside the `try` that clears it.
The error line of `JoinQuiet` moves from under the number box to D1 (one line, never two).
Point for the critic: a missing name opens the name boxes above the button; if they were shut, the button moves down.

## Who sees what

| Who | Sees |
|---|---|
| New member, member who comes back, member who switches | the table above |
| Reader for blind members | "Opening WhatsApp…" at the tap; the title of the verify page when that page comes |
| Desk, owner, trainer, HQ | no change |

## Truth and refresh

The button says "Opening WhatsApp…" while the app asks for the code. A retry asks the server again. The poll is as today.
