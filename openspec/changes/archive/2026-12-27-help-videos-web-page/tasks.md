# Tasks (deploy/panel, apps/dashboard)

- [x] 1.1 `deploy/panel/helpVideos.js` (the two links, `videoLinkOk`, `videosNow`, `videosAnswer`), route `/api/videos` in `worker.js`
- [x] 1.2 `worker.js` joinPage: `window.__VIDEO__` for the gym link page only, when the link is set; `apps/dashboard/public/join.html`: the row
- [x] 1.3 `deploy/panel/helpArticles.js`: article `watch-in-hindi` (`onlyVideos`), added by `helpArticlesFor`
- [x] 1.4 Tests: `deploy/panel/helpVideos.test.mjs`, `linkPages.test.mjs`, `e2e/r911-uat.spec.mjs` R1334-1
- [x] 1.5 `docs/system-map/features.json`; card `docs/changes/R-1269.json`
- [x] (25 Dec 2026: runs 51754159910 and 51760180570; the pictures are in verify.md) 1.6 GitHub Actions green; pictures r1334-* read
- [x] 1.7 A fresh critic: `review.md`
- [x] (25 Dec 2026: run 51780614184, job "default, webview", Android 14: the tap on the row opens m.youtube.com with our video, no error page. YouTube asks the cloud machine "Sign in to confirm you’re not a bot", so the video itself was not seen playing there. Chrome not proven: its own first-start box stood over the page) 1.8 Before the links are set: on the cloud phone, a scanner that shows pages itself opens the gym link page; a tap on the row shows the video or YouTube, never an error page. If not: no row in that view.
- [x] (live since the panel of 26 Dec 2026, 22:21 IST) 2.0 When the two videos are on YouTube: put the links in `helpVideos.js`, one ADMIN_NEWS line, one panel deploy (his yes)
- [x] (verify.md; the live look of 27 Dec is at its end) 2.1 After that deploy: `verify.md` by a fresh agent; then archive
