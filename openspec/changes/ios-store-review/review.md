# Review: ios-store-review (21 Dec 2026)

Two fresh reviewers read round 1 of the plan with the code: goldfish-critic (14 finds) and goldfish-promises
(13 finds). All 27 are answered below. Round 2 of design.md, the three spec files, tasks.md and proposal.md hold the
fixes. "Accepted" means a known edge we keep on purpose, with the reason.

## goldfish-critic (14)

| # | Find | Answer |
|---|---|---|
| C1 | Serious: the gym join signs a signed-out reviewer in with the review number (signInWithProof), so a phone account can hold 8690560741 | Fixed. The code box shows only to a signed-in member (waitingMode 'reviewSignIn' shows R7 "Sign in with Apple or Google first. Then join the demo gym." and no box). So signInWithProof never runs on a review proof. Review notes say "sign in first" (B5). Spec scenario + test 5.4. |
| C2 | The review route did not check the purpose of the start | Fixed. Review mode only for purpose 'member'; any other purpose answers NOT_REVIEW. Tests in B4 (negative) |
| C3 | "Demo gym only" (L4) | Fixed: design B3 (`waitingMode`), scenarios in the review-number spec |
| C4 | Wrong codes need a limit; a second start ended the first reviewer's waiting row | Fixed. A daily limit pauses the review route (R5b). A review start no longer ends other waiting rows. R8 covers an ended attempt |
| C5 | Serious: Apple is told before the delete, and the delete can still fail | Fixed. The Worker deletes first (member_account_delete with the member's own sign-in), then revokes. A failed delete never revokes. |
| C6 | High: the Erase screen path loses the Apple words | Fixed. DataCard erase question gets W1, a closed sheet shows W2, the done line gets the Apple line (design A4). Test 5.2. |
| C7 | High: under-18 gaps (iPhone has no sign-in button, retry never revokes, no W1 in the question) | Fixed. iPhone gets "Sign in with Apple" and "Sign in with Google" buttons; the line keeps "or write to us"; the question gets W1; appleLeft is saved in the job so a later retry shows the Apple line. Revoke happens only at the tap, when signed in. |
| C8 | High: the Apple line reaches members who never used Apple | Fixed. appleLeft is true only for a known Apple account (identity, or offline: way 'apple' or the Apple key on the phone). Negative test 5.1 and 5.2 (Google account on iPhone: no sheet, no line). |
| C9 | High: change 1a's waiting phases break the code box | Fixed. Review modes ignore the phases and never open WhatsApp (design B3, task 2.9). Built after 1a lands (task 0.2). |
| C10 | Medium: wrong or banned words (too many messages; "Check it"; "Your Google sign-in stays") | Fixed. R4 has no "check"; R8 replaces the "too many messages" words for review; kept line becomes "Your sign-in stays because your gym uses it." |
| C11 | Suspected: another Apple ID on the iPhone makes a new link | Changed on 25 Dec (R1 below). Another Apple ID in the sheet: Apple is not called, the answer is revoked false, and the member sees W3. |
| C12 | Gap: nothing proves the real Apple call before submission | Fixed. New self-test route (GET /api/account/apple-revoke/selftest: invalid_grant = key ok). Task 6.5 live read; the privacy words and the App Store submission wait for "ok" and his TestFlight check (L9). |
| C13 | Share picture: the transform must sit on a wrapping View; placeholder layout not said | Fixed. Design C2: outer View with overflow hidden, inner wrapping View with the transform; the Skeleton is unchanged. |
| C14 | Suspected: two app members claim the same list member; 0151 merges | Accepted. Crispy Curves is a test gym; an older reviewer's demo entry merging is harmless. Written in design B4. |

## goldfish-promises (13)

| # | Find | Answer |
|---|---|---|
| P1 | Proven: the under-18 "Sign in once" path never removes the Apple link | Answered. That path runs later, without Apple's sheet; the job keeps appleLeft, so the done line tells her how to remove the link (W3 or W4). Revoke runs at the tap when signed in. Spec scenarios cover both. |
| P2 | Proven: a phone account can hold the review number | Fixed, as C1. |
| P3 | Proven: "We do not keep any Apple key or token for this" is false | Fixed. New words: "The one-time code Apple gives us for this is used once and not kept." (English and Hindi). |
| P4 | Proven: "also removes MettleUp from Sign in with Apple" promises too much | Fixed. Delete page and help say "on iPhone, after you confirm with Apple", and give the way to remove it yourself. Published only after the self-test says ok. |
| P5 | Proven: privacy notice updated only in 4A | Fixed. Sections 5, 6 (review log row), 7 and "What changed", English and Hindi (design A5). |
| P6 | Proven: data-flows stale; keychain keeps the Apple user id after sign-out; ip_key needs a row | Fixed. Lines 379 and 380 rewritten, two new entries (Apple call, review log). Sign-out and delete now remove the Apple user id. |
| P7 | Proven: the help article does not exist | Fixed. New member article 'delete-your-account' (task 4.4). |
| P8 | Proven: the store listing contradicts the plan; "owner pick 1A" written before his answer | Fixed. Task 4.5 writes item 2 only from his answer to question 1; reviewer note says delete asks Apple to confirm; the stale section 6 bullet goes. |
| P9 | Proven: two different under-18 lines | Fixed. One line on both phones: "We cannot delete your saved copy while you are signed out. Sign in so we can delete it, or write to us in Settings > Help and feedback." |
| P10 | Proven: three different Apple menu paths, lines stop before the last tap | Fixed. iPhone: "Sign-In & Security" (the iPhone label); web: "Sign-In and Security" (the web label); both end "then MettleUp, and stop using it." Delete page uses the same iPhone path. |
| P11 | Suspected: "Your Google sign-in stays" for an Apple account | Fixed, as C10. |
| P12 | "Check" words (new R4; old ones in the privacy notice) | New R4 fixed. The old privacy notice words are out of scope (no member screen; own row if wanted). |
| P13 | Demo gym; limit; Hindi "What changed" missing | C3 and C4 answers; Hindi line written in design A5 |
| P-extra | Google Play reviewer access not set up | Accepted as a follow-up row (task 6.10). The owner summary no longer claims Google's reviewer can use it now. |

## Accepted edges (kept on purpose)
- The Worker deletes but its answer is lost: the app now asks the server whether the account is gone (design A2 step 6).
  Only when that read fails too does it say "not deleted" for an account that is gone.
- 0151 may merge an older reviewer's demo entry (C14).
- Old "check" words in the privacy notice (P12).

## Round 3 (25 Dec 2026): the plan against the new code (e41d90831)

| # | Find | Answer |
|---|---|---|
| N1 | The count of wrong codes must hold for many calls at the same moment | Fixed. One statement counts before the code is compared; a database error refuses the code (design B2 step 3; tests B4) |
| N2 | The review code can be paused while Apple reviews | Accepted, with a repair step (6.3). We read the log on each day of the review, and the notes give our email |
| N3 | New: one proof now serves the next join | Fixed. The app does not keep the review number's proof (design B3, test C12). |
| N4 | New: review starts and review codes would confuse HQ's WhatsApp alarm (one waiting person too many, or a false "a message arrived" that hides a real outage) | Fixed. The row is marked 'robot-', and `verified_at` stays empty (design B2, tests B4). |
| N5 | New: an iPhone with no gym opens "Find your gym" after the sign-in; the reviewer's own first name finds nothing there | Fixed in the review notes: tap "Type a gym code" (design B5). |
| N6 | New: the page now stays until the app has left for WhatsApp, which never happens for a review start | Fixed. A review start leaves `openedAt` empty, so the card shows at once (design B3). |
| N7 | R6 and R7 disagreed for a signed-out person at phone sign-in | Fixed. Phone sign-in always shows R6 (`waitingMode` step 2). |
| N8 | A panel deploy for another change could publish the Apple words before the Apple key works | Fixed. These files are held (task D3). |
| N9 | A new start no longer ends the older waiting row | The plan's step for it falls away (design B1) |

### Round 3, packages A and C part 1 (25 Dec 2026, code e41d90831)

| # | Find | Answer |
|---|---|---|
| N10 | Under 18: after Apple's revoke, the next app start signed her out before the delete was done | Fixed: no sign-out while that delete is still to do (design A2, tests C6). |
| N11 | A refused sign-in with another person's Apple ID left that ID on the phone, so a Google member could get Apple's sheet | Fixed: the ID is kept only after the account was let in (C1). |
| N12 | Apple's sheet can stay open for minutes; a copy or another sign-in could start behind it | Fixed: the copy is stopped again and the sign-in is compared before the delete is sent (C2). |
| N13 | On "Erase or start over" the 40-word Apple line would show for 1.2 s | Fixed: a notice that she closes (C4). |
| N14 | "Sign in with Apple" on the under-18 card makes a new link at Apple | Fixed: the done line then says how to remove it (C5). |
| N15 | A fourth test holds the old under-18 words (ageRule.test.ts line 87) | Named in C8. |
| Second review, 1 | Serious: a lost delete answer could lock her out of her own workouts | Fixed: the account state is asked at a refused delete and before the sign-out at the start (A2, C1, C2, C6, C7). |
| Second review, 5 | An old Apple ID on the phone could mislead a Google member | Fixed: only the stored sign-in way decides (A2, A4, C1, C4 to C6). |

### Round 3, package B (B1, B2) and package D (25 Dec 2026, code e41d90831)

| # | Find | Answer |
|---|---|---|
| N16 | Serious: a new date on the privacy notice is tied to the app's terms version. The tests go red, or every member must tick again and sharing with the gym pauses | Fixed: the date stays; a paragraph "Added after that" (A5, D2.1), as for the gym owners' lines of 24 Dec. |
| N17 | A wrongly pasted Apple key would throw before the delete, so Apple members could not delete | Fixed: the swap never throws; the delete goes on (A3, test in B2). |
| N18 | The sign-in read and the delete had no time limit; a slow delete would be told as "nothing was deleted" | Fixed: limits, 36 s together; not clear -> 504 NOT_KNOWN and the app asks if the account is gone (A3). |
| N19 | A server fault at the sign-in read was told as "sign in again" | Fixed: only 401 and 403 mean that; else 'server' (A3). |
| N20 | The delete route did not say what happens for an account with no Apple identity | Changed on 25 Dec (R1 below): that link is not touched, and the member sees W3. |
| N21 | The new public words would be true for the newest iPhone build only | Fixed: the Apple lines wait also for that build on TestFlight (D3.2). |
| N22 | The new help article (about 640 characters) does not fit: 45,756 of 46,500 are used, about 46,200 on newer branches | Replaced by one line of 121 characters; the delete page holds the rest. |

### Round 3, second review of the changed parts (25 Dec 2026). All finds accepted

Finds 1 and 5 stand above. Result: A could be built; B, C and D after these repairs.

| # | Find | Answer |
|---|---|---|
| N23 | Find 2: the server part alone turns the legal test red (a new address and a new table with no row) | Fixed: both rows of data-flows.json land with the server part (B8). |
| N24 | Find 3: from the panel deploy the review-number log exists, but the notice line waited for the Apple key | Fixed: the log row, its own "Added after that" sentence and the notice cells go live with the deploy (D2). Only the Apple lines are held (D3). |
| N25 | Find 4: a phone that loses its internet in the middle could stop the work before Apple is told | Fixed: the whole job is handed to `ctx.waitUntil` (A3, test in B2). |
| N26 | Find 6: each call of the key self-test asked Apple | Fixed: the answer is kept 5 minutes (A3, test in B2). |
| N27 | Find 7: no step opened a paused review code again during Apple's review | Fixed: a second yes from the owner, with the exact database lines (6.3). |
| N28 | Task 6.1 names a script that is not in this code | The main chat runs 6.1; builders do not push. |
| N29 | Under 18: the Apple row said "not collected", but the delete uses Apple's one-time code | Fixed: "delete", with the words "used one time to delete the account and the link, and nothing is kept" (A5). |

### Round 4, a fresh reviewer of the finished code (25 Dec 2026). Verdict: repair first. All repaired

| # | Find | Answer |
|---|---|---|
| R1 | Deleting one account could end the Apple link of ANOTHER person whose Apple ID is on the iPhone; that person would be signed out | Fixed: the Apple IDs are compared before the call to Apple; not the same -> Apple is not called (A3, B2). |
| R2 | A lost answer was asked about one time only, while the server can need 36 s: "not deleted" for an account that goes | Fixed: asked every 5 s until 40 s after the sending; the page says "Working…" (A2 step 6, C7). |
| R3 | The same for a login that a gym also uses: the copy is gone, the account is "here" | Fixed: nothing online of what the phone had sent = done, "kept" (A2 step 6, C7). |
| R4 | Texts in this public repository gave settings of the review code | Fixed: neutral words; the daily limit is a Worker setting, and without it the review code is off (B2, B9). |
| R5 | Under 18: an app closed in the first seconds lost the delete job | Fixed: saved at once, before the sign-in is read (A2, C8). |

Read and found closed by the second review: the order "count first, then compare"; a missing key or table; the WhatsApp alarm;
an old app with the new server and a new app with the old server; the under-18 retry.
