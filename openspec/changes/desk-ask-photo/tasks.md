# Tasks: desk-ask-photo (F584, R-1135)

State, 24 Dec 2026: plan reviewed two times and made smaller. Nothing is built. Next: real cloud pictures (0.3), then his yes.
His yes to the Preview build gets its own line here, in his words, with date and time.
"N" = 0190 (main manager, 24 Dec 2026, 00:36). Paths `src/` and `test/` in part C are under `apps/mobile/`.

## 0. Before the build

- [x] 0.1 Two fresh reviews with the code and the system map: `review.md`. The plan was repaired after each, 24 Dec 2026.
- [ ] 0.2 member-words review of `design.md` "Screen states", the card lines, `handoff-admin.md` and tasks B1, C8, E1, E2. The final
  words replace the drafts in these files, English and Hinglish where the panel has it.
  The English words are final since 24 Dec 2026 (member-words, Gemini); the Hinglish is still a draft.
- [ ] 0.3 Pictures of the real page on `lab/r1135-design` (design.md "Design call"): read each picture, repair, show him with the two
  questions. His answers go in `proposal.md`, his yes in its Gate. The plan is built with A and A; another answer changes the
  plan first (openspec-update-change).
- [ ] 0.4 Look on origin/main; proof: `docs/release/live-db.json` and the notice text. Needed: R-1131 and R-1134; the
  notice says "MettleUp never gets these photos" on progress photos, in both languages; the nightly copy in small pieces (0188) is live; 0175
  is live (fact: since 23 Dec 2026, 23:12 IST). One is missing: stop and report. Then set N in this folder and in
  `docs/changes/R-1135.json`, and run `python D:/Brain/tools/openspec/impact_scan.py` on the files of A, C and E; a new
  neighbour goes in the design first.

## A. Database (supabase)

- [x] A1 (written; CI has not run it yet) Test first: `supabase/tests/<N>_desk_ask_photo.sql`, in the form of `0167_desk_ask.sql`. Cases:
  - **Calls:** a photo with an open request is stored and `photoAt` is set; the same photo again counts nothing; the 6th different
    photo of a day = TOO_MANY and the 5th stays; 80,001 characters, a PNG and empty text = BAD_PHOTO; no request = NO_REQUEST;
    closed = DECLINED; joined = JOINED for send and remove, and `gym_member_photos` is unchanged; `noPhoto` = NO_PHOTO; the gym's
    plan has ended: send = GYM_CLOSED, remove still deletes; gym B's key reads `{}`; anon reads no table; member B's key changes
    nothing of member A; remove with no photo = `removed: false`.
  - **Triggers:** joined with a live `memberId` copies, then deletes; a desk photo stays and the request photo goes; `noPhoto` in the
    same save or before 'joined' = deleted, never copied, also after a second 'joined' save; lost, deleted, leave the gym (also
    when the gym's plan has ended), under 18 delete, Delete account, `_desk_ask_tidy` and "Remove test member" delete it; a
    reinstall ('merged') keeps it; under 18 delete after the join deletes a 'MettleUp app' member photo and keeps a desk photo; a
    "Become a member" request with a photo is untouched; a forced error in the copy keeps the desk's save AND the request photo.
  - **Answers:** `member_ask_desk` has `photo` false, then true, null with `noPhoto`; `askedAt` is the same in a second ask of the same
    request and new in a new request; `member_membership` has `deskAsk.photo`; all other answers are the same as before.
- [x] A2 (written, NOT live; CI has not run it yet) `supabase/migrations/<N>_desk_ask_photo.sql`: design.md "Database step N", points 1 to 9; proof: test A1, run two times.
  Head: what, why, "NOT APPLIED LIVE", undo.
- [ ] A3 Run again in CI: tests 0032, 0043, 0125, 0136, 0144, 0151, 0165, 0167, 0169, 0951, `supabase/tests/security.sql` and
  `supabase/tests/uat_access_matrix.sql` (add the 2 member functions to the lists of both), the restore drill.
- [ ] A4 Live step, only after his yes that names step N; proof: a dated line in `docs/release/live-db.json` and
  `docs/qa/live-db-changes.txt`. A helper with the browser runs it in the Supabase SQL editor, then reads the
  catalog (2 member functions, 2 triggers, 4 swaps) and the bytes of the two photo tables together.

## B. Admin panel (Admin chat)

- [ ] B1 Send `handoff-admin.md` to the Admin chat after A3 is green (proof: its tests). It builds P1 to P9 and the owner help article in
  `deploy/panel/helpArticles.js`, next to the line on "Ask the desk to add me": "If a member sends a photo with the request, you see it beside the name. Tap it to see it bigger. When you add the member, the photo is saved on their page, unless you remove it from the form first."
- [ ] B2 Panel deploy with his yes, after A4; proof: a live read with the test gym Crispy Curves, date and time in `verify.md`.

## C. Member app (apps/mobile, Android and iPhone alike)

- [x] C1 Test first `test/shop/deskPhoto.test.ts`, then `src/shop/deskPhoto.ts` (design.md "App: parts"): each condition of
  D3 and D4; the card lines; every server answer -> its state (S5, S12, S13, S15); an unreadable answer -> S6; all words.
- [x] C2 `src/shop/frontDesk.ts` `askDeskFrom`: keep `photo` when it is true or false, and `askedAt` when it is a number. Tests:
  `test/shop/frontDesk.test.ts`, `membership.test.ts`, `deskAskCard.test.ts`, `gymApi.test.ts`; an answer without `photo` stays as today.
  - `src/shop/membership.ts`: `deskAsk: {at, photo?}`. `src/shop/deskAskCard.ts` `deskAskStep`: the card made from the answer gets it too.
  - `src/shop/gymApi.ts`: `apiSendDeskPhoto(key, jpeg)` and `apiRemoveDeskPhoto(key)` with `DESK_PHOTO_MS = 15_000`; a missing function
    (PGRST202) = S15. The picture is never logged and never in an error report.
- [x] C3 Test first `test/shop/deskPhotoSend.test.ts`, then `src/shop/deskPhotoSend.ts` (design.md "App: parts", "Files"). Cases: the sizes
  of D7; a real JPEG with a place in it: no place and no phone model in our bytes, a turned picture is upright; the picker's file is
  deleted, a file outside the app's cache never; one send at a time; a failed send keeps the file; `clearDeskPhoto()` leaves no file
  and no note. The pick is `launchFor('desk-photo', launch)`; the gallery asks no question about access.
  - `src/lib/pendingPick.ts`: `PickPurpose` gets `'desk-photo'`, nothing else. Test `test/tracker/phase3PhoneReview.test.ts`: a
    'profile-photo' note is never taken as 'desk-photo', and the other way round.
  - `src/cloud/account.ts` `signOutAccount`: first line `clearDeskPhoto()`, its error is only logged. `src/backup/backupCoverage.ts`:
    `'mettleup.deskPhotoShown': 'for which desk request the photo page was shown'` (not backed up).
- [x] C4 `src/shop/DeskPhotoScreen.tsx`, route `src/app/desk-photo.tsx` (proof: flow D1): states S1 to S17, the `from` table and its clean-up
  effect (design.md). Use `Screen`, `Card`, `PrimaryButton`, `GhostButton`, `TextLink`. Wait 260 ms before the camera opens,
  as `edit-profile.tsx` does. Test ids: `desk-photo-screen`, `-take`, `-gallery`, `-skip`, `-preview`, `-use`, `-again`, `-try-again`,
  `-without`, `-done`, `-remove`, `-note`.
- [x] C5 Open the page after the ask. Test first `test/onboarding/deskPhotoAfterAsk.test.ts`; then `src/shop/deskPhotoOpen.ts` and:
  - `src/app/find-gym.tsx` and `src/shop/MembershipCard.tsx`, both `askTheDesk`. The line `if (r.ok && !r.linked) askWhenDrawn();` becomes:
    `if (r.ok && !r.linked) { const next = await deskPhotoAfterAsk(r, link.memberId, await adultHere()); if (next) await openDeskPhoto(next, 'ask'); else askWhenDrawn(); }`
  - `src/onboarding/gymFirstApi.ts`: `photoNext` and `takeDeskPhotoNext()`. In `askDesk`, after `comeBack: 'asked'`, the same `await`; `next`
    goes in `photoNext`; `askWhenDrawn()` runs when there is no `next` or the host is `welcome`. When `verifyRun` changed meanwhile (she
    went Back), `photoNext` is not set.
  - `src/shop/VerifyMembership.tsx`: the effect for host `app`, and `isComeBack(...)` only when `deskPhotoPage.open` is false.
  - `src/app/_layout.tsx`, the start block with `takeLandOnGym()`: first `void clearDeskPhoto()`; after `takePendingCheckIn()` the rule of design.md
    "After the welcome" with `openDeskPhoto(next, 'welcome')`. When there was a `next`, `appCheckWaiting` and `joinPathAtStart` open nothing.
  - Cases: the 3 places with `photo` false, true and missing; the welcome; under 18 typed after the ask; a check-in waits; Back before
    the answer; the question about notifications comes one time in each.
  - Built 24 Dec 2026; proof: `test/onboarding/deskPhotoAfterAsk.test.ts`, 22 cases (18 red before, all green after). The line of the two
    `askTheDesk` is one tested function, `afterDeskAsk` in `deskPhotoOpen.ts`; the rule "After the welcome" is `deskPhotoAfterWelcome` there.
    On the welcome the question comes at once, before the photo rule is read, so its moment is the same as before.
- [x] C6 `src/shop/MembershipCard.tsx`: line and link on the waiting card (test id `gym-desk-ask-photo`), under the card's line and above
  "Refresh", with `deskPhotoLine`; the link pushes `/desk-photo?from=card`, with `&has=1` for `photo: true`. Proof: flow D1. The card
  reads again when the page closes (focus).
- [x] C7 Test builds: `src/shop/membershipQa.ts` and `src/app/qa-plan.tsx`, `deskphoto=on|fail|off`, read only together with `desk=sent` and with
  the same gate as `setQaDesk`; proof: `test/shop/deskPhoto.test.ts` and flow D1. Without `deskphoto` every answer is as today.
  - The ask answers `{ok: true, linked: false, photo: <has>, askedAt: <time of the first ask>}`; `has` starts as false.
  - `on`: the send sets `has` to true and answers `{ok: true, photo: true}`; remove sets it to false and answers `{ok: true, removed: true}`.
    `fail`: both answer as with no internet, each time.
  - After the ask, `qaMembershipAnswer` with `mship=notlisted` has `deskAsk: {at: askedAt, photo: has}`. So the card shows "Add your photo" after
    skip and remove, "Change photo" after a send.
  - `slow` (added in the build): as `on`, but each answer comes after 8 seconds, for the pictures of "Sending…" and "Removing…".
  - `mettleup://desk-photo?from=card&qa=<state>` (added in the build) shows one state that a cloud phone cannot reach by itself; a store
    build ignores `qa`.
  - One log line after our copy is made: `[desk-photo] 320x320, <n> bytes`.
- [ ] C8 Words outside the page; proof: `test/lib/whatsNew.test.ts` and the words review 0.2.
  - `app.json`: in `cameraPermission` "a profile photo" becomes "a profile photo, a photo for your gym"; in `photosPermission` "your
    profile photo" becomes "your profile photo, a photo for your gym".
  - What's new, `src/lib/whatsNew.ts` (next version) and the draft in `PROGRESS.md`: "When you tap “Ask the desk to add me”, you can now add a photo of your face, so the front desk knows it is you."
  - Member help article "Join your gym in the app" (`deploy/panel/helpArticles.js`), marked `unreleased` until the app release: "When you ask your gym to add you, you can add a clear, recent photo of your face, so the front desk knows it is you. You can skip it. Only your gym's staff can see it. While your request waits, you can change or remove the photo on the Gym tab. After your gym has added you, only the front desk can change or remove it. If your gym does not add you, we delete it."

## D. Tests on phones and pictures

- [x] D1 `apps/mobile/qa/uat-desk-photo.yaml`, part `u1135` in `run-device-qa.sh`, `qa-device.yml` and `scripts/ci/qa_shards.py`:
  `mship=notlisted&desk=sent&deskphoto=on`: ask on the Gym tab -> page -> gallery photo -> preview -> use -> card "Your photo is with your
  request." -> change -> remove -> card "Add your photo". Second run: camera refused; `deskphoto=fail` -> "Try again" -> "Continue without a
  photo". Third run: the ask on the welcome -> "Request sent" -> "Skip for now" -> the app opens with the page on top -> skip -> Workout tab.
  Copy the gallery picture from `uat-rel-r634-g-photos-kept.yaml`, camera refused from `p0-permissions-off.yaml`, the welcome from
  `uat-lab-1b-desk.yaml`.
  - State 24 Dec 2026: written and wired, not run on a phone yet. Done: from the Gym tab card: gallery, crop page, preview, another
    photo, sent, change, remove, slow, no internet (with and without an earlier photo), camera refused, and 6 states by link; pictures
    `rel-r1135-*.png`. With C5 added: "ask -> page opens by itself" (picture 00; also after the new start in step 8) and the third run,
    the welcome (step 10, pictures 29 to 31). Proof: the flow checks of `scripts/ci` have no finding. The phone run is D3.
- [x] D2 `apps/mobile/qa/ios-desk-photo.yaml`, `ios-r1135` in `ios.yml` (TRIAL_NAMES), a flow with the answers of D1: ask -> page -> gallery
  (picture added with `simctl addmedia`, as `ios-save-to-gallery.yaml`; before it `simctl privacy booted revoke photos com.mettleup.app`,
  which gives less than "Limited access") -> preview -> use -> card; swipe = skip; camera refused.
  - State 24 Dec 2026: written and wired (trial `ios-r1135`, alone), not run on a phone yet; the same steps as D1, pictures
    `ios-r1135-*.png`. The flow's own launch also keeps the photos closed (`photos: deny`): Maestro allows everything otherwise. With
    C5 added: "ask -> page opens by itself" (picture 00). Proof: the flow checks of `scripts/ci` have no finding. The phone run is D3.
- [ ] D3 Try-out round of flows D1 and D2 on `lab/desk-ask-photo`: all faults in one run, target 2 rounds. The log line of 3 test
  pictures says over 30 KB on average: stop and report.
- [ ] D4 Push `land/desk-ask-photo`, read CI: every row of the impact map. The whole phone set runs.
- [ ] D5 `preview/desk-ask-photo` after A4 and B2 (without step N he sees no page), link to him with at most 5 things to test.
- [ ] D6 Fresh-eyes review of the pictures, repairs, then a fresh agent (high) proves each scenario on the built app with the live test gym and
  writes `verify.md` with dated live reads.
- [ ] D7 `docs/system-map/features.json`: rows F-server-625, F-server-412, F-panel-3904, F-phone-941, one new row; review by the map test in CI;
  then archive.

## E. Legal text (our words; date = the day of the app release)

- [ ] E1 `docs/legal/privacy.body.html` (proof: `data-flows` test in CI, words review 0.2):
  - Section 2, after "If your number is not on your gym's list", a new point: "**A photo with your request (only if you
    add one):** after you tap "Ask the desk to add me", you can add a clear photo of your face. We send it only when you
    tap "Use this photo". Only that gym's team can see it, to recognise you. It has no web address, other members never
    see it, and we do no face recognition. **While your request waits,** you can change or remove it in the app. We delete it
    when you remove it, when the gym closes your request, when you leave the gym or delete your account, or 30 days after you
    sent it. **After the gym has added you,** the photo is part of your member record at that gym. It stays there until the
    gym removes it, also when you leave the gym or delete your MettleUp account. If we find out that you are under 18, we
    delete the photo that came from the app from there too. To change or remove it, ask the front desk. If the gym does not
    help you, write to contact@mettleup.fit."
  - Section 4B: "The photo that you add to your request. We send it only when you tap "Use this photo"."
  - Section 6, row "Join photo" becomes "Join photo (from the join page or from the app)": "30 days after you send it, whether
    or not you join. A photo from the app goes earlier when you remove it, when the gym closes your request, or when you leave
    the gym while your request waits. If the gym adds you as a member, it stays as your member photo until the gym removes it or
    we find out that you are under 18."
  - "What changed": "Sections 2, 4B and 6: you can now add a photo of your face when you ask your gym's desk to add you. The
    notice says who sees it, when we delete it, and who removes it after the gym has added you." New date at the top and the end.
- [ ] E2 `docs/legal/privacy-hi.body.html`, the same 4 places (proof: words review 0.2, each sentence against E1):
  - Section 2: "**आपकी रिक्वेस्ट के साथ फ़ोटो (सिर्फ़ अगर आप जोड़ें):** "Ask the desk to add me" पर टैप करने के बाद आप अपने चेहरे की साफ़ फ़ोटो जोड़
    सकते हैं। हम इसे तभी भेजते हैं, जब आप "Use this photo" पर टैप करते हैं। आपको पहचानने के लिए इसे सिर्फ़ उस जिम की टीम देख सकती है। इसका कोई
    वेब पता नहीं है, दूसरे मेंबर इसे कभी नहीं देखते, और हम चेहरे की पहचान वाली तकनीक इस्तेमाल नहीं करते। **जब तक आपकी रिक्वेस्ट का जवाब नहीं आता,**
    आप ऐप में फ़ोटो बदल या हटा सकते हैं। हम इसे तब मिटा देते हैं, जब आप इसे हटाते हैं, जब जिम आपकी रिक्वेस्ट बंद करता है, जब आप जिम छोड़ते हैं या
    अपना अकाउंट मिटाते हैं, या भेजने के 30 दिन बाद। **जिम के आपको जोड़ने के बाद** यह फ़ोटो उस जिम में आपके मेंबर रिकॉर्ड का हिस्सा है। यह वहाँ तब तक
    रहती है, जब तक जिम इसे हटा न दे, चाहे आप जिम छोड़ दें या अपना MettleUp अकाउंट मिटा दें।
    अगर हमें पता चले कि आपकी उम्र 18 साल से कम है, तो ऐप से आई यह फ़ोटो हम वहाँ से भी मिटा देते हैं। इसे बदलने या हटाने के लिए फ़्रंट डेस्क से कहें। अगर जिम
    मदद न करे, तो contact@mettleup.fit पर लिखें।"
  - Section 4B: "आपकी रिक्वेस्ट के साथ जोड़ी गई फ़ोटो। हम इसे तभी भेजते हैं, जब आप "Use this photo" पर टैप करते हैं।"
  - Section 6, row "जॉइन फ़ोटो" becomes "जॉइन फ़ोटो (जॉइन पेज से या ऐप से)": "भेजने के 30 दिन बाद, आप जॉइन करें या न करें। ऐप से भेजी गई फ़ोटो इससे
    पहले मिट जाती है, अगर आप उसे हटाते हैं, जिम आपकी रिक्वेस्ट बंद करता है, या रिक्वेस्ट का जवाब आने से पहले आप जिम छोड़ते हैं। अगर जिम आपको मेंबर
    के तौर पर जोड़ता है, तो यह आपकी मेंबर फ़ोटो बनी रहती है, जब तक जिम उसे हटा न दे या हमें
    पता न चले कि आपकी उम्र 18 साल से कम है।"
  - "What changed" line: "सेक्शन 2, 4B और 6: जिम के डेस्क से खुद को जोड़ने के लिए कहते समय अब आप अपने चेहरे की फ़ोटो जोड़ सकते हैं। नोटिस बताता है
    कि उसे कौन देखता है, हम उसे कब मिटाते हैं, और जिम के आपको जोड़ने के बाद उसे कौन हटाता है।"
- [ ] E3 `docs/legal/data-flows.json`, row `join-photo`: the app is a second source (platform web, android, ios), `keep_for` and `how_deleted`
  with the words of Section 6, `under18` stays `not_collected`. `src/shop/joinTerms.ts` `TERMS_AGREED_VERSION` = the new date, with
  `test/shop/joinAgreement.test.ts` and `test/shop/termsReask.test.ts`. Another change of the same release has moved it: use that date.
- [ ] E4 Store forms before the app release, after his yes; proof: read back, date in `verify.md`. Play Data safety and Apple App Privacy,
  "Photos": collected, optional, for the function of the app, linked to the person, shared with the gym. A helper with the
  browser fills them in (simpleapps108 window).

## Open from build

- C3: the unit test proves that no place, time or phone model is in our bytes (`src/shop/jpegClean.ts` drops every note, whatever the phone writes) and that the square is cut from the upright picture of the phone's own reader. That a sideways photo is upright on a real phone is seen in D3 only. Pick: keep it like this. Answer: yes; D3 reads that picture.
- C3: when Android closes the app behind the camera, the picker's own first file can stay in the app's cache; we delete the one that the picker gives back. Pick: accept it (the cache is private to the app, and "Erase all data" empties it). Answer: yes, accepted.
- C4: "We could not send your photo ... continue without a photo" also shows when she changes a photo that is already with her request; then the older photo stays with the desk. Pick: keep the final words. Answer: no, "without a photo" is not true there. With a photo already with the request, the state says "We could not send your new photo. Please try again, or keep the photo that is with your request." and its buttons are "Try again" and "Keep my photo" (closes the page, sends nothing). Built.
- C4: the page closes by itself for a member under 18 or with no gym (also from a link). Pick: keep it, as the card has the same rule. Answer: yes.
- D1: "ask -> page" and the third run (the welcome) need C5. Pick: the first flow opens the page from the Gym tab card; the two steps are added with C5. Answer: yes.
- D2: the crop page of the iPhone is Apple's own ("Move and Scale"); its button "Choose" is known from Apple's picker, not seen in our build. The flow takes that step only when the button is there. Pick: read the picture `ios-r1135-03-crop` of the first try-out round (D3). Answer: yes.
- D1: part u1135 is in shard 2 with a guess of 15 minutes. Pick: put the real time in `qa_shards.py` after D3. Answer: yes; it is in shard 3 since the Saturday batch came in.
- C5: when she leaves the Gym tab before the desk's answer (up to 15 seconds on a slow network), the page does not open over the page that she is on, for example a workout; the question about notifications comes as before, and the card on the Gym tab offers "Add your photo". Built like this. Pick: keep it. Answer: yes, keep it.
- C5: after an ask on the welcome that has a photo page to open, no other page opens by itself at that start (a WhatsApp check or a join that waits), also when the photo page itself does not open, for example for an age under 18. Pick: keep it, as task C5 says. Answer: yes, keep it.
