# Design

- `apps/dashboard/public/join.html`, `becomeIfOpen()`: a plan OR a free trial.
- `deploy/panel/gymPageServe.js`: only when the page has no plan, the Worker asks `self_join_preview` one time. No plan and no free trial: `joinOnline` is false for this drawing, so all three buttons go. No good answer: as before. It waits 3 seconds at most. The pages are behind `GYM_PAGES` (off).
- `apps/dashboard/public/join-online.html`: in the slow look (20 seconds after WhatsApp) `navigator.onLine === false` gives the "no internet" words. The events `online` and `offline` draw the words again; `online` also asks at once and starts the 20 quiet seconds again (a message sent with no internet leaves the phone only now). With no internet a phone hides the three things that ask to send. If the 10 minutes ended with no internet, `online` asks one more time. A computer says "This computer". The first 20 seconds stay quiet (R-658).
- `PROOF_AGAIN`: the reason first, then what to do.
- The cards "none" and "offline" lose their own headline: the page's headline says it. The language button keeps the right headline (before, "no internet" became "wrong link" in the other language).
- `--link`: the gym's colour in light; mixed with white on the dark page. An old browser keeps the gym's colour.
- `member-site`: the class `android-only` marks 9 parts; `member.js` hides them on an iPhone or iPad and shows the one part with `iphone-only`.
- `deploy/panel/worker.js` `preview()`: a join page that says "no" is kept 30 seconds, not 300.
- `apps/dashboard/src/crm/shop/selfJoinReady.ts`: a plan OR a free trial, as the join page.

| Risk | Answer |
|---|---|
| A browser says "online" with no real internet | then the words of today stay |
| The gym gets its first plan | the button is back within a minute |
| Way back | the panel version before; no data |
