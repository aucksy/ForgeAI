# Design

Code read at main 44f23300a. "Proven" = read in code. All app paths are under apps/mobile/. Decisions are final: the builder makes none.
The parts taken over from join-answer-fixes (F475, F477, F474, "Welcome back") are in `design-answers.md` in this folder.

## The one table: every start of a join

"Newest cards" = VerifyMembership with "Become a member" and "Ask the desk to add me". "Joined alert" = the desk's "{name} joined" alert (S1 below).
Every row ends at: on the list -> Workout tab + verified card (from the Gym tab: Gym tab). Not on the list -> newest cards, and after "Ask the desk", the waiting card.
The data file `docs/system-map/join-starts.json` holds these rows; the flow lint reads it (part A5).

| Id | Start | Phone | What knows the gym | Screen | Today's hole | Closed by |
|---|---|---|---|---|---|---|
| S01 | QR, app not installed, Play install, "Open" in Play | Android | Play's answer | welcome -> sign in -> Join {gym} | slow or failed answer loses it | A1, A2 |
| S02 | Same, but the app is opened from the home screen, or later | Android | Play's answer | same | same (F483) | A1, A2 |
| S03 | Same, through a phone maker's own scanner (Oppo) or an in-app browser | Android | Play's answer, when the page passed the code on | same | page side: F480, Websites chat | A2 + phone-in-computer-mode |
| S04 | Same, with a second Google account or an old Play app | Android | often nothing | welcome, then Gym tab | no answer | A2 asks again; else S12 |
| S05 | QR or poster, app installed | both | the link | welcome or /j/CODE | an account with a profile and no gym: after sign-in the Workout tab opened over the join, and the code was gone | `keepsLinkPage` in connectGym.ts: the page of the link stays when it took the waiting code (`notePageTook`), unless it is the gym she is in. After "Not your gym?" no code waits, so the Workout tab opens |
| S06 | QR, app not installed, TestFlight or App Store install | iPhone | nothing (Apple passes nothing) | welcome -> sign in -> setup -> "Find your gym" | shown only for a NEW profile; lost when the app closes (F481) | A3 |
| S07 | Same, the account has a profile with no gym | iPhone | nothing | app -> "Find your gym" | never shown (F481) | A3 |
| S08 | Welcome back, saved gym, QR code known | both | the link | back mode of Join {gym} | none | regression |
| S09 | Welcome back, saved gym, no code | both | the number | back mode; no list -> Workout + note | note has no next step | D6 fault 7, B2 (proof kept) |
| S10 | Phone number sign-in on the welcome | both | the number, or the link | Join {gym}, or setup | none | regression |
| S11 | Gym tab, "Verify with my phone number", number on a list | both | the number | Join {gym}, verified | older side path; a refused link is silent | B3 |
| S12 | Gym tab or MettleUp Plus, number on no list | both | nothing | "Find my gym", end card | dead end, desk not told (F482) | B1, B2 |
| S13 | Gym tab, scan or typed code | both | the code | /j/CODE | after S12 a second WhatsApp | B2 |
| S14 | Gym tab, remembered gym card | both | the card | /j/CODE?from=door | none | regression |
| S15 | Gym tab, already joined, number not verified or not on the list | both | the join | card -> /verify-gym | "Your gym has a different number" has no button | B5 |
| S16 | App closed by the phone while WhatsApp is open, app already set up | both | the held join | nothing opens | join lost | A4 |
| S17 | App closed on the welcome while WhatsApp is open | both | the held join | same cards | none | regression |
| S18 | Check-in poster | both | the poster | /c/CODE -> join -> check-in | none | regression |
| S19 | "A gym added you" card | both | the server | /j/CODE | none | regression |
| S20 | Switch from another gym | both | the code | Switch screen -> verify | none | regression |
| S21 | "Become a member" on the web page, app installed later | both | the number at the desk | S01 or S06 | none | regression |
| S22 | QR scanned again after the join | both | the link | "You're already in" | F477 | design-answers.md D2 |
| S23 | Reset by the owner, or "Erase and start fresh" on the welcome, then the QR's install or link | both | the link, or Play's answer | new member screens -> Join {gym} | would be lost by the erase | A2 `keepLinksOver` |

A real phone is the only proof for the store part of S01, S02, S03, S04 and S06. Each has one line on READY-FOR-MY-YES.md; nothing waits for it.

## A. Never lose the gym

### A1. The phone side of Play's answer
`modules/forge-phone/android/src/main/java/com/forgeai/phone/InstallReferrer.kt`: new `readAnswer(c, done: (Answer) -> Unit)`. `Answer(kind: String, details: Details?, firstInstallMs: Long?)`. `kind`:
| Play says | kind |
|---|---|
| response OK and the details can be read | `ok` |
| SERVICE_UNAVAILABLE, SERVICE_DISCONNECTED, onInstallReferrerServiceDisconnected before an answer | `unavailable` |
| FEATURE_NOT_SUPPORTED | `unsupported` |
| DEVELOPER_ERROR, PERMISSION_ERROR, any other code, any exception | `error` |
| nothing in 8 s | `timeout` |

`firstInstallMs` = `packageManager.getPackageInfo(packageName, 0).firstInstallTime` (null when it throws). It is present for every kind. It answers once, always closes the connection, never throws. `ForgePhoneModule.kt`: new `AsyncFunction("installReferrerAnswer")` that resolves `{ answer, referrer, installBeginMs, clickMs, installBeginServerMs, clickServerMs, firstInstallMs }`. `src/tracker/phone/native.ts` gets the type as an optional method. The two old functions stay (an older build of the app code may call them); the new app code uses only the new one, and falls back to `installReferrerDetails` when it is absent (null there = `unavailable`).

### A2. The rule (src/shop/installReferrer.ts, PURE)
```
export type ReferrerKind = 'ok' | 'unavailable' | 'unsupported' | 'timeout' | 'error';
export interface ReferrerAnswer extends ReferrerDetails { answer: ReferrerKind; firstInstallMs: number | null }
export const REFERRER_DONE_KEY = 'forgeai-play-referrer-done';
export const REFERRER_WAITS_MS = [1000, 3000, 8000] as const;
export const REFERRER_SPIN_MS = 3000;
export type ReferrerStep = { kind: 'later' } | { kind: 'done'; code: string | null; tap: 'fresh' | 'unknown' | null };
export function referrerTap(d: ReferrerDetails): 'fresh' | 'old' | 'unknown';
export function referrerStep(a: ReferrerAnswer, nowMs: number): ReferrerStep;
```
Install time = `installBeginMs`, else `firstInstallMs`. `referrerTap`: the click and install times as `referrerFresh` compares them (Google's clock when both are known, else the phone's; slack 5 minutes; 7 days). No click time, or no install time = `unknown`. Click after the install or more than 7 days before = `old`.

`referrerStep`, first match wins:
| Case | Step |
|---|---|
| install time known and more than 7 days ago | done, no code |
| kind is not `ok` | later |
| `ok`, the text is null or blank | later (Play always gives a text to a real install) |
| `ok`, text with no gym code | done, no code |
| `ok`, code, tap `old` | done, no code (F358) |
| `ok`, code, install time unknown | done, no code |
| `ok`, code, tap `fresh` or `unknown` | done, with the code |

Runner: `keepGymCodeFromPlay(d)` keeps its name. It asks; on `later` it asks again after 1, 3 and 8 s (`unsupported` is not asked again in this run); then it returns `later` and writes NO mark. The app calls it at each start, and when the app comes to the front if the previous ask ended in `later` more than 60 s ago and the phone is in no gym. On `done` with a code: `await d.keep(code, tap, oldMark)`, then the mark, and only when `keep` answers true. On `done` with no code: the mark. A mark counts only when it is not older than the install time (`referrerMarkValid`, with `firstInstallMs` when Play gives no time); with an install time that is unknown a mark counts.

The mark has a new name, so a phone that updates from 0.86 asks one more time (members of the launch week get their gym back). `REFERRER_READ_KEY` is never written again. The old mark: the runner reads it and gives it to `keep` as a third value, `keep(code, tap, oldMark)`. It counts only when it is not older than the install time (`referrerMarkValid`, the same rule as for the new mark), because a phone backup can put it back on a new install. A phone that updates from 0.86 is asked one time, also in a gym. An old mark that counts never opens a screen: with no gym the code only becomes the card "Join {gym}" on the Gym tab (that person may have said no before); in another gym nothing happens.

`closeReferrer()` (exported) writes the mark. Exactly 3 callers: `joinGym` in `src/shop/gymActions.ts`, after `setLink` (every join and switch passes there); Leave gym; the erase in Settings. So an old Play answer never brings a gym back. NOT in `forgetGymFirst()`, because the erases on the welcome run it too.

The erases on the welcome (reset of design-answers.md D3 and D6 fault 1, and "Erase and start fresh" in SignFirst.tsx) must not lose the gym of the QR (S23): new `keepLinksOver(run)` in `pendingInvite.ts`: read the waiting invite and check-in (memory, else saved), run the erase, put them back and save. No Play mark is written. Play is asked after it as on a new phone, with no old mark: the erase already removed it, and `referrerAsked` is set back to false.

`d.keep(code, tap, oldMark)` in `src/app/_layout.tsx`, one place for both states:
"To the Gym tab" = read the gym's name (`apiPreview`), then `savePendingGym`; nothing opens; when a gym is remembered already, that one stays. No name (offline) = return false, so no mark is written and the next start asks again. With no account the card cannot show: return false, so nothing opens and no mark is written; Play is asked again at the next starts, for the 7 days, and the card comes when there is an account.

| App state when the answer comes (first match) | What happens |
|---|---|
| another link already waits (`peekPendingInvite()`) | that link wins; return true |
| a join is busy (`useGymFirst` has `held` or `joined`), or the page is /j, /c, /find-gym, /verify-gym or /scan | to the Gym tab; it never opens over the join. When that join ends in a gym, the card is cleared as now |
| set up, no gym, and (the old 0.86 mark counts, or tap `unknown`) | to the Gym tab |
| welcome | always both: `setPendingInvite(code)` and `noteFinding(false, code)`. WelcomeScreen's playCode effect gets the extra condition `!started`: with the setup steps not started the join of that gym opens, as with a link; else Join {gym} opens after "Start training" |
| set up, no gym, tap `fresh` | `setPendingInvite(code)`, then the one opener below |
| set up, in this gym | nothing; return true |
| set up, in another gym, tap `fresh`, and no old mark that counts | the switch screen, through the one opener |
| set up, in another gym, tap `unknown` or an old mark that counts | nothing; return true |

One opener (new `openWaitingInvite()` in `_layout.tsx`, used by the 600 ms start step and, 1 s after a late answer, by Play): it does nothing while a workout is open or not yet loaded (the same test that `showWaitingLook` uses; it runs again when the workout ends); else it takes the code with `takePendingInvite()` and pushes `/j/CODE`. Whoever comes second finds no code. A code from a tapped link opens as now, also over a workout: only a code from Play waits (`setPendingInvite(code, 'play')`).

`pendingInvite.ts`: `saveWaiting` records if the write worked; new `pendingSaved(): Promise<boolean>`; `keep` returns it.

Spinner: "Finding your gym..." shows while the first ask runs, at most REFERRER_SPIN_MS, only when neither mark exists on the phone. The asks go on behind the sign-in screen. When the code comes there, the sign-in screen shows the gym's name (it does this today for a late code).

QA stand-in (QA builds only): `mettleup://qa-referrer?gym=CODE&clickAgoH=N&installAgoH=M` keeps working. New: `&answer=ok|unavailable|timeout|error|blank`, `&tap=unknown`, `&fails=N` (the first N asks give `answer`, then `ok`), `&hold=1` = save the stand-in in AsyncStorage (`mettleup-qa-play-stand-in`, kept by an erase) and do nothing now; the next starts read it. So a flow can set it, kill the app, clear nothing, and open the app from its icon. A saved stand-in is removed by `&hold=0`.

### A3. iPhone: "Find your gym" once, for each account with no gym
The memory mark (`markIphoneCodeLost`, `takeIphoneCodeLost`) goes away. New PURE rule in `src/onboarding/connectGym.ts`:
`findGymAskDue(i: { iphone; fromWelcome; signedIn; inGym; codeWaiting; landed; verified; savedAskAt: number | null; nowMs }): boolean`
- true when `iphone && !inGym && !codeWaiting && !landed && !verified` and either (`fromWelcome && signedIn`) or (`savedAskAt` is less than 7 days old);
- else false. `landed` = she left by "Skip for now", "Verify later" or welcome back (`takeLandOnGym`); so his decision of 19 Dec holds.

`_layout.tsx`, where `codeLost` is read now: compute the rule. When due: save `forgeai-find-gym-ask` = now if it is not saved yet, then push `/find-gym?from=iphonecode`. `signedIn` = a stored account (`getStoredAccount()`), or the memory mark `signInPassed` that SignFirst sets after each successful sign-in (the QA answers store no account). The rule is also false when a gym is remembered (`readPendingGym`). The saved ask is removed whenever the page goes away while the app runs (the page's unmount: Skip, Back, swipe back, scan, code, "Verify later"), when a gym is joined, and at an erase. Only a closed app keeps it.
SignFirst and WelcomeScreen keep their step `findGym` (setup steps follow); only the mark call goes. The step `app` needs no change, because the rule reads the account itself. This covers S07.

Words in `FIND_GYM` (true for a person who never scanned a code too):
| Key | Text |
|---|---|
| titleIphoneCode (as now) | Find your gym |
| introIphoneCode | Does your gym use MettleUp? Type the phone number that you gave your gym, and we find it. If you scanned a QR code before you installed the app, scan it again: the App Store does not pass it on. |
| scanAgain | Scan the QR code at your gym |

"Skip" and Back on this form open the Workout tab, not the Gym tab (his 19 Dec decision). From the Gym tab, Back goes back, as now.
QA: `qa-google` gets `&profile=nogym`: the stand-in answers `setUp: false` after it finished the setup with the given name and no gym, so the app opens by itself as for a saved profile.

### A4. The join comes back after the phone closed the app
`gymFirstApi.ts`: new `appHeldWaiting(linkCode: string | null): Promise<{ kind: 'open'; code: string } | { kind: 'remember'; held: HeldJoin } | null>`:
- no saved held join, or it is joined, or `linkCode != null` -> drop a not-joined one (`saveHeld(null)`), null;
- a saved running check for its code with host `app` that is still live (`parseCheck`) -> `open`;
- else -> `remember`.
`HeldJoin` gets two optional fields, `then` and `from` (as in the link of the page); InviteScreen saves them, and `open` pushes the full path with them. So a join from a check-in poster still ends at the check-in, and one from the Gym tab on the Gym tab. With no account `remember` keeps the code as a waiting invite, because the card needs an account.
`_layout.tsx`, after `takePendingInvite()` and the check-in, when both are empty: `open` -> push `/j/CODE`; `remember` -> `savePendingGym` with its names, `saveHeld(null)`: the Gym tab shows "Join {gym}". It runs before the rule of A3; when it opened or remembered a gym, A3 does not ask.
`InviteScreen`: once, when `standing === 'fresh'` and nothing is held in memory: new `resumeHeldApp(code)` = as `resumeHeld`, for host `app` and this code only: sets `held`, `joined`, `host: 'app'`, then `resumeCheck('app', code)`. The waiting card shows, and the message that she already sent is found by the poll.

### A5. The start table as data, and the lint
`docs/system-map/join-starts.json`: `[{ "id": "S01", "start": "...", "phones": ["android"], "outside": true, "opens": "...", "end": "...", "desk": "...", "proof": ["apps/mobile/qa/<flow>.yaml"], "realPhone": "READY-FOR-MY-YES: <words>" | null }]`, all 23 rows. `outside: true` = S01 to S08, S16, S17, S23.
`scripts/ci/flow_fault_lint.py`, new rule `inside-start`:
1. A flow that opens an internal state of a join page by a link (`openLink` of `mettleup://` + `j/`, `c/`, `find-gym`, `verify-gym` or `shop`, with `from=`) fails, unless the comment above says `# inside-ok: <reason>`. Such a flow is never a proof of an `outside` row.
2. Each `outside` row names at least one proof flow that exists. The flow (with its sub-flows) must (a) hold no refused link of point 1, waiver or not; (b) hold a `launchApp` with `clearState: true`; (c) for S02: after the last `openLink`, a `killApp` or `stopApp` and then a `launchApp` with no link.
3. A row with an empty `proof` fails, unless it says `"waits": "group B"`, `"group C"` or `"group D"`. The task that lands that group fills the proof and removes `waits`; the last group's landing test refuses any `waits` left. A row that only a phone from the store can prove still names its cloud flow and fills `realPhone`.
Message: "<id> <start>: <flow> starts inside the app, so it does not prove this start." Test: the old proof of S06 (ios-gate-qr.yaml, ios-r1060-door-light.yaml) and of S02 (uat-rel-r966-referrer.yaml) are refused by name; the new flows pass. Watch Apps' draft f483-draft-check.md is merged into this rule if it is in the folder; no second check is added.
The two old iPhone flows keep their link step for the look of the form, with the waiver.

## B. One journey

### B1. "Find my gym", number on no list (S12)
Same card, same place. Buttons in this order: PrimaryButton CONNECT_GYM.scan ("Scan the QR code at your gym", icon camera, testID `find-gym-none-scan`, `router.replace("/scan")`, so the old question never stays under the join; the iphonecode form's scan button does the same); GhostButton CONNECT_GYM.typeCode ("Type a gym code", testID `find-gym-none-code`, `typeCode()`); GhostButton "Try another number"; GhostButton "Recommend MettleUp to my gym"; link "Not now"; the small line as now. Test names of the old buttons stay.
| Key | New text |
|---|---|
| noneTitle | Which gym do you train at? |
| noneBody(phone) | No gym on MettleUp has {phone} on its member list. If your gym uses MettleUp, scan its QR code or type its code. Then you can ask the desk to add you. |
`findNoneCard` gives `tell` for `iphonecode` (as now), so both openings get this card. "Not now" goes to the Gym tab, or to the Workout tab with `from=iphonecode`.
Code box: with a remembered gym the door hides the join card, so the box would not open. `scanPoster.ts` gets `peekCodeBoxAsk()`; `JoinGymDoor` sets `otherOpen` to true on focus when it is asked.

### B2. The proof is kept
`findGymApi.ts`: new `keepLooseProof(proof, mobile)`, `looseProof(): { proof, mobile } | null` (memory only, 15 minutes from the moment the proof was made, with that time and the account id; another account or no longer the same account = null). find-gym calls it when no gym is found; `rememberFound` clears it. `forgetFound()` clears both proofs; today nothing calls it, so it is added to `forgetGymFirst()`, to sign-out and to an account change: the next person on this phone never gets the last person's number. `onBackProof` with route `none` calls it too (S09).
`startJoinVerify`: before `heldNextStep`, `takeProofFor(code, mobile)` (new, findGymApi): the proof of a found gym with this code, else the loose proof, only when its number equals the typed number; it removes what it returns. When it returns a proof: `heldProof` = it with ITS OWN time (`onProof` keeps that time in `heldProof.at` and `proofAt` and never stamps a new one), and the step is `join` (or `claim` when joined). `startVerify` (a switch, /verify-gym) uses `takeProofFor` in the same way. `onProof` then runs as after WhatsApp: number check, join, claim, and "not on the list" with the newest cards. Server facts (0068, 0133, 0147): a search and a refused claim do not use up a proof.
JoinQuiet, host `app`: when a loose proof exists and the phone box is empty, it is filled with that number. While the typed number equals it, one small line shows under the box: "You verified this number a moment ago. You do not need WhatsApp again." (testID `join-quiet-proof-kept`), and the main button says `JOIN_QUIET_WORDS.title(gym)` ("Join {gym}").

### B3. One engine for a found gym (S11)
InviteScreen `quietVerified`: `onJoin` no longer calls `joinFromInvite` and `claimIfJoined`. It runs `under18Stop()`, `setVerifyNumber(found.mobile)`, then `startJoinVerify({ code, gymName, first, last, choice }, 'app')`. The look (locked number, "Verified", its button) is drawn while a live proof of this number exists: the found gym's proof, or `heldProof` after it was taken. So a refused or offline join keeps the look and one more tap tries again. The kept-proof line of B2 follows the same rule. `takeProofFor` empties the pending proof first, so the "standing same" effect cannot claim twice. In `onFound`, for a join that used a found gym's proof: `noteFoundGym(...)` with the found gym's end date, as `claimIfJoined` does (new export `noteFoundFor(link)`), so MettleUp Plus opens at once. A refused claim now shows the newest cards and never ends in silence. `claimIfJoined` stays for a phone that already is in the gym (R-721).

### B4. Too many people on one network (F465)
`findGym.ts`: `CheckProblem` + `BUSY_HERE`; `checkProblemFrom` maps it; words: "Too many people tried to verify on this network in the last hour. Switch to mobile data and try again, or wait a few minutes." Every screen that calls `checkProblemWords` gets it. Web page: `apps/dashboard/public/join-online.html` gets BUSY_HERE next to V_TOO_MANY: EN "Many people joined from this network in the last hour. Wait a few minutes and try again, or switch to mobile data." HI "पिछले एक घंटे में इस नेटवर्क से बहुत लोग जुड़े हैं। कुछ मिनट रुककर फिर कोशिश करें, या मोबाइल डेटा पर जाएं।" Then `phoneInbound.js` sets `busyCode` for `join` too. The page and the Worker go live in one panel deploy, which is on his yes list; before it, the web page keeps its present words.

### B5. The Gym tab card always has a way on (S15)
`membership.ts` plain NOT_ON_ROSTER and NAME_MISMATCH: `MembershipCard` draws the existing button `GYM_FIRST_WORDS.verifyButton` to `/verify-gym?from=gym` (testID `membership-verify-again`). New line for NOT_ON_ROSTER: title "Your number is not on the list", line "{gym} does not have the number you used. Verify another number, or ask the desk to add you." Under it, for adults, the existing "Ask the desk to add me" (`askDesk`, testID `membership-ask-desk`; the server takes this with no new proof for 30 days after a verify, 0167). When the server answers NO_PROOF, the verify button is the way on. SHARED_NUMBER and GYM_NOT_ONLINE: no change.

## S1. The desk's "someone joined" alert (built by the Admin chat, migration 0175)
Kind `member_joined`, tag `joined:<member id>`, for all staff, opens /members/app. Urgent. It waits 60 s for the number, then goes with the next push round.
| Case | Text |
|---|---|
| number on the list | {First name} joined your gym in the MettleUp app. Their number is on your member list. |
| number verified, not on the list | {First name} joined your gym in the MettleUp app, but their number is not on your member list. |
| number not known, or under 18 | {First name} joined your gym in the MettleUp app. |
| more than 3 joins in one round | {N} people joined your gym in the MettleUp app. |
"Ask the desk" replaces a joined alert that was not sent yet. A reinstall sends none. No phone number in any text. Target: 2 minutes. The app needs nothing new for it, because every start ends in the same join call.

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
|---|---|---|---|
| installReferrer.ts, InstallReferrer.kt | link that waits, erase, phone backup | still works: a stale gym link is ignored | test/shop/r966ReferrerFresh.test.ts (link that waits), test/shop/installReferrerR917.test.ts (phone backup), test/onboarding/r917EraseForgetsGym.test.ts (erase), qa/uat-rel-r966-referrer.yaml |
| _layout.tsx landing | verified card, skip for now, import, check-in link | still works: every way out of the welcome opens the Workout tab | test/onboarding/r1103LandOnWorkout.test.ts (skip for now, import), test/onboarding/f445Landing.test.ts (verified card, check-in link) |
| pendingInvite.ts | check-in poster | still works: a waiting check-in link | test/onboarding/f445Landing.test.ts (check-in poster) |
| connectGym.ts, find-gym.tsx | Gym tab door, MettleUp Plus page, pick your gym | still works: find my gym from the Gym tab | qa/uat-rel-r1060-door.yaml (Gym tab door), qa/uat-rel-r461-plus.yaml (MettleUp Plus page), test/onboarding/r1061BackNoCode.test.ts (pick your gym) |
| findGymApi.ts | phone number sign-in, my membership, Settings phone backup | still works: a found gym joins without a second WhatsApp | qa/uat-rel-night-g-found-join.yaml, test/onboarding/phoneSignIn.test.ts (phone number sign-in), test/shop/gymApi.test.ts (my membership), qa/uat-rel-f203-phone-sign-in.yaml (Settings phone backup) |
| gymFirstApi.ts | welcome join, switch gym, verify gym page | still works: join on the welcome | qa/uat-rel-r1023-a-join.yaml (welcome join), test/onboarding/r1059SwitchOrders.test.ts (switch gym), test/onboarding/r917CheckSurvivesKill.test.ts (verify gym page) |
| InviteScreen.tsx | scan at the gate, remembered gym, under 18 | still works: scan the QR again | qa/invite-a.yaml (scan at the gate), test/onboarding/pendingGymDoor.test.ts (remembered gym), test/onboarding/joinQuiet.test.ts (under 18) |
| JoinQuiet.tsx | welcome join form, back mode | still works: other ways on the join form | qa/invite-b.yaml (welcome join form), test/onboarding/r1061WelcomeBack.test.ts (back mode) |
| MembershipCard.tsx | plan and days left, waiting desk card, become a member | still works: a waiting request | test/shop/deskAskCard.test.ts (waiting desk card, become a member), test/shop/membership.test.ts (plan and days left) |
| checkProblemWords | phone number sign-in, verify page | still works: other refusals keep their words | test/shop/findGym.test.ts (phone number sign-in, verify page) |
| phoneInbound.js busyCode | owner PIN reset, gym sign-up | still works: the owner's limit is unchanged | deploy/panel/phoneInbound.test.mjs (owner PIN reset, gym sign-up) |
| flow_fault_lint.py | all phone flows | still works: today's flows pass the lint | scripts/ci/test_flow_fault_lint.py (all phone flows) |

The parts of groups C and D have their own impact map in design-answers.md.

## Who sees what

| Who | Sees | Can do |
|---|---|---|
| New member, gym known, any phone | Join {gym} | verify, verify later |
| New member, Play is slow | sign-in at once; the gym's name comes in | the same |
| New iPhone member, no gym known | Find your gym, one time | number, scan, code, Skip |
| Returning iPhone member with no gym | the same, one time | the same |
| Any member, number on no list | the newest cards | become a member, ask the desk, skip |
| Member under 18 | the desk's button, no "Become a member" (as now) | contact the desk |
| Member already in a gym | no change | as now |
| Offline | the present "no internet" words; nothing is lost; the asks go on at the next start | try again |
| Desk, owner | the joined alert, then the ask alert | open the person |

## Other side

| Action | Who must know | Their screen | How told | Target |
|---|---|---|---|---|
| Member joins from any start | desk | bell, Members (app) | push, urgent | 120 s |
| Member asks to be added | desk | See request | push and bell (now) | 60 s |
| Desk adds the member | member | Workout tab, verified card | app in front, Refresh, note | 10 s |
| Owner resets a test person | that phone | "no longer joined", new member screens | next read | 10 s after the next open |

## Truth and refresh
The gym link and the join: the server. The waiting gym code: this phone (7 days). The WhatsApp proof: memory only, 15 minutes; it is never saved. Play's answer: Play; asked at each start until it is really read.

## Android and iPhone
A1, A2: Android only (Apple passes no code). A3: iPhone only. All else: the same code and the same words on both.
States that do not apply: plan expired and paused (the person is on the list, so S11). A second phone has its own join (as now).
