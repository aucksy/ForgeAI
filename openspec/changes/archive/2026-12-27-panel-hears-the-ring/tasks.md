# Tasks (gym panel)

- [x] 1.1 `apps/dashboard/public/sw.js`: D1. Proof: `apps/dashboard/test/crm/webPush.test.ts`, "R-1256: a push tells each open page ...".
- [x] 1.2 `apps/dashboard/src/crm/logic/panelNews.ts` (new) and `apps/dashboard/src/crm/ui/alertTaps.ts`: D2. Proof: `apps/dashboard/test/crm/alertTaps.test.ts`, "R-1256: something is new ...".
- [x] 1.3 `apps/dashboard/src/crm/logic/visiblePoll.ts`: D3. Proof: `apps/dashboard/test/crm/visiblePoll.test.ts`, three tests R-1256.
- [x] 1.4 `apps/dashboard/src/crm/store.tsx`: D4. Proof: 1.5.
- [x] 1.4b `apps/dashboard/src/crm/ui/screens/Questions.tsx`: D4b. Proof: the type check and the browser tests of the page.
- [x] 1.5 `apps/dashboard/e2e/r1189-desk-side.spec.mjs`, "R-1256 computer, owner: an alert comes in, and the open page shows the new request at once": a real push over a half-typed form, no clock moved; the records are read within 5 seconds of the ring, and the form keeps its words. Red without 1.1 to 1.4.
- [x] 2.1 A fresh critic (25 Dec 2026): 10 finds, none serious, all answered in `openspec/changes/panel-hears-the-ring/review.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.2 The cloud run is green. Proof: the CI run id.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.3 Read the picture `r1189-computer-owner-r1256-new-at-once.png`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 2.4 A fresh agent writes `openspec/changes/panel-hears-the-ring/verify.md`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.1 With the panel deploy that ships it: this line in ADMIN_NEWS of `apps/dashboard/src/crm/logic/whatsNew.ts`: "When an alert rings, the open page now shows the new request, order or complaint at once." Proof: `apps/dashboard/test/crm/whatsNew.test.ts`.
- [x] (closed 27 Dec 2026, see "Live" in verify.md) 3.2 After the deploy, in the test gym: one "call me" or join ask with the panel open; the row comes with the ring. Proof: dated line and a picture.

## Open from build

None.
