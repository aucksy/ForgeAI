# Review

## Plan critic (goldfish-critic, 23 Dec 2026)

Verdict: not ready. 10 finds, answered here.

| Find | Answer |
|---|---|
| A save in another tab during the copy: the copy is then not a double, and deleting it loses a payment | A1: the stored text is compared with the text that was sent |
| Two names for copies, and the good one is still written and then deleted at sign-out | A1: when the text is the same, no copy is made at all |
| Old `-before-online-` copies can also be an only copy of a real gym from 23 Dec on | A3: only names with a time before 23 Dec 2026, 09:00 IST |
| `hasRecords` does not count enquiries, expenses and workout plans | A2 |
| The demo must delete nothing | A4 and A6: the same stop as `adopt` and `signOut` |
| The person's fields are emptied at one place only; MEMBER and a reopened tab keep them | B: one function, 3 places |
| The summary rows, the photo and the "verified" line stay in the page | B: they are in the list |
| r950Join.test.ts:69 reads one line word for word | B: that line stays |
| The owner summary promised something about the desk tablet that this change does not do | Summary row corrected; the new button is F557 |
| The lane: member data and money | Full lane |

## Code review, 23 Dec 2026

A fresh review of the whole diff.

| Find | Answer |
|---|---|
| An old `-before-online-` copy can be the only copy of a gym that was never sent, and the server cannot prove the opposite; the change deleted it at sign-out and at page open | `forgetOldGymCopies` and both calls are removed; nobody deletes an old copy. Test: sign-out and page open leave each copy in place |
| A payment saved in another tab while the old owner key is retired was not sent | One more read and one more send after `retireOwnerKey`. If that send fails, the gym goes online and the records stay as an only copy. 2 tests |
| The answers CLOSED and NO_GYM end the page but kept the person | Both run `forgetPerson()`. Source test, and a browser test for each answer |
| The test "Unsent payment at sign-out" used a false key; the real store is IndexedDB | The test now says only that the clean-up never opens that store. `offlinePayments.test.ts` ("signed out and in again") proves the later send |
| A gym that goes online between 23 Dec, 09:00 IST and the deploy keeps its copy, and the plan did not say so | Nothing old is deleted now, and the proposal, spec and design say that copies from before this change stay |

## Second code review, 23 Dec 2026, 22:40 IST

A fresh reader of the repairs above. No path found that deletes a gym's only copy, and none that touches the waiting payments (IndexedDB).

| Find | Answer |
|---|---|
| Medium: when the last send fails, the gym goes online and the late payment stays in a copy that no screen reads | Repaired: the error reaches the card, the gym is not online yet, and "Tap the button again to continue" sends it all. Up to three last looks. 2 tests |
| Medium, older than this change: a row that went up in a try that stopped, and was then removed in the browser, comes back online, because the upload never sends removals | A row of its own (F558): it needs the list of rows that this browser sent before |
| Low: "already a member" empties the name boxes too | Stays: on a shared tablet the next person is often someone else (tasks.md, Q3) |
| Low: a page that opens on a closed gym does not forget the person | Repaired: `forgetPerson()` there too. Source test |
