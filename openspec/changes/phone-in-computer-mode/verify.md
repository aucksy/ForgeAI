# Verify: phone-in-computer-mode (F480, R-1220)

Fresh verifier, 23 Dec 2026, on commit d4a7539ed. Each named test was opened and read.

Short names for the proof:

- **CI** = run 51362103406 (green, 91a81a3eb). Browser tests (`r911`, `r579` in apps/dashboard/e2e) ran in "journeys"; Worker and page tests in "panel".
- **list** = deploy/panel/appLink.test.mjs, "F480 every kind of phone x every gym link". Run here too: 29 of 29. Broken on purpose in a copy, it goes red and names the phone (4 ways: a kind with no answer, a link with no answer, a phone with the computer page, a page that asks only the browser's name).
- **pages** = deploy/panel/linkPages.test.mjs. Run here too: 28 of 28. Without the page watcher, "newer Chrome" goes red.
- **R2** = cloud phones, run 51344913397, pages of 7dd760d0a (the landed pages without the size repair). Android 9 / Chrome 69, Android 14 / Chrome 113, Android 16 / Chrome 133. Row names are those of its table.
- **R4** = cloud phones, run 51365825134, the landed pages exactly (no difference in the three pages or appLink.js).
- Test scanners: A opens other apps; B and C block them; I opens only intent addresses; J is I and answers a missing app with a plain Google Play link; L loads every address in its own page. "pc" = calls itself a computer.
- On Android 14 and 16 the phone often does not write the Google Play address down ("no" in the table). The gym code is read on Android 9, and in row store2-desktop-j on Android 16.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Android phone in computer mode opens the gym QR | r911 "R911-4 a phone in computer mode" (en, hinglish); list; R4 size-desktop-j, picture r4-new-left-old-right-android14 | PASS |
| 2 | The button opens the Google Play app with the gym | R4 size-desktop-j: Play app on Android 9 (gym code read) and 14; R2 store2-desktop-j on Android 16 with the code; r911 R911-4 checks the whole address | PASS |
| 3 | Android phone in computer mode opens the app link | r911 R911-4 (QR, App Store box and "soon" box hidden); R4 size-desktop-app: Play app on Android 9 and 14 | PASS |
| 4 | Android phone in computer mode opens the check-in poster | r911 R911-4 (same words and address as Android in normal mode, three steps); R4 size-desktop-c | PASS |
| 5 | iPhone or iPad in computer mode | r911 "who must not change": /j/, /app, and /j/ with the gym server down go to TestFlight; list rows iPhone and iPad; appLink.test "iphoneTarget: the App Store wins". A made-up iPhone, no real one | PASS |
| 6 | Android tablet, computer mode by default | list, row "Android tablet in computer mode"; pages "phoneKind", case "4 an Android chip and a finger" (800 wide). No cloud tablet | PASS |
| 7 | "Desktop site" is big enough to read | r911 "Desktop site is big enough to read" (link, app, checkin); pages, two "Desktop site" tests; R4 pictures of all three pages on Android 9 and 14, looked at: words and button have the phone's size, button on the screen. The red of Android 14 "new" is the measuring tool (it read the words, 0.29, not the button); in the picture the button fills the width | PASS |
| 8 | A scanner that opens other apps | R2 new-A-j: Play app with the gym code on Android 9, 14, 16; r911 "a scanner's own view" | PASS |
| 9 | A scanner that calls itself a computer | r911 "view-computer-name"; R2 new-Apc-j, new-Ipc-j, new-Jpc-j, new-Bpc-j, new-Cpc-j good. But new-Lpc-j: the page is replaced by an error on all 3 phones | NOT PROVEN (false for scanner L) |
| 10 | A scanner that blocks other apps | r911 "a scanner's own view"; pages "the gym link in a scanner" (help at 2500 ms, not at 2499); R2 new-B-j and new-C-j good (picture looked at). But new-L-j opens nothing and the page is replaced by "Webpage not available" on all 3 phones | NOT PROVEN (false for scanner L) |
| 11 | The app link in a scanner's own view | r911 "a scanner's own view", /app part; R2 new-A-app, new-Apc-app, new-I-app, new-J-app: Play app on 3 phones. (new-L-app: error page, see find 1) | PASS |
| 12 | A slow phone or a question on the screen | pages "slow app start", "Open with? answered at 1150 ms", "a long Open with?" are green, but they send a "lost focus" signal that a scanner's own view never sends (measured in run 51337929530). design.md, Known limits, itself says that Google Play can open on top there | NOT PROVEN (the test proves a case that does not happen in a scanner) |
| 13 | A page that never has the focus | pages "a page that never had the focus: every step and the help" (scanner and browser) | PASS |
| 14 | Check-in with the app in a scanner that opens only intent addresses | R2 installed-I-c, installed-Ipc-c, installed-J-c: MettleUp opens with the code on 3 phones; pages "the other taps" (no fallback, 600 ms) | PASS |
| 15 | Check-in poster in a scanner's own view | r911 "a scanner's own view", /c/ part; R2 new-A-c, new-B-c, new-C-c, new-I-c good. But new-L-c: error page; new-J-c: the scanner opens Google Play, not "Get the MettleUp app first" in front | NOT PROVEN (false for scanners L and J) |
| 16 | Google Play does not open from the check-in poster page | R2 new-B-c-then-download, new-C-c-then-download on 3 phones (picture looked at); r911, `#by-hand` after `#download` | PASS |
| 17 | No web address of Google Play in a scanner's own view | pages "a scanner's own view never points at the https address" (start, 2 taps, return); r911 `webPlay` empty | PASS |
| 18 | Old Chrome in normal mode opens the gym QR | appLink.test "F480 an old Chrome (under 100)" (69, 99, 100); r911 "an old Chrome in normal mode"; R2 new-scan-j and new-scan-app on Chrome 69: Play app after the tap | PASS |
| 19 | Samsung Internet with an old Chrome number | same appLink.test, "SamsungBrowser/14.2 Chrome/87"; list row | PASS |
| 20 | A newer phone skips the page | same appLink.test (100, 113, 133, Firefox, no number); R2 new-scan-j and new-scan-app on Chrome 113 and 133: 302 | PASS |
| 21 | Google Play did not open | r911 R911-4 (web link, by hand, code); pages "the other taps" (not at 1999 ms, yes at 2000 ms); scanner: no web link | PASS |
| 22 | Old phone that Google Play refuses | r911 R911-4, "Left after the tap and back": the front desk line; R2 new-desktop-j-back on 3 phones. Google Play's own refusal was not acted out | PASS |
| 23 | The member comes back to the page | r911 R911-4 (by hand hidden, code hidden, web link there); pages "slow app start, or left and back" | PASS |
| 24 | The member installs by hand | pages "tap failed, leave, come back"; r911 R911-4 | PASS |
| 25 | The gym code steps match the app | r911 R911-4 checks the page's words. The app's words read by hand: "Gym" (appTabs.ts), "Type a gym code" and "Next" (JoinGymCard.tsx). No test links the two: if the app's words change, nothing goes red | PASS |
| 26 | No Google Play and no gym server | r911 R911-4, gym server 503: code of the address and the by-hand line | PASS |
| 27 | No gym code before a tap | r911 R911-1 and R911-4 (`not.toContain('QA0002')`); pages "no gym code on the gym link page" | PASS |
| 28 | A visitor with no answer | list, broken on purpose here: a kind and a link with no answer both go red and are named | PASS |
| 29 | A phone that gets the computer page | list, broken on purpose here: red, "a phone may never have this answer", with the name | PASS |
| 30 | Still works: gym QR page on a computer | r911 R911-2 and "who must not change" (touch laptop); list row Chromebook | PASS |
| 31 | Still works: Android Chrome gym link goes to Google Play | appLink.test "R-1013 /j/<CODE> with the switch on" and "R-1080 F398 Android browser goes to Play"; R2 new-scan-j on Android 14 and 16 | PASS |
| 32 | Still works: wrong gym link | r911 R911-2 and "who must not change" (computer mode and computer); appLink.test "R-1080 F398 wrong code" (iPhone first to its app page) | PASS |
| 33 | Still works: gym server down | r911 R911-2 ("Try again" and the button's address) and R911-4 (computer mode, tap works) | PASS |
| 34 | Still works: app page on a computer | r579 R579-3 (QR, both stores); r911 R911-3 | PASS |
| 35 | Still works: app page on an iPhone | r579 R579-3, "iPhone app coming soon"; r911 R911-3 | PASS |
| 36 | Still works: check-in page on an iPhone | r911 R911-3 checks that the front desk card shows. Its title is not checked by a test; read by hand in checkin.html, not changed by this commit | PASS |
| 37 | Still works: check-in poster on Android, older app too | r911 R911-4, no query, `?try=old` (the older app is tried), `?noapp=1`; R911-3; R2 new-normal-c (MettleUp missing: goes on to `?try=old`, on Android 16 to `?noapp=1`), installed-normal-c (MettleUp opens) | PASS |
| 38 | Still works: language switch | r911 R911-1 (tap, reload, kept); R911-4 hinglish checks all new words; pages "one language at a time" (same keys) | PASS |
| 39 | Still works: online join page link | r911 R911-1 (`#become` to /m/QA0002; hidden when the gym is closed); list: /m/ is a page for everybody | PASS |
| 40 | Still works: panel news and help page | News: test/crm/whatsNew.test.ts (26 green), the commit only adds. Help: the sentence is in helpArticles.js, but no test reads it. Read both live after the panel deploy | after the go-live |

## Impact map (design.md)

| Touched part | Proof | Result |
|---|---|---|
| appLink.js appBoot | rows 34, 36; appLink.test "appBoot: what the pages are told" | PASS |
| join.html | rows 30 to 33 | PASS |
| get-app.html | row 35 | PASS |
| checkin.html | row 37 | PASS |
| Gym code help block (language switch) | row 38 | PASS |
| "Become a member" link | row 39 | PASS |
| whatsNew.ts, helpArticles.js | row 40 | after the go-live |

## Finds in the proof

1. A scanner that loads every address in its own page (L) shows "Webpage not available" after the tap, on /j/, /app and /c/, on all 3 phones. The spec says "never", and design.md, Known limits, does not name it. By the code it was the same before this change (the old button's address was loaded in the page too); not run on the old pages. How many real scanners do this is not known. Smallest fix: name it in Known limits and in the requirement's sentence.
2. The question case (row 12): the spec promises what Known limits takes back. Smallest fix: write "in a real browser" in the scenario.
3. With MettleUp installed, a scanner that opens only intent addresses gets Google Play from "Join in the app", not MettleUp (R2 installed-I-j, installed-Ipc-j, installed-J-j, 3 phones). No scenario says this; Known limits does not name it.

## Code review: keepPhoneSize and phoneSize

Lines are those of apps/dashboard/public/join.html; the same text is at get-app.html:251-270 and checkin.html:250-269. The numbers come from running the page's own function with made-up sizes; "suspected" = not seen on a phone.

| Question | Answer |
|---|---|
| Can it loop? | No. The size comes from the page's width, the window's height and the screen, and none of them depends on the zoom of `main`. The watcher runs once more and writes the same values |
| Cut a button off? | No. `min-height` is a least height, and `main` fills the width. A phone turned sideways can need a scroll, as in its own size |
| A normal phone | No change (412 of 412), except finds a and b |
| A tablet | 800 wide: no change. 600 wide: drawn 1.63 times bigger, so in its real size; wanted |
| An iPhone turned sideways | No change in its own size. In computer mode: none on 852 wide, 1.47 on the 667 wide iPhone SE; wanted |
| A real computer | No change: the factor is always 1 (line 313) |

| Find | Size | Line | Smallest fix |
|---|---|---|---|
| a. Turning a normal phone: if the page gets its new width before `screen.width` changes, the page is 2.2 times too big, and nothing measures again when `screen.width` changes. Suspected; no cloud phone was turned | Low | join.html:322 | Add `window.addEventListener('orientationchange', function () { setTimeout(fit, 300); });` |
| b. A browser that says its screen is 0 wide: the factor is endless, the zoom is refused, and `min-height` becomes 0, so the button on /j/ moves up. It still works | Low | join.html:313 | `var by = kind === 'computer' \|\| !(across > 0) ? 1 : wide / across;` |
| c. A person who set Chrome's page zoom to 50% gets the page in full size | Very low | join.html:314 | None |
| d. An iPhone in computer mode on /c/, zoomed in with two fingers: a later measure can take it for turned and make the page small again. Suspected | Very low | join.html:311 | None |

## Counts

40 scenarios: 35 PASS, 4 NOT PROVEN (9, 10, 12, 15), 1 after the go-live (40). 7 impact rows: 6 PASS, 1 after the go-live.

## After this verify (Websites chat, 23 Dec 2026, evening)

- Rows 9, 10, 12 and 15: the spec promised more than a page can do. The spec now names the limit (scanner L; a scanner that opens Google
  Play by itself; "Open with?" only in a real browser), and design.md, Known limits, names both kinds of scanner. The measured facts
  in the rows above do not change. For every other scanner in the runs the rows are good.
- The two low code finds (a turned phone, a screen width of 0) and the picture finds are repaired: tasks.md, part 8.
- Row 40 is read live after the panel deploy.

## Live, 23 Dec 2026 (panel deploy 22:20:57 IST, main 4d0f0f2b6, Worker version 9b9ecd3f)

Read from outside at 22:21:55 IST for gym code 3A9DE2. The main manager chat read the live pages too: passed. In the first minute 2 of 18 reads still gave the old page (22:21:15).

| Visitor | /j/ | /app | /c/ |
|---|---|---|---|
| Android Chrome | 302 to Google Play with the gym | 302 to Google Play | page |
| Android Chrome 83 | page (before: 302) | page (before: 302) | page |
| A phone maker's scanner view | page | page (before: 302) | page |
| Computer mode, or a computer | page | page | page |
| iPhone | 302 to TestFlight | 302 to TestFlight | page |
| iPhone in computer mode | page | page | page |

"Page" is the new page in all 14 cases. Row 40: the news line "Invite members: your gym's QR poster now opens Google Play on more Android phones" and its button show on What's new in the live panel (22:29 IST, Crispy Curves, a direct look by the owner's own sign-in): PASS. The help sentence went out in the same Worker; no live help answer was asked for.
