# Design

**Where:** `LatestAlertsCard` in `apps/dashboard/src/crm/ui/NeedsYou.tsx`. The X is `CrossMark` of `BellInbox.tsx` (exported), the
bar is `UndoBar` of `kit.tsx`, the words are `INBOX_WORDS` of the bell. No new word.

**Rule:** the X stands on a line when the server's list is there (0098) and the line `needs` nothing ('info'). A tap calls
`inboxDo.remove(id)`: the line leaves Today and the bell's list at once and stands in the bell's History as "Removed". "Undo"
calls `inboxDo.undo(id)`. Today's fees line (`fee_due`) has no X: the same tap would take the live "Due amount reminders" card out of the bell, and that card has no X there. The bar goes after 7 seconds, as in the bell. When the last line is removed, the card goes and the
bar stays.

**An old answer never brings a line back:** each read of the list and each saved X gets a number from one counter in `NeedsYouProvider`. `keepHere()` (`alertInbox.ts`) puts the X and "Undo" made here on top of an answer that began before they were saved; an answer older than the last one shown is dropped.

**Not saved:** when the server did not take the X, the line stands again and the card says "Not saved. Check your internet and try again."

**Double tap:** a second X within half a second does nothing, because the next line moves up under the finger.

**More than 5 lines:** the card shows the newest 5. After an X the sixth line comes in at the end.

**Source of truth:** the server (`owner_alert_remove`, live since 0098), for each person on their devices. The owner key and an owner who signs in as a person are two lists, as in the bell. No database step.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Owner, front desk, trainer | Their own news lines with an X | Remove, undo |
| The same, on a request line | No X | Open it |
| A server without 0098, the demo gym | No X, as before | Open a line |
| No internet | The line comes back, with "Not saved. Check your internet and try again." | Tap the X again |

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| X on a news line | nobody else | other people of the gym keep their own line | not told: the line is a copy for each person | - |
| "Undo" | the same person on another device | the line is back on Today and in the bell | no alert | at the next read of the list, within 1 minute or when the page comes to the front |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| `LatestAlertsCard` | request lines on Today | still works: request lines on Today | `bell-inbox-uat.spec.mjs` (F588 tests), `r1124-see-request.spec.mjs` |
| `CrossMark` in `BellInbox.tsx` | the bell's cards | still works: the bell's cards | `bell-inbox-uat.spec.mjs` |
| `reloadInbox`, the poll and `inboxDo` in `NeedsYou.tsx` | the bell's number and its History | still works: the bell's cards | `bell-inbox-uat.spec.mjs`, `test/crm/alertInbox.test.ts` |
| News that he saw in an earlier visit | the older list without 0098 | still works: the older list without 0098 | `today-handled-uat.spec.mjs` |
