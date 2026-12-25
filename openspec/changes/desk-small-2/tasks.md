# Tasks: desk-small-2 (R-1207)

Lines 3 and 12 stand here; tasks-a.md holds 2, 4, 5, 6, 7, 35; tasks-b.md holds 9 to 11, 13 to 16, 18 to 20, 36, 37 and the shared tasks.

Read design.md first. Every word stands there. Paths are under apps/dashboard. Nothing heavy on the laptop: at most one small test file; the rest runs in GitHub Actions. If something is not clear, write it under "Open from build" and stop.

## 3. Bring them back (D3)
- [x] 3.1 (written, not run yet) Test first, test/crm/deskSmall2.test.ts, `linkedDetails`: an address typed = only `address`; all boxes empty = `{}`; the same value = `{}`; an email of the person and an empty box = no `email`; notes "Knee pain" on "Old note" = "Old note\nKnee pain"; the same notes again = `{}`; a batch spelled another way = `{}`; name, phone and joining date are never in the answer; gender 'male' that was there when the form opened, saved 'female' = no `gender`, saved empty = `gender`, and picked by the desk (`atOpen.gender` is '') = `gender`. `detailsLeftOut`: nothing changed = false; each of the three changed = true; the same date, the same pass spelled another way, or a branches tick that the person has already = false. `saveDetails`: the first call fails and the second works = true, two calls; an error, then `LATE_SAVE_WORDS`, then it works = true, three calls; two other errors = false, two calls. Fails before: the functions do not exist.
- [x] 3.2 logic/memberJourney.ts: `linkedDetails`, `detailsLeftOut`, `saveDetails`. logic/oneForm.ts: `broughtBack` (W1) and `detailsNotSaved` (W2). lang/hinglish.ts: both lines.
- [x] 3.3 ui/forms/MemberFormSheet.tsx: points 1 to 7 of D3.
- [x] 3.4 (written, not run yet) Page test, new e2e/desk-small-2.spec.mjs, at 360 x 800 dark and 1280 x 800, `serviceWorkers: 'block'`, made-up names, the way of e2e/member-edit-own-fields.spec.mjs. (a) A "Joined online" request, not paid, with the name and number of an archived member: "Make member", "Next", "Bring them back": W1 and a picture; go on, "No plan now", an address under "More details", save: the member is active and has the address; one member with that number; the request is joined. (b) The same request, "Bring them back", then the X of the sheet: active, no address, the request is open. Once more with "Decline" in place of the X: the request is declined, the member is active with no plan. Once more from "+ Add member": a free number, "Next", the name of the archived member, "Back", the number of the archived member, "Next", "Bring them back", "Cancel": active, no plan. (c) Edit member, the number of an archived member, a typed address: the address is still in the box, the number box names the other person, and the other person has no address; a picture. (d) As (a), and from the moment after "Bring them back" the pretend server refuses each save of a member row: W2 and "Close", a picture. (e) (a) once in Hinglish. (f) Still works, green before and after: an enquiry that the desk typed, with the name and number of an archived member: "Already a member (archived)", "Bring back and mark joined": active, the enquiry is joined. (g) A request paid online (`payServer`, as e2e/desk-side-parts.spec.mjs) of an archived member: "Approve", "Bring them back", an address, the main button: one plan, one receipt, the address, the request joined. (h) As (a), with another joining date on the name step: the address is saved, the old joining date stays, W2 shows. Before the build (a) to (e) and (h) fail: the form closes, or the details are not saved.
- [x] 3.5 (written, not run yet) The same file, the last two constants before `BatchField`: write the raw NUL character in `NEW_BATCH` and `NONE` as the six characters `\u0000`. The value stays the same. Test in deskSmall2.test.ts: the text of MemberFormSheet.tsx holds no NUL character, and Grep finds `restoreArchived` in it.
- [ ] 3.6 Old tests that run again and do not change: test/crm r978OneForm, r978Parity, r995Steps, f453PhotoStep, appMemberNote, dayFirstDates, mobileNumber, offlineMoneySaid, r1097AddMemberPlan, r1103VerifyWords, ownOverNewest, memberPhoto, hinglish; e2e member-edit-own-fields, request-done-by-hand, r1189-desk-side, people.

## 12. Emergency number (D12)
- [x] 12.1 (written, not run yet) Test first, test/crm/members.test.ts, beside "normalises an emergency number to E.164": each row of the table in D12 through `validateMember` (the two rows with +91 80 and +91 79 first through `mobileOrAsTyped`, as the box does); W3 for "12345"; `memberEditPatch` of a member with "011 2345 6789" and nothing changed = `{}`. Fails before: 011 is refused, 080 becomes +918023456789. The two old checks there ("123" is refused, "98765 43211" is +919876543211) stay as they are.
- [x] 12.2 logic/members.ts: `emergencyNumber`, used in `validateMember` and `tidyMemberForm`; W3. lang/hinglish.ts: the old key goes, W3 comes.
- [x] 12.3 (written, not run yet) Page test in e2e/desk-small-2.spec.mjs, both sizes: Edit member, "011 2345 6789", save: the member page shows it; "12345": W3 under the box; a picture of each; W3 once in Hinglish.
- [ ] 12.4 Old tests that run again and do not change: test/crm members, mobileNumber, ownChanges, gymExport, r978Parity.

## Files outside apps/dashboard that go with this package
- [x] deploy/panel/helpArticles.js, with its test deploy/panel/helpArticles.test.mjs: the help words of these lines; deploy/panel/assist.js and its review paper: the assistant's words.
- [x] scripts/ci/test-name-exempt.txt: one line for `thank-none-close`, a state that no browser test opens yet.
- [x] supabase/tests/0196_member_told_right.sql: "still works" checks only (ask a trainer, check in with a pack). No database step is in this package.

## Open from build
- Lines 3, 4 and 12: the unit tests stand in test/crm/deskSmall2a.test.ts and the page tests in e2e/desk-small-2a.spec.mjs (two builders at the same time). Answer: accepted, two files.
- 3.3, ui/forms/MemberFormSheet.tsx `restoreArchived`: a tap that works also takes away the red words of a first tap that failed (`setFormError(null)`). The plan does not name it; else "could not" and W1 stand together. Answer: yes, keep it. Two lines that say the opposite are worse. The spec line is the same: after a good tap no red words stay.
- 4.4, logic/importSave.ts `ImportSaver.setMemberArchived` gives `Promise<unknown>`, not `Promise<Member>`: the one of `useCrm()` (store.tsx) gives nothing back. The answer is not used. Answer: yes, `Promise<unknown>` is right, the answer has no use.
- 3.4 and 4.5: the pretend servers of the page tests were read, not run. First run in a try-out round. Answer: yes, the first cloud run is the try-out round.
- 3.6, 4.6, 12.4: old tests, not run yet. Answer: they run in the same try-out round.

- Visits (found by the pictures of another change, 25 Dec, 05:50): at 360 wide the tags of a member's line lay on the name and pushed "Undo" off the screen. Repaired in ui/screens/Attendance.tsx, test in e2e/desk-small-2d.spec.mjs. Answer: yes, a layout repair, no new screen.

## Code review, 25 Dec 2026, 02:30 (two fresh readers, no P1)
- Repaired: two payments in one request to the assistant (P2); "Yes, it is done" after a half-failed "No" writes the days that were really added (P3); a short note is compared by whole lines (P3); a type in alertSound.test.ts (P2); one old comment (P3).
- Not repaired, as D4 says: an import that stops half-way does not name the archived people of the part that was saved; the page tells the person to undo and import again.

## Design check of the real pictures (25 Dec 2026, skills impeccable and ui-ux-pro-max, then a fresh screen-critic; 105 pictures, 34 read closely)
- P2, repaired: the import said "0 added, 0 skipped" in big letters when it saved 3 plans and 3 receipts. It now says "Plans added: 3. Receipts added: 3."; a file with nothing new says so.
- P2, repaired: "Skip them" did not say that the plans of these members are still added. It does now.
- P2, repaired: with more money typed than the total, or with a wrong discount, the box "I see ₹550 in our UPI app" could still be ticked. It is not there until the sum is right.
- P3, repaired: "Full" and "Nothing now" stood against the red line above them.
- Read and not a fault: "Paid by UPI" in the assistant's card comes from the test's own request; without a word about the way of paying the card says Cash, and the person sees it before Save.
- P2, for a later card, not from this change: "How it changed" draws ₹0 in the middle of the box; a member with a cancelled plan reads "Cancelled" and "No membership yet"; "Pay MettleUp" says "Pay ... by UPI" above "not ready yet"; the invite button lies on the due date of a receipt and on a member's tiles; "Nothing is owed for this plan now" has no button to the member's page; "Free. Questions never use credits." stands under buttons that lead to a 1-credit save; "Arjun is saved, but not every detail" does not name the detail.
