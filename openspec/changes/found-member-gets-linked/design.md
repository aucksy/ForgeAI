# Design

Paths are under apps/mobile/ unless they start with openspec/, docs/ or scripts/. Line numbers are of build/join-answers at 491281aa1; this plan is built on top of that branch. Read the named lines before each edit. The builder makes no decision.

## Part 1. The link is tried again (D-69)

### D1. One new file: src/shop/gymLinkOwed.ts
It uses the outbox that exists (src/lib/outbox.ts). It is not a second engine: it has no waits of its own. It must not import findGymApi.ts or gymFirstApi.ts (they import it).

**The kept work.** Outbox kind `gym-link`, key = the memberId of the gym link, data:
```ts
type OwedData = { route: 'proof' | 'account'; memberId: string; gymId: string; person: string | null };
```
`person` = the userId of the MettleUp account signed in on this phone, null = none. No number and no proof is ever in the data.

**The proof, in memory only:**
```ts
let owed: { proof: string; at: number; memberId: string; person: string | null } | null = null;
```

**What it exports:**

| Name | What it does |
|---|---|
| `readLink(key): Promise<'linked' \| 'notLinked' \| 'over' \| 'gone' \| 'noAnswer'>` | one `apiMembership(key)`. Not ok: `'missing' in m` = 'notLinked'; `failedRead(m) === 'gone'` = 'gone'; else 'noAnswer'. Ok: `m.data.ok` = 'linked'; problem GYM_NOT_ONLINE = 'over'; else 'notLinked' |
| `tryLink(key, claim, readFirst): Promise<LinkStep>` | D2 |
| `oweWithProof({ proof, at, link, person }): void` | sets `owed`; keeps the outbox item (route 'proof'); starts the outbox with `(await import('@/lib/outboxSenders')).startOutbox()`, because on the welcome nobody has started it; sets one timer for the moment `at + 15 minutes`: `owed` goes and `over(link, 'ended')` is called. Does nothing when `at` is 15 minutes old |
| `oweWithAccount(link, person): void` | keeps the outbox item (route 'account') |
| `sendGymLink(data): Promise<OutboxSendResult>` | D3 |
| `forgetOwed(): void` | `owed` = null and the timer goes. Called by `forgetFound()` in findGymApi.ts, so an erase, Leave gym, a sign-out and another account all end it |
| `whenOwedEnds({ linked, over }): void` | gymFirstApi.ts registers its two functions (D5) |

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

The last line is on purpose: a word that this app does not know never starts a repeat.

### D3. The outbox's sender: `sendGymLink(data)`
In this order:
1. Data with a wrong form: 'drop'.
2. `useGymShop.persist.hasHydrated()` is false: 'retry'.
3. The phone's gym link is missing, or has another memberId: 'drop'. An old gym is never linked.
4. Route 'proof': no `owed` for this memberId, or older than 15 minutes, or `owed.person` is not the account of now: `owed` = null, 'drop'. So after a closed app nothing is sent. Else `tryLink(key, claim, true)`.
5. Route 'account': `getStoredAccount()` has no userId, or not `data.person`: 'drop'. Else `tryLink(key, claim, true)`.
6. After the answer, read the gym link again: another memberId, or gone: 'drop', and nothing is shown.
7. 'linked': for route 'proof' `owed` = null, the timer goes, `linked(link)` is called; 'sent'. For route 'account' only 'sent', with no card, as the first try does today.
8. 'again': 'retry'. 'gone', 'notOnList', 'stop': for route 'proof' `owed` = null, the timer goes, `over(link, step)` is called; 'drop'.

In src/lib/outboxSenders.ts: add 'gym-link' to `SENT_KINDS` and register the sender with no `maxTries`:
`registerOutboxSender('gym-link', async (data) => (await import('@/shop/gymLinkOwed')).sendGymLink(data));`

Timing, all from the outbox as it is: 30 seconds after the failure, then 2, 8 and 32 minutes, then each hour; at once when the app comes to the front or the internet is back (never within 30 seconds of the try before). A proof lives 15 minutes, so its last tries are the ones before that. The account route ends after 30 days.

### D4. The two quiet joins
- src/shop/findGymApi.ts, `claimIfJoined` (206): keep the first lines. Replace the one claim by `tryLink(link.memberKey, () => apiClaimPhone(link.memberKey, p.proof), false)`. 'linked': the present lines (noteFoundGym, the log, showVerifiedNote). 'again': `taken = { proof: p.proof, gym: p.gym }` and `oweWithProof({ proof: p.proof, at: p.at, link, person: signedInAs() })`. The others: the present log line. A thrown error counts as 'again'. `forgetFound()` also calls `forgetOwed()`.
- src/shop/gymAddedYouApi.ts, `claimAddedIfJoined` (236): the claim goes through `tryLink(..., false)`. 'again': `oweWithAccount(link, account.userId)` with `account = await getStoredAccount()`; no account: only the log. Nothing else changes: this link is asked for only after a tap on the card, as today. No other join calls `oweWithAccount` or `apiPhoneAccountClaim`.

### D5. The verify page: src/onboarding/gymFirstApi.ts
- `HeldProof` gets `tried?: boolean`.
- New `keepForRetry(proof, at)`: `heldProof = { proof, at, mobile: triedNumber, code: verifyCode(), found: null, person: personNow(), tried: true }`. It writes a new record also for the same proof, because the sign-in of `signInWithProof` changes who is signed in, and `liveProof` compares that.
- New `stillOwed(link, proof, at)`: older than 15 minutes: the form with `verifyError`, as today. Else `keepForRetry`, `oweWithProof({ proof, at, link, person: personNow() })`, and `setState({ ...START, error: GYM_FIRST_WORDS.keepTrying })`.
- `onProof`: read `const again = heldProof?.proof === proof && heldProof.tried === true` as the first line after the back-mode line. Where the comment "the claim uses the proof now" stands (1061-1062):
  1. `again` is true: `readLink` first. 'linked': `onFound()`. 'gone': `goneAfterProof`. 'noAnswer': `stillOwed`, return. The others go on.
  2. `heldProof = null`, then the claim, as today. Keep the raw answer beside `verifyOutcome`.
  3. 'found', 'gone' and 'notOnList' as today.
  4. 'checkMembership' (no answer): the present membership read stays; when it finds nothing: `stillOwed`.
  5. 'error' with problem OTHER: `stillOwed`. With BAD_PROOF: `readLink`; 'linked': `onFound()`; 'gone': `goneAfterProof`; 'noAnswer': `stillOwed`; else `verifyError`. With NAME_MISMATCH: `verifyError`.
  6. The second claim after CLAIMABLE has the same steps 3 to 5: put them in one local function `afterClaim(answer)`.
- Change the comment at 1061 to: "After a try with no clear answer the proof is kept in memory, and the membership is read before it goes in again (R-1140)."
- A tap on the button while the proof is kept needs no new code: `proofForJoin` finds the held proof by number and gym code, and `startJoinVerify` and `startVerify` call `onProof` with it.
- Register once, below `askWhoIsSignedIn(personNow, forgetNumber)`: `whenOwedEnds({ linked: owedLinked, over: owedOver })`.
  - `onPage(link)` = step is 'form', the error is `keepTrying`, `verifying` is false, and `verifyCode()` is the join code of the link.
  - `owedLinked(link)`: `heldProof = null`. On the page: host 'app' first calls `showVerifiedNote(link.gymName)`; then `onFound()` (it notes the found gym too). Not on the page: `noteFoundFor(link)` and `showVerifiedNote(link.gymName)`.
  - `owedOver(link, why)`: `why` is not 'notOnList': `heldProof = null`. On the page: the error becomes `verifyError`. For 'notOnList' the proof stays held (that answer does not use it up), so her tap opens the "not on the list" page with no WhatsApp.
- While `verifying` is true her own tap is on its way. The sender may run at the same time: the proof then goes in twice, the server takes it one time, and the other caller gets BAD_PROOF, reads the membership and finds her linked.

### D6. Words
In `GYM_FIRST_WORDS`: `keepTrying: 'We could not reach your gym. We will keep trying. You can also tap the button to try now.'`
`verifyError` stays: "We could not verify your number. Please try again."
Place: the present error line of the form. No other word changes.

### D7. The stand-in for phone tests (QA builds only)
No cloud phone can send a WhatsApp message, and the made-up proof (QA_PROOF) never goes to a server. New link part `claim=late`, beside `find=none`: `mettleup://qa-plan?find=none&findGym=QA&findCode=<code>&claim=late`.
- gymLinkOwed.ts: `let qaLate = false; setQaLateClaim(on)` works only when `isQaJoinProofBuild()`; `qaLateClaim()`.
- findGymApi.ts `setQaFind`: `setQaLateClaim(p.claim === 'late')`.
- gymFirstApi.ts, the `isQaProof(proof)` branch of `onProof`: when `qaLateClaim()` and there is a gym link: `return stillOwed(link, proof, at)`, before `qaNotOnList`.
- `sendGymLink`: the proof is QA_PROOF: 'linked' when `qaLateClaim()` (then it is set to false), else 'stop'; no server is asked.

## Part 2. The terms page comes first (F348)

### D8. One new file: src/shop/termsFirst.ts, with no import
```ts
termsPageOpening(): void          // just before the push of the page; ends by itself after 3 seconds
termsPageCount(n: number): void   // how many copies are on the screen
termsPageUp(): boolean            // opening, or n > 0
afterTermsPage(run: () => void): void   // at once when it is not up; else after it closed
whenTermsPageCloses(cb: () => void): void  // one listener, set by app/_layout.tsx
resetTermsFirst(): void           // a new person on this phone, and tests: the waiting list is emptied
```
When the page goes from up to not up: wait 300 ms; when it is up again, go on waiting; else run the waiting list in its order, then the listener. "Answered" = Continue, or Back. Both close the page (R-908).

In src/shop/termsTickRun.ts: `termsSheetShown` also calls `termsPageCount(sheetsShowing)`; `termsPageOpening()` right before `router.push('/terms-changed')` (212); `resetStartupSheets` calls `resetTermsFirst()`.

### D9. Who waits
- src/app/_layout.tsx `openWaitingInvite` (127): first line `if (termsPageUp()) return null;`. The code is not taken, so it also lives through a closed app.
- src/app/_layout.tsx, module level: `whenTermsPageCloses(() => { openPlayInvite(); const c = takePendingCheckIn(); if (c) router.push(\`/c/${c}\`); })`.
- src/app/_layout.tsx, the 600 ms start step: after `restorePendingLinks()` the whole body runs inside `afterTermsPage(() => { if (!live) return; ... })`. The two late pushes in it, `/verify-gym` (702) and the path of `joinPathAtStart` (741), go through `afterTermsPage(() => { if (live) router.push(...); })`.
- src/app/+native-intent.tsx: at the end, when `!initial && termsPageUp()`: a gym code in the link (`inviteCodeFromUrl`): `setPendingInvite(code, 'link')`, return ''. A check-in code (`checkInCodeFromUrl`): `setPendingCheckIn(code)`, return ''. Expo Router 56 opens nothing for an empty answer (build/link/linking.js:117-124). Every other link goes on as today. This part is inside its own try; an error returns `chosen`.
- A link that starts the app (`initial`) is not held: its page opens first and the terms page comes over it. She answers the terms page, and the join page is under it.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| gymFirstApi.ts onProof | the welcome join, a switch of gym, the page "Verify your gym membership" | still works: a join with a good connection (welcome join, switch of gym, the page to verify your gym membership) | test/onboarding/keptProof.test.ts (welcome join, switch, verify-gym), flow qa/uat-join-answer.yaml |
| gymFirstApi.ts, the "not on the list" page | ask the desk to add me, become a member | still works: not on the list (ask the desk, become a member) | test/onboarding/gymFirstApi.desk.test.ts |
| findGymApi.ts claimIfJoined | "Find my gym", the join page of the gym she is in already | still works: Find my gym with a good connection, and the join page of the gym she is in | test/shop/findGymClaimNote.test.ts, flow qa/uat-rel-night-g-found-join.yaml |
| findGymApi.ts forgetFound | Leave gym, erase, sign-out | still works: leave gym, erase and sign-out forget the number | test/onboarding/keptProof.test.ts, new cases in test/shop/gymLinkOwed.test.ts |
| gymAddedYouApi.ts | the card "your gym added you" | still works: the card "your gym added you" with a good connection | test/shop/gymAddedYou.test.ts |
| outboxSenders.ts | a Health removal, a help rating, a rebuild of records | still works: the other kept work (Health removal, help rating, records rebuild) | test/lib/d46Outbox.test.ts |
| termsTickRun.ts | the start check, the check on return | still works: the terms page opens once (start check, check on return) | test/shop/termsSheetOnce.test.ts, flow qa/uat-rel-r630-b-terms-sheet.yaml |
| app/_layout.tsx, the start step | the landing on the Workout tab, a gym code from Google Play, a check-in poster | still works: a start with no terms page (landing on the Workout tab, gym code from Google Play, check-in poster) | test/onboarding/r1103LandOnWorkout.test.ts, test/onboarding/f445Landing.test.ts, test/shop/joinReferrerStep.test.ts, new check-in poster case in test/shop/termsFirst.test.ts |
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
The same code. Android's catch-up job may also run the outbox with the app closed: with no proof in memory a 'proof' item is dropped; an 'account' item is tried. An iPhone tries only while the app is open.

## Old versions
No server change. An older app does not know the kind 'gym-link'; its outbox leaves it alone and drops it after 30 days.
