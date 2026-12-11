# Onboarding journey audit, 12 Dec 2026

Asked by the owner (11 Dec 2026, night): "My concern primarily is for user onboarding and for them to be able to
start creating routines and start tracking their workouts... any issue that you think will impact the new users or a
new gym on the admin panel." Read-and-test only: no app code changed, no change cards opened.

The fix queue (docs/system-map/FIX-QUEUE.json) ranks by how often members meet a problem, so one-time first-run
problems sink low. This audit re-ranks by one question: **does it stop a new person reaching their first logged
workout, or a new gym reaching its first member?**

## Evidence used

| Source | Run | Artifact (range-read, not downloaded whole) |
|---|---|---|
| Android QA, release 0.83.0, default phone | 48728160545 | qa-out 16513916257 |
| Android QA, release 0.83.0, owner phone | 48728182244 | (same flows, owner profile) |
| Cross-role journeys | 48728208510 | qa-journeys 16496510249 |
| iPhone simulator | 48728215435 | iphone-screens 16500469936 |
| Admin panel browser tests (main 79cc5931a) | 48803795616 | dashboard-uat-pictures 16535756380 |
| PROBE: fresh member, no gym, no demo, own first routine -> first workout -> History | see section 5 | probe/onboarding-first-routine (never lands) |

Picture paths below are paths inside those artifacts (Android: `<part>/uat-release/<name>`; admin: flat names).

## 1. Journey A: new member, no gym

| Step | What the person sees (picture) | What blocks or confuses | Fix-queue key |
|---|---|---|---|
| Install, first screen | Big orange **"Join my gym"**, then a small link "Used MettleUp before? Bring back your workouts", then "Other ways to start" (2-gym-backup/uat-release/rel-look-light-welcome-1.png; iPhone ios-02-welcome.png) | A person with no gym sees only gym words. The way in for them is the smallest link on the page. | NEW (N1) |
| Other ways to start | 18+ tick, "Continue with Google", "Bring workouts", "Use without an account", "Load demo data instead" (5-uat-b/uat-release/rel-704-08-other-ways.png) | Google is greyed until the 18+ box is ticked; five choices at once. Workable, but the ask comes before any value. | NEW (N2), F263 (idea) |
| Sign up with WhatsApp | Only reachable through "Used MettleUp before? Bring back your workouts": the words say it is for returning people. Screen reads "If your gym uses MettleUp...", "Your first name, as your gym has it", and three gym switches (trainers, how busy, gym news) (5-uat-b/uat-release/rel-f203-3-phone-screen.png) | A no-gym person signing up by phone is told about a gym on every line. | NEW (N3), F256 |
| WhatsApp check | "Checking your number" then "We have not got your message yet" with "Open WhatsApp again" (5-uat-b/uat-release/rel-r658-3-checking.png, rel-r658-4-slow.png) | Works. Two buttons at once and a faint waiting line. | R-876 |
| Number not at any gym | "We did not find your number at a gym on MettleUp" + "Set up the app" / "Try another number" (5-uat-b/uat-release/rel-f203-5-not-found.png) | Reads like a failure to a person who never had a gym; they did nothing wrong. | NEW (N3) |
| Set-up questions | "Kilograms or pounds?" step 1 of 3, then experience (5-uat-b/uat-release/rel-f203-8-name-not-asked.png) | Fine. Name asked with no reason when there is no gym. | O-16, O-17 |
| Google sign-up | Not photographable in the cloud (no Google account on the emulator or simulator). | Unproven end to end; only the 18+ gate is tested (part uage). | NEW (N4: no cloud proof) |
| Workout tab, first open | Four cards stack before the first action: "We set you up as New to lifting", "Coming from Hevy or Strong?", "Start empty workout", then "Make your first routine" with its button half under the bottom bar and Help bubble (5-uat-b/uat-release/rel-f203-12-straight-in-workout.png) | The one thing a new person must do (make a routine) is the fourth card and below the fold on his phone size. | NEW (N5), R-934 |
| Make first routine | Four-step guide (folder, name, pick exercises, save). Photographed only by the probe (section 5). | See section 5. | F260 (guided tours) |
| Routine limit | Basic keeps 4 own routines, then "You have 6 routines of your own" pop-up (2-gym-backup/uat-release/rel-r721-02-limit-popup.png) | Not met on day one (needs 5+ routines). Cosmetic for onboarding. | R-721 (shipped) |
| First workout | Empty workout: "Add your first exercise" (0-canary .../rel-r444-12-start-blank.png); own first workout shows "Your first workout", no Last time (4-workout/uat-release/rel-90-first-workout-no-last-time.png) | Fine. | none |
| See it in History | Finish -> "View history" opens the workout (4-workout/uat-release/rel-r673-c9-view-history.png) | Fine with a seeded history; the probe checks it with one workout. | none |
| Backup nudge | "Your workouts are not saved in a MettleUp account yet" card on the Workout tab for no-account people (1-history-routines/redesign/r-01-workout-top.png) | Right message, but it is one more card above Routines on day one. | R-942 (in progress) |

## 2. Journey B: new member who scans a gym's QR

| Step | What the person sees (picture) | What blocks or confuses | Fix-queue key |
|---|---|---|---|
| Scan the poster / tap the link, no app yet | Gym's link page "Join Shakti Gym on MettleUp" + "Join in the app", "Get it on Google Play" (admin r866-new-2-no-app-android.png; r911-link-android-en.png) | Fine on Android. iPhone: "coming soon" (app not on the App Store). | D-91, F273 |
| Fresh install after the link | Opens on "Join <gym>" first (2-gym-backup/uat-release/rel-r917-a-1-join-first.png; iPhone ios-80-link-opens-fresh-app.png) | Three optional switches ON by default, 18+ box to tick, Join button at the bottom (below the fold at large text). A stale link no longer hijacks the welcome (rel-r917-r966-stale-1-welcome.png). | R-917, R-966 (both in progress, in 0.83) |
| Verify | "Verify your gym membership", one number box, "Verify with WhatsApp", "Verify later" (rel-r917-a-3-verify.png) | Clear. A typo shows "Type your 10-digit mobile number" (rel-r917-c-2-no-number.png). | R-876 |
| Number found | "Opening QA Test Gym..." then the **Gym tab**, My membership card (rel-r917-a-4-opening.png, rel-r917-a-5-gym-tab.png) | Lands on the Gym tab, not the Workout tab. No "start today's workout" anywhere on it. The person who came to train has to find the Workout tab. | NEW (N6) |
| Number not on the list | "Your number is not on the list", "Become a member", "Call the front desk", "Skip for now" (rel-r917-d-4-not-on-list.png) | Clear. "Become a member" opens the browser; on the cloud phone that is Chrome's own first-run screen (rel-r917-d-950a-join-page.png), a test-phone effect, not a real-phone one. | R-950 (in progress) |
| After Skip | Units step, then Workout tab with "Make your first routine" visible (rel-r917-d-7-setup-units.png, rel-r917-d-8-workout.png); Gym tab keeps "Verify your membership" (rel-r917-d-9-gym-tab-verify.png) | Good. | none |
| Start the gym's plan | No picture of a member starting a gym-made workout plan on day one: the joined Workout tab shows only "Make your first routine". If the gym has not assigned a plan, a gym member's first screen is the same as a stranger's. | NEW (N7: no flow; and no "your gym's plans" entry for a member with none assigned) |
| Typed gym code wrong | "We couldn't find this gym" + Scan / Type a code (2-gym-backup/invite/inv-06-unknown-code.png) | Clear. | none |
| Camera missing | "The camera isn't working on this phone, so type your gym's code below instead" (5-uat-b/uat-release/rel-r878-e1-welcome-no-camera.png) | Clear. | R-881 |
| Connect later from Settings | "Connect your gym: Keep every MettleUp Plus feature after your free month" (5-uat-b/uat-release/rel-r782-a1-connect-top.png) | Sells Plus instead of saying what joining the gym does. | NEW (N8) |
| Terms screen vs join pop-up | (owner's own find) the new-terms screen gets pushed away by the "join another gym" pop-up | Can trap a new person between two full screens. | F348, C-69 |

## 3. Journey C: new gym owner

| Step | What the owner sees (picture) | What blocks or confuses | Fix-queue key |
|---|---|---|---|
| Owner site | "Members stay longer when they see progress", "Start free for 3 months", "See the demo gym", call-back box (gyms-page-phone.png) | Clear. | C-78 (in-person setup with no area limit) |
| Sign up | One form: gym name, your name, mobile, WhatsApp code, 6-digit PIN twice (f187-phone-signup-code.png, r447-phone-setup-full.png) | Long but one page. PIN rules differ between set, change and sign-in. | C-55, C-98 |
| First open (Today) | Gym name, 4 quick buttons, then "Install the admin app on this computer" / "Put the admin app on your phone", then the gym code card (f187-phone-signup-done.png, r446-new-gym-today-no-dots.png) | **The set-up checklist is not on Today.** It lives under More. The first thing a new owner is asked is to install an app. | NEW (N9) |
| Set-up steps | "Set up your gym, 0 of 9 done": plans, members, logo, phone, staff, timings, join online, poster... (r526-phone-setup.png) | Nine steps, all equal weight; nothing says which two get the first member in. Ticks are kept in the browser, so a second device shows 0 of 9 again. | A-63, NEW (N10) |
| Add plans | Plans page with "+ Add plan" (r540-phone-07-plans.png) | Fine. Public page shows at most 12 plans. A free plan still offers online pay of zero rupees. | F332, D-82 |
| Add / import members | Empty "No members yet" with Add member and Import from Excel (r450-phone-members-empty.png); import rules page (r450-phone-import.png) | Import reads a plan's length from the first number in its name; it does not record what it changed; some add paths never ask birthday. | C-15, A-24, D-59 |
| Share the join QR | Poster with QR and "Print poster" / "Download picture", the gym's join link (r866-iphone-se-4-poster.png, r449-phone-demo-invite-qr.png) | Clear. The join code alone is enough to join and has no wrong-try limit. | A-61 |
| First member joins | Member self-join page (selfjoin-page-1..6), desk sees "Today" card (phone-selfjoin-panel-1-today-card.png), journeys XJ4/XJ5 (qa-journeys) | Works in tests. Welcome WhatsApp to a new owner has no admin-app address. | C-89, R-978 (in progress) |

## 4. Onboarding-first ranking

Order = how badly it stops a new person reaching a first logged workout, or a new gym reaching its first member.
**blocks** = some people stop here; **confuses** = they get through but may give up or take a wrong turn;
**cosmetic** = noticed, does not stop anyone.

### New member

| # | Item | Mark | What the person sees | Key |
|---|---|---|---|---|
| 1 | No-gym person has no clear first button | confuses (high) | Welcome's only big button is "Join my gym"; their way in is the smallest link. | NEW N1 |
| 2 | First routine is the 4th card, half under the bottom bar | confuses (high) | Workout tab opens on "New to lifting", "Coming from Hevy?", "Start empty workout"; "Make a routine" is below the fold. | NEW N5, R-934 |
| 3 | Terms screen pushed away by the join pop-up | blocks | Two full screens fight; the new person can be stuck. | F348, C-69 |
| 4 | Same person becomes two records (reinstall, second sign-in) | blocks (later: workouts look lost) | A reinstall or Google + phone shows an empty app or a duplicate at the gym. | D-17, R-914 |
| 5 | WhatsApp sign-up hidden behind "Used MettleUp before?" and worded for gym members | confuses | Phone sign-up reads as returning-user only; "not found at a gym" looks like an error. | NEW N3, F256 |
| 6 | QR joiner lands on the Gym tab, not the Workout tab | confuses | After "Opening <gym>" they see their membership, not a way to train. | NEW N6 |
| 7 | iPhone: the old sign-in took more than 15 s with no answer | blocks (iPhone) | Tapping "Used MettleUp before?" on iPhone shows nothing. | F335 |
| 8 | Gym member with no assigned plan gets nothing from the gym on day one | confuses | Joined, but the Workout tab is the same as a stranger's. | NEW N7 |
| 9 | Google sign-up has no end-to-end proof in the cloud | blocks if broken, unknown | Untested past the 18+ gate. | NEW N4 |
| 9b | The first-routine guide and an empty-app first workout have no cloud flow | blocks if broken, unknown | "Make a routine" is never tapped by any test. | NEW N11 |
| 10 | 'Not now', 'Skip' and close hide cards for good | confuses | Skip on "Make your first routine" hides it forever with no way back. | C-32 |
| 11 | WhatsApp verify: two buttons, faint dot, no word when the check fails | confuses | | R-876 |
| 12 | Invite link on iPhone does not keep the gym | blocks (iPhone) | iPhone people lose the gym after install. | D-91 |
| 13 | Linking a number-found member to the gym list is not retried | confuses | Member waits for a QR check-in to show as linked. | D-69 |
| 14 | New-member guess from install/join dates | confuses | Old members treated as new and the other way round. | D-50 |
| 15 | Connect-your-gym screen sells Plus | cosmetic | "Keep every MettleUp Plus feature" instead of what joining does. | NEW N8 |
| 16 | Name asked with no reason; one name box | cosmetic | | O-16, O-17 |
| 17 | Splash blends with gym logo; two logos at launch | cosmetic | | F261, F262 |
| 18 | Five choices under "Other ways to start", Google greyed until the tick | cosmetic | | NEW N2, F263 |

### New gym

| # | Item | Mark | What the owner sees | Key |
|---|---|---|---|---|
| 1 | Set-up checklist is not on Today | confuses (high) | First open asks to install the admin app; the 9 steps hide under More. | NEW N9 |
| 2 | Nine set-up steps, no "do these 2 first"; ticks kept per browser | confuses | "0 of 9 done", and 0 again on the phone after doing it on the computer. | NEW N10, A-63 |
| 3 | Import guesses plan length from the plan's name and keeps no change record | blocks (wrong end dates on day one) | Imported "Gold 2024" plans get odd lengths. | C-15, A-24 |
| 4 | Gym join code is the only key, public, no wrong-try limit | blocks (strangers join) | | A-61 |
| 5 | Welcome message to a new owner has no admin-app address | confuses | WhatsApp welcome, no link to sign in again. | C-89 |
| 6 | Free plan offers online pay of zero rupees | confuses | | D-82 |
| 7 | Public gym page shows only 12 plans | confuses | | F332 |
| 8 | PIN rules differ between set, change and sign-in | confuses | | C-55, C-98 |
| 9 | Some add-member paths never ask birthday | cosmetic | | D-59 |
| 10 | In-person setup offered with no area limit | cosmetic | | C-78 |

## 5. Probe: fresh member, no gym, no demo, own first routine -> first workout -> History

**Not run.** The probe flow (a fresh install that skips the gym, uses the app without an account, makes its first
routine through "Make a routine", logs one set, finishes, opens Profile) was written on probe/onboarding-first-routine,
but the push guard (scripts/ci/card_check.py) refuses any commit that changes an app file, test flows included,
without a change card, and tonight's brief says no change cards. The guard was not bypassed, so the branch was never
pushed and no cloud run started.

What this leaves unproven, and is itself a finding:

- **N11: the four-step "Make your first routine" guide has no cloud flow at all.** No Android or iPhone flow ever taps
  "Make a routine" (searched every flow and both artifacts: the only picture is the card itself,
  2-gym-backup/uat-release/rel-r917-d-8-workout.png). Every routine and workout flow starts from the demo data
  (gate-demo.yaml) or a seeded history. So the single most important step for a new member is covered only by unit
  tests of its rules (next is greyed until a folder name, a routine name and one exercise; save asks the Basic
  limit first; a failed save shows an error line, not a silent stop). Code reading found no blocker.
- The same journey with an EMPTY app (no demo, no history) from first set to History has no flow either; the closest
  are rel-90-first-workout-no-last-time (after demo data) and rel-r673-c9-view-history (seeded history).

To run it: open a test-only card (or give the probe branch a card id), push the probe flow, then
`python scripts/ci/qa_dispatch.py --ref probe/onboarding-first-routine --only utour --profile owner` (about 30 min).

## Notes for the morning

- Nothing here is a change card. The owner picks; each NEW item needs a card before any code.
- Items in progress for 0.83 that already help onboarding: R-917 (QR join first), R-966 (fresh install opens the
  normal welcome), R-950 (not on the list), R-942 (backup card), R-978 (one member form).
- Not covered by any cloud flow and worth a flow: Google sign-up end to end (N4), a gym member starting a gym-made
  plan on day one (N7).
