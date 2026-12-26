# Design: exact words on the MettleUp access card (R-1250)

Files: `apps/dashboard/src/crm/ui/ForgeAccessCard.tsx` (the card and its words), `apps/dashboard/src/crm/auth/hqAccess.ts` (one list by time, the limit, the times), `apps/dashboard/src/crm/lang/hinglish.ts`, `deploy/panel/helpArticles.js`.

Source of truth: `owner_hq_access`, not changed. The panel uses its support looks and its other actions. When a server also sends direct reads (0097), the panel makes no line of them, and the card says that they are not in this list.

Decisions:
- The empty line depends on support access only (the server's "grants"), not on the other actions.
- The server sends at most 100 openings of support access and 50 other actions, from the last 2 years. At either limit the last line says that there may be older entries.
- The sentence about what is not listed stands under the list each time the list is shown, also when it is empty. It is not there while the list loads or when it could not load.
- An opening of support access stands at its start time.
- Times are India time.
- Fresh look at the pictures, 25 Dec 2026: the sentence about what is not listed has the size and the colour of the text at the top of the card. It was the smallest and faintest line, and it looked hidden.

## Impact map

| Journey | Also used by, and the effect | Still works |
|---|---|---|
| An owner lets MettleUp support look for one hour | none else; effect: the same card, one list by time | still works: support access opens and closes (`apps/dashboard/e2e/forgeaccess.spec.mjs` J51a, `apps/dashboard/e2e/r449-uat.spec.mjs`) |
| MettleUp opens the records in an emergency | none else; effect: the alert leads to the same card | still works: the emergency alert leads to the card (`apps/dashboard/e2e/r1003-uat.spec.mjs`, R-1224) |
| The free trial line on Today | none else; effect: reads the same answer | still works: the free trial line (`apps/dashboard/test/crm/trial.test.ts`) |
| A paused gym | none else; effect: the same list | still works: a paused gym reads why (`apps/dashboard/e2e/forgeaccess.spec.mjs` J51b) |

## Who sees what

| Who | Sees |
|---|---|
| Owner of an online gym | support looks and MettleUp's other actions, and what is not in the list |
| Desk staff, trainer | no card, as today (the server refuses them) |
| Demo gym, gym in one browser only | no card, as today |
| HQ | no change |

## Other side

| One side | The other side |
|---|---|
| MettleUp support looks while support access is open | the owner sees it when he next opens the card |
| MettleUp support opens the records in an emergency | the owner gets the alert at once, as today |
| The person who runs MettleUp's systems reads or changes records without support access | no line; the card says that these are not in the list |
