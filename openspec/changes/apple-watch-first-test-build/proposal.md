# The first Apple Watch test build, only for Aakash (F318, F185, R-1275)

## Owner summary
**What you asked:** "And when can we put the iPhone app and the Apple Watch app in production?" (25 Dec 2026). The first step is a test build on your own watch. This plan makes everything ready, so that after your yes one start in the cloud is enough.

**All four questions are answered (25 Dec 2026): 1A, 2A, the account is the one of the iPhone app (simpleapps108), and there is no Apple Watch for the test. So the test build shows one thing: if Apple takes the watch app. The watch pages are proved on pretend watches in the cloud. The text below is what was asked.**

**Question 1, a second app name in your Apple account.** An Apple Watch app needs its own name in your Apple developer account, beside the name of the iPhone app. Apple signs no watch app without it. The name is `com.mettleup.app.watchkitapp`, and it shows there as "MettleUp Watch". Why now: the signing can then be tried one time, with nothing sent to anybody. The try also lets Apple make the signing papers (profiles, and a certificate if one is missing) for both apps, the watch app and the iPhone app.
- A: Yes, make it. It costs no money, and no member sees it. Take it as a name that stays in the account.
- B: No. Then there is no Apple Watch app.
- My pick: A.

**Question 2, one Apple Watch test build on TestFlight, only for you.** TestFlight is Apple's app for test versions. The build is the iPhone app with the watch app inside: the workout pages and the saving of sets, without heart rate, steps and the watch's own buzz. A new test group "Apple Watch test" gets it, with only you in it. Apple marks the build "internal only", so it can go to no other tester and not to the App Store. If the mark is missing, the build is switched off at once.
- A: Yes, send it to me (it needs the app name of question 1). When a normal iPhone update takes the watch app off your watch, the same test version may be sent to you again without a new question.
- B: Not yet. The build stays in the cloud, and we learn nothing from a real watch.
- My pick: A.

**Question 3, which Apple Account does your iPhone use for apps?** Apple sends the invitation to the test there, and only that account can install it. To see it: open the App Store on your iPhone and tap your picture at the top right; the address stands under your name. Tell me the address. It is kept only in a locked field of our cloud, never in our papers or logs. If it is not in our Apple team yet, I ask you before I add it.

**Question 4, which watchOS number does your Apple Watch show?** On the watch: Settings, General, About. MettleUp needs 11 or newer. If you have no Apple Watch, tell me who can test it.

| What | Before | After your answers |
|---|---|---|
| Your iPhone | The normal MettleUp | The newest MettleUp with the watch app inside, from TestFlight |
| Your Apple Watch | No MettleUp | The workout pages; a set that you log on the watch is ticked on the iPhone |
| Members, gyms, other testers | The normal app | Nothing changes |

**One thing to know.** You will also check the normal iPhone app that goes to Apple on 28 or 29 December. When you install it, the watch app goes away from your watch, and a set that the iPhone does not have yet goes with it. So: do the watch list first (about 10 minutes). Before you update, open MettleUp on the iPhone and wait until each set is ticked. After it I send you the watch build again.

**My view:** say A to both. The first answer alone already lets us try the signing, which is the part that nobody can be sure of. The second gives the answers that only a real arm can give.

**Cost:** no money. About 125 minutes of cloud Mac time when all goes well (estimate), 35 more for each repair. **Your time:** 5 minutes to install and about 10 for the list.

**Found on the way, for every iPhone version:** each iPhone build had the build number 1. Apple then refuses a second build of the same version, for example a small repair in the days of Apple's check. This change repairs that too, and it can go out before the watch part. You see nothing of it but the number.

**Not known yet:** if Apple makes the signing papers for the second app with our key; if other people stand in a test group that gets each build by itself; if the watch app leaves the watch at once with a normal update (expected).

## Mentor view
- **Right problem?** Yes. The cloud has no arm, no wet finger and no pocket. Each day without a real watch is a day in which a wrong page or a lost set stays hidden.
- **Better way that is taken:** sign first, send nothing. A refusal by Apple then costs one hour and not a planned evening.
- **Simpler way that is not taken:** a second workflow only for the watch. Two copies of the signing steps grow apart, and the one that members get is the one we must know. One input, off by default, keeps one road.
- **What we do not build:** a second app beside the normal one on the iPhone (Apple allows one app for each name, and the watch app belongs to the real one); a machine that updates his phone by itself; the stop that is needed only after the public release (it is prepared as `--stop`, used by R-1168, task 10.3).
- **Biggest risk:** the watch build harms the normal iPhone app that goes to Apple in the same days. Four ways were found where that could happen (design.md 2), each has a guard.
- **My recommendation:** build it now, start the signing try on the first yes, send the build when the pages have passed their own tests.

## Agreed-behaviour lock
| # | What was agreed | Where | Becomes |
|---|---|---|---|
| L1 | An iPhone build without the switch has nothing of the watch in it | `apple-watch-foundation`, R-1166 | still works: the normal iPhone upload |
| L2 | No Apple Health code in test version 1 | R-1168, his words come first for the question page | Scenario "what the build holds" |
| L3 | No upload without his yes to it; only to where he says | Global rule 10 | The Gate; requirement "Only Aakash gets it" |
| L4 | The watch app is part of MettleUp Plus | F56, R-461, R-730 | Not touched; line 0 of the list says what he sees when Plus is off |
| L5 | Files of the Mobile chat: the input `watch`, off as the default, may come into `ios-release.yml` (Mobile and the main manager, 25 Dec 2026, 07:45) | Message to this chat | design.md 4 |

## Scope
- **Roles:** Aakash only. **Surfaces:** the upload workflow, his TestFlight, his iPhone and his Apple Watch. Members, gyms, staff, trainers and HQ see nothing.
- **Platforms:** iPhone and Apple Watch. Android: nothing to do, the Wear OS app has its own test track.
- **Taken out of R-1168:** its tasks 1.1 to 1.4.
- **Not in this change:** any page or rule of the watch app (R-1166, R-1167), heart rate, steps and the buzz (R-1168), the public release.
- **Taken in from the Mobile chat (25 Dec 2026, 08:04):** the build number of every iPhone upload, their words: "after the Expo step write CFBundleVersion = the run number into the app's Info.plist (and into each extension the same number), and after the archive read it back and stop when it is not that number." design.md 2a; it can land alone.
- **Removed or hidden:** nothing.

## Gate
- Lane: Full (upload, his real workouts, Apple account)
- Chat: 15d0f29c-bfe3-42f5-9ab4-97ead0671adb
- Source: new work (F318, F185)
- Critic review: a fresh goldfish-critic, 25 Dec 2026: 18 points, 7 of them stopped the build; each one settled by the main chat and answered in review.md
- Preview: no: iPhone and Apple Watch work, the Preview app is Android only
- No new design: no screen changes
- Owner yes: "Once this is built and tested, let's start The Apple Watch app." (23 Dec 2026, 19:15 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- What it covers: building this switch, its guards and its tests. It does NOT cover the lines below.
- Question 1, answered A. Owner yes: "I'm good with all your recommendations for rest of the questions." (25 Dec 2026, 09:47 IST, typed in chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217, read in its record by the watch chat) It answers "Apple Watch test build. Apple needs a second app name in your account, and it stays there. Apple also makes the signing papers. A: I make both, then send one test build only to you, on 26 or 27 December." So `watch` = `try` may run.
- Question 2, answered A by the same words: ONE test build on TestFlight, only for him, when all tests are green. A second test build needs a new yes. `watch` = `upload` still waits for questions 3 and 4.
- Question 3, answered: "I do not have an Apple Watch. So you have to decide that yourself correctly. And your second question is actually more stupid. The iPhone mobile app is on Simple Apps 108 account. So why the Apple Watch be any different?" (25 Dec 2026, 10:44 IST, typed in the watch chat 15d0f29c-bfe3-42f5-9ab4-97ead0671adb). TestFlight account = the simpleapps108 account, the holder of the Apple developer account; it stands in the secret `TESTFLIGHT_EMAIL` since 25 Dec 2026, 10:44.
- Question 4, answered by the same words: he has no Apple Watch, and the watch chat decides. DECISION: (a) watchOS 11 stays the lowest version. (b) The one test build still goes to TestFlight, because only an upload shows if Apple takes a watch app from us. (c) The proof of the pages, the crown, the rest and the saving of sets is the pretend watch of 40 and 46 mm and the talk test of `apple-watch.yml`. (d) `real-watch.md` is not for him. (e) Before a public release the list of what is not proven says: "Nobody has tried the Apple Watch app on a real watch", with the buzz on the wrist, a wet finger, the pulse and a far iPhone named.
