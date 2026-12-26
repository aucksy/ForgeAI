# Verify: help-videos-in-panel (R-1212)

- Commit: 84c74adf7
- Cloud run: 51879995802 (jobs read: panel 160396911053, journeys 1 of 3 160396910874, 2 of 3 160396910925, 3 of 3 160396910916, database 160396910918; all success on this commit)
- Date: Sat Dec 26 08:01:45 IST 2026
- Checked by a fresh reviewer who did not build it
- Counts: 14 scenarios. PASS 10, PARTLY 4, OPEN 0

Short names: `uat` = apps/dashboard/e2e/help-videos-uat.spec.mjs (8 tests, all green in journeys 2 of 3); `unit` = apps/dashboard/test/crm/helpVideos.test.ts (8 tests, green in panel). Pictures = help-videos-*.png of this run; all 6 were opened. In `uat` the test answers /api/videos itself; the real address is tested in deploy/panel.

| Scenario | Result | Proof |
| --- | --- | --- |
| still works: asking for help | PASS | apps/dashboard/e2e/feedback.spec.mjs "J30 Help and feedback: written, sent, thanked; offline keeps the message" (the thanks); apps/dashboard/e2e/ai-questions-uat.spec.mjs "AI questions on the credits: as before until 0078, ..." (owner and front desk get the answer). Both ran with no video set, so sending while the card shows was not tried |
| still works: a trainer's video link | PASS | apps/dashboard/test/crm/gymWod.test.ts "keeps YouTube links only, as https with a small-letter host", "refuses every other site and every trick", "saves the cleaned link with the exercise and names a bad one"; supabase/tests/0051_gym_videos_and_wod.sql (49 checks, PASS; 2a saved, 2c other site refused). These are rules and server; no browser test types into the link box |
| Both videos are ready | PARTLY | Owner: `uat` "R-1212 both videos: two rows, the right links, the typed message stays; phone and computer" (title, order, both lines, four buttons) and the pictures phone and computer. Front desk: "R-1212 the front desk sees the card too" and picture desk. "Start demo": "R-1212 the demo gym sees the card" (only that the card shows). Missing: no test and no picture opens the page as a trainer (task 1.2 asked for it). Read in the code only: the card has no rule by role |
| Only one video is ready | PASS | `uat` "R-1212 one video: one row; no video, an error, a page or another site: no card" (joining only: one row, title and line for one video), picture one; `unit` "one link gives one row" (each of the two) |
| No video is ready | PARTLY | `uat` "R-1212 one video: one row; no video, ..." : no card for two empty links, 404, 500 and a page; `unit` "an answer with no video is [], no answer is null and never throws". Missing: no assertion that there is no error text. Picture none has no card, no gap and no error, but it was taken after the last answer (links to other sites), not after an error. Read in the code only: an error is written to the console, never on the page |
| A link that is not YouTube | PASS | `unit` "a link that is not a safe YouTube link, or no text at all, gives no row" (other site, http, number, null, list, object); `uat` "R-1212 one video: ..." (other site and http on the page) and picture none |
| The sales demo | PASS | `uat` "R-1212 the sales demo: the page stays closed, and there is no card" |
| Watch a video | PASS | `uat` "R-1212 both videos: ..." : the click on the joining video opens a new tab at the link and the typed message stays, on phone and computer size. The workout button: link and new tab setting only. The YouTube app on a real phone was not tried |
| Send a video to a member | PARTLY | `uat` "R-1212 both videos: ..." : both links are https://wa.me/ with no number, the exact Hindi message and the video link, set to open in a new tab; `unit` "holds the Hindi message, then the link on its own line, and picks nobody". Missing: no test taps the button, so WhatsApp opening with the message was not seen (task 4.3, a real phone, is open) |
| The panel is in Hinglish | PASS | `uat` "R-1212 Hinglish: the words change, the big lines stay in Hindi letters" (title, big lines, one small line, one button) and picture hinglish (all the words of the card); `unit` "the small lines have their Hinglish" |
| An online gym without internet | PASS | `uat` "R-1212 an online gym: without internet the page goes, as before; the page and the card come back" |
| A gym kept in one browser without internet | PASS | `uat` "R-1212 a gym kept in one browser: no internet, no card; it comes with the internet, and stays when it drops" (no new load of the page in the test). At the opening only the ask for the videos fails; the whole browser goes offline after that |
| What's new waits for the videos | PARTLY | True now: both links are set in deploy/panel/helpVideos.js and the line stands in the entry 2026-12-26 with "Open Help and feedback"; links and line came in the same commit, 4630417ed. Green: `unit` "What's new tells of the videos when a link is set, and only then"; apps/dashboard/test/crm/whatsNew.test.ts "stands on top with one line for each change, and no word of it still waits". Missing: "no link is set, What's new says nothing" cannot run now, because that test reads the real links, and both are set. It works again only if both links are emptied |
| A phone 360 wide and a computer | PASS | `uat` "R-1212 both videos: ..." at 360 x 800 dark and 1280 x 800 light: each of the four buttons is at least 44 high in both sizes, and the phone page is not wider than the screen; pictures phone and computer: no text of the card is cut. For the computer the width is proven by the picture only. In the full-page pictures the floating poster button and the phone's top or bottom bar lie over a part of the page; they float, and the page scrolls under them |

## Code finds

No P1, no P2.

- P3 (test gap): the trainer is missing in the tests of the card, though task 1.2 names the trainer.
- P3 (seen in picture hinglish, older than this change and already named in review.md): the message box and "Your questions" stay in English in the Hinglish panel.
- Only read, not run: src/crm/logic/helpVideos.ts, src/crm/ui/HelpVideosCard.tsx, src/crm/ui/screens/Feedback.tsx, deploy/panel/helpVideos.js. The service worker is switched off in the browser tests; its file says that it never keeps /api.
- Not checked: the live address https://app.mettleup.fit/api/videos, and whether the two YouTube videos open (tasks 3.5 and 4.3 are open).

## After this reading (26 Dec 2026)

Three of the four PARTLY rows were closed by new tests: a trainer sees the card, a tap opens WhatsApp with the message, an error of the address shows nothing. They are green in run 51901782148 on e5ac31b43. The fourth ("no link is set") stays a written limit.
