# Verify: help-videos-web-page (R-1269), server and web page part

Run: 51754159910 on commit 901da5850 (25 Dec 2026), all jobs green. The newer commit 657ba952e (the row as wide as the store buttons on a computer) is NOT in that run. PASS = the named test ran green in that run and I read what it asserts, or I opened the picture. Not in this paper: the row in the member app (another team) and the panel card "Hindi videos for new members" (R-1212). Nothing was tried live; both links are still empty.

The tests carry the older number R-1334. Short names: **row** = `apps/dashboard/e2e/r911-uat.spec.mjs`, "R1334-1 the Hindi video row on the gym link: under the button, both page languages, a computer, no server, and no row without a link"; **page** = `deploy/panel/linkPages.test.mjs`, "R-1334 the video row: under the button on Android, under the stores on a computer, and only with a link and a gym"; **video** = `deploy/panel/helpVideos.test.mjs` (5 tests); **address** = `deploy/panel/hosts.test.mjs`, "Worker: /api/videos gives the two names with no sign-in, also with no link set, and only for a read (R-1334)".

| Scenario (exact title) | Proof: test file and exact test name, picture | Verdict |
|---|---|---|
| no link is set | address<br>video, "the answer: both names always, "" for a link that is not ready or not good" | PASS |
| a link is set | video, "the answer: both names always, ..."<br>video, "the answer is kept 10 minutes; only a read gets it" | PASS |
| a link that is not a YouTube link | video, "a link is https, on YouTube and at most 300 letters"<br>video, "the links in the file: each is empty or a YouTube link that a phone may open" | PASS |
| another way to ask | video, "the answer is kept 10 minutes; only a read gets it" (POST, PUT, DELETE: 405; HEAD: 200)<br>address | PASS |
| Android phone | row (under the button and its help line; both lines are one link by name; a tap opens the video and the gym page stays)<br>picture r1334-phone-en | PASS |
| the page language changes | row<br>picture r1334-phone-hinglish (small line "Hindi video, YouTube par khulega", the same big Hindi line) | PASS |
| a computer: the row stands under the store buttons | row, page<br>picture r1334-computer | PASS |
| a computer: it opens a new tab | r911-uat, R1334-1, the computer part: a click opens a new tab, the page stays (green in run 51760180570 on 826916f77) | PASS |
| look: on a computer the row is as wide as the store buttons | R1334-1: the row has the place and the width of the store buttons (green in run 51760180570 on 826916f77)<br>picture r1334-computer. It was a FAIL in run 51754159910, repaired in 657ba952e | PASS |
| the gym server does not answer | row<br>picture r1334-server-down ("Join in the app", "Couldn't reach your gym right now.", "Try again", then the row) | PASS |
| Join opened nothing | row, page<br>picture r1334-join-opened-nothing (steps, gym code, then the row) | PASS |
| no row | row and page (no link, a wrong gym code, an iPhone: the row is hidden)<br>`deploy/panel/linkPages.test.mjs`, "R-1334 the Worker writes the link only into the gym link page, and only when the video is ready" | PASS |
| both links are set | video, "the help article: only while a video is ready, and only with the links that are ready" (asked as "is there a video in Hindi", member and desk) | PASS |
| a question about a watch | video, "the help article: ..." ("connect my watch", member and desk) | PASS |
| one link is set | video, "the help article: ..." (only A: no word of the workout; only B: no word of joining) | PASS |
| neighbour: the join page, its button, its help, the gym code | the same browser file, "R911-1 the gym link on Android: ..." and "R911-2 the gym link on an iPhone, a computer, a wrong link and a gym server that does not answer, English and Hinglish" | PASS |
| neighbour: check-in, friend and "Become a member" pages have no row; the app page is as before | `deploy/panel/linkPages.test.mjs`, "R-1334 the Worker writes the link only into the gym link page, ..."<br>"R911-3 the check-in poster page and the app page: one language, the switch, Google Play with the gym" | PASS |
| neighbour: /api/links, and join.mettleup.fit refuses /api/videos | `deploy/panel/hosts.test.mjs`, "Worker: /api/links says where the links point; join.mettleup.fit refuses everything but its two pages" | PASS |
| neighbour: no new help article while both links are empty; HQ's helper for replies reads the same list as before | video, "the help article: ..." (the list is equal to the one before)<br>`deploy/panel/helpArticles.test.mjs`, "an unreleased article stays out of the live help and the AI help prompt; the rest are all there" | PASS |
| neighbour: help without AI finds it for a question in Hindi letters | video, "the help article: ..." ("हिंदी वीडियो", "जिम कैसे जॉइन करें") | PASS |

Open by the plan, not a scenario: task 1.8, a scanner that shows pages itself (a tap must show the video or YouTube, never an error page). It needs a cloud phone, before the links are set. Not tried.

Count: 20 PASS, 0 FAIL, 0 NOT PROVEN.

The first reading was done by a fresh agent on run 51754159910. The builder then wrote tests for the missing rows and read their pictures (25 Dec 2026, 15:20). In run 51760180570 all browser parts are green; one other job is red on a faulty test of the mail server (TF-406), which has no part in this change.

## 25 Dec 2026, 17:30: task 1.8
PASS for a scanner that shows pages itself (plain WebView, Android 14, run 51780614184, pictures read): the row shows under "Join in the app"; the tap opens our video page on YouTube in the same view. NOT PROVEN: the video playing (YouTube wants a sign-in from cloud machines), and the tap in Chrome with the YouTube app; both are looked at live after the deploy.

## Live, 27 Dec 2026, 00:14 to 00:18 IST

- `https://app.mettleup.fit/api/videos` answers 200 with both links; keep time 10 minutes. PASS
- YouTube names both videos: how to join a gym (Hindi) and how to do the first workout (Hindi), channel MettleUp. PASS
- The gym link page of the test gym, read as a computer, holds the link of the join video. PASS
- An Android phone that opens the gym link goes straight to Google Play (302), as before this change. It sees the page, and
  the row, only when it comes back to the page or when the page stays open.
- Not seen: a tap on the row on a real phone.
