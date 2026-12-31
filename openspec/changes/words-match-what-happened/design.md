# Design: words-match-what-happened (R-1145)

Paths are under apps/mobile unless they start with another folder. All lines were read in the code of branch build/train-3 on 24 Dec 2026.

## The faults, proven again

| # | Place | Fault |
|---|---|---|
| A1 | src/shop/gymTalk.ts talkErrorWords, src/shop/askTrainer.ts askErrorWords, src/shop/GymTalkScreen.tsx takeBack | Every failure that is not a known refusal reads "Check your internet": a timeout, a server fault, a member that the gym removed, and a question that could not be taken back |
| A1b | src/shop/gymApi.ts askFail | It drops the mark `unreached`, so the message and question calls cannot tell "no internet" from "no answer" |
| A1c | src/shop/gymApi.ts apiTalkReply | "Write back" has no once-only id: a second try after a lost answer can reach the gym two times |
| A2 | src/shop/findGymApi.ts startCheck; src/shop/gymApi.ts apiFindGyms, apiPhoneSignIn | A timeout gives 'OFFLINE', so "No internet" |
| A2b | src/shop/findGym.ts checkProblemFrom | A 503 with no known word, and a 503 with TRY_AGAIN, read "Finding your gym by number is not open yet." |
| A3 | src/lib/feedback.ts feedbackAnswer and sendToBoxes | Turned round: a server fault says "Check your internet", a phone with no internet says "We could not confirm" |
| A4 | src/shop/noticeAlertWords.ts lines 9 and 21 | The kind also carries replies (noticeAlertsRun.ts posts them there); without push the check runs each 15 minutes |
| A5 | src/onboarding/components/BootErrorScreen.tsx | The line for help is out of date |
| B1 | src/shop/memberPayApi.ts post, src/shop/PayPanel.tsx | Each failure is null = "payments are off"; `load` then clears the fees that showed, and "Pay for this order" says that the gym has no online payment |
| B2 | src/tracker/lib/upNext.ts, src/tracker/lib/months.ts, Widgets.kt gym() | No day, no year |
| B3 | muscleBalance.ts, badges.ts, programs.ts, importFlowWords.ts, MachineStepCard.tsx, firstRoutine.ts | A path or a rule that is not right |
| C1 | src/components/ScreenErrorBoundary.tsx | A fixed line |
| C2 | src/cloud/backupWords.ts, src/cloud/accountWords.ts copyFailureWords, src/onboarding/components/WelcomeGoogle.tsx | A button that does not exist; "No internet" for each server fault; "safe on this phone" after a sign-in on an empty new phone; a line about Settings on the welcome, where there is no Settings |
| C3 | src/tracker/plans/routineFile.ts | Reads one inside name only |

## Decisions

**D1. Two kinds of "no answer".** Gym calls use what they have: `failedRead(r)` of src/shop/gym.ts gives 'offline' only when the call never reached a server. Calls outside the gym client use a new file `src/lib/noAnswer.ts`:

```ts
export type NoAnswer = 'offline' | 'noAnswer';
/** Why a call got no answer. 'offline' only when the phone says for sure that it has no internet. Never throws. */
export async function whyNoAnswer(): Promise<NoAnswer>
```
It loads NetInfo with `await import('@react-native-community/netinfo')`, reads `isOffline(await NetInfo.fetch())` (`isOffline` of src/onboarding/signFirst.ts), waits at most 1 second, and gives 'noAnswer' on a timeout or an error (with `console.warn('[net] state not read', e)`). It is called only after a failure, so the offline demo makes no call.

**D2. Reads get one neutral line.** No new code path; only the words change (table below).

**D3. Message and question.** `askFail` in src/shop/gymApi.ts keeps the mark: it adds `...(!r.ok && r.unreached ? { unreached: true } : {})`, and the last part of `AskCall` gets `unreached?: boolean`. New in src/shop/gym.ts, below `failedRead` (which stays as it is):

```ts
/** Why a message or a question was not confirmed. 'unsure' = a refusal that this app does not know, a server fault or an answer that it cannot read. PURE. */
export type SendMiss = 'offline' | 'noAnswer' | 'unsure';
export function failedSend(r: { error: GymError; unreached?: boolean }): SendMiss {
  if (failedRead(r) === 'offline') return 'offline';
  return r.error.kind === 'timeout' || r.error.kind === 'offline' ? 'noAnswer' : 'unsure';
}
```
`talkErrorWords(message, why: SendMiss = 'unsure')` and `askErrorWords(message, why: SendMiss = 'unsure')`: the known refusals first, as today; then a new one, 'BAD_KEY' gives `UNLINKED_TEXT` of gym.ts ("This phone is no longer joined to the gym. Join again with its code."); then 'offline' gives `failedOffline`, 'noAnswer' gives `failedNoAnswer`, 'unsure' gives `failedUnsure`. In src/shop/gymTalkSync.ts (sendTalk, sendTalkTo) and src/shop/trainerSync.ts (sendAskQuestion) the call after a refusal passes `failedSend(r)`. The catch and the 'missing' cases keep the default.

**D3b. "Write back".** `replyTalk` gives the line of a known refusal. For 'offline' it gives `{ ok: false, words: TALK_WORDS.replyOffline, look: true }`, because the line can break after the reply left. For 'noAnswer' and 'unsure' with no known refusal, for the catch and for 'missing' it gives `{ ok: false, words: TALK_WORDS.replyUnsure, look: true }`; `TalkSend` gets `look?: true`. To know a known refusal: new `talkRefusal(message): string | null` in gymTalk.ts holds the known lines, and talkErrorWords is `talkRefusal(message) ?? <the line of why>`. In src/shop/GymTalkScreen.tsx `ThreadCard` gets `onLook: () => void`; `send` calls it when `r.look` is true; `GymMessages` passes `() => void fetchAll(false)`. So the conversation is read again, the typed text stays in the box, and the line stays under it.

**D3c. "Take back my question".** `fetchAll` gives back `Promise<AskQuestion[] | null>`: `ask?.list ?? null` at its end, null at the early return. `takeBack` reads first and speaks second: `const list = await fetchAll(false); if (!ok && !list?.some((x) => x.id === q.id && x.withdrawn)) setNote({ ok: false, words: ASK_WORDS.takeBackFailed })`. So a take-back whose answer was lost but that worked shows "You took this question back." and no fault.

**D4. Find my gym and sign-in.** `CheckProblem` gets 'NO_ANSWER'. startCheck: `if (!r) return { ok: false, problem: (await whyNoAnswer()) === 'offline' ? 'OFFLINE' : 'NO_ANSWER' }`. apiFindGyms and apiPhoneSignIn: for kind 'offline' or 'timeout', `failedRead(r) === 'offline' ? 'OFFLINE' : 'NO_ANSWER'`; their return types get 'NO_ANSWER'. `checkProblemWords`, `findProblemWords` and `signInFindWords` (src/onboarding/phoneSignIn.ts) get the line. In apiPhoneSignIn the answer of an old server goes through a list of its own (gymApi.ts line 776): add `a.problem === 'NO_ANSWER'` to that list. The type check does not catch this one, so a test does. checkProblemFrom, after the known words: `if (e === 'TRY_AGAIN') return 'TRY_AGAIN'; if (e === 'NOT_AVAILABLE' || e === 'BAD_REQUEST' || status === 404) return 'NOT_AVAILABLE'; if (status >= 500) return 'NO_ANSWER'; return 'TRY_AGAIN';`. The same words show on Settings, Backup and restore (src/components/settings/PhoneBackup.tsx) with no change there. apiClaimPhone and the other calls stay as they are: their 'OFFLINE' only decides about a later try.

**D5. Help box.** feedbackAnswer: a status of 400 or more without the box's own line gives `serverTrouble`. sendToBoxes, in its catch: `(await whyNoAnswer()) === 'offline' ? FEEDBACK_WORDS.offline : FEEDBACK_WORDS.notConfirmed`. With no quick answer (`r.reply` is missing) src/components/feedback/FeedbackButton.tsx and src/app/settings/feedback.tsx show `sentNoAnswer` in place of `sent`.

**D6. Payments.** In memberPayApi.ts `post` gives one of these, and never throws:

```ts
type PostAnswer = { json: unknown } | { miss: 'off' | 'refused' | 'noAnswer' | 'unreached' };
```
- status 200 to 299: `{ json }`.
- status 404, when the body's `error` is not 'NOT_FOUND': 'off' (an older server).
- status 408, 429, or 500 and more: 'noAnswer'.
- any other status (400, 401, and 404 with 'NOT_FOUND': the order was collected or cancelled): 'refused'.
- a thrown error, also a body that is not JSON: 'unreached', with `console.warn('[pay] no answer', path)`.

`apiPayMine` gives `MinePayAnswer | null | 'missed'`: 'noAnswer' and 'unreached' give 'missed'; 'off' and 'refused' give null, as today. `apiPayShop` gives `MemberPayRequest | null | { problem: 'offline' | 'noAnswer' | 'refused' }`: 'off' gives null, 'unreached' gives `{ problem: await whyNoAnswer() }`. The other functions there turn each miss into the null of today.
- src/shop/OrdersScreen.tsx loadPay: `mergePayAnswer(old, a === 'missed' ? null : a)`, so the last answer stays, as today.
- MembershipPayPanel `load`: on 'missed' it returns and changes nothing. So a fee that shows stays, and with no known fee nothing shows, as today.
- OrderPay: a `problem` sets one line. 'offline' and 'noAnswer': the line above the button (`W.orderOffline`, `W.orderNoAnswer`); the button stays, and the next tap clears the line first and asks the server again. 'refused': `W.orderAskDesk` in the place of the button, as `W.orderNotOn` today.

No error report goes out (R-634: `CAUGHT_REPORTS_SEND` is off).

**D7. Alert kind.** ensureNoticeChannel sets the name and the text each time; Android takes a new text for a kind that exists and keeps the member's own choices. It runs when the push address is saved and before each pop-up, so an update gets the new text with no more code. iPhone has no kinds.

**D8. Open workout.** upNext.ts: `open` gets `started?: string | null`; the line is started, name, counts, joined with " · ". New pure `startedWords(startedAt: number | null, today: string): string | null`: null when the day of `startedAt` is `today` or later, else "Started " + `tinyDateWithYear(day, today)` (src/lib/date.ts). In src/app/(tabs)/workout.tsx `open` gets `started: startedWords(startedAt, todayISO())` with `startedAt` from the active workout store. The card is drawn again on each focus, so an open page is right after midnight.

**D9. Photos.** apartText: below 365 days as today. From 365 days: whole calendar months between the two days (one less when the later day of the month is smaller), at least 12; "1 year apart", "2 years apart", "1 year 1 month apart", "2 years 3 months apart".

**D10. Widget.** New `modules/forge-phone/android/src/main/java/com/forgeai/phone/GymReading.kt`: `object GymReading { fun whenWords(at: Long, now: Long, clock: String, zone: TimeZone): String }`. Same calendar day: `clock`. 1 to 6 calendar days before: "EEE" + " " + clock. Else "d MMM", with " yyyy" in another year. A reading later than now (the clock was changed): "d MMM". Locale.ENGLISH. Widgets.kt gym(): `time = "Last checked " + GymReading.whenWords(at, System.currentTimeMillis(), clockOf(ctx, at), TimeZone.getDefault())`. The "as of" line stays.

**D11. A failed screen.** ScreenCrashFallback reads `useSaveProblem((s) => s.message !== null)`: true gives `SCREEN_CRASH_UNSAVED`, else `SCREEN_CRASH_BODY`.

**D12. Routine file.** `ROUTINE_FILE_KINDS_READ = ['mettleup-routines', ROUTINE_FILE_KIND]`. parseRoutineFile accepts both and gives back `ROUTINE_FILE_KIND`. makeRoutineFile stays. A comment says: write the new name when no member uses a version below the one of this change.

**D13. Pounds.** What the code does since R-1143 (src/tracker/lib/memberStep.ts, `weightStepShown` in src/tracker/services/setEntry.ts): in pounds the choice counts for the + and − buttons, the warm-up sets and the watch, as the nearest pound step: 2.5 kg is 5 lb, 5 kg is 10 lb. The suggested weights do not use it: `buildLadder` takes the chosen step in kilograms only and follows the weights that she logged. New in src/tracker/services/targetChoices.ts: `machineStepLine(step: MachineStep, units: UnitSystem): string`. In kilograms, and for Automatic, it is `choiceDetail` as today. In pounds with 2.5 kg or 5 kg it is the line of the table, with the number from `weightStepShown(machineStepKg(step), units)`. MachineStepCard: the caption of the row is `machineStepLine(machineStep, useUnits())`; the footnote of the sheet is `MACHINE_STEP_WHY_POUNDS` in pounds, else `MACHINE_STEP_WHY`. The choices and their labels stay.

**D14. The bring-back.** New in accountWords.ts: `bringBackFailureWords(f)`: for 'offline' the line of the table, else `copyFailureWords(f)`. src/store/accountStore.ts uses it at its two places after a sign-in (`pulled.failure`, `first.failure`) and in "Bring back my workouts" (`r.failure`); the catch there uses `ACCOUNT_WORDS.bringBackFailed`. copyStatusLine uses `bringBackFailureWords('offline')` for `mergePending === 'offline'`, because that phone can be empty too. "Delete my account" keeps `copyFailureWords`.

**D15. Drive on the welcome (Android).** The welcome has no Settings. New in backupWords.ts: `welcomeDriveError(e, fallback, what): { words: string; signInAgain: boolean }`: a PlainError with the text DRIVE_SIGN_IN_AGAIN gives `DRIVE_SIGN_IN_AGAIN_WELCOME` and true; the text DRIVE_NOT_IN_THIS_VERSION gives `DRIVE_NOT_IN_THIS_VERSION_WELCOME` and false; all else is `shownBackupError(e, fallback, what)` and false. src/onboarding/components/WelcomeGoogle.tsx uses it in both catches. In the catch of `restore` a `signInAgain` sets the phase 'idle' in place of 'found', so the button "Continue with Google" is there again.

**The order.** Part A: the start-up page (1.1), the red test (1.2), then the parts that need nothing else (1.3 to 1.5), then the repaired ones (1.6 to 1.8).

## Words, old and new

| Where | Old | New |
|---|---|---|
| NOTICE_CHANNEL_DESCRIPTION | News from your gym: a holiday, new timings or an offer | News and offers from your gym, and replies to your messages and questions |
| noticeSwitchCaption | Get a pop-up when {gym} sends news, like a holiday, new timings or an offer. It can take a few minutes to reach you. | Get a pop-up when {gym} sends news or an offer, or replies to you. It can sometimes take 15 minutes or longer. |
| TALK_WORDS.failedNoAnswer, ASK_WORDS.failedNoAnswer | (new) | Your gym did not answer, so we could not confirm that this was sent. Try again in a few minutes. |
| TALK_WORDS.failedUnsure, ASK_WORDS.failedUnsure | (new) | Something went wrong, so we could not confirm that this was sent. Try again in a few minutes, or ask at the front desk. |
| TALK_WORDS.replyUnsure | (new, was "Could not send. Check your internet ...") | We could not confirm that this was sent. Pull down, and look at the conversation before you send it again. |
| TALK_WORDS.replyOffline | (new, was "Could not send. Check your internet ...") | We could not confirm that this was sent. Check your internet. Then look at the conversation before you send it again. |
| ASK_WORDS.takeBackFailed | (new, was "Could not send. Check your internet ...") | We could not take your question back. Try again in a moment. |
| TALK_WORDS.failedRead | Could not load your messages. Check your internet and pull down to try again. | Could not load your messages. Pull down to try again. |
| ASK_WORDS.failedRead | Could not load your questions. Check your internet and pull down to try again. | Could not load your questions. Pull down to try again. |
| GYM_REPORT_WORDS.failed, PLAN_REQUEST_WORDS.failed | Couldn't send it. Check your internet and try again. | Couldn't send it. Try again in a moment. If it still does not work, tell the desk. |
| MATE_WORDS.failed | Couldn't load their workouts. Check your internet and try again. | Couldn't load their workouts. Try again in a moment. |
| checkProblemWords, findProblemWords, signInFindWords 'NO_ANSWER' | (new) | MettleUp did not answer. Try again in a few minutes. |
| FEEDBACK_WORDS.intro | Ask a question and get an answer at once. Or tell us what works, what is hard, or what you want next. Tap Speak and talk, or type. | Ask a question. You often get an answer in a few seconds. If not, the MettleUp team replies under "Your questions". Or tell us what works, what is hard, or what you want next. Tap Speak and talk, or type. |
| FEEDBACK_WORDS.sentNoAnswer | (new, was "Thanks! We read every message.") | Thanks! We read every message. When we reply, you see it under "Your questions". |
| FEEDBACK_WORDS.serverTrouble | (new, was "Couldn't send. Check your internet ...") | MettleUp has a problem right now. Your message is still here. Try again in a few minutes. |
| PAY_WORDS.orderNoAnswer | (new) | We could not open the payment just now. Try again in a few minutes, or pay at the desk. |
| PAY_WORDS.orderOffline | (new) | No internet. Connect and try again, or pay at the desk. |
| PAY_WORDS.orderAskDesk | (new) | Ask the desk about this order. |
| whyWords `off` in muscleBalance.ts | You can turn these suggestions off in Settings → "Muscle tips". | You can turn these suggestions off in Settings → "More workout choices" → "Muscle tips". |
| routinesAheadText, Hevy | After your workouts come in, we build your routines from the workouts you repeat most. | After your workouts come in, we build routines from the workouts that have their own name and that you did 3 times or more. |
| routinesAheadText, Strong | Strong doesn’t export saved routines. After your workouts come in, we build your routines from the workouts you repeat most. | Strong doesn’t export saved routines. After your workouts come in, we build routines from the workouts that have their own name and that you did 3 times or more. |
| NO_ROUTINES_BUILT in importFlowWords.ts | (new) | We made no routines. We make one from a workout that has its own name and was done 3 times or more. You can make one on the Workout tab. |
| badgeHowTo day_5000, day_10000 | Lift {n} in one workout. Every set's weight × reps is added up. | Lift {n} in one workout. Each set counts as weight × reps. Warm-up sets do not count. |
| badgeHowTo early_5 | Start 5 workouts before 7 in the morning. | Start 5 workouts between 4 and 7 in the morning. |
| Home Upper / Lower | Body weight and a pull-up bar. Pull-ups, push-ups and single-leg work, four days a week. | Body weight, a pull-up bar, a low bar for rows and a sturdy chair. Pull-ups, push-ups and single-leg work, four days a week. |
| Calisthenics | Hard body-weight skills with a pull-up bar and two sturdy chairs for dips. The three days rotate. | Hard body-weight skills with a pull-up bar, a low bar for rows and two sturdy chairs for dips. Four days a week: Pull, Push and Legs take turns. |
| machineStepLine in pounds, 2.5 kg / 5 kg | Your gym's machines and cables go up 2.5 kg at a time. / 5 kg | In pounds, the + and − buttons and the warm-up sets use steps of 5 lb on machines and cables. / 10 lb |
| MACHINE_STEP_WHY_POUNDS | (new, was MACHINE_STEP_WHY) | In pounds, 2.5 kg counts as 5 lb and 5 kg counts as 10 lb for the + and − buttons and the warm-up sets. The suggested weights follow the weights you log. Barbells and dumbbells keep their own steps. |
| CARD_WORDS.skip in firstRoutine.ts | Skip for now | Skip |
| SCREEN_CRASH_UNSAVED | (new, was "Your workout is safe.") | Your newest sets may not be saved yet. Tap "Try again" and keep the app open. |
| BootErrorScreen, one file | (the line of today) | Keep this file somewhere safe. If you need help, write to contact@mettleup.fit. Send the file only if MettleUp asks you for it. |
| BootErrorScreen, two files | (the line of today) | Keep both files together, with the same names. If you need help, write to contact@mettleup.fit. Send the files only if MettleUp asks you for them. |
| RestoredUntidyError | Restored. Your history is back on this phone, but one small tidy-up step didn’t finish. Tap Restore again to finish it. | Restored. Your history is back on this phone, but one small last step didn’t finish. Close MettleUp and open it again to finish it. |
| DRIVE_SIGN_IN_AGAIN | Google Drive needs you to sign in again. Tap Unlink Google, then Link Google Drive. | Google Drive needs you to sign in again. Go to Settings → "Backup and restore". Tap "Unlink Google Drive", then "Find my Drive backup". |
| DRIVE_NOT_IN_THIS_VERSION, its end | ..., and tell your gym. | ..., and tell us in Settings → "Help and feedback". |
| DRIVE_SIGN_IN_AGAIN_WELCOME | (new, was DRIVE_SIGN_IN_AGAIN) | Sign in with Google again, and we look for your backup. |
| DRIVE_NOT_IN_THIS_VERSION_WELCOME | (new, was DRIVE_NOT_IN_THIS_VERSION) | Google Drive does not work in this version of MettleUp. For help with your backup, write to contact@mettleup.fit. |
| copyFailureWords 'offline' | No internet right now. Your workouts are safe on this phone. Try again when you are online. | Could not reach MettleUp. Your workouts are safe on this phone. Check your internet, or try again in a few minutes. |
| bringBackFailureWords 'offline' | (new, was the line above) | Could not reach MettleUp to bring your workouts back. Check your internet, or try again in a few minutes. |
| ACCOUNT_WORDS.bringBackFailed | (new, was the line above) | Could not bring your workouts back. Try again in a few minutes. |

member-words: each line was read as a member on a phone. The Gemini step was skipped (no credit).

## Phone flows that read an old word

| Flow in apps/mobile/qa | Line | Change |
|---|---|---|
| uat-b3.yaml | 8 | the new start-up line |
| uat-rel-10-r319.yaml | 130 | the new Strong line |
| uat-rel-r482-a-add.yaml, uat-rel-r482-d-swap.yaml | 76, 87 | none: the pattern "Settings.*Muscle tips" still fits |
| ios-r866-verify.yaml, ios-r917-join.yaml | 73, 157 | add an assertNotVisible for the new "MettleUp did not answer" line beside the old one |
| uat-rel-f79-pay.yaml, xj-8-pay.yaml | | none: the Plan card gets no new line |
| uat-rel-1-seed.yaml | 150 | none: routinesOfferText stays |
| uat-1a-more.yaml, uat-r1014-declined.yaml | 205, 87, 97 | none: "No internet. As of ..." is another line |

## Impact map

| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| talkErrorWords, askErrorWords, askFail | Message your gym, the unread count, the pretend gym of test builds | still works: refusals on Message your gym; still works: the unread count on the Gym tab | test/shop/gymTalk.test.ts, askTrainer.test.ts, r505AskPlan.test.ts |
| CheckProblem, findProblemWords | Welcome, Find my gym, verify page, Settings, Backup and restore (PhoneBackup.tsx) | still works: Find my gym on the Welcome and the verify page with no internet; still works: a number for the backup in Settings, Backup and restore, with no internet | test/shop/findGym.test.ts, qa/ios-r917-join.yaml |
| feedback.ts | Help page, floating help button, watch log | still works: typed text stays on the Help page, in the floating help button and on Message your gym | test/lib/feedback.test.ts, r695NoWatchLog.test.ts, r862AppleReview.test.ts |
| memberPayApi.ts | Plan card, My orders, Renew my plan | still works: the Plan card when payments are off; still works: a paid order stays paid | test/shop/memberPay.test.ts, renewPay.test.ts, qa/uat-rel-f79-pay.yaml, qa/xj-8-pay.yaml |
| ensureNoticeChannel | Gym news, replies, push while the app is closed | still works: the member's own choice for the kind; still works: Gym news, replies and push while the app is closed | test/shop/noticeAlertWords.test.ts, noticeAlertsRun.test.ts, qa/uat-r1136-alerts.yaml |
| upNextCard | Workout tab, 20 flows that read "Workout in progress" (the title stays) | still works: a workout from today | the upNext tests, qa/uat-f4.yaml |
| apartText | Compare page, shared before and after picture | still works: photos less than a year apart on the Compare page | test/tracker/f146Share.test.ts, phase3Progress.test.ts |
| Widgets.kt gym() | the Android home-screen widget | still works: a fresh reading on the gym widget | new GymReadingTest.kt |
| copyFailureWords, copyStatusLine | Settings, Backup and restore; Delete my account; the welcome after a sign-in | still works: Delete my account while our server fails; still works: the line under the account in Settings, Backup and restore; still works: the welcome after a sign-in that brings the workouts back | test/cloud/accountWords.test.ts, cloudCopy.test.ts |
| WelcomeGoogle | the welcome on Android | still works: a Drive restore on the welcome that fails for another reason | test/cloud/backupWords.test.ts |
| ScreenCrashFallback | every screen, the root error page | still works: a screen fails and all is saved | test/components/screenErrorBoundary.test.ts |
| parseRoutineFile | shared routine files, gym plans, workout of the day | still works: files for older apps | test/tracker/phase4Plans.test.ts, test/shop/gymPlans.test.ts |
| MachineStepCard | Settings, Plates and bars | still works: machine steps in kilograms in Settings, Plates and bars | qa/uat-rel-f194-b-steps.yaml |
| firstRoutine words | Workout tab of a new member | still works: the Workout tab of a new member | test/tracker/firstRoutine.test.ts |

## Who sees what

| Role or state | Sees | Can do |
|---|---|---|
| Member, online, a server fails | "did not answer" or "could not confirm", and the next step | Try again, ask the desk |
| Member that the gym removed | "This phone is no longer joined to the gym." | Join again with the code |
| Member, no internet | "Check your internet" | Connect, try again |
| Member with no gym | Help, badges, programs, dates | As today |
| Owner, staff, trainer, HQ | No change | No change |

## Other side

| Action | Who must know | What their screen shows | How they are told | How fast |
|---|---|---|---|---|
| Send a new message or a question again after "did not answer" | the gym | one message (once-only id), one question (one open question at a time) | the bell, as today | as today |
| Write back again after "could not confirm" | the gym | one reply when she looks first; two when she does not and the first one had arrived | the bell, as today | as today |

## Source of truth and refresh

- Payments: the pay server. Read on focus, after a return from a UPI app, each 30 seconds on My orders, and on each tap on "Pay for this order". Never from a saved copy: a fee that stays after a failed read is from this visit, and the next good read replaces it.
- The conversation: the gym server. Read on focus, on a pull, and by itself after "Write back" got no answer.
- Save state: saveProblemStore. The start day: the active workout store.
- Android and iPhone: one code. Differences: the kind of alert (Android only), the line under "Messages from my gym" (the iPhone's Settings show that switch only after iphone-gym-alerts), the widget (Android only; there is no iPhone gym widget), the Drive lines (Android only).
- Older apps: they keep their words. No server or database change, so nothing else to do for them.
