# Verify: wave 1, panel part (live reads, 22 Dec 2026)

Deploy: forgeai-panel version 29a0375b-1c41-47a1-a8e5-a6cae2ac1e9f from main a04f2e196, tag deploy-panel-20261222T134718Z,
done 13:47:54 UTC (19:17 IST). Site = dashboard-dist of CI 51070769938 (assets/index-BCU_FQoR.js, read live). Way back:
version 1c8538e3-cc53-447d-b7f4-07937899ad4f. Database 0173 live at 19:15 IST (docs/qa/live-db-changes.txt).
The owner's words are on card R-1123. The app part (F420, the app's words for try 61) is not built into an app yet.

| Scenario | Live proof | Result |
|---|---|---|
| The 11th member on one Wi-Fi verifies (F465) | 19:19 IST: 11 POSTs to /api/phone-code/inbound/start, purpose member, 9000000101 to 9000000111, one address: all 200 ok | PASS |
| Past 60 an hour (negative) | Not run live (it would fill the address count); phoneInbound.test.mjs in CI | PASS in CI only |
| A busy gym Wi-Fi never stops the owner's PIN reset | Not run live; phoneInbound.test.mjs in CI | PASS in CI only |
| 100 new people a day per gym (0173) | Both live functions read back at 13:45:33 UTC equal the text computed from main; 31, 100 and 101 in CI (0173 test, 9 checks) | PASS (behaviour in CI only) |
| Help questions per person | Live panel shows "Help and feedback" with an empty list; owner and desk on one computer: r1123-help-person-uat in CI, 8 pictures read | PASS (two people in CI only) |
| Owners are told | Live What's new, 22 Dec 2026: the help line with "Open Help and feedback" | PASS |
| Gym QR, Android | /j/3A9DE2: 200, "Join Crispy Curves on MettleUp", button "Join in the app", Play fallback with referrer gym%3D3A9DE2 | PASS |
| Gym QR, iPhone, no TestFlight link | /j/3A9DE2: 200, "iPhone app coming soon", the desk line and "Become a member" (page drawn with an iPhone user agent) | PASS |
| Gym QR, Instagram | 200, the gym page | PASS |
| Wrong gym code | /j/ZZZZZZ: 404 | PASS |
| The poster's QR | Live panel, Invite members: the gym link is https://app.mettleup.fit/j/3A9DE2 | PASS (link text read; the picture was not scanned) |

## App-link files (R-1085, gym-links-open-the-app tasks 6.3)
19:19 IST: both files on app.mettleup.fit, forgeai.aakashpahuja.in and www.mettleup.fit answer 200 application/json, no redirect,
3 reads each. (19:18 IST, less than 1 minute after the deploy, some answers were still the old web page.) HEAD 200;
POST 405 and /.well-known/security.txt 200 text/html, as before. 19:20 IST: Google's assetlinks:check says linked true
for com.mettleup.app with its 3 keys on both hosts; Apple's copy for app.mettleup.fit answers 200 application/json.
Not done: a real phone that opens the app from the QR (6.5, 6.6).
Tool bug: scripts/ci/live_links_check.py on build/f396-links asks Google at v1/statements:check, which is a 404 page.
The right address is v1/assetlinks:check. Fix it before that branch lands.

## Android QR opens Google Play (JOIN_LINK_PLAY "on"), 22 Dec 2026
Live since 20:05 IST: main 9102a5ad9, tag deploy-panel-20261222T143555Z, version eac57488-aa4d-4fc1-8c5d-04d00fa966bd.
20:07 IST, app.mettleup.fit/j/3A9DE2: Android Chrome 302 to Google Play with referrer=gym%3D3A9DE2 (2 reads); Instagram
and WhatsApp in-app browser, iPhone and computer 200, the gym page; /j/ZZZZZZ 404.
Google Play public page: 0.86.0, "Updated on Dec 22, 2026" (20:37 IST).
Real phone: PASS. The owner, 22 Dec 2026: "Yes, through the QR" (the father's phone; Play install into 0.86.0, the join
worked at 20:31 IST). Source: the main chat local_153621e5, passed on by the testing chat; not seen by this chat.

## iPhone QR opens TestFlight (IPHONE_TEST_URL set), 23 Dec 2026
Live since 01:25 IST: main 58a8cd783, tag deploy-panel-20261222T195450Z, version 3ac88a3a-5891-4ca1-a171-64653c4577d5
(before it: d04ee303-dbe5-4792-ab22-e37720751fbe). Apple: 0.86.0 (1) approved, IN_BETA_TESTING (the main chat, 01:20 IST).
01:26 IST, app.mettleup.fit/j/3A9DE2: iPhone Safari (3 reads), Chrome and Instagram 302 to
https://testflight.apple.com/join/g6kf32E3 (200, not full); /app the same. Android Chrome 302 to Google Play with
referrer=gym%3D3A9DE2; Android in-app browser, WhatsApp preview and computer 200, the gym page. /j/ZZZZZZ: Android and
computer 404; an iPhone goes to TestFlight (design D12). Both app-link files 200. Panel 200 with the 2026-12-23 news.
Not done: a real iPhone that scans, installs from TestFlight and joins.
