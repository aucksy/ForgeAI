# Design

## A. The old copy of a gym that went online

Today `setAsideLocalGym()` (apps/dashboard/src/crm/auth/AuthProvider.tsx) moves `forgeai-crm-v1` to
`forgeai-crm-v1-before-online-<time>` on every online sign-in. Two different cases use the same name:

1. "Put your gym online" (GoOnlineCard.tsx `go`): `adopt` runs only after `uploadSnapshot` ended well.
2. A sign-in to another gym (SignInForms.tsx, ForgotPin.tsx, BranchProvider.tsx): the browser's own gym was never sent.

A1. `setAsideLocalGym(store, sentText)` gets a second argument: the exact text of `forgeai-crm-v1` that the last `uploadSnapshot` sent, or null.
The stored text is the same as `sentText`: remove `forgeai-crm-v1`, make no copy (the records are online). Not the same (a save came in
during the third round, or nothing was sent): move it to the new name `forgeai-crm-v1-only-copy-<time>`. The name `-before-online-` is never written again.
`adopt`'s options get `sentText?: string`; only GoOnlineCard passes it: the `raw` that went into the last `uploadSnapshot` of the loop. When
that `raw` was null (the store was blocked), it passes nothing.
A2. `hasRecords` counts also `enquiries`, `expenses` and `workoutPlans`, so that a gym with only these is kept as an only copy.
A3. New `forgetOldGymCopies(store)` in apps/dashboard/src/crm/logic/signOutClean.ts removes each key `forgeai-crm-v1-before-online-<time>` whose
`<time>` is a number smaller than Date.UTC(2026, 11, 23, 3, 30) (23 Dec 2026, 09:00 IST: the first real members). Another `<time>`, or no number: it stays.
`cleanOnSignOut()` calls it. So "Sign out", a dead key, a removed person and "Sign out everywhere" all do it (each calls `cleanOnSignOut` today).
A4. A browser that was signed out before this fix: when the panel opens with no gym key and `isDemoLocked()` is false, `AuthProvider` calls
`forgetOldGymCopies` once.
A5. Never touched: `forgeai-crm-v1` itself at sign-out, `-only-copy-`, `-backup-`, `-unreadable`, and the store of unsent payments (`forgeai-outbox`).
A6. The demo gym: `adopt` and `signOut` already stop when `isDemoLocked()`; A4 has the same stop. `isDemoGym` data is never put online (DemoGymCard).
A7. A blocked store: caught, one `console.warn`, sign-out goes on.

Old copies from before 23 Dec 2026, 09:00 IST, also from case 2, are deleted: there was no live gym then, so these are test records.
A copy with a later time can be the only copy of a real gym, so it stays.

## B. The join page after a join is sent

apps/dashboard/public/join-online.html. One new function `forgetPerson()`:
- empties `S.name`, `S.first`, `S.last`, `S.phone`, `S.gender`, `S.photo`, `S.proof`, `S.proofPhone`, `S.proofExp`, `S.appAdult`, `S.fromApp`, `S.trialUsed`, `S.wa`, `S.waState`;
- empties the boxes `first`, `last`, `phone`, the gender choice, both ticks, the lines `#checked-line`, the rows of the summary, `#summary-photo`, and the `src` of `#photo-img`.
It runs at 3 places: at the 201 answer after `S.done` is written (the line `S.onceAct = ''; S.photo = ''; save();` stays word for word,
apps/dashboard/test/crm/r950Join.test.ts:69 reads it, and `forgetPerson(); save();` follows it); at the answer MEMBER ("you are a member already"); and
when the page opens with `S.done` (a tab from before this fix).
Kept: `S.done` (gym, plan, start day, payment), `S.appBack`, `S.plan`, `S.start`. `drawDone` and `payAsk` read only `S.done`, so the "done" page
and a payment go on after a reload.
Not changed: every other answer that is not 201 keeps each box, so nobody types twice.

The desk tablet also has no way to start the next person from the "done" page. That is a new button, so a row of its own (F557, websites/PRIORITY.md).

## Who sees what

| Role | Screen | Change |
|---|---|---|
| Owner, desk | sign-out | none on screen |
| Joiner | join page | none on screen |
| Member, HQ | - | nothing |

## Other side

| Act | Who must know | How |
|---|---|---|
| Sign out | nobody | the records are online as before |
| Join sent | desk | the join request arrives as today |

## Impact map

| Kind | Item | Touched | Still works |
|---|---|---|---|
| Journey | Put a gym online | set aside name | Put a gym online: the records show online |
| Journey | Sign in to a gym | set aside name | Sign in to a gym: the only copy stays |
| Journey | Unsent payment at sign-out | no | Unsent payment at sign-out: it stays and is sent at the next sign-in |
| Journey | Join online with a payment | boxes emptied | Join online with a payment: a reload still shows "Pay now" |
| Journey | Join from the app | boxes emptied | Join from the app: "Back to MettleUp" still shows |
| Journey | Demo gym | no | Demo gym: the demo deletes nothing |
| Journey | Join sent twice (R-950) | same line | Join sent twice: the second tap makes no second request |
| Journey | Join as a member already | boxes emptied | Join as a member already: the page still says so |
