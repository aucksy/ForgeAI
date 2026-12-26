# Critic review

The code review (another fresh helper, 26 Dec 2026) stands at the end.

A fresh goldfish-critic, 26 Dec 2026, by reading the plan and the code. 15 findings.

| # | Grade | Finding | Answer |
|---|---|---|---|
| 1 | A | "Continue without a gym" opened the gym whose code she just typed | YES. The button clears the code and a lookup that still runs (D3) |
| 2 | A | after a gym-link sign-in whose copy failed, "Not your gym?" led back to the sign-in page | YES. The page lets go when it goes away (D1) |
| 3 | B | a gym code that came during the sign-in was overruled by the setup questions | YES. The steps start only through stepsNow (D1) |
| 4 | B | "Not your gym?" then Back lost her gym and her name | YES (D3) |
| 5 | B | the wait had no words and no exit | PARTLY. Words after 15 seconds. No exit button while it runs: each call ends after 20 seconds and then "Continue without waiting" shows; an exit during the bring-back would let two set-ups run at the same time |
| 6 | B | an app closed during the wait started the setup questions | YES, for Google and Apple accounts (D1) |
| 7 | B | a signed-in member was told to sign in later | YES (D1) |
| 8 | B | the slow-server words did not show on a search | YES for the search. The join's own line "We could not verify your number. Please try again." names no reason, so it stays |
| 9 | B | "No internet" on a Wi-Fi with a login page | NO. There she has no internet, so the line is true; the next tap reads again |
| 10 | C | the second gym's button is silent for some seconds while the first join saves | NO. A join on its way is never stopped; it ends in seconds |
| 11 | C | in welcome-back mode "Continue without a gym" kept the old gym | YES (D3) |
| 12 | C | the "verified" card shows before the membership is read | NO. Her number is verified at that moment; the second line comes with the read |
| 13 | C | after a failed search the button names WhatsApp but opens none | NO. Three lines on the page name this button; the line about WhatsApp under it goes away |
| 14 | C | the front desk words also show in Settings | YES. Settings has the words without the desk; its offline line goes by itself too |
| 15 | C | two specs would disagree | YES. The two lines of join-one-journey are changed in the same commit |

# Code review

A fresh helper, 26 Dec 2026, read the whole change and ran 93 small test files. No crash, no trap. 6 findings.

| # | Grade | Finding | Answer |
|---|---|---|---|
| 1 | A | onboardingNight.test.ts expected the old start of the setup steps | YES, changed |
| 2 | B | the new check in uat-verify-tap-answers could pass with the offline card in front | YES. The button must show first |
| 3 | C | a kept check could replace the name that she types | YES (find-gym.tsx) |
| 4 | C | the offline line can go while the server is still out of reach | NO. The next tap says the reason again |
| 5 | C | "Not your gym?" before the copy came skips "Welcome back" | NO, on purpose; it stands in tasks.md |
| 6 | C | the icon offer waits a moment again at each return to a tab (iPhone) | NO. Nobody sees it |

# Second code review: the slow sign-in

A fresh helper, 26 Dec 2026, read the weak-signal repairs. No grade A.

| # | Grade | Finding | Answer |
|---|---|---|---|
| 1 | B | the end of 30 seconds stops at the headers of the answer; its text can still hang | YES. The clock goes on after the headers |
| 2 | B | iPhone: the save of Apple's name in the middle of the sign-in had no end | YES, 10 seconds |
| 3 | C | after an ended first try, Apple gives no name again | YES. The name is kept before the request |
| 4 | C | the WhatsApp sign-in request had no end | YES, 30 seconds |
| 5 | C | a returning member who answers the setup questions before the late sign-in: her new answers can replace the kept ones | Next release, a row of its own; it is older than this change |

# Third review: the whole join path

A fresh reader, 26 Dec 2026, read the join path as a store build runs it. No must-fix.

| # | Finding | Answer |
|---|---|---|
| M1 | "Welcome back" and the phone number page still threw a good proof away after a failed search | YES |
| M2 | "Try again" with no internet said nothing | YES |
| M3 | a new member read about "your workouts" that she never had | YES, new words |
| M4 | after a closed app "Find your gym" did not open by itself on Android | YES |

# First-time reader: the pictures

A fresh reader, 26 Dec 2026, looked at the 18 pictures of the try-out (Android and iPhone) as a member in her first week. 23 points. It did not know the steps of the test.

| # | Point | Answer |
|---|---|---|
| 1 | the note names the gym after "Continue without a gym" | NO. That picture comes from another walk: she tapped "Verify later" on the join page of this gym, so the note is right |
| 2 | "Get coaching" is off on the terms page and on one page after it | NO. Two gyms: the terms page shows her choice at her present gym; the join page of another gym starts with its own switches, in view before the button |
| 3 | the terms page lists no changes | The words of that page did not change here. A list "What changed" is planned with the next notice |
| 4 | the join page has a shorter line about the number than "Find my gym" | NO. Decided (join-one-journey, D22): this gym has her number on its list already. "Find my gym" can end at a gym that she joins new |
| 5 | "Continue without waiting" does not say what happens with her workouts | They come in by themselves, and a line under the link now says so (card R-1299) |
| 6 | "You are signed in" stands on the sign-in page | True, and "Continue without waiting" goes on. On iPhone the line now names Apple's button (card R-1299) |
| 7 | Android: the second button of the switch page is cut by the edge | NO. The page scrolls, and the edge of the button shows that it goes on |
| 8 to 23 | small points of layout and wording on pages that this change did not draw new | Read; no wrong word and no page with no way on. The made-up answer line of 23 exists only in a test build |
