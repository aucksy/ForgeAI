# Design: desk-full-computer-safe

Paths are under apps/dashboard/src/crm/data/. The browser keeps two stores: `forgeai-offline` (the copy of the gym, savedCopy.ts) and `forgeai-outbox` (what waits to be sent, outbox.ts).

## D1. The switch

`R947_FULL_BROWSER` in outbox.ts becomes true. cloud.ts gives new money and members room (D3), and savedCopy.ts `browserSavedCopy` writes the new copy and removes other copies in ONE transaction. A write that does not fit changes nothing. An aborted write is a failure, never a wait for ever. The way back is one word: false. The old way stays tested (`fullBrowserSafe` in `CloudCrmOptions` for the tests).

## D2. The real reason goes up

In a transaction's `onerror`, `t.error` is still empty when the browser refused the write itself. So `isQuotaError` said no, and nothing made room. New `requestError(ev)` in outbox.ts gives the error of the request that failed. Both stores pass on `requestError(ev) ?? t.error ?? new Error(<the same words>)`. `onabort` stays.

## D3. Only something new pushes the copy out

`updateWithRoom(store, gymId, change, room)` in outbox.ts replaces the wrapper `roomyOutbox`. cloud.ts `addToOutbox` calls it in two places only: `keepOffline` (a payment, a sale, a new or changed member; not a check-in) and the payment that got no answer online (`pushOnce`). A removal, a mark, a note, the receipt series and a check-in fail at once, as today: they are not worth the copy, and they must not hold up the desk.

When the write does not fit: `room.make` removes the offline copy, and the write is tried at once and after each wait of `ROOM_WAITS` (300, 1000 and 3000 ms), because a browser may give the room back a moment later. Only "full" is tried again. Each try starts from what is on the device, inside one transaction, so nothing is kept two times.

## D4. The copy comes back

- Nothing helped: `room.putBack` saves the copy again from memory, and the desk reads "Nothing was saved: this device is out of space.", as today.
- The money was kept: `copyGone` is true in this window. No new copy is saved while something waits, or it would take the room again. When nothing waits any more, the next look at the server saves the copy.

## D5. A new copy that does not fit

The copy of another sign-in or branch goes first, and the save is tried one more time. The older copy of the SAME sign-in stays: it still opens with no internet, and D7 says from which day it is.

## D6. The browser must not empty the site by itself

`keepForGood()` in savedCopy.ts asks `navigator.storage.persist()` one time, when the first item is kept on the device. Chrome, Edge and Safari show no question. Firefox shows one, so it is not asked there. The answer changes nothing.

## D7. The day of the details

`detailsFrom(at, now)` in ui/offline.tsx: "7:42 pm" on the same day, "24 Oct, 7:42 pm" on another day.

## D8. What it does not do

- It never removes a waiting payment, member or check-in.
- It measures nothing: Chrome's answer about free space is not the real one.

## User states

| State | What happens |
| --- | --- |
| Computer with room | As today |
| Full, with internet | Saves go online as today. The copy of before stays until a newer one fits |
| Full, no internet, money or a member taken | The offline copy goes, the payment is kept |
| Full, no internet, check-in | "Nothing was saved", as today; the copy stays |
| Full, no internet, and even that is not enough | The form stays open: "Nothing was saved: this device is out of space." The copy is back |
| Full, the page was closed after the copy went | The panel opens again with internet; what waits is still on the computer and goes then |
| Two tabs | Each write reads the list again inside its own transaction, as today |
| Private window, or storage is blocked | Not "full": the same failure words as today, and nothing is removed |
| Sign-out, "Clear offline copy", another gym signs in | The copy goes as today |
| Gym that lives in one browser, demo gym | They have no offline copy: as today |

## Words

One line gets its day (D7). "Details shown are from" is as before.

## Impact map

| Item | Also used by | Still works |
| --- | --- | --- |
| `browserOutbox`, `updateWithRoom` | offline payments; offline sales; offline check-ins; receipt series | offline payments, offline sales, offline check-ins and the receipt series are kept and sent one time, as before (e2e offline, offline3, offline-money-said) |
| `browserSavedCopy` | offline opening; sign-out; Clear offline copy; branch switch | offline opening, sign-out, Clear offline copy and branch switch leave one copy at most (r947DeviceFull.test.ts, e2e offline, gym-full) |
| `R947_FULL_BROWSER` | the card R-947 | the card R-947 keeps its phone switches off; the web line moved to R-1316 |
