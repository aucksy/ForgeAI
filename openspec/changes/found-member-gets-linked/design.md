# Design

Paths are under apps/mobile/ unless they start with openspec/, docs/ or scripts/. Line numbers are of build/join-answers at 491281aa1; this plan is built on top of that branch. Read the named lines before each edit. The builder makes no decision.

## Part 1. The link is tried again (D-69)

### D1. One new file: src/shop/gymLinkOwed.ts
It uses the outbox that exists (src/lib/outbox.ts). It is not a second engine: it only brings a next try of the outbox forward (D3, Timing). It must not import findGymApi.ts or gymFirstApi.ts (they import it).

**The kept work.** Outbox kind `gym-link`, key = `${route}:${memberId}` (the outbox keeps one item for each key, so the two routes never overwrite each other), data:
```ts
type OwedData = { route: 'proof' | 'account'; memberId: string; gymId: string; person: string | null };
```
`person` = the userId of the MettleUp account signed in on this phone, null = none. No number and no proof is ever in the data.

**The proof, in memory only:**
```ts
let owed: { proof: string; at: number; link: GymLink; person: string | null } | null = null;
```

**What it exports:**

| Name | What it does |
|---|---|
| `readLink(key): Promise<'linked' \| 'notLinked' \| 'over' \| 'gone' \| 'noAnswer'>` | one `apiMembership(key)`. Not ok: `'missing' in m` = 'notLinked'; `failedRead(m) === 'gone'` = 'gone'; else 'noAnswer'. Ok: `m.data.ok` = 'linked'; problem GYM_NOT_ONLINE = 'over'; else 'notLinked' |
| `tryLink(key, claim, readFirst): Promise<LinkStep>` | D2 |
| `oweWithProof({ proof, at, link, person }): void` | sets `owed`; keeps the outbox item (route 'proof'); starts the outbox with `(await import('@/lib/outboxSenders')).startOutbox()`, because on the welcome nobody has started it; sets one timer for the moment `at + 15 minutes`: `end('ended')` (D3). Does nothing when `at` is 15 minutes old |
| `proofSignedIn(proof, person): void` | `owed` has this same proof: its `person` becomes `person`. Else nothing |
| `oweWithAccount(link, person): void` | keeps the outbox item (route 'account') |
| `sendGymLink(data): Promise<OutboxSendResult>` | D3 |
| `forgetOwed(): void` | `owed` = null and the timer goes. Called by `forgetFound()` in findGymApi.ts, so an erase, Leave gym, a sign-out and another account all end it; by `onProof` (D5) and by `claimIfJoined` (D4). The outbox item stays and is dropped at its next try |
| `whenOwedEnds({ linked, over, personNow }): void` | gymFirstApi.ts registers its functions (D5). `personNow` = the one source of "the account of now" for the route 'proof'; before it is registered: null |

Nothing here throws; each failure writes one line with the tag `[gym-link]`, with no number and no proof in it.

### D2. One try: `tryLink`
`LinkStep = 'linked' | 'again' | 'gone' | 'notOnList' | 'stop'`. `claim` is `() => apiClaimPhone(key, proof)` or `() => apiPhoneAccountClaim(key)`.

1. `readFirst`: `readLink`. 'linked' ends as 'linked'; 'gone' as 'gone'; 'over' as 'stop'; 'noAnswer' as 'again' (nothing is claimed). Only 'notLinked' goes on.
2. The claim's answer:

| Answer | Step |
|---|---|
| ok | 'linked' |
| GONE, BAD_KEY | 'gone' |
| NOT_ON_ROSTER | 'notOnList' |
| NAME_MISMATCH | 'stop' |
| BAD_PROOF | `readFirst` was true: 'stop'. Else `readLink`: 'linked', 'gone', 'noAnswer' = 'again', the others = 'stop' |
| OFFLINE | `readFirst` was true: 'again'. Else `readLink`: 'linked', 'gone', the others = 'again' |
| OTHER, other, TOO_MANY, NO_SECRET, SUSPENDED | 'again' |
| every other word | 'stop' |

The last line is on purpose: a word that this app does not know never starts a repeat. Today `claimAnswerFrom` (src/shop/findGym.ts:137) turns such a word into OTHER. Change: `ClaimAnswer` gets the problem 'UNKNOWN', and an object whose `error` is any other text gives 'UNKNOWN'; all else stays OTHER. `verifyOutcome` gives 'error' for it, as for OTHER.

### D3. The outbox's sender: `sendGymLink(data)`
`end(why)` = keep `owed` in a local, `owed` = null, the timer goes, then `over(link, why, proof)` of that local.

In this order:
1. Data with a wrong form: 'drop'.
2. The gym store has not loaded: wait for it as `gymLinkNow` does (src/shop/termsTickRun.ts:15-28, 5 seconds at most). Still not loaded: 'retry'.
3. Route 'proof': `const mine = owed`. None, or for another memberId: 'drop' (so after a closed app nothing is sent). The phone's gym link is missing or has another memberId, or `mine` is 15 minutes old, or `mine.person` is not `personNow()`: `end('ended')`, 'drop'.
4. Route 'account': the phone's gym link is missing or has another memberId, or `getStoredAccount()` has no userId or not `data.person`: 'drop'.
5. `tryLink(key, claim, true)`.
6. Route 'proof', and `owed` is not the same object as `mine` any more (her own tap took over, or it was forgotten): 'drop', and nothing is called. An item that was kept again meanwhile has a new id in the outbox and stays.
7. Read the gym link again. Another memberId, or gone: route 'proof' `end('ended')`; 'drop'. An old gym is never linked and no card shows.
8. 'linked': route 'proof': `owed` = null, the timer goes, `linked(link, mine.proof)`; 'sent'. Route 'account': only 'sent', with no card, as the first try does today.
9. 'again': 'retry'. 'gone', 'notOnList', 'stop': route 'proof' `end(step)`; 'drop'.

In src/lib/outboxSenders.ts: add 'gym-link' to `SENT_KINDS` and register the sender with no `maxTries`:
`registerOutboxSender('gym-link', async (data) => (await import('@/shop/gymLinkOwed')).sendGymLink(data));`

Timing, all from the outbox as it is: 30 seconds after the failure, then 2, 8 and 32 minutes, then each hour; at once when the app comes to the front or the internet is back (never within 30 seconds of the try before). A proof is tried at least every 2 minutes until its 15 minutes end (code review, 24 Dec 2026: with the 32-minute wait the tries stopped while the line promised more), and a link that is kept again starts with the short waits (`soon` in gymLinkOwed.ts; outbox.ts is not changed). The account route ends after 30 days.

### D4. The two quiet joins
- src/shop/findGymApi.ts, `claimIfJoined` (206): keep the first lines; right before the claim call `forgetOwed()` (a newer proof goes in). Replace the one claim by `tryLink(link.memberKey, () => apiClaimPhone(link.memberKey, p.proof), false)`. 'linked': the present lines (noteFoundGym, the log, showVerifiedNote). 'again': `taken = { proof: p.proof, gym: p.gym }`, `loose = p.mobile ? { proof: p.proof, mobile: p.mobile, at: p.at, person: signedInAs() } : null` (so her tap on a verify page needs no WhatsApp; not `keepLooseProof`, which can give an old proof a new time) and `oweWithProof({ proof: p.proof, at: p.at, link, person: signedInAs() })`. The others: the present log line. A thrown error counts as 'again'. `forgetFound()` also calls `forgetOwed()`. New export `dropLooseProof(proof)`: `loose` goes when it has this proof.
- src/shop/gymAddedYouApi.ts, `claimAddedIfJoined` (236): the claim goes through `tryLink(..., false)`. 'again': `oweWithAccount(link, account.userId)` with `account = await getStoredAccount()`; no account: only the log. Nothing else changes: this link is asked for only after a tap on the card, as today. No other join calls `oweWithAccount` or `apiPhoneAccountClaim`.

### D5. The verify page: src/onboarding/gymFirstApi.ts
- `HeldProof` gets `tried?: boolean`.
- New `keepForRetry(proof, at)`: `heldProof = { proof, at, mobile: triedNumber, code: verifyCode(), found: null, person: personNow(), tried: true }`. It writes a new record also for the same proof.
- New `stillOwed(link, proof, at, mine, person)`; `mine` = `verifyRun` and `person` = `personNow()`, both read before the calls to the server:
  1. `mine` is not `verifyRun` (she left the page, or signed out): when `person` is still `personNow()`: `oweWithProof({ proof, at, link, person })`. Return; nothing on the page changes.
  2. `at` is 15 minutes old: the form with `verifyError`, as today.
  3. Else `keepForRetry(proof, at)`, `oweWithProof({ proof, at, link, person: personNow() })`, `setState({ ...START, error: GYM_FIRST_WORDS.keepTrying })`.
- `signInWithProof`: the wait ends after 20 seconds, but the sign-in goes on and can finish later. Right before `acc.signIn(...)`: `const off = useAccount.subscribe((a) => { const p = a.account?.userId; if (!p) return; if (heldProof?.proof === proof) heldProof.person = p; proofSignedIn(proof, p); })`. When `done` settles: `off()`. So the kept proof stays hers. An account that signs in another way ends it (D3 step 3).
- `onProof`: after the back-mode line, in this order: `const mine = verifyRun`, `const again = heldProof?.proof === proof && heldProof.tried === true`, `forgetOwed()`. So each new try of her own ends the repeats, whatever its answer; only `stillOwed` starts them again. After the sign-in: `const person = personNow()`. Where the comment "the claim uses the proof now" stands (1061-1062):
  1. `again` is true: `readLink` first. She left meanwhile (`mine` is not `verifyRun`): `stillOwed`, return. 'linked': `onFound()`. 'gone': `goneAfterProof`. 'noAnswer': `stillOwed`, return. The others go on.
  2. `heldProof = null`, then the claim, as today. Keep the raw answer beside `verifyOutcome`. Both claims stay written as `await apiClaimPhone(link.memberKey, proof)` (r917Build.test.ts counts two).
  3. 'found', 'gone' and 'notOnList' as today.
  4. 'checkMembership' (no answer): the present membership read stays; when it finds nothing: `stillOwed`.
  5. 'error' with problem OTHER: `stillOwed`. With BAD_PROOF: `readLink`; 'linked': `onFound()`; 'gone': `goneAfterProof`; 'noAnswer': `stillOwed`; else `verifyError`. With NAME_MISMATCH or UNKNOWN: `verifyError`.
  6. The second claim after CLAIMABLE has the same steps 3 to 5: put them in one local function `afterClaim(answer)`.
- Change the comment at 1061 to: "After a try with no clear answer the proof is kept in memory, and the membership is read before it goes in again (R-1140)."
- A tap on the button while the proof is kept needs no new code: `proofForJoin` finds the held proof by number and gym code, and `startJoinVerify` and `startVerify` call `onProof` with it.
- Register once, below `askWhoIsSignedIn(personNow, forgetNumber)`: `whenOwedEnds({ linked: owedLinked, over: owedOver, personNow })`. "Clear the proof" = `heldProof = null` only when it has this same proof, and `dropLooseProof(proof)`.
  - `onPage(link)` = step is 'form', the error is `keepTrying`, `verifying` is false, and `verifyCode()` is the join code of the link.
  - `owedLinked(link, proof)`: clear the proof. On the page: host 'app' first calls `showVerifiedNote(link.gymName)`; then `onFound()` (it notes the found gym too). Not on the page: `noteFoundFor(link)` and `showVerifiedNote(link.gymName)`.
  - `owedOver(link, why, proof)`: `why` is not 'notOnList': clear the proof. On the page: the error becomes `verifyError`. For 'notOnList' the proof stays held (that answer does not use it up), so her tap opens the "not on the list" page with no WhatsApp.
- Her own tap and a repeat at the same time: the tap has ended the owed link, so the repeat's answer shows nothing (D3 step 6). When the repeat's claim landed first, the tap gets BAD_PROOF, reads the membership and finds her linked: 'found' one time.
- The iPhone's swipe closes the join page while the new line shows: the finished join goes, as with Back on Android, and the repeats go on. New export `keepTryingShown()` = `held?.joined` is true, step is 'form' and the error is `keepTrying`. In src/shop/InviteScreen.tsx, right after the line `if (mine && listCardLeft(...)) clearJoined();`: `if (mine && !redrawn && keepTryingShown()) clearJoined();`. `joinedPageClosed` does not change: it also runs when the page is only drawn again in the gym's colours, and then the words must stay (keptProof.test.ts, "the words of the last try stay").

### D6. Words
In `GYM_FIRST_WORDS`: `keepTrying: 'We could not reach your gym. We will keep trying. You can also tap the button to try now.'`
`verifyError` stays: "We could not verify your number. Please try again."
Place: the present error line of the form. No other word changes.

### D7. The stand-in for phone tests (QA builds only)
No cloud phone can send a WhatsApp message, and the made-up proof (QA_PROOF) never goes to a server. New link part `claim=late`, beside `find=none`: `mettleup://qa-plan?find=none&findGym=QA&findCode=<code>&claim=late`.
- gymLinkOwed.ts: `let qaLate = false; setQaLateClaim(on)` works only when `isQaJoinProofBuild()`; `qaLateClaim()`. `QA_PROOF` comes from findGym.ts.
- findGymApi.ts `setQaFind`: `setQaLateClaim(p.claim === 'late')`. Both readers of the link (`applyQaFindLink` on the welcome, app/qa-plan.tsx in the app) call it with all parts of the link.
- gymFirstApi.ts `startChecked`: this is the way of the phone test. With `find=none` it makes the real join and goes straight to `qaNotOnList`, never to `onProof`. In its `else`, before `await qaNotOnList(Date.now())`: `const link = useGymShop.getState().link; if (link && qaLateClaim()) return stillOwed(link, QA_PROOF, Date.now(), mine, personNow());`
- gymFirstApi.ts, the `isQaProof(proof)` branch of `onProof` (her tap while the line shows): when `qaLateClaim()` and there is a gym link: `return stillOwed(link, proof, at, mine, personNow())`, before `heldProof = null`.
- `sendGymLink`, before step 5: the proof is QA_PROOF: the step is 'linked' when `qaLateClaim()` (then it is set to false), else 'stop'; no server is asked. Then steps 6 to 9.
- What the phone does: the tap makes the join; the form stays open with the line of D6; about 30 seconds later the outbox's timer runs the sender, `owedLinked` finds the page and `onFound()` opens the app on the Workout tab with the card.

## Part 2. The terms page comes first (F348)

### D8. One new file: src/shop/termsFirst.ts, with no import
```ts
termsPageOpening(): void          // just before the push of the page; ends by itself after 3 seconds
termsPageCount(n: number): void   // how many copies are on the screen
termsPageUp(): boolean            // opening, or n > 0
afterTermsPage(run: () => void): void   // at once when it is not up; else after it closed
whenTermsPageCloses(cb: () => void): void  // one listener, set by app/_layout.tsx
resetTermsFirst(): void           // the welcome opened, and tests: the waiting list is emptied, "opening" ends, both timers stop
```
When the page goes from up to not up: wait 300 ms; when it is up again, go on waiting; else run the waiting list in its order, then the listener. "Answered" = Continue, or Back. Both close the page (R-908).

In src/shop/termsTickRun.ts: `termsSheetShown` also calls `termsPageCount(sheetsShowing)`; `termsPageOpening()` right before `router.push('/terms-changed')` (212). In src/app/_layout.tsx, the effect with `if (status === 'welcome') {`: `resetTermsFirst();` after `welcomeSeen = true;`. Not in `resetStartupSheets`: it runs also at a sign-out inside the app, where the waiting pages must still open.

### D9. Who waits
- src/app/_layout.tsx `openWaitingInvite` (127): first line `if (termsPageUp()) return null;`. The code is not taken, so it also lives through a closed app.
- src/app/_layout.tsx, module level: `whenTermsPageCloses(() => { if (useOnboarding.getState().status !== 'ready') return; openPlayInvite(); const c = takePendingCheckIn(); if (c) router.push(\`/c/${c}\`); })`. On the welcome no code is taken; it opens at the next start step.
- src/app/_layout.tsx, the 600 ms start step: after `restorePendingLinks()` the whole body runs inside `afterTermsPage(() => { if (!live) return; ... })`. The two late pushes in it, `/verify-gym` (702) and the path of `joinPathAtStart` (741), keep their line letter for letter (`if (path && live) router.push(path as never);` is checked by findGymAsk.test.ts:160) and get `afterTermsPage(() => { <that line> });` around it.
- src/app/+native-intent.tsx: at the end, when `!initial && termsPageUp()`: a gym code in the link (`inviteCodeFromUrl`): `setPendingInvite(code, 'link')`, return ''. A check-in code (`checkInCodeFromUrl`): `setPendingCheckIn(code)`, return ''. Expo Router 56 opens nothing for an empty answer (build/link/linking.js:117-124). Every other link goes on as today. This part is inside its own try; an error returns `chosen`.
- A link that starts the app (`initial`) is not held: its page opens first and the terms page comes over it. She answers the terms page, and the join page is under it.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| gymFirstApi.ts onProof | the welcome join, a switch of gym, the page "Verify your gym membership" | still works: a join with a good connection (welcome join, switch of gym, the page to verify your gym membership) | test/onboarding/keptProof.test.ts (welcome join, switch, verify-gym), test/onboarding/r917Build.test.ts, test/onboarding/r1059JoinVerified.test.ts, flow qa/uat-join-answer.yaml |
| gymFirstApi.ts, the "not on the list" page | ask the desk to add me, become a member | still works: not on the list (ask the desk, become a member) | test/onboarding/gymFirstApi.desk.test.ts |
| findGymApi.ts claimIfJoined | "Find my gym", the join page of the gym she is in already | still works: Find my gym with a good connection, and the join page of the gym she is in | test/shop/findGymClaimNote.test.ts, flow qa/uat-rel-night-g-found-join.yaml |
| findGymApi.ts forgetFound | Leave gym, erase, sign-out | still works: leave gym, erase and sign-out forget the number | test/onboarding/keptProof.test.ts, new cases in test/shop/gymLinkOwed.test.ts |
| findGym.ts claimAnswerFrom | "Ask the desk to add me" after a search (askDeskAfterFind.ts) | still works: not on the list (ask the desk, become a member) | test/shop/findGym.test.ts, test/shop/askDeskAfterFind.test.ts |
| InviteScreen.tsx, the page closes | ask the desk to add me on that page | still works: not on the list (ask the desk, become a member) | test/onboarding/keptProof.test.ts, test/shop/deskAskFront.test.ts |
| gymAddedYouApi.ts | the card "your gym added you" | still works: the card "your gym added you" with a good connection | test/shop/gymAddedYou.test.ts |
| outboxSenders.ts | a Health removal, a help rating, a rebuild of records | still works: the other kept work (Health removal, help rating, records rebuild) | test/lib/d46Outbox.test.ts |
| termsTickRun.ts | the start check, the check on return | still works: the terms page opens once (start check, check on return) | test/shop/termsSheetOnce.test.ts, flow qa/uat-rel-r630-b-terms-sheet.yaml |
| app/_layout.tsx, the start step | the landing on the Workout tab, a gym code from Google Play, a check-in poster | still works: a start with no terms page (landing on the Workout tab, gym code from Google Play, check-in poster) | test/onboarding/r1103LandOnWorkout.test.ts, test/onboarding/f445Landing.test.ts, test/onboarding/findGymAsk.test.ts, test/shop/joinReferrerStep.test.ts, new check-in poster case in test/shop/termsFirst.test.ts |
| +native-intent.tsx | app icon shortcuts, every other link | still works: other links and app icon shortcuts | test/lib/launchLink.test.ts, new cases in test/shop/termsFirst.test.ts |

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member in the welcome, link lost | the form with the new line; then the app opens on the Workout tab with the "verified" card | wait, tap the button, or "Verify later" |
| Member in the set-up app, link lost | the same line on the join page; then the Workout tab with the card | the same |
| Member from "Find my gym", or from the "added you" card | nothing about the failure; later the plan on the Gym tab (and the card, for "Find my gym") | go on using the app |
| Member not on the list | today's page | ask the front desk |
| Member with new terms and a gym link | the terms page, then the join page | answer both |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| A later try links her | the member | Workout tab card, Gym tab plan | the card | 5 seconds after the try |
| A later try links her | the gym's desk | the members list | no message, as for each link today | the next load of the list |
| The gym removed her meanwhile | the member | today's "no longer joined" page, at her next tap or read | as today | as today |

## Source of truth
The gym server holds the link. The phone holds only "a link is owed". Each try after the first one reads the membership from the server first, never from a copy.

## Android and iPhone
The same code. Both phones try only while the app is open: Android's catch-up job sends only help ratings (src/lib/catchUpSync.ts:18), and this plan does not change it. After the app was closed, an 'account' item is tried at the next opening; a 'proof' item is dropped.

## Old versions
No server change. An older app does not know the kind 'gym-link'; its outbox leaves it alone and drops it after 30 days.
