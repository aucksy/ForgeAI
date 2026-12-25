# Design

All in `apps/dashboard/src/crm/data/cloud.ts`.

- `undoCheckIn`: a check-in of that member and day that is still on this device leaves the list first; then the server's one is taken back, if it has it.
- `run` gives `flushOutbox` the member of the new money. The five minutes and the limit of three answers do not hold for that member's items.
- `run` stops with "look first" when this flush saved what the same sheet would give the member again: money of a save that got no answer, or (for a sale) a plan that waited for space.
- `sellMembership`: `moneyFor` is always the member, also with nothing paid now.
- `inTurn`: who found no space comes after the others, the one asked last comes last. The order for one member stays, also for what was refused.
- `saveHeldAsCancelled`: a save that fails leaves the reason beside the receipt; the tap shows why it failed.
- `unconfirmedWords`: an import that an older panel kept is not a payment of the member.

| State | Result |
|---|---|
| Check-in waits for space, Undo | gone from the screen, never sent |
| Space full, a payment of the member waits, new payment | not taken, as before |
| Space added, the same | the waiting one goes, then the new one, at once |
| Plan sold with no payment waits, the same sale again online | refused; after space is added the waiting one is saved and the desk is told to look first |
| Two members' payments without an answer wait, space added, a new sheet for one of them | the waiting one is saved, the new one is not |
| 8 new members wait, space full | round 1 asks 1 to 3, round 2 asks 4 to 6, round 3 asks 7, 8 and 1 |
| Refused receipt, "Save as cancelled receipt", space full | the reason stays, the tap says that the space is full |
| Undo of a waiting check-in, the device cannot write | "This check-in was not removed: this device is out of space. Free up space and try again."; it stays on the screen |
| Space not full | one change: a plan with nothing paid is not sold while a payment of that member has no answer yet (with no internet it was so before) |

Risk: money. Undo: this commit back.
