# Review: ios-store-review (21 Dec 2026)

Two fresh reviewers read round 1 of the plan with the code: goldfish-critic (14 finds) and goldfish-promises
(13 finds). All 27 are answered below. Round 2 of design.md, the three spec files, tasks.md and proposal.md hold the
fixes. "Accepted" means a known edge we keep on purpose, with the reason.

## goldfish-critic (14)

| # | Find | Answer |
|---|---|---|
| C1 | Serious: the gym join signs a signed-out reviewer in with the review number (signInWithProof), so a phone account can hold 8690560741 | Fixed. The code box shows only to a signed-in member (waitingMode 'reviewSignIn' shows R7 "Sign in with Apple or Google first. Then join the demo gym." and no box). So signInWithProof never runs on a review proof. Review notes say "sign in first" (B5). Spec scenario + test 5.4. |
| C2 | Serious: the review route never checks the purpose, so a 'pin', 'signup' or 'join' proof could be made with the code (pin reset of owner logins) | Fixed. Review mode only for purpose 'member'; the review route answers NOT_REVIEW for any other purpose. Tests in task 1.3 (negative). |
| C3 | Serious: "demo gym only" (L4) is not enforced on the server | Partly fixed, rest accepted. The app shows the box only at join code 3A9DE2 or the find-my-gym list (R6 elsewhere). The server cannot tie the proof to one gym without a database change; the code is only in Apple's private notes and the day lock allows 20 wrong tries a day. Written in design B4. |
| C4 | Serious: the fixed code can be guessed; a second start kills the first reviewer's waiting row | Fixed. A day lock: 20 wrong codes in 24 hours stops the review route (R5b). A review start no longer kills other waiting rows. R8 covers an ended attempt instead of the wrong "switched off" words. |
| C5 | Serious: Apple is told before the delete, and the delete can still fail | Fixed. The Worker deletes first (member_account_delete with the member's own sign-in), then revokes. A failed delete never revokes. |
| C6 | High: the Erase screen path loses the Apple words | Fixed. DataCard erase question gets W1, a closed sheet shows W2, the done line gets the Apple line (design A4). Test 5.2. |
| C7 | High: under-18 gaps (iPhone has no sign-in button, retry never revokes, no W1 in the question) | Fixed. iPhone gets "Sign in with Apple" and "Sign in with Google" buttons; the line keeps "or write to us"; the question gets W1; appleLeft is saved in the job so a later retry shows the Apple line. Revoke happens only at the tap, when signed in. |
| C8 | High: the Apple line reaches members who never used Apple | Fixed. appleLeft is true only for a known Apple account (identity, or offline: way 'apple' or the Apple key on the phone). Negative test 5.1 and 5.2 (Google account on iPhone: no sheet, no line). |
| C9 | High: change 1a's waiting phases break the code box | Fixed. Review modes ignore the phases and never open WhatsApp (design B3, task 2.9). Built after 1a lands (task 0.2). |
| C10 | Medium: wrong or banned words (too many messages; "Check it"; "Your Google sign-in stays") | Fixed. R4 has no "check"; R8 replaces the "too many messages" words for review; kept line becomes "Your sign-in stays because your gym uses it." |
| C11 | Suspected: another Apple ID on the iPhone makes a new link | Fixed. The Worker revokes the new token anyway (removes the link the sheet just made) and reports revoked false, so the member sees W3. |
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
| P13 | Suspected: demo gym not enforced; guessing; Hindi "What changed" missing | C3 and C4 answers; Hindi "What changed" line written in design A5. |
| P-extra | Google Play reviewer access not set up | Accepted as a follow-up row (task 6.10). The owner summary no longer claims Google's reviewer can use it now. |

## Accepted edges (kept on purpose)
- The Worker deletes but its answer is lost (25 s): the app says "not deleted"; the account is gone. Rare; a retry
  shows the normal failure words.
- The server does not tie the review proof to the demo gym (C3).
- 0151 may merge an older reviewer's demo entry (C14).
- Old "check" words in the privacy notice (P12).
