# Design

Read at 66f92b20d. Paths are under apps/mobile/src/. The same code runs on Android and iPhone.

## Impact map

| Touched part | Also used by | Check |
|---|---|---|
| D1 the list answer after a proof (gymFirstApi onProof) | join with a number on the list, Welcome back, verify from the Gym tab, number taken | still works: join with a number on the list, Welcome back, verify from the Gym tab and number taken go as before |
| D2 "Try again" on the card (readComeBack) | desk request that failed, request that waits, form that was sent, app back to the front | still works: desk request that failed is sent again; request that waits, form that was sent and app back to the front read as before |
| D3 answer kinds of apiNotOnList | Find my gym, no gym found | still works: Find my gym, no gym found: with no answer its request line stays "We could not send your request. Please try again." |
| D4 time of the proof (checkStatus) | Find my gym search, phone number sign-in, phone backup, Become a member | still works: Find my gym search, phone number sign-in, phone backup and Become a member take a good first answer as before |

Panel, HQ, watch and website: not touched. No server call has a new name or field.

## Who sees what

| State | Sees |
|---|---|
| Adult, not on the list, good signal | the card with its buttons, as before |
| Adult, not on the list, server slow | "The gym did not answer. Wait a moment, then tap “Try again”." and "Try again" |
| Adult, not on the list, phone offline | "You are offline. Tap “Try again” when you are back online." and "Try again" |
| After "Try again", answer comes | the card with "Ask the desk to add me" and, when the gym has it, "Become a member" |
| After "Try again", the desk added her meanwhile | she is in the gym |
| After "Try again", no answer again | the same card, the true reason of now |
| Her verified number is older than 15 minutes, or the server does not take it | "Your number verification has expired. Verify your number again to send your request." and "Verify your number again" |
| The gym took her join away | the "no longer joined" card with "Join again" |
| She taps "Try again" two times fast | one call, "Trying again…" |
| She taps "Change" or leaves while the answer is on its way | the late answer changes nothing |
| She came by QR, by link, by code or by name search, or she was in another gym before | the same card: all these ways end in the same step |
| Under 18 | the same line and "Try again"; then the desk's button, never "Become a member" |
| "Change", "Skip for now", Back | as before; the kept number goes |
| App closed on this card | as before: she verifies again from the Gym tab |
| QA build with the made-up answer | as before; with `list=lost` the first made-up list answer is lost (D5) |

## Other side

| Act of the member | Panel shows | How fast |
|---|---|---|
| "Try again" on this card | nothing: it only reads her list state | - |
| "Ask the desk to add me" after it | the request, as before | at once |

## D1. The card knows that the answer is missing
`onboarding/gymFirstApi.ts`. One new type and two functions at the top level of the file:

- `type AfterProof = { link: GymLink; proof: string; at: number; run: OwedRun; mine: number; person: ReturnType<typeof personNow> }` (the types that `onProof` has today for these six values).
- `afterClaim(a, c: AfterProof): Promise<boolean>`: the inner function of `onProof`, moved with no change of its rules. `owe()` becomes `stillOwed(c.link, c.proof, c.at, c.run, c.mine, c.person)`.
- `readList(c: AfterProof): Promise<void>`: the last block of `onProof`. `onProof` calls it when the first claim says "not on the list".

`readList`, step by step. `dropped()` is: `c.mine !== verifyRun`, or the link in the store is not `c.link.memberKey`.

1. `listOwed = null`. Read the age. `const { memberKey } = c.link`. Ask `apiNotOnList(memberKey, c.proof, adult)`. When `dropped()`: end, set nothing.
2. Good answer: the state as today, `comeBack: null`.
3. 'CLAIMABLE': claim one time with `afterClaim`. True: end. False (the list says yes, the claim says no): as "no answer" of step 6.
4. 'GONE': `goneAfterProof(memberKey)`.
5. 'BAD_PROOF': the card with `notOnList: null`, `proof: null`, `proofAt: null`, `comeBack: 'verifyAgain'`, `askError: FRONT_DESK_WORDS.askNoProof`.
6. 'OFFLINE', 'NO_ANSWER', 'OTHER': the card with `notOnList: null`, `proof` and `proofAt` as today, `comeBack: 'offline'` for OFFLINE and `'noAnswer'` for the other two; then `listOwed = c`.

`let listOwed: AfterProof | null = null` lives in memory only. It is cleared at the start of `onProof`, at the start of `readList`, and in the one function that raises `verifyRun` (today line 478). That function runs on "Change", "Skip for now", Back, Leave gym, sign-out and erase. `c.mine` is the number from the start of `onProof`, never a new read of `verifyRun`.

## D2. "Try again" asks the list, not the desk
`readComeBack`, before the line that calls `askDesk()`: when `!s.left` and `listOwed` is there and `s.comeBack` is 'offline' or 'noAnswer':

1. `const c = listOwed; comeBackReading = true;` and `reading: true`. So a second tap in the same moment does nothing.
2. When `Date.now() - c.at > PROOF_FRESH_MS`: `listOwed = null` and the state of step 5 of D1.
3. Else `await readList(c)`.
4. `finally`: `comeBackReading = false` and `reading: false`, as the function does today.

The button shows "Trying again…" while it reads, as today. Only her tap asks again. The return to the app does not ask, because the card listens to that only after a sent request or a sent form (`VerifyMembership.tsx`, `left`); this does not change.

The card: `comeBack.ts` `notOnListShow` gives the note and "Try again" already. `askAtDesk` ("Ask at the front desk.") stays under it for an adult and for under 18, because no list answer is there yet. `VerifyMembership.tsx`, `comeBack.ts` and the words do not change.

## D3. Offline, slow and gone are three things
- `shop/gymApi.ts` `apiNotOnList`: the rule of `apiAskDesk`: 'GONE' when `r.error.kind` is 'BAD_KEY'; 'OFFLINE' only when `failedRead(r)` says 'offline' (the call reached no server: lock L4); 'NO_ANSWER' for each other 'offline' and for 'timeout'; else 'OTHER'.
- `shop/frontDesk.ts` `NotOnListAnswer` gets 'NO_ANSWER' and 'GONE'.
- `shop/askDeskAfterFind.ts` hands both on; `AskDeskAnswer` has both already. Find my gym then says for 'GONE' what it says today when the claim there answers 'GONE'.
- `apiClaimPhone`, `apiPhoneAccountClaim`, `apiPhoneAccountGyms` and `apiJoinTicket` do not change.

## D4. The time of a proof after a lost answer
`shop/findGymApi.ts` `checkStatus(id)`: when an answer is lost (null), keep the start time of that question for this id, only the first one: `lostAt = { id, at }`. Each answer with no proof ('waiting', 'wrong_number', 'expired' and every other) clears it, because no good answer was lost. When the proof comes for the same id: `made.at` = the later of `lostAt.at` and now minus 150 seconds; with no `lostAt` it is now. The proof clears `lostAt`. The server makes the proof at the first question after her message and gives the same one again for 2 minutes, so the proof is never older than this. Too early is safe: at the worst she verifies again.

## K4: the four places that ask
`app/find-gym.tsx`, `onboarding/gymFirstApi.ts`, `onboarding/components/WelcomePhone.tsx` and `components/settings/PhoneBackup.tsx` ask again every 3 seconds after a lost answer. One test for each place holds this.

## D5. The lost answer in the test build
`shop/findGymApi.ts`: `setQaFind(p)` keeps `p.list`: `let qaList: 'off' | 'lost' | 'used' = 'off'`. `p.list === 'lost'` sets 'lost' when it is 'off'; every link with no `list` sets 'off'. So the same link that is read again keeps 'used'. New `takeQaListLost(): boolean`: true one time ('lost' becomes 'used'). Its door is the door of `setQaFind`: `qa-plan.tsx` calls it only when `applyQaPlan` or `isQaJoinProofBuild()` says yes. A store build never reaches it. `qa-plan.tsx` does not change: it gives all its parameters to `setQaFind`.

`gymFirstApi.ts` `qaNotOnList(at)`: when `takeQaListLost()` is true, the state of step 6 of D1 ('noAnswer') and `listOwed` with the made-up proof. `readList`: when `c.proof` is `QA_PROOF`, in each build, it calls `qaNotOnList(c.at)` and ends, so the made-up proof never goes to the server.
