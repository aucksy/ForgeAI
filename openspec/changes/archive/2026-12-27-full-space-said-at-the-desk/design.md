# Design

`apps/dashboard/src/crm/shop/gymFull.ts` holds all the words, for the records, the shop, diet plans, photos, the gym page, sign-in and the import. GYM_FULL and PICTURES_TODAY are looked for first, because an older code can stand beside them.

`apps/dashboard/src/crm/data/cloud.ts`, the waiting list:
- An item that finds the space full stays on the device. Later items of the same member wait behind it, in order. Items of other members go.
- After 3 such answers in one go the rest waits without asking. The next try is after 5 minutes; Refresh, "Try sending again" and a reload ask at once. A clock that was set back asks at once.
- New money online for a member with a waiting item is not taken a second time. Offline the desk works as before.
- An old save that got no answer and is now refused for good is dropped and logged; the save of now gets its own answer.
- The cancel of a receipt is not counted as "an earlier payment".

| State | Result |
|---|---|
| Space full, one item | the item waits, one line on the bar |
| Space full, two tabs | each thing is saved once |
| Signed out | the item is kept |
| A plan refusal | the list stops at the first item, no word about space |
| Space added | all goes in order, each once |

Risk: medium, because it is money. Undo: this commit back.
