# Fresh review of the plan (24 Dec 2026, 07:35 IST)

A fresh critic read the plan, the code of the join answers branch, the specs and the system map. Nothing was run: every find is from reading. No serious find (money, privacy, data loss, crash, security).
Paths start in apps/mobile.

## Must fix
1. The new line can promise tries that have stopped. D3 drops the work when `owed.person` differs from the account now, but the proof sign-in has a 20-second cap and then finishes by itself (src/onboarding/gymFirstApi.ts:969-986). On a slow network the link is owed with person null, then the sign-in lands: "We will keep trying" shows, nothing tries, and a tap opens WhatsApp again (`liveProof`, line 303). Change: when a sign-in started with this same proof succeeds, update `person` in `owed` and `heldProof`; name the source of "the account of now"; every drop in D3 steps 3, 4 and 6 with a matching `owed` clears the timer and calls `over`.
2. A clear answer to the member's own tap does not stop the repeats. Only `forgetFound` calls `forgetOwed`; the new flow never ends an owed link on found, gone, notOnList or a proof for another number, and `dropOlderFound` (src/shop/findGymApi.ts:151) does not know `owed`. So number A can still link after number B was refused. The 15-minute timer also runs `heldProof = null` unscoped and can wipe a newer proof. Change: `onProof` calls `forgetOwed()` right after reading `again`, `stillOwed` owes it afresh; the sender keeps the `owed` object it started with and returns 'drop' with no callback if that changed; `owedOver` clears `heldProof` only for the same proof.
3. Phone flow 3.1 and its iPhone copy can never show the new line. With `find=none`, `startChecked` goes straight to `qaNotOnList` (gymFirstApi.ts:831-855); D7 hooks only the made-up-proof branch of `onProof`. Change: in `startChecked`, before `qaNotOnList`, when `qaLateClaim()` and a link exist, return `stillOwed(link, QA_PROOF, Date.now())`.
4. A test outside the file boundary will go red: test/onboarding/findGymAsk.test.ts:160 wants the exact text `if (path && live) router.push(path as never);`, which D9 rewrites. Change: add the file to the card, the impact map and task 2.2.

## Should fix
5. iPhone swipe-back leaves a hidden "on page" state (src/shop/InviteScreen.tsx:355-361, gymFirstApi.ts:903-907). A later repeat sets `found` with no page open, and her next scan of the gym's QR jumps to the Workout tab instead of "Check in now" (InviteScreen.tsx:378). Change: `joinedPageClosed` clears a `keepTrying` error, with a test.
6. The Android closed-app claim is false: the catch-up job sends only `help-rating` (src/lib/catchUpSync.ts:18, catchUpRun.ts:24). Change: "both phones try only while the app is open"; "after the app was closed" means at the next opening. Also in the card.
7. The two routes overwrite each other: both use memberId as the key and the outbox replaces the data (src/lib/outbox.ts:116-124). Change: key = `route:memberId`.
8. A found-gym member can still be asked for WhatsApp twice: `proofForJoin` (gymFirstApi.ts:343) cannot see the owed proof. Change: on 'again', `claimIfJoined` also calls `keepLooseProof(p.proof, p.mobile)`.
9. The terms-close listener has no guard (suspected, rare): it takes the waiting codes and pushes even when the app has moved to the welcome (src/app/_layout.tsx:801); `resetStartupSheets` also runs on any sign-out (line 540). Change: return unless status is 'ready', before taking a code; cancel the 300 ms timer on reset; empty the list only on the welcome.

## Small
10. If the gym store has not loaded, the sender returns 'retry' and uses up a wait. Change: wait for loading, as termsTickRun.ts:15-28 does.
11. The outbox text in src/backup/backupCoverage.ts:149 lists the kept work: add the gym link.

## Checked and right
Both faults exist as described (gymFirstApi.ts:1062, findGymApi.ts:209, gymAddedYouApi.ts:239, _layout.tsx:135). Outbox waits, the 30-second floor and the 30-day end work as planned. In migration 0068, NOT_ON_ROSTER and NAME_MISMATCH do not use up the proof (later rewrites not traced line by line). The refusal table covers the server words found. The verified card shows once per gym per run. The code that waits behind the terms page is saved on the phone. Sign-out, erase and Leave gym reach `forgetFound`. No server change, so older apps are not affected.

## Answers

Judged against the join answers code (build/join-answers, 491281aa1) on 24 Dec 2026, by reading. Right in full: 1, 2, 3, 6, 7, 9, 10, 11. Right, with another repair: 4, 5, 8.
1. Right. The subscription follows the sign-in with the same proof (D5), `personNow` is the one source, and each drop of an owed link calls `over` (D3).
2. Right. `onProof` and `claimIfJoined` end the owed link first; the sender stops silently when the owed link changed; only the same proof is cleared (D3, D4, D5).
3. Right. The hook is in `startChecked` (D7). Found on the same way: `sub-join-quiet-form.yaml` waits for the form to go and then taps again (lines 115-129), so it would have failed the run or stopped the repeat; the flows copy its steps up to the first tap (3.1, 3.3).
4. Right that the test would go red. The line now stays letter for letter inside `afterTermsPage`, so the test is not edited and only runs again (D9, 2.2).
5. Right about the fault. The place is wrong: `joinedPageClosed` runs also when the page is drawn again in the gym's colours, and test/onboarding/keptProof.test.ts ("the words of the last try stay") forbids clearing there. The page's own close, which knows `redrawn`, ends the finished join as Back does (D5).
6. Right. Text, spec and card now say: only while the app is open.
7. Right. The key is `route:memberId`.
8. Right. The proof is kept as loose with its own time; `keepLooseProof` can give an old proof the time of now (src/shop/findGymApi.ts:77-79, 112-114).
9. Right. Status guard, timers stopped, and the list is emptied only on the welcome (D8, D9).
10. Right. The sender waits for the gym store, 5 seconds at most.
11. Right. The text gets the gym link (1.2).

Found while judging: an unknown refusal became OTHER in `claimAnswerFrom` and would be repeated: UNKNOWN is new (D2). She can leave the page during the new read: `stillOwed` then changes nothing on it (D5). One helper of keptProof.test.ts needs a new answer, because an OFFLINE claim keeps the proof now (1.5).
The open item: later steps keep the refusals from using up the proof. Four steps after 0068 touch `member_claim_phone`, with exact text swaps: 0103 (the order by name), 0104 and 0105 (the remembered person), 0133 (the 12-month rule in both look-ups). None moves the one line that uses the proof, which stands after both refusals. After 0103 the two look-ups have the same filter, so NAME_MISMATCH is no longer answered; the app's rule for it stays for safety. `phone_account_claim` (0100) takes no proof. Read in the files, not in the live database.

## Code review

A fresh review of the build (24 Dec 2026) found one must, two should and four small points. All seven are repaired, each with a test (points 1, 2 and 4 to 7 were red first).
1. Must: a late answer kept her number and proof again after a sign-out, another account or a second join. Now each caller compares `owedRun()` and the person before and after its call, and a repeat looks again right before its claim. One exception in `claimIfJoined`: nobody was signed in and a sign-in lands meanwhile, because the sign-in of WelcomePhone.tsx goes on after its 20 seconds.
2. Should: with the 8 and 32 minute waits the tries stopped while the line promised more. Now a proof is tried at least every 2 minutes until its 15 minutes end, and a link that is kept again starts with the short waits; outbox.ts is not changed.
3. Should: a test now runs the lines of app/_layout.tsx with the real waiting codes: the terms page closes, then one page opens.
4. Small: a changed number asks for no second WhatsApp when a repeat linked her; the 300 ms after the terms page count as up; a good answer just after 15 minutes counts; a sign-out clears the "keep trying" line.
