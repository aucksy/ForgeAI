# Design

## The two changes

1. `handlePhoneCode`: for `/send` and `/verify`, first `inboundConfigured(env)` (settings only, no database read, so a database fault never opens the old door). True gives 503 `NOT_AVAILABLE` for every number and purpose, before anything is read or counted.
2. `verify()`: after the newest live row is read, one statement takes the try:
   `UPDATE phone_codes SET wrong_tries = wrong_tries + 1, dead = CASE WHEN wrong_tries + 1 >= 5 THEN 1 ELSE 0 END WHERE id = ? AND used_at IS NULL AND dead = 0 AND wrong_tries < 5 RETURNING wrong_tries`.
   No row back means no try left: `WRONG_CODE`, `triesLeft: 0`. Only then is the code compared. A right code uses the row by its id, as before, so the fifth try can still be the right one.

3. `send()`: the four limits stand in the same INSERT that writes the ask. `/status` answers `available: false` when the inbound way is set up and its table cannot be read.

D1 runs each statement alone, one after the other, so two calls can never take the same try (https://developers.cloudflare.com/d1/).

## Impact map

| Type | Item | Journey | Effect | still works | Proof |
| --- | --- | --- | --- | --- | --- |
| Route | /api/phone-code/inbound/start and /status | Owner Forgot PIN, new gym, member and join verify | None: other routes | still works: verify with WhatsApp | deploy/panel/phoneInbound.test.mjs |
| Route | /api/phone-code/status | The screens pick the way to show | None | still works: the screens ask which way is on | deploy/panel/phoneInbound.test.mjs, phoneCode.test.mjs |
| Screen | ForgotPin.tsx | Forgot PIN | None | still works: ForgotPin.tsx in both ways | deploy/panel/phoneCode.test.mjs, phoneInbound.test.mjs |
| Screen | SignInForms.tsx | Set up a new gym | None | still works: SignInForms.tsx in both ways | deploy/panel/phoneCode.test.mjs, phoneInbound.test.mjs |

## Who sees what

none: no screen changes; every number gets the same closed answer

## Other side

none: nobody is told, because nobody did anything; a PIN reset still alerts the gym's owners (0123)

## Risks

| Risk | Answer |
| --- | --- |
| A page that was opened in the old mode asks after the switch | It shows its words for NOT_AVAILABLE; opened again, it shows "Verify with WhatsApp" |
| The inbound table cannot be read for a moment | Nothing is available, and the screens say so; the old way stays closed |
| An older version of the Worker answers on a preview address | Cloudflare Access asks for a sign-in there (checked 10 Dec 2026). Checked again in task 2.3 |
