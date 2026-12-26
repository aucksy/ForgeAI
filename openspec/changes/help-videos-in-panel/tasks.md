# Tasks: help-videos-in-panel (R-1212)

Read design.md first: every word stands in D2. Paths are under apps/dashboard unless named. Nothing heavy on the laptop.

## 1. Tests first
- [x] 1.1 test/crm/helpVideos.test.ts: both links; one link; "" ; http link; other site; number, null, list, missing key; order join then workout; `loadHelpVideos` with a fake fetch: 200, 404, a page of HTML, a failed fetch (null, no throw); `videoShareHref` holds the message, a new line and the link, and no phone number.
- [x] 1.2 e2e/help-videos-uat.spec.mjs with `page.route('**/api/videos')`: owner at 360 x 800 dark and 1280 x 800 light with both links (href, target, names, height at least 44, picture); one link; no link; 404; a page instead of JSON; a link that is not YouTube; an online gym and a gym in one browser, each without internet and then with it; the sales demo; Hinglish (picture); front desk and trainer (picture of one); demo gym; the typed message stays after "Watch on YouTube". A default "no video" answer in e2e/support.mjs beside /api/pay. Pictures: e2e/.results/uat/help-videos-<size>-<state>.png.

## 2. Build
- [x] 2.1 src/crm/logic/helpVideos.ts (D1, D2).
- [x] 2.2 src/crm/ui/HelpVideosCard.tsx (D3) and one line in src/crm/ui/screens/Feedback.tsx.
- [x] 2.3 src/crm/lang/hinglish.ts: the Hinglish column of D2, one comment line "R-1212"; the two small lines in the `dynamic` list of test/crm/hinglish.test.ts.
- [x] 2.4 src/crm/logic/whatsNew.ts: entry `pending-hindi-videos` in ADMIN_NEWS_PENDING; its id in test/crm/whatsNew.test.ts.
- [x] 2.5 docs/system-map: the row "Help and feedback" (F-panel-218) names the videos and the address; docs/changes/R-1212.json.

## 3. Proof
- [x] 3.1 Join Websites' commit with /api/videos; read that its answer has the two keys of D1. The help article is Websites' part.
- [x] 3.2 Small guards, cloud check, whole code run: 51749375347 green on b759d46df (25 Dec 2026). The small repairs after the pictures run with the night group.
- [x] 3.3 Read every picture; fresh-eyes review; repair each true find.
- [x] 3.4 verify.md by a fresh helper.
- [ ] 3.5 After the first deploy (his yes): read https://app.mettleup.fit/api/videos live, open the page on the test gym.

## 4. The day a link is set (Admin owns it; Websites asks Admin before that deploy)
- [x] (25 Dec 2026, entry 2026-12-26) 4.1 In the commit that sets the first link: move `pending-hindi-videos` to ADMIN_NEWS (with one link only: the second text of D2). A unit test reads the Worker's links and the news: a link set = the line is in ADMIN_NEWS; no link = it is not.
- [x] (25 Dec 2026, 16:44: YouTube names both videos of the channel @MettleUp to a caller with no sign-in: join NAznFSan5oI, workout mI-iWEio5Pk) 4.2 Open both links in a private window with no Google sign-in: a private video looks fine to us and is dead for a member.
- [ ] 4.3 On the live test gym tap both buttons on a phone; send one to a number that is not saved on that phone.

## Open from build
