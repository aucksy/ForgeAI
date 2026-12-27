# Design: alerts-start-again

Paths are under apps/dashboard/src/crm/. The words "device list" (`mu.push.device`) and "off list" (`mu.push.off`) are explained at the top of logic/pushKeepAlive.ts.

## D1. The start (logic/pushKeepAlive.ts, `keepPushAlive`)

The check of R-1097 runs at sign-in, at load and at each return to the front. These rows stand in the place of "no marker, or the marker of another sign-in: do nothing", in this order:

| Case | What happens |
| --- | --- |
| The marker is of another gym | Nothing: alerts are never moved |
| The browser does not allow alerts | Nothing |
| No marker, but the browser has an address that the server knows (R-1200) | As today: the marker is written. When it is the address of another branch, nothing starts here |
| Somebody of this gym turned alerts off here | Nothing |
| The device list has this gym | A marker for this sign-in with an empty address and `fails: 1`; then the usual steps make and save the address |
| Else | Nothing |

- The gym leaves the device list only after a good save. So a start that failed is not forgotten at the next sign-out.
- `fails: 1`: the first refusal makes 2, and Today says "Alerts are off for this device." at once. A failure of the network is not counted, as today.
- A sign-in that ended by itself can leave its marker. It is of this gym, so the next person takes it over.

## D2. The question (auth/PeopleScreen.tsx)

`startsAgainHere(signInKey, gymId)`: true when the marker is this sign-in's, the browser allows alerts, nobody of the gym turned them off here, and the device will know the gym (the marker has an address, or the device list has the gym). `ConfirmSheet` gets an optional second paragraph `more`. It shows only when nothing waits to be sent and nothing was refused.

## Words

| No | English | Hinglish |
| --- | --- | --- |
| W1 | Alerts start again on this device when somebody from your gym signs in here. | Aapke gym ka koi is device par sign in karega, toh alerts phir chalu ho jaayenge. |

What's new (id `pending-alerts-start-again`): "On a shared computer, alerts now start again when the next person from your gym signs in. If the admin app is open all day on your desk, reload the page once now."
Help, article `alerts-on-shared-computer`: "On a shared computer, alerts start again when the next person from your gym signs in. To make it quiet, open Settings and tap Turn off on this device." To stay under the limit, three sentences that said nothing new left other articles.

## User states

| State | What happens |
| --- | --- |
| Next person of the gym: owner, front desk, trainer | On, with the rights of that person (0076) |
| The same person signs in again | On |
| Nobody ever turned alerts on here | Off, as today |
| Turned off here by anybody of the gym | Off, as today. A colleague who turns them on again does so for the next people, but not for the person who turned them off: "off" is kept for each person |
| Alerts blocked, or never asked | Off, as today |
| No internet at sign-in | It starts at the next return to the front |
| iPhone app on the Home Screen that wants a tap | Today says "Alerts are off for this device." with the button |

## Impact map

| Item | Also used by | Still works |
| --- | --- | --- |
| `keepPushAlive` | CrmApp.tsx; Today; Settings | CrmApp.tsx: still one check for each load. Today: "Needs you" reads the same marker. Settings: the alerts card reads the same marker |
| `ConfirmSheet` in PeopleScreen.tsx | remove a person; sign out everywhere | remove a person and sign out everywhere give no `more`, so both questions look as before |
| Help article `alerts-on-shared-computer` | help answers; help page | help answers and help page read the same list; the article stays under 120 words |
