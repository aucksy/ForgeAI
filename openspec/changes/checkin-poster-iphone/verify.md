# Verify: checkin-poster-iphone (R-1239)

Fresh verifier (did not build it), 24 Dec 2026, 07:50 to 07:55 India time, on commit a1c6e3f30. Each named test was opened and read, and found green in the log.

Short names for the proof:

- **CI** = run 51485305965, commit 02765c2a0. Only docs/qa/fix-me.json differs from a1c6e3f30. All jobs are green. One browser test needed a second try (R861-2, not part of this change).
- **pages** = deploy/panel/linkPages.test.mjs. **browser** = apps/dashboard/e2e/r911-uat.spec.mjs, English and Hinglish.
- **pictures** = r911-checkin-*.png. Looked at: TestFlight (English), App Store (Hinglish), no address, computer, Android.
- **own run** = a small script of the verifier, run on 24 Dec 2026 against the real page with a made-up clock. It is not in the repo.

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | TestFlight | pages "R-1239 the check-in page on an iPhone"; browser "R911-3" (desk under the steps, nothing opens by itself); picture | PASS |
| 2 | The app is there already | pages and browser: the line shows; its words are in the picture | PASS |
| 3 | The gym server is slow | own run: at 9.999 seconds still waiting, at 10 seconds the card "Try again" shows. Its words name the front desk (read in the page). The test in the repo looks only at the time before | PASS |
| 4 | The App Store | pages "R-1239"; browser "R911-3"; picture | PASS |
| 5 | No place yet | pages "R-1239" (empty, none, two false addresses); picture | PASS |
| 6 | A computer | browser "R911-3"; picture | PASS |
| 7 | Still works: Android check-in page | browser "R911-3" and "R911-4 (F480) a phone in computer mode"; pages "R-911 the check-in page"; picture | PASS |
| 8 | Still works: gym link on an iPhone | pages "R-1239 an iPhone that scans the check-in poster": the gym link goes straight to TestFlight | PASS |

## Live later

| Look | What it proves |
|---|---|
| Task 2.1: the live page, read with an iPhone's name | The live server has the TestFlight address |
| Task 2.2: a real iPhone with the app scans the poster | The sentence "MettleUp then opens by itself" is true |

## Finds

1. Low, a gap in the tests, no bug: no test in the repo waits the 10 seconds of row 3. Smallest fix: move the made-up clock to 10 seconds in the R-1239 test.

## Counts

8 scenarios: 8 PASS, 0 NOT PROVEN, 0 LIVE LATER.

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- Gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), then c4df49c2 (16:31 IST).
- 21:15 IST: the check-in page of the test gym, asked for with the name of an iPhone, answers 200, says "device: ios" and holds our TestFlight address. With the name of an Android phone it says "device: android" and holds the Google Play address.
- Still open: task 2.2, a real iPhone with the app that scans the poster.
