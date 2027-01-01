# Tasks

Order: 1 and 2 may run on `try/f685-design` for the pictures. Nothing goes to `land/` before his yes for the look.

## 1. Server (deploy/panel)
- [x] 1.1 `deploy/panel/panelVideos.js`: `PANEL_VIDEOS` (design D4, D11; words D10; links: D11 says where), `panelVideosNow(list)`, `panelVideosAnswer(request, list)`. Use `videoLinkOk` of `helpVideos.js`. Serves: "videos are ready", "an entry with no link or a wrong link", "another way to ask".
- [x] 1.2 `deploy/panel/worker.js`: `if (url.pathname === '/api/panel-videos') return panelVideosAnswer(request);` right after `/api/videos`.
- [x] 1.3 `deploy/panel/panelVideos.test.mjs`: each entry has every field, `secs` 20 to 900, a good link or "", `pages[0]` is a real page; no key twice; 405; headers; a bad entry is left out. Add the route to `hosts.test.mjs`.

## 2. Panel (apps/dashboard)
- [x] 2.1 `src/crm/logic/pageVideos.ts`: `pageVideosFrom(raw)`, `videosFor(path, role, videos)`, `allVideosFor(role, videos)`, `lengthWords(secs)`, and the store (design D5) with `usePageVideos()` and `setPageVideosForTests()`.
- [x] 2.2 `src/crm/ui/kit.tsx`: `PageHelpContext`, drawn after the mark (design D1). With no mark and no button the drawing stays exactly as today.
- [x] 2.3 `src/crm/ui/PageVideos.tsx`: provider, button (D2), list (D3, D8). Put the provider in `CrmApp.tsx` (D1), not in the demo.
- [x] 2.4 `src/crm/ui/AllVideosCard.tsx` in `ui/screens/Feedback.tsx` after `HelpVideosCard` (D9).
- [x] 2.5 Hinglish words (D10) in `lang/hinglish.ts`. The words of the videos come from the server, not from this list.
- [x] 2.6 What's new: one entry in `logic/whatsNew.ts` on the day of the deploy, with the words of D10, `feature: true` and `go` to `/members` (so the owner sees the dot there).
- [x] 2.7 Help article "watch-how-a-page-works" in `deploy/panel/helpArticles.js`: where the button is, and that the videos are in Hindi on YouTube.

## 3. Tests and proof
- [x] 3.1 `test/crm/pageVideos.test.ts`: the rules of D5 for owner and desk, one row for each address of the table in D5, a bad entry, no answer keeps what was known.
- [x] 3.2 `e2e/support.mjs`: `**/api/panel-videos` answers `{"videos":[]}` by default.
- [x] 3.3 `e2e/page-videos-uat.spec.mjs`, made-up links: every scenario of the panel, at 360 and 320 px and on a computer, dark and light, English and Hinglish. "nothing moves": the place of the first card before and after the answer is the same number. "demo gym": no button, and no console line "[demo] a request was refused" for this address. Also one member with a 24-letter name at 320, 360 and 1000 px.
- [x] 3.4 Push to `check/`, read the result. Then `land/`, whole run (a shared part changed). On main ec56a4ace, 2 January 2027, 01:57.
- [x] 3.5 The two owed points: the check of TF-676 (`startOnlineGym` says at once "WhatsApp is on: verify first"), and a fresh reader checks the words in D10, line by line (MAIN, 1 Jan 2027: no Gemini).
- [x] 3.6 A fresh reader of the pictures; repair each real find. A fresh agent proves each scenario and writes `verify.md`.
- [ ] 3.7 After his yes for live and the deploy by Websites: read `https://app.mettleup.fit/api/panel-videos` and `/api/videos`, and look at Members in the test gym. Write the date, the time and the answer in `verify.md`.
- [ ] 3.8 Update `docs/system-map` and archive.
