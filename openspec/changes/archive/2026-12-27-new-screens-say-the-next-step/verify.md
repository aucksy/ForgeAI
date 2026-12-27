# Verify: new-screens-say-the-next-step (R-1243)

Fresh verifier, 24 Dec 2026, 08:28 IST. Code 4bc6fc078, cloud run 51493449420. Nothing in the repo was changed.
"Green" = I read the test and saw its pass line in the log of that run.

**No serious find. Two sentences of the spec are not true in every case: rows 7 and 13.**

| # | Scenario | Proof | Result |
|---|---|---|---|
| 1 | iPhone member with the app opens the poster page | Pictures r911-checkin-iphone-testflight and -appstore, English and Hinglish: all steps are there. Green: r911-uat "R911-3", linkPages "R-1239 (F595)". The app has the same names: "My gym", "Check in" (its scanner). | PASS |
| 2 | Owner reads the credits sheet | Pictures aiq-02 and aiq-b1 show the sentence. Green: ai-questions-uat "AI questions on the credits: as before until 0078...". It tests the day on the "20 AI questions" row; the code puts the day on every row. No picture shows the day. See picture find 2 for the words. | PASS |
| 3 | Message for later, members without the app | Picture assistant-20 (phone, light). Green: assistant-uat "R-1235: a message for later...", planExecute "R-1235 D" (1 and 2 members). | PASS |
| 4 | Alerts cannot be set up in HQ | Picture r1238-4: reason and "Try again". Green: hq-system-uat "R-1238", 3 cases (push company refuses, first alert did not go, our server does not answer). The button is tapped in the first case only. | PASS |
| 5 | Browser can never show alerts for a closed HQ | Green: hq-system-uat "R-1243: a browser that can never show alerts...": the words, no button, nothing sent. No picture. | PASS |
| 6 | Alerts are blocked | Picture r1238-5. Green: hq-system-uat "R-1238: alerts blocked in the browser...", nothing sent. | PASS |
| 7 | An HQ line has no page of its own | True when no line has a page: picture hq-backup-13, green "F551 HQ: WhatsApp stopped...". NOT true when the list is mixed: picture hq-system-7-needs-phone (same run) says "2 things to do. Tap one to open it.", but the second line has no arrow and does not open. The test "R-1234 HQ" even expects this sentence. | NOT PROVEN |
| 8 | Help AI answers with a broken text | Green: brokenBody "R-1243 (D-92)": the log has the reason, and no name or number from the answer. | PASS |
| 9 | Still works: iPhone without the app | Same 4 pictures: button and 3 steps. Green: "R911-3" (link of the button), "R-1239 (F595)". | PASS |
| 10 | Still works: prices and members' limit | Pictures aiq-02, aiq-b1: 20 for 1, 10 for 1, 1 credit, 3 credits, limit 20. Green: ai-questions-uat "AI questions on the credits" and "R-531 phone". The commit changes no price line. | PASS |
| 11 | Still works: the message waits, the button is there | Green: assistant-uat "R-514: a closure message..." (the server gets 18 Oct, 8:00 am), database test 0025 ("timed hidden", then "timed shows"), "R-1235" (button is there). No test taps the WhatsApp button on this card. | PASS |
| 12 | Still works: a line with a page opens it | Pictures hq-backup-9-with-a-lead and hq-system-7: arrow on those lines. Green: hq-backup-uat "R-844 HQ Needs you backup line" (it is a link to System). No test looks for the arrow. | PASS |
| 13 | Still works: help pages when the AI fails | True only for a question that a gym's credits pay, when a help page matches: green helpCredits "the AI fails on a counted question". For a person with no gym that pays, the code gives only "Thanks! We read every message and reply as soon as we can." (green help.test "an AI error or a bad answer" expects this). This was so before the change. | NOT PROVEN |

## Picture finds

| # | Screen | What | How bad |
|---|---|---|---|
| 1 | HQ "Needs you", mixed list | "Tap one to open it" stands above a line that does not open (row 7). Fix: "Tap a line with an arrow to open it." | Small, only our team sees it. It is the same fault this change repairs. |
| 2 | AI credits sheet | "Work that you do yourself is free" stands right under "member, payment ... saved: 1 credit". It does not say "without the AI", as the spec does. An owner can think that he pays to save a member by hand. Fix: "Work that you do yourself, without the AI Assistant, is free." | Medium: it is about money, but nobody is charged wrongly. |
| 3 | HQ, website down and WhatsApp stopped | The same long text stands two times, in the red box and in the list. Older than this change. | Small |
| 4 | Poster page on a computer | Says only "The front desk can check you in today." It does not say to scan with the phone. Older than this change. | Small |

No sentence is cut. In long HQ pictures the bottom bar covers some text; that comes from the full-page picture, the page scrolls.
Website "Support access is limited": title and text agree, English and Hindi.

One test comment is wrong: brokenBody "R-1243 (D-92)" says "the person still gets the help pages", but it tests only that the message is saved. In that case the person gets the "Thanks!" line (row 13).

Not opened: the dark pictures of the credits sheet on the phone, of aiq-b1, and of the message card, and the light ones of the computer. No picture shows the new Hinglish line of the credits sheet.

## Cloud

- Run 51493449420: panel job 3497 passed, 1 failed (hinglish.test.ts, "talks to the owner one way"); server tests in it 436 of 436. Browser tests 190 + 193 + 193 passed; 1 passed on its second try (r861-uat, not part of this change).
- Run 51495200569 (repair 261d09ebe) at 08:27 IST: still runs. Only the scope and razorpay jobs are done, both green. The Hinglish repair was not proven green at that time. Later, at 09:00 IST: landing run 51498634255 is green (all jobs), on main as 3358059ff.

## Counts

13 scenarios: 11 PASS, 2 NOT PROVEN, 0 LIVE LATER.

## After the first look

Rows 7 and 13 were repaired the same day (run 51497537245): with a mixed list HQ says "Tap one with an arrow to open it."
(`hq-system-uat.spec.mjs`, "R-1234 HQ: failed jobs ..."), and the scenario about a failed help answer now says what the
code does (`brokenBody.test.mjs`, "R-1243 (D-92)"). Both rows: PASS. The credits sheet says "without the AI" (find 2).

## Live, 27 Dec 2026, 00:20 IST

- Poster page of the test gym, read as an iPhone: the steps with "My gym" and "Check in" are there, English and Hinglish. PASS
- Gym panel: the page code holds "Work that you do yourself, without the AI, is free." PASS
- HQ: its live version is d76034db1 (26 Dec, 21:48), which holds this change (3358059ff). The page asks for a sign-in, so
  the sentence itself was not read there.
