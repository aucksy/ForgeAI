# Tasks: ask the member for a photo (F454)

Built only after the Gate holds his "Owner yes" with his 5 answers and the design board link. His answers that differ from design D1-D8 go into design.md first.

## 0. Board and his yes

- [ ] 0.1 Check: make the Claude Design board (product-ux method: the panel member page with "Ask for a photo" in its states, and the Gym tab card in its states, light and dark, 360 dp, text size 1.3); put its link and slug on the Gate "Design board:" line of `openspec/changes/ask-member-for-photo/proposal.md`; proof: the board picture of each state, read.

## 1. Database (supabase)

- [ ] 1.1 supabase `supabase/migrations/<next free number>_member_photo_ask.sql`: `gym_photo_asks`, `owner_ask_member_photo`, `member_photo_ask_state`, `member_send_photo`, `member_decline_photo_ask`, the 'photo_ask' note kind and the 'photo_added' owner alert (design D4-D6); additive and re-runnable; proof: 1.2.
- [ ] 1.2 supabase `supabase/tests/<same number>_member_photo_ask.sql`: ask, open ask (OPEN), no member key (NO_APP), send (photo saved, ask 'sent', alert row), decline, a trainer key refused, another gym's key refused, a member who left (ask closed).
- [ ] 1.3 Check: the live database change of `supabase/migrations/<next free number>_member_photo_ask.sql` only after his yes naming it; proof: a dated live read of the new functions.

## 2. Admin panel (apps/dashboard)

- [ ] 2.1 apps/dashboard `src/crm/shop/memberPhotoApi.ts`: `askMemberPhoto(key, memberId)` and the ask state in the member photo read; test `test/crm/f454PhotoAsk.test.ts` (fails before).
- [ ] 2.2 apps/dashboard `src/crm/ui/screens/MemberDetail.tsx`: "Ask for a photo" and its lines (design Words) for owner and staff, hidden for trainers; proof: `test/crm/f454PhotoAsk.test.ts` source checks and `e2e/f454-photo-ask.spec.mjs`.
- [ ] 2.3 apps/dashboard the bell line "{first} added their photo." in the alert inbox, Hinglish lines in `src/crm/lang/hinglish.ts`; proof: test in `test/crm/f454PhotoAsk.test.ts`.

## 3. Member app (apps/mobile, Android and iPhone)

- [ ] 3.1 apps/mobile `src/shop/gymApi.ts`: `photoAskState()`, `sendGymPhoto(jpegBase64)`, `declinePhotoAsk()`; test `test/shop/photoAsk.test.ts` (fails before).
- [ ] 3.2 apps/mobile `src/shop/PhotoAskCard.tsx` on the Gym tab: the card, the camera button and the gallery button (words in design.md) through the pick code of `src/tracker/services/profilePhoto.ts`, `shrinkPhoto()`, the send states (design Words); test `test/shop/photoAskCard.test.ts`.
- [ ] 3.3 apps/mobile `src/shop/pushPlan.ts`: the 'photo_ask' tap opens the Gym tab, cold start included; test in `test/shop/pushPlan.test.ts`.

## 4. Push sender (deploy/hq)

- [ ] 4.1 deploy/hq `deploy/hq/push.js`: send 'photo_ask' to the member and 'photo_added' to the admin devices; test in `deploy/hq/push.test.mjs`.

## 5. Tests and UAT (Full lane)

- [ ] 5.1 .maestro `apps/mobile/qa/uat-f454-photo-ask.yaml`: seed an open ask, see the card, pick from the gallery, see "Sent"; then "Not now" on a second ask; try-out round on a lab/ branch first.
- [ ] 5.2 Check: still-works runs pass in GitHub Actions: `apps/dashboard/test/crm` photo tests, `supabase/tests/0054_member_alerts.sql`, `apps/mobile/test/shop/pushPlan.test.ts`, the Gym tab flows in `apps/mobile/qa/`.
- [ ] 5.3 Check: push to preview/ask-member-for-photo, send him the Preview link and a "what to try" list; after his "looks good", a new commit with "Preview yes" in this `tasks.md`; proof: the Preview build run id and his words.
- [ ] 5.4 Check: push to a land/ branch and read the GitHub Actions result; UAT on Android and iPhone with pictures; fresh-eyes review of the card and the panel page.
- [ ] 5.5 Check: deploy/panel `deploy/panel/helpArticles.js` article and an ADMIN_NEWS line in `apps/dashboard/src/crm/logic/whatsNew.ts`; proof: grep.
- [ ] 5.6 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.

## Open from build
