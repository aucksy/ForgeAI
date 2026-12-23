# Critic review

Reviewer: goldfish-critic (fresh, read only, extra high), 23 Dec 2026. It read the change folder and the code. It ran nothing. Result: 3 serious, 9 must fix, 6 should fix, 1 small. All 19 are taken; the plan is changed.

| # | Finding | Answer |
|---|---|---|
| 1 serious | A reset or an erase on the welcome loses the gym of the QR | Fixed. A2 "closeReferrer": only Leave gym and the Settings erase. The welcome erases keep the waiting links (new row S23, tasks 1.3, 3.2) |
| 2 serious | A late Play answer opens a second join over a join in progress | Fixed. New first row in the A2 table: a busy join or a join page = keep the code, open nothing |
| 3 serious | A late code opens twice, or over a workout | Fixed. One opener in A2 |
| 4 must | The gym comes back for launch-week phones that said no | Fixed. Old mark + app set up = only the card on the Gym tab |
| 5 must | "Find your gym" returns after a no | Fixed. A3: every way off the page ends the ask |
| 6 must | The iPhone proof cannot pass | Fixed. A3: signed in = stored account or "sign-in passed in this run" |
| 7 must | The "no second WhatsApp" proof proves nothing | Fixed. Task 5.1 |
| 8 must | closeReferrer misses a first join | Fixed. It sits in joinGym |
| 9 must | The next person on the phone gets the last person's proof | Fixed. B2: cleared at erase, sign-out, account change; bound to the account |
| 10 must | The kept proof gets a second life | Fixed. B2: the proof carries its own time |
| 11 must | The "Verified" look goes away after a refused join | Fixed. B3 |
| 12 must | The changed default is hidden | Fixed. It is in the owner summary, and an unknown tap opens the join only on the welcome |
| 13 should | "You do not need to verify again" is not always true | Fixed. B1 words, startVerify, and the ask on the S15 card (B5) |
| 14 should | A4 forgets where the join came from | Fixed. A4 keeps `then` and `from` |
| 15 should | The old question stays under the finished join | Fixed. B1: replace, not push |
| 16 should | Group A cannot land its table | Fixed. A5 and the order of tasks 3.1, 3.2 |
| 17 should | Tests that go red are not named | Fixed. Tasks 4.2, 4.4 |
| 18 should | Decisions left to the builder; deploy steps | Fixed. A2, B4, tasks 5.3, 5.5 |
| 19 small | An untrue line in D1 | Fixed. design-answers.md |

## The report, word for word

# Review of `join-one-journey`: 3 serious, 9 must fix, 6 should fix, 1 small

Nothing was changed. App paths below are under `D:/Apps/ForgeAI/wt-mobile-plan/apps/mobile/`; other paths are under `D:/Apps/ForgeAI/wt-mobile-plan/`.

## SERIOUS

**1. "Start as a new member" plus the gym QR loses the gym, which is his own F474 test.** Proven by code and plan.
- **Who:** a reset person who reinstalls by the QR, or anyone who taps "Erase and start fresh" on the sign-in screen (`src/onboarding/components/SignFirst.tsx:323-351`).
- **What happens:**
  - D3 and D6 fault 1 call `erase({ lastTry: true })`. That runs the "gym-first" step (`src/onboarding/eraseDevice.ts:270-280`), which clears the waiting invite and calls `forgetGymFirst()`.
  - A2 adds `closeReferrer()` to `forgetGymFirst()`. Play is only asked once the status is `welcome` or `ready` (`src/app/_layout.tsx:483-487`), so under the restore gate the erase comes first.
  - The new mark is then newer than the install, so Play is never read. In D6 fault 1 the kept link is wiped too, and `launchLinkRead` is already true (`_layout.tsx:461`).
  - Result: a plain welcome with no gym, and the desk hears nothing.
- **Change to the plan:**
  - Call `closeReferrer()` only from Leave gym and the Settings erase.
  - For the reset erase and the sign-in erase, save the waiting invite and check-in first and put them back after. Write no Play mark.
  - Add this start to the table: "reset or erased on the welcome, came by QR -> Join {gym}". Add a test and a flow.

**2. Play's late answer opens a second join screen on top of a join in progress.** Proven by the plan's table and the code. It needs a failed first ask, which is the F483 phone.
- **Who:** an Android member whose Play answer was late and who then scans the QR at the desk.
- **What happens:**
  - Coming back from WhatsApp is "the app comes to the front", more than 60 s after `later`, with no gym yet. So the app asks Play again.
  - `peekPendingInvite()` is empty because the open screen already took the code (`src/shop/InviteScreen.tsx:94-96`). The row "set up, no gym, no workout" pushes `/j/CODE` over the waiting card.
  - Both screens share one store. Leaving the top one runs `dropHeldJoin()` (`InviteScreen.tsx:285-300` and `328-334`), so the join under it is lost.
  - The same push lands over `/find-gym` while it waits for WhatsApp.
- **Change to the plan:** add a first row to the A2 table. If `useGymFirst` has a `held` or `joined` gym, or the route is `/j`, `/c`, `/find-gym`, `/verify-gym` or `/scan`: keep the code only, open nothing. Test it with a join in `waiting`.

**3. Late codes open the join twice, or over a workout.** Proven by code.
- **Twice:** the plan's `keep` saves the pending invite and pushes after 1 s. The start-up step takes the same pending invite at 600 ms and pushes it too (`_layout.tsx:491`, `519-520`). Any Play answer before 600 ms opens two join screens. Today's `keep` saves nothing in this state, so this fault is new.
- **Over a workout:** the row "a workout is open: `setPendingInvite` only, it opens at the next start" is not true. The 600 ms step has no workout check, so it opens in the same run. It also opens at the next start over a workout that was restored.
- **Change to the plan:**
  - Use one opener. The 1 s timer pushes only if `takePendingInvite()` still returns this code.
  - The start-up step leaves a pending Play code alone while `active || !hydrated`, and opens it when the workout ends.
  - Add both cases to `joinReferrerStep.test.ts`.

## MUST FIX

**4. The gym comes back for launch-week phones that said no.** Proven.
- The new mark name makes every 0.86 phone ask again. The only exception is "phone already in a gym".
- A member who left the gym, erased, or tapped "Verify later" on 0.86 has only the old mark. After the update, "Join {gym}" opens by itself.
- That breaks the plan's own scenario "after a join, Leave gym or erase" and his 19 Dec decision.
- **Change:** old mark present and app set up -> never open. Save the gym with `savePendingGym`, so the Gym tab shows "Join {gym}". If a gym is already remembered, do nothing.

**5. iPhone: "Find your gym" shows again at every start for 7 days after the member said no.** Proven. The saved ask is not removed in these cases:
- **Edge swipe back.** The gesture is on (`src/app/find-gym.tsx:181`) and never calls `leave()`.
- **Scan the QR, then "Verify later" on the join screen.** The plan says "Opening the scanner does not remove it", and `landed` is set only by the welcome.
- **"Verify later" on the "number is on another account" card** (`find-gym.tsx:394`).
- **Change:**
  - Clear the ask when the find-gym screen is removed for any reason other than a closed app.
  - Clear it in `InviteScreen.laterWith`.
  - Make `findGymAskDue` false when a gym is remembered.
  - Test all three.

**6. The iPhone proof for S06 and S07 cannot pass.** Proven.
- A3 needs `signedIn` = a stored account. The QA Apple and Google answer stores none (`SignFirst.tsx:249-260`; `src/onboarding/components/WelcomeScreen.tsx:313` says so).
- "Find your gym" would never open in `ios-join-start-signin.yaml`, with or without `profile=nogym`.
- **Change:** `signedIn` = stored account, or a memory mark "sign-in passed in this run" that SignFirst sets.

**7. Task 5.1's proof of "no second WhatsApp" either breaks or proves nothing.** Proven.
- With a made-up proof, `onProof` calls the real server (`src/onboarding/gymFirstApi.ts:721-787`). The claim gets BAD_PROOF and shows "We could not verify your number".
- With the stand-in left on, `startChecked` never opens WhatsApp in a QA build anyway (`gymFirstApi.ts:568-594`). The flow is then green even if B2 is not built.
- **Change:** give `onProof` a QA branch for the made-up proof (join for real, made-up "not on the list"). Turn the stand-in off before the join. Have the flow check `join-quiet-proof-kept` and the "Join {gym}" button.

**8. `closeReferrer()` "after every successful join (in `joinFromInvite`)" does not run for a first join.** Proven.
- A held join calls `joinGym` directly (`gymFirstApi.ts:429`). After B3, only a switch goes through `joinFromInvite`.
- A member who joined gym B can later get "Switch to gym A" from a late Play answer.
- **Change:** put it in `joinGym` (`src/shop/gymActions.ts:142`), after `setLink`.

**9. The next person on the same phone can join with the last person's number.** Proven that nothing clears it.
- The plan relies on `forgetFound` to clear the loose proof. No code in `src` calls `forgetFound`, although its comment says erase does (`src/shop/findGymApi.ts:88-96`).
- B2 also fills the number in. After an erase or sign-out within 15 minutes, person 2 is offered person 1's verified number.
- **Change:** call `forgetFound()` in `forgetGymFirst`, on sign-out and on account change. Bind the loose proof to the account id. Test it.

**10. The kept proof gets a second life it does not have.** Proven.
- The plan says "`heldProof` = it", but `onProof` stamps new times (`gymFirstApi.ts:745` and `778`). The server refuses a proof more than 20 minutes ahead (`supabase/migrations/0061_phone_codes.sql:91`).
- A 14-minute-old proof still shows "Become a member" as ready for 15 more minutes. The tap then fails.
- **Change:** carry the time the proof was made into `heldProof.at` and `proofAt`. Test: proof 14 minutes old, "Become a member" 6 minutes later asks to verify again.

**11. B3 "The look (locked number, Verified) stays" is false once the proof is taken.** Proven.
- `takeProofFor` empties the found gym, and `verifiedFace` reads exactly that (`InviteScreen.tsx:240-242`).
- After a refused or offline join, the screen changes to "Verify your gym membership" and "Join and verify with WhatsApp", although no WhatsApp is needed. The B2 line and button go back in the same way.
- **Change:** the look and the button read "a live proof for this number exists", including `heldProof`. Name the refused-join case in `keptProof.test.ts`.

**12. The changed default is not put to him.** Proven in the proposal.
- "A gym link with no known tap time now opens the join" stands only under Scope (`proposal.md`, "Changed default"). The owner summary does not say it, and it says "Questions for you: none". His rules keep flipping a default for him.
- It also weakens the F358 lock: an old tap with no time cannot be told from a new one. The code today says "An unknown time is not trusted" (`src/shop/installReferrer.ts:72`). The plan has no evidence of how often Play sends no time.
- The spec says "on a new phone", but the A2 table also opens it in a set-up app.
- **Change:** one plain sentence in the owner summary for his yes. An unknown tap opens the join only on the welcome; in a set-up app it only puts the card on the Gym tab.

## SHOULD FIX

**13. "You do not need to verify your number again" is untrue in common cases.** Proven.
- **After 15 minutes:** a member who searches at home and scans at the gym in the evening needs WhatsApp again.
- **A switch:** `holdSwitch` goes to `startVerify`, not `startJoinVerify`, so B2 never applies and S20 asks again. For a found gym the unused proof also stays behind and can claim a second time (`src/plan/planSync.ts:179`).
- **The S15 card:** its button opens `/verify-gym`, which starts a new WhatsApp check. The server accepts the desk request with no proof for 30 days (`supabase/migrations/0167_desk_ask.sql:246-249`).
- **Change:**
  - Say "for the next 15 minutes", or drop the sentence.
  - Let `startVerify` use `takeProofFor` as well.
  - Put "Ask the desk to add me" directly on the S15 card.

**14. A4 brings the join back but forgets where it came from.** Proven.
- `HeldJoin` has no `then` or `from` (`src/onboarding/joinQuiet.ts:180-189`). A join from a check-in poster loses its check-in. A join from the Gym tab card ends on the Workout tab, against the lock.
- With no account, the "remember" case shows nothing: `pendingGymShown` needs an account (`src/onboarding/pendingGym.ts:84`).
- **Change:** save `then` and `from` with the held join and open the full path. Add a "no account" line to the scenario.

**15. "Which gym do you train at?" stays under the finished join.** Suspected; the pushes are proven.
- The new card opens `/scan` on top of find-gym, the scanner replaces itself with `/j/CODE`, and `toVerified` only replaces the top page.
- Back from the Workout tab can then show the old question. The code clears this case today with `dismissAll` (`InviteScreen.tsx:209-214`), but B3 bypasses that branch.
- **Change:** open the scanner from find-gym with `replace`, or dismiss all pages before the final move in `toVerified`, `toGym` and `laterWith`.

**16. Group A cannot land its table and lint as written.** Proven.
- Each of the 22 rows needs an existing proof flow. S11, S12, S13 and S15 are proven only by flows of task 5.1, and S22 by task 6.7. Task 3.1 also says "the real table passes" before task 3.2 writes the flows.
- Rule 1 also hits `qa/uat-rel-look.yaml:147` (`mettleup://history?from=...`), which the plan does not name.
- **Change:**
  - Do 3.2 before 3.1.
  - Name today's flow for each inside row, or allow `"proof": "group B"` until B lands.
  - Limit the rule to join paths (`j`, `c`, `find-gym`, `verify-gym`, `shop`).

**17. Tests that go red and are not named.** Proven.
- `test/onboarding/r1063PlusWords.test.ts:87` and `test/shop/r950FrontDesk.test.ts:105` pin "Your gym has a different number", which B5 changes.
- `test/shop/joinSharing.test.ts:81` pins `joinFromInvite(code, joinName)` in `InviteScreen`, which B3 leaves unused.
- **Change:** name them in tasks 4.4 and 4.2. Say whether the unused part of `onJoin` is deleted.

**18. Decisions and deploy steps left to the builder.** Proven.
- "Setup steps started" is private to `WelcomeScreen` (`:295`), so `referrerPlace(i)` in `_layout.tsx` cannot know it. Say: always call both, and let the `!started` condition decide.
- The spinner shows "only when no valid mark exists", but the install time that makes a mark valid comes with Play's answer. Say: decide from "a mark exists".
- B4 changes the web page and the panel Worker, but no task deploys them, sets the order (page first), or adds the admin news entry.
- Nothing makes migration 0175 (the desk alert) go live before the app promises it. Add it as a gate on group B.

## SMALL

**19. One untrue line in D1.** "Join again to send your name and number to the desk": joining alone sends only the name. The number goes after the WhatsApp verify and "Ask the desk". Say "Join again to connect to the gym."

## Facts checked that hold
- A search, a refused claim and the not-on-list call do not use up the proof (`0068_member_find_gym.sql:67`, `:117-138`; `0147_r950_front_desk.sql:189`). Limit: 5 searches per proof.
- The reset refuses accounts tied to a gym that is not a test gym (`0171_owner_test_numbers.sql:157-172`).

## Not verified
- What Play really sends when it gives no tap time, and what happened on the Oppo and that iPhone.
- Whether the live claim can still answer "different name". `0103` appears to have removed the name rule; I did not read the live function.
- Migration 0175, which is not in this copy.
- The Worker's exact proof lifetime.
- `ForgePhoneModule.kt`, `openspec/specs`, the body of `first-day-fixes` section 5, and the text of the named QA flows.
- The `features.json` rows: my one search for the ids matched nothing, so check that they exist as task 9.2 names them.
