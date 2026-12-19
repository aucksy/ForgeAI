# Tasks: ask the member for a photo (F454)

Built only after the Gate holds his "Owner yes" with his 3 answers and the design board link. His answers that differ from design D3 or D6 go into design.md first.

## 0. Board and his yes

- [ ] 0.1 Check: make the Claude Design board (product-ux method: the panel member page with "Ask for a photo" in every state of the spec, including the 2-photo pick, and the Gym tab card in its states, light and dark, 360 dp, text size 1.3); put its link and slug on the Gate "Design board:" line of `openspec/changes/ask-member-for-photo/proposal.md`; proof: the board picture of each state, read.

## 1. Database (supabase)

- [ ] 1.1 supabase `supabase/migrations/0172_member_photo_ask.sql` (design D15): `gym_photo_asks` (unique open ask per gym and list id, states of D3, pending jpeg for D6), the `photo_ready_at` stamp, `source` and `sent_at` on `gym_member_photos`, `owner_ask_member_photo`, `member_photo_ask_state`, `member_send_photo`, `member_decline_photo_ask`, the 14-day expiry and the close on leave, archive or delete, the kinds of D9; additive and re-runnable; proof: 1.2.
- [ ] 1.2 supabase `supabase/tests/0172_member_photo_ask.sql`: ask; OPEN; TOO_SOON within 7 days of a decline; NO_APP with no link and with no `photo_ready_at`; alerted false with no push address; send (saved at once, ask 'sent', urgent alert row); send over a desk photo (pending); the same `p_once` twice (ok, one photo); send with no open ask (refused); decline; expiry; close on leave; another gym's key refused; over 100,000 bytes refused; every older note and alert kind still inserts.
- [ ] 1.3 Check: the live database change of `supabase/migrations/0172_member_photo_ask.sql` only after his yes naming it; proof: a dated live read of the new functions.

## 2. Admin panel (apps/dashboard)

- [ ] 2.1 apps/dashboard `src/crm/shop/memberPhotoApi.ts`: `askMemberPhoto(key, memberId)`, a new `photoAskState(key, memberIds)` read (not a change to `owner_member_photos`), `usePendingPhoto(key, askId, use)`, `forgetPhoto(memberId)`, the PGRST202 hide (D11); test `test/crm/f454PhotoAsk.test.ts` (fails before).
- [ ] 2.2 apps/dashboard `src/crm/ui/screens/MemberDetail.tsx`: "Ask for a photo" and every line of design Words, the 2-photo pick, "Sent by {first} from the app on {day}"; proof: `test/crm/f454PhotoAsk.test.ts` source checks and `e2e/f454-photo-ask.spec.mjs`.
- [ ] 2.3 apps/dashboard `src/crm/logic/gymAlerts.ts`, `src/crm/logic/bellGroups.ts`, `src/crm/logic/alertHandled.ts`: the 'photo_added' kind, urgent, "{first} added their photo."; the alert calls `forgetPhoto()`; Hinglish lines in `src/crm/lang/hinglish.ts`; proof: tests in `test/crm/f454PhotoAsk.test.ts`.

## 3. Member app (apps/mobile, Android and iPhone)

- [ ] 3.1 apps/mobile `src/shop/gymApi.ts`: `photoAskState(key)`, `sendGymPhoto(key, jpegBase64, once)` with a `OnceBook` id, `declinePhotoAsk(key)`; test `test/shop/photoAsk.test.ts` (fails before), including the timed-out retry.
- [ ] 3.2 apps/mobile `src/lib/pendingPick.ts` (purpose 'gym-photo', target the gym id) and `src/shop/gymPhotoPick.ts` (camera and gallery picks that only return the picture, a 400 px square at quality 0.7, then 0.5, at most 95,000 bytes; design D7-D8); test `test/shop/gymPhotoPick.test.ts`, including that profilePhoto storage is never written.
- [ ] 3.3 apps/mobile `src/shop/PhotoAskCard.tsx` on the Gym tab: the card, its buttons and every app line of design Words, the waiting 'gym-photo' pick taken on open; test `test/shop/photoAskCard.test.ts`.
- [ ] 3.4 apps/mobile `src/tracker/services/workoutAlerts.ts`: a 'photo_ask' tap opens '/shop' with the card, cold start included; test in `test/tracker/photoAskTap.test.ts`.
- [ ] 3.5 apps/mobile `app.json`: the camera and photo library lines add "and a photo for your gym" (design D16); proof: grep.
- [ ] 3.6 apps/mobile a QA stand-in for an open ask in `src/shop/gymAddedYou.ts` style (QA builds only); test `test/shop/photoAsk.test.ts` that it is off in a release build.

## 4. Push sender and privacy

- [ ] 4.1 deploy/hq `deploy/hq/push.js`: send 'photo_ask' to the member and 'photo_added' to the admin devices; test in `deploy/hq/push.test.mjs`.
- [ ] 4.2 docs `docs/legal/privacy.body.html` and `docs/legal/privacy-hi.body.html` (section 4B row, section 6 row, "What changed" line; design D14) and `docs/legal/data-flows.json` (the row); proof: grep, and the privacy page test that ties the notice date.

## 5. Tests and UAT (Full lane)

- [ ] 5.1 .maestro `apps/mobile/qa/uat-f454-photo-ask.yaml`: the QA stand-in opens an ask, see the card, pick from the gallery, see "Sent"; then "Not now" on a second ask; try-out round on a lab/ branch first.
- [ ] 5.2 Check: still-works runs pass in GitHub Actions: `apps/dashboard/test/crm` photo tests, `supabase/tests/0054_member_alerts.sql`, `apps/mobile/test/shop/pushPlan.test.ts`, the Gym tab flows in `apps/mobile/qa/`.
- [ ] 5.3 Check: push to preview/ask-member-for-photo, send him the Preview link and a "what to try" list; after his "looks good", a new commit with "Preview yes" in this `tasks.md`; proof: the Preview build run id and his words.
- [ ] 5.4 Check: push to a land/ branch and read the GitHub Actions result; UAT on Android and iPhone with pictures; fresh-eyes review of the card and the panel page.
- [ ] 5.5 Check: `deploy/panel/helpArticles.js` article, an `ADMIN_NEWS_PENDING` entry id 'f454-photo-ask' in `apps/dashboard/src/crm/logic/whatsNew.ts`, the member What's new draft line, and the `docs/system-map` rows for the photo store and member alerts; proof: grep.
- [ ] 5.6 Check: before the app release, a "Needs you" line for his Play Data safety and Apple App Privacy "Photos" update (design D14) in `docs/OWNER-INBOX.md`; proof: grep.
- [ ] 5.7 Check: a fresh agent runs openspec-verify-change and writes verify.md, one row per scenario with its exact title, built, proof, PASS.

## Open from build
