# Verify: website-says-today (R-1237)

Fresh verifier, 24 Dec 2026, 05:20 IST, on commit 298ce97c1. Each named test was opened and read. Nothing of this plan is live yet.

Short names for the proof:

- **CI** = run 51460357725, on commit b65e07d1b. No page and no test of this plan changed after it.
- **words** = apps/dashboard/test/crm/accessWords.test.ts, part "R-1237": reads the real page files. 9 tests green.
- **G5** = apps/dashboard/e2e/gyms-site-uat.spec.mjs, 3 tests, a real browser 360 wide, English, then a tap on the language button, then Hindi. Green.
- Pictures looked at: r1237-owner-data-hi, r1237-member-saved-hi.

## Scenarios

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | Where the data is kept | words: both full sentences, English and Hindi, and the privacy notice says "in many countries, for 7 days"; G5 owner-data in both languages; the Hindi picture shows the tile. In full: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs; green in run 51501110120 | PASS |
| 2 | A member reads about the saved workouts | words: phone and MettleUp account, no "Google Drive" in the page; G5 member-tick and member-saved. In full: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs; green in run 51501110120 | PASS |
| 3 | A visitor on an iPhone | The words stand in the file two times (words), and `/app` sends an iPhone to TestFlight (appLink.test "R-1080 F398 /app on an iPhone", green). But the note is hidden in the page, and `member.js:60` shows it only on an iPhone. No test and no picture opens the page as an iPhone. Missing: one look with an iPhone's name, the note is visible, and its button goes to `/app` | NOT PROVEN |
| 4 | A new phone | words: "Sign in again on a new phone, and they come back."; G5 member-saved, English and Hindi; picture. In full: apps/dashboard/test/crm/accessWords.test.ts, apps/dashboard/e2e/gyms-site-uat.spec.mjs; green in run 51501110120 | PASS |
| 5 | Still works: the website in both languages | G5: Hindi after the tap and no sideways scroll at 360, on both pages, at the three changed places. In full: apps/dashboard/e2e/gyms-site-uat.spec.mjs; green in run 51501110120 | PASS |
| 6 | Still works: the demo form | apps/dashboard/e2e/landing-lead.spec.mjs, L1 to L5 green: top form and Start form, thanks on screen, the row in HQ, the errors | PASS |

5 PASS, 1 NOT PROVEN, 0 LIVE LATER.

## Finds

1. Scenario 3 has no look at the page on an iPhone (see above). After the deploy the same look on a real iPhone also closes it: open mettleup.fit, read the note, tap the button, TestFlight opens.
2. The member page says two things to an iPhone visitor: the note says that there is a test version, and the list lower down says "iPhone and Apple Watch: We are working on them. Coming soon" (public/member-site/index.html:420). Both can be meant, but one reader sees both.
3. Two comments are old: public/member-site/member.js:17 and :57 still say "the iPhone app is coming soon".

## Second look (24 Dec 2026, 07:56 IST, a fresh verifier: docs/qa/second-look-2026-12-24.md); these rows replace the "NOT PROVEN" of the same number

| Row | Scenario | Proof | Result |
|---|---|---|---|
| 3 | a visitor on an iPhone | gyms-site-uat.spec.mjs "G6 R-1237: the member website says "coming soon" on an iPhone only (until the App Store version is out)", green, English and Hindi | PASS |

## Live (24 Dec 2026, Websites chat; his yes "1A" of 09:19 IST)

- mettleup.fit, mettleup.in and gyms.mettleup.fit read at 11:52 and 12:24 IST: they open, with the new words ("coming soon" for the iPhone app stands on the page read with an iPhone name).
- gym panel version faa8c9e3 (24 Dec 2026, 11:49 IST), the live files are the same as the tested build of 3358059ff

## Full test names (24 Dec 2026, Websites chat)

- "In full" in a row writes out the short name of the list at the top; the judgement of the fresh verifier is not changed. Run 51501110120 is the full green run of 3358059ff, the build that is live. In its log I found each of these test files, or for deploy/hq and scripts the titles of their tests.
