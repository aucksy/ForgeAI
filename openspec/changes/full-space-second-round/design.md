# Design

All in `apps/dashboard/src/crm/data/cloud.ts`.

- `undoCheckIn`: after the online action, a check-in of that member and day that still waits here with a reason leaves the list.
- `run` gives `flushOutbox` the member of the new money. The five minutes and the limit of three answers do not hold for that member's items.
- `sellMembership`: `moneyFor` is always the member, also with nothing paid now.
- `inTurn`: who found no space the last time comes after the others. The order for one member stays.
- `saveHeldAsCancelled`: a save that fails leaves the reason beside the receipt; the tap shows why it failed.
- `unconfirmedWords`: an import that an older panel kept is not a payment of the member.

| State | Result |
|---|---|
| Check-in waits for space, Undo | gone from the screen, never sent |
| Space full, a payment of the member waits, new payment | not taken, as before |
| Space added, the same | the waiting one goes, then the new one, at once |
| Plan sold with no payment waits, the same sale again online | not sold two times |
| 8 new members wait, space full | round 1 asks 1 to 3, round 2 asks 4 to 6, round 3 asks 7, 8 and 1 |
| Refused receipt, "Save as cancelled receipt", space full | the reason stays, the tap says that the space is full |
| Space not full | nothing changes |

Risk: money. Undo: this commit back.
