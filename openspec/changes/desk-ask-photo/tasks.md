# Tasks: desk-ask-photo (F584, R-1135)

State, 24 Dec 2026: plan written. Next: critic (0.1). Nothing is built.
His yes to the Preview build is still missing. It gets its own line here, in his words, with date and time.

## 0. Before the build

- [ ] 0.1 goldfish-critic with this folder, docs/system-map, openspec/specs and the code; result in `review.md`; plan repaired.
- [ ] 0.2 member-words pass on all words in design.md "Screen states", the card lines, handoff-admin.md and task E1. The
  final words replace the drafts in these files, English and Hinglish where the panel has it.
- [ ] 0.3 His answers to questions 1 and 2 are written in proposal.md. The plan is built with A and A; another answer
  changes the plan first (openspec-update-change).
- [ ] 0.4 Check on origin/main: R-1131 and R-1134 are in; the nightly copy in small pieces (0188) is live
  (`docs/release/live-db.json`). Not both: stop and report. Set N (next free number) in every file of this folder.
- [ ] 0.5 Run `python D:/Brain/tools/openspec/impact_scan.py` on the files of A, C and E; new neighbours go in the design first.

## A. Database (supabase)

- [ ] A1 Test first: `supabase/tests/<N>_desk_ask_photo.sql`, in the form of `0167_desk_ask.sql`. Cases: a photo with an
  open request is stored and `photoAt` is set; the same photo again counts nothing; the 6th different photo of a day =
  TOO_MANY and the 5th stays; 80,001 characters, a PNG and empty text = BAD_PHOTO; no request = NO_REQUEST; closed
  request = DECLINED; joined 1 hour ago with no member photo = kept true; with a desk photo = kept false and the desk's
  bytes unchanged; joined 25 hours ago = NO_REQUEST; gym B's key reads `{}`; anon reads no table; member B's key changes
  nothing of member A; remove; remove with no photo.
- [ ] A2 Same file, the trigger: joined with `memberId` copies and deletes; joined with no `memberId` keeps the copy until
  `memberId` comes; a desk photo stays; lost, deleted, leave gym, under 18 delete, Delete account and `_desk_ask_tidy`
  delete it; a "Become a member" request with a photo is untouched; a forced error in the copy leaves the desk's save.
- [ ] A3 Same file, the answers: `member_ask_desk` has `photo` false, then true; `member_membership` has `deskAsk.photo`;
  all other answers are the same as before (compare the full JSON without `photo`).
- [ ] A4 `supabase/migrations/<N>_desk_ask_photo.sql`: design.md "Database step N", points 1 to 7. Head: what, why, "NOT
  APPLIED LIVE", undo. Run it twice in the test.
- [ ] A5 Run again in CI: tests 0043, 0951, 0167, 0136, 0144, 0151, 0169, 0125, `security.sql`, `uat_access_matrix.sql`
  (add the 2 new functions to its list), the restore drill.
- [ ] A6 Live step: only with his yes that names step N. He runs it in the Supabase SQL editor. Then read the catalog (the
  2 functions, the trigger, the 3 swaps) and write the date and time in `docs/release/live-db.json` and
  `docs/qa/live-db-changes.txt`. (only you: the yes and the Run button)

## B. Admin panel (Admin chat)

- [ ] B1 Send `handoff-admin.md` to the Admin chat after A5 is green. It builds P1 to P9 and its tests.
- [ ] B2 Owner help article in `deploy/panel/helpArticles.js`, next to the line on "Ask the desk to add me" (line 247
  today): "If the member sent a photo, you see it beside the name. Tap it to make it big. When you add the member, the
  photo is saved on their page."
- [ ] B3 Panel deploy with his yes, after A6. Live read with the test gym Crispy Curves; date and time go in verify.md.

## C. Member app (apps/mobile, Android and iPhone alike)

- [ ] C1 Test first: `test/shop/deskPhoto.test.ts` for `src/shop/deskPhoto.ts`: the page opens only for `linked: false`,
  no `joinWaiting`, `photo: false`, adult; the 4 card lines of the design table; every server answer -> its state (S5,
  S6, S7, S12 to S15); an unreadable answer -> S6; words of all states.
- [ ] C2 `src/shop/deskPhoto.ts`: the pure rules and `DESK_PHOTO_WORDS`.
- [ ] C3 `src/shop/frontDesk.ts` `askDeskFrom`: keep `photo` when it is true or false. `src/shop/membership.ts`:
  `deskAsk: {at, photo?}`. Tests: `test/shop/frontDesk.test.ts`, `test/shop/membership.test.ts`; an answer without
  `photo` stays exactly as today.
- [ ] C4 `src/shop/gymApi.ts`: `apiSendDeskPhoto(key, jpeg)` and `apiRemoveDeskPhoto(key)` with `WRITE_MS`; a missing
  function (PGRST202) = "older server". The picture is never logged or put in an error report. Test `gymApi.test.ts`.
- [ ] C5 `src/lib/pendingPick.ts`: purpose `'desk-photo'`. Test: a 'profile-photo' note is never taken as 'desk-photo'
  and the other way round; a note of another member is not taken.
- [ ] C6 Test first `test/shop/deskPhotoSend.test.ts`, then `src/shop/deskPhotoSend.ts`: pick (camera: front, square
  crop; gallery: square crop), shrink to 320 with quality 0.7, then 0.5 over 58,000 bytes, note before send, one send at
  a time, retry at most once a minute, 24 hours, delete of file and note after an answer, on another gym or member, on
  leave, Delete account and "Erase all data"; nothing kept when the preview is closed.
- [ ] C7 `src/backup/backupCoverage.ts`: key `'mettleup.deskPhoto': 'a photo for the desk on its way'` (not backed up).
- [ ] C8 Page `src/app/desk-photo.tsx`: states S1 to S17 with the parts of the app (`Screen`, `Card`, `PrimaryButton`,
  `GhostButton`, `TextLink`). Test ids: `desk-photo-screen`, `desk-photo-take`, `desk-photo-gallery`, `desk-photo-skip`,
  `desk-photo-preview`, `desk-photo-use`, `desk-photo-again`, `desk-photo-done`, `desk-photo-remove`,
  `desk-photo-note`. Wait 260 ms before the camera opens, as `edit-profile.tsx` does.
- [ ] C9 The 3 places open the page after a sent request: `src/app/find-gym.tsx` `askTheDesk` (after `router.replace('/shop')`),
  `src/shop/MembershipCard.tsx` `askTheDesk`, `src/onboarding/gymFirstApi.ts` `askDesk` (after `comeBack: 'asked'`; the
  page opens from `VerifyMembership.tsx`). `askWhenDrawn()` runs when the page closes, or at once when no page opened.
  Test: `test/onboarding/deskPhotoAfterAsk.test.ts` for the 3 places, with and without `photo`.
- [ ] C10 `src/shop/MembershipCard.tsx`: line and link on the waiting card (test id `gym-desk-ask-photo`), between the
  card's line and "Refresh".
- [ ] C11 `src/app/_layout.tsx`: beside `startDeskAskFront`, start `deskPhotoAtStart()` (left-over pick -> `/desk-photo`)
  and the retry at start and at each return to the front.
- [ ] C12 `app.json`: `cameraPermission` and `photosPermission` name "a photo for your gym" beside "a profile photo".
- [ ] C13 Test builds: `src/shop/membershipQa.ts` and `src/app/qa-plan.tsx`: with `desk=sent`, `deskphoto=on` makes the
  answer `photo: false` and the send answers ok; `deskphoto=offline|joined|declined|many` give S6, S12, S13, S14. Only in
  test builds, the same gate as `setQaDesk`. One log line: `[desk-photo] 320x320, <n> bytes`.
- [ ] C14 Member help article "Join your gym in the app" (`deploy/panel/helpArticles.js`): "You can add a photo of your
  face, so the desk knows it is you. You can skip it. While your request waits, change or remove the photo on the Gym
  tab. After the gym added you, ask the desk." It has the `unreleased` mark until the app release.
- [ ] C15 Member What's new draft: "Add your photo when you ask your gym to add you. The front desk then knows it is you."

## D. Tests on phones, pictures, his yes

- [ ] D1 `apps/mobile/qa/uat-desk-photo.yaml`, part `u1135` in `run-device-qa.sh`, `qa-device.yml` and
  `scripts/ci/qa_shards.py`: ask from the Gym tab -> page -> gallery photo -> preview -> use -> card "Your photo is with
  your request." -> change -> remove -> skip. A second run: camera refused; offline; joined; declined. Copy the way to
  put a picture in the gallery from `uat-rel-r634-g-photos-kept.yaml`, and camera refused from `p0-permissions-off.yaml`.
- [ ] D2 `apps/mobile/qa/ios-desk-photo.yaml`, `ios-r1135` in `ios.yml` (TRIAL_NAMES): ask -> page -> gallery (picture
  added with `simctl addmedia`, as `ios-save-to-gallery.yaml`) -> preview -> use -> card; swipe back = skip.
- [ ] D3 One flow with "Don't keep activities" on: camera open, app closed by Android, back -> preview.
- [ ] D4 Pictures of the real page for his yes: branch `lab/r1135-design` (design.md "Design call"). Read each picture,
  repair, then show him. His words go in the Gate as `Owner yes`.
- [ ] D5 Try-out round of D1 to D3 on `lab/desk-ask-photo`: all faults in one run, target 2 rounds. Then the fence until 2
  clean runs in a row.
- [ ] D6 Read the size from the log line of 3 test pictures (light, dark, many colours). Over 30 KB on average: stop and
  report, because the storage table in design.md changes.
- [ ] D7 The picture that the app sent: read its bytes in the unit test of a real JPEG with a place in it -> no place, no
  phone model in the result; and a turned picture is upright. On a real phone path: the flow picture of the preview.
- [ ] D8 Regression runs: every row of the design's impact map with its test or flow.
- [ ] D9 `preview/desk-ask-photo`, link to him with at most 5 things to try. His words go under "State" at the top of this file.
- [ ] D10 Push `land/desk-ask-photo`, read CI. Shared part (database, app settings): the whole phone set runs.
- [ ] D11 Fresh-eyes review of the pictures; real finds repaired.
- [ ] D12 A fresh agent (high) proves each scenario on the built app with the live test gym and writes `verify.md`: request
  with photo, seen on the panel, added, on the member page; request closed, photo gone; dated live reads.
- [ ] D13 `docs/system-map/features.json`: rows F-server-625, F-server-412, F-panel-3904, F-phone-941, one new row; then archive.

## E. Legal text (Claude's words; date = the day of the app release)

- [ ] E1 `docs/legal/privacy.body.html`:
  - Section 2, after "If your number is not on your gym's list", a new point: "**A photo with your request (only if you
    add one):** after you tap "Ask the desk to add me", you can add a clear photo of your face. We send it only when you
    tap "Use this photo". Only that gym's team can see it, to recognise you. It has no web address, other members never
    see it, and we do no face recognition. While your request waits, you can change or remove it in the app. If the gym
    adds you, it stays as your member photo until the gym removes it. If the gym closes your request, or you leave the
    gym, we delete it at once. With no answer, we delete it 30 days after you sent it."
  - Section 3, "Progress photos": the sentence "MettleUp never gets your photos." becomes "MettleUp never gets your
    progress photos." (else the notice says a thing that is not true any more).
  - Section 4B: the photo with the request, sent only by the tap.
  - Section 6, row "Join photo": "Join photo (from the join page or from the app)", with the times above.
  - "What changed": one line, new date at the top and at the end.
- [ ] E2 `docs/legal/privacy-hi.body.html`: the same 5 places in Hindi, with the words "फ़ोटो", "रिक्वेस्ट", "जिम की टीम" as the
  notice uses them now. Section 3: "MettleUp को आपकी प्रोग्रेस फ़ोटो कभी नहीं मिलतीं।"
- [ ] E3 `docs/legal/data-flows.json`: row `join-photo` gets the app as a second source (platform web, android, ios),
  `keep_for` and `how_deleted` as D11 of the design, `under18` stays `not_collected`.
- [ ] E4 `src/shop/joinTerms.ts` `TERMS_AGREED_VERSION` = the new date, with `test/shop/joinAgreement.test.ts` and
  `test/shop/termsReask.test.ts`. Another change of the same release moved the date already: use that date, one re-ask.
- [ ] E5 Store forms before the app release: Play Data safety and Apple App Privacy, "Photos": collected, optional, for the
  function of the app, linked to the person, shared with the gym. (only you: your store accounts)

## Open from build
