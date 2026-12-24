# Design: desk-ask-photo (F584, R-1135)

Made smaller after the second review, 24 Dec 2026 (review.md). Member words are drafts until task 0.2.
"N" = 0190 (main manager, 24 Dec 2026). App paths are under `apps/mobile/`.

## How it works today (read in the code, 24 Dec 2026)

- **The ask:** `member_ask_desk(p_key)`. The live text is the one of 0175, live since 23 Dec 2026, 23:12 IST; step N starts from
  it. It writes one enquiry `ask-<id>` with a `deskAsk` block (`at`, `appMember`, ...). A second ask on the same open request
  keeps the request and moves `deskAsk.at`; `createdAt` stays.
- **Who calls it:** `src/app/find-gym.tsx` `askTheDesk`, `src/shop/MembershipCard.tsx` `askTheDesk` (Gym tab) and
  `src/onboarding/gymFirstApi.ts` `askDesk` (verify page). The verify page is drawn on the welcome, on `/verify-gym` and on the
  invite page. On the welcome the app's page navigator is not there. `useGymFirst.host` says which: `welcome` or `app`.
- **The card:** `member_membership` -> `_join_waiting` -> `{deskAsk: {at}}`. `MembershipCard.tsx` reads it at each focus of the tab.
- **A request ends** through `_r1082_closed` (linked = 'joined', left = 'lost'), "Close as not a member" ('lost' with
  `declined`) and `_r1082_forget` (30 days, under 18). When the gym's MettleUp plan has ended, `_plan_gate_crm` refuses
  saves of a request; `_r1082_forget` passes it with `forgeai.hq` for its own statement.
- **Two private photo tables, no web address:** `join_photos` (0148: one for one enquiry, at most 80,000 characters, 30 days)
  and `gym_member_photos` (0043: one for one member on the list, at most 100,000 bytes). No plan check lies on them.
- **Found under 18:** one database function handles it for the gym, `gym_member_under18_delete` (text of 0167). It does not
  touch `gym_member_photos` today.
- **The panel form:** `MemberFormSheet` saves a photo only for a newly made member. "Bring them back" skips `beforeSave`.

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | The page comes AFTER the request was sent. It never delays or stops the request | Nobody leaves because of it |
| D2 | One page, `/desk-photo`. In the set-up app it opens right after the ask. After an ask on the welcome it opens as the first page when the welcome has ended and the tabs show. The card on the Gym tab is the second way in | One page to build and test |
| D3 | It opens by itself only when: adult, `linked: false`, no `joinWaiting`, `photo: false`, `askedAt` is a number, not shown yet for this request. No `photo` in the answer = an older server or a request marked "no photo" = no page | No dead end with any mix of versions |
| D4 | One time for one request: AsyncStorage `mettleup.deskPhotoShown` = `<member id>\|<askedAt>`, written when the page opens. `askedAt` = the time of the first tap (the enquiry's `createdAt`) | A second ask does not open it again. Another gym = another member id |
| D5 | Skip, Back, the iPhone swipe and "Continue without a photo" are the same: close | Asked, never pushed |
| D6 | One photo for one request; a new one takes the place of the old one | Smallest data |
| D7 | 320 x 320, square, a new JPEG with 0.7 (about 20 KB); over 58,000 bytes once more with 0.5; still over: S7. No place, time or phone model is in it. Front camera first | The store and the panel part of the web join page |
| D8 | Store: `join_photos` under her request. The server copies it to `gym_member_photos` when the gym adds her | No new table |
| D9 | Who reads: the owner and every signed-in staff member of that gym, through `owner_join_photo` and `owner_member_photos`. No member function gives a photo back. HQ has no screen for it | The people who see desk photos today |
| D10 | The desk always wins: a desk photo that exists stays. When the desk removes the photo on the form or takes its own, the request gets `deskAsk.noPhoto = true`. The copy and `member_desk_photo` obey it | A photo that the desk removed stays away |
| D11 | Change and remove in the app only while the request waits. After the join: at the desk (question 2, pick A) | It is then a record of the gym |
| D12 | "Remove my photo" and leaving the gym delete the photo directly in the database, also when the gym's MettleUp plan has ended | The notice promises it |
| D13 | Found under 18: `gym_member_under18_delete` also deletes the member photo that came from the app (`by_staff` null, `by_name` 'MettleUp app'). A photo that the desk took stays the gym's record | One place handles it already |
| D14 | Nothing is kept on the phone. No send by itself later. A photo that Android left behind when it closed the app is deleted, not used; she taps "Add your photo" again | Simple and honest |
| D15 | Under 18: no page, no card line. `adultHere()` is asked again before the page opens | No face photo of a child |
| D16 | "Use this photo" is her yes for this one photo; the line above it says who gets it. No new tick box, no face recognition, no second alert to the desk | One request, one alert |
| D17 | The notice changes, so every member with a gym agrees once more (`TERMS_AGREED_VERSION`). Another change of the same release uses the same date: one question | The rule of the app |
| D18 | `askWhenDrawn` (the question about notifications) waits until the page is closed. On the welcome it comes right after the ask, as today, because the page opens later | Never two questions on top of each other |

**Storage:** new photos are about 20 KB, desk photos up to about 60 KB; the database holds 55 of 500 MB. When the two photo
tables hold **60 MB together**, or the database passes 300 MB, photos move to file storage in their own change (60 MB costs
2.4 of the 5 GB of nightly copies in a month). Task A4 writes the sum of today. The nightly copy in small pieces (0188) is live first.

## Database step N (`supabase/migrations/<N>_desk_ask_photo.sql`)

Safe to run twice. The undo is written in the head. Every helper and trigger function: no grants.

1. **`_desk_photo_req(m public.gym_members)`**: her newest open enquiry with a `deskAsk` object, `appMember` = her id, no
   `selfJoin` object, for update. **`_desk_photo_state(p_gym, p_enquiry) -> jsonb`**: null when `noPhoto` is true, else true or
   false (a `join_photos` row exists).
2. **`member_desk_photo(p_key text, p_photo text) -> jsonb`** (anon, authenticated), in this order:
   1. `_member(p_key)`; none, or left -> `{error: 'NO_GYM'}`. `_join_photo_ok` false -> `{error: 'BAD_PHOTO'}`.
   2. Gym row lock (as 0175). `_self_join_closed` -> `{error: 'GYM_CLOSED'}`.
   3. Open request: `noPhoto` -> `{error: 'NO_PHOTO'}`. The same picture is stored already -> `{ok: true, photo: true}`, nothing
      is counted. 5 pictures stored for this request on this India day (`deskAsk.photos`, `photosOn`) -> `{error: 'TOO_MANY'}`.
      Else store it (`on conflict` replace, `created_at` now), set `deskAsk.photoAt` (ms), `photos`, `photosOn`, `updatedAt`,
      version from `_r1082_version` -> `{ok: true, photo: true}`.
   4. No open request: her newest request with `deskAsk` answers: 'joined' -> `{error: 'JOINED'}`; `declined` block ->
      `{error: 'DECLINED'}`; else `{error: 'NO_REQUEST'}`. Nothing is stored.
3. **`_desk_photo_drop(p_gym uuid, p_member uuid) -> int`**: gym row lock first. Then it deletes the `join_photos` rows of all
   requests with `appMember` = her id and no `selfJoin` object, in any status. Then, in its own exception block, it sets
   `photoAt` null, `updatedAt` and a new version on her open request, with `forgeai.hq` 'on' and the old value put back after
   it, exactly as `_r1082_forget` does. So it works when the gym's plan has ended too. Returns how many photos it deleted.
4. **`member_desk_photo_remove(p_key text) -> jsonb`** (anon, authenticated): open request -> `_desk_photo_drop` -> `{ok: true,
   removed: true|false}`. No open request and the newest is 'joined' -> `{error: 'JOINED'}`. Else `{ok: true, removed: false}`.
5. **Trigger `gym_members_desk_photo_left`**, after update of `left_at`, when `left_at` is new and `left_reason` is not
   'merged': `_desk_photo_drop(new.gym_id, new.member_id)`. A reinstall ('merged') keeps the request and its photo.
6. **Trigger `crm_records_desk_photo`**, after update, `kind = 'enquiry'`, when the OLD **or** the NEW data has a `deskAsk`
   object and none of the two has a `selfJoin` object. It calls `_desk_photo_settle`. First match wins:
   1. the row is `deleted`, the new data has no `deskAsk` object, `noPhoto` is true, status is 'lost', or `appMember` is gone ->
      delete the request photo.
   2. status 'joined' and `memberId` is a member record that is not deleted: a `gym_member_photos` row exists -> delete the
      request photo. Else insert the copy (`by_staff` null, `by_name` 'MettleUp app', `on conflict do nothing`), read that the
      row is there, then delete the request photo.
   3. Else nothing: the 30 days of `keep_rules` delete it.
7. Triggers 5 and 6 work inside `exception when others` with a warning: they never stop a save or a leave.
8. **Counted text swaps**, the way of 0173: each old text is one line, is found exactly once, else the file stops; skipped when done.
   - `member_ask_desk`: `'sent', true, 'gymName', g.name)` also gets `'photo', _desk_photo_state(g.gym_id, eid)` and `'askedAt'`
     (`mine.data->>'createdAt'` as a number when it is digits, else `now_ms`).
   - `_join_waiting(uuid, text, uuid)`: `jsonb_build_object('at', e.data->'deskAsk'->'at')` also gets `'photo'` by the same function.
   - `member_account_delete`: before `delete from public.member_items where member_id = uid;` a loop over `gym_member_signins` of
     uid with `_desk_photo_drop(gym, member)`.
   - `gym_member_under18_delete`: before `perform public._r1082_forget(m.gym_id, m.member_id, null);` the delete of D13, for
     `coalesce(m.roster_id, _sure_roster(m.gym_id, _norm_phone(m.checkin_phone), m.name, true))`.
9. `keep_rules` row `join_photos`: 30 days stays; `notice_line` becomes the new row of the notice (E1).

**Decided in the build of N (24 Dec 2026), where the text above was silent:**

- A photo whose length is not a multiple of four is `BAD_PHOTO` too: the copy for the member record is decoded later and must not fail.
- A key that nobody has raises `BAD_KEY`, as in every member call. `member_desk_photo_remove` also answers `NO_GYM` after she left.
- `member_desk_photo` looks again if she left after it got the gym's lock, so a photo is never stored for a member who just left.
- `_desk_photo_drop` returns at once, without the gym's lock, for a member who never asked the desk: most people who leave.
  It clears `photoAt` on all her open requests (after a reinstall there can be two), not only on the newest.
- `photoAt` is the clock at that moment, not the start of the call: it always changes, so the panel reads again.
- Trigger 6 is `_desk_photo_on_request`, trigger 5 `_desk_photo_on_left`. Both and `_desk_photo_drop` write a caught error down with
  `_fault` (0191), whichever of the two files is live first.
- In `member_account_delete` a photo that cannot be deleted stops the delete, and she can try again: never "deleted" with a photo left.
- "Safe to run twice" is proven in CI: the test names the file in `-- RERUN:`, and `scripts/ci/db_checks.sh` runs it again first.
- 0125, 0167 or 0175 run again bring back an old body: run N again after them.

## The desk's form: the order of the calls

`ConvertFlow` gives `MemberFormSheet` two new values, only for a desk request: `enquiryId` and `serverCopiesPhoto`.

1. `beforeSave({photoTouched})` runs first, on Save and on "Bring them back": ONE save, `updateEnquiry(id, {onlyIfOpen: true,
   deskPhotoOff: true})` when the desk removed the photo or took its own, else without `deskPhotoOff`. The store writes
   `deskAsk.noPhoto = true`; the server deletes the request photo in the same step. If it fails, nothing is saved.
2. The member is saved (or brought back), then the plan. The server closes the request and copies an untouched photo.
3. The form saves a photo only when the desk took its own. It does so also for "Same person", for "Bring them back" and for a
   second press after the plan failed, so the desk's own photo is never lost.
4. `markEnquiryJoined`, then `forgetMemberPhoto(member.id)`, so the member page reads the photo again.

## Versions

| App | Server | Panel | Result |
| --- | --- | --- | --- |
| old | with N | any | Reads only `at`; no page; as today |
| new | without N | any | No `photo` in the answer: no page, no line on the card |
| new | with N | old | Not planned (the app is last). The photo shows on the member page after "Add as member" |
| new | with N | new | Everything |

## App: parts

- **`src/shop/deskPhoto.ts`** (pure): `DESK_PHOTO_WORDS`; `deskPhotoDue(answer, adult, memberId, storedKey)`;
  `deskPhotoState(answer)`; `deskPhotoLine(membership, adult)`; `deskPhotoPage = {open: false}`.
- **`src/shop/deskPhotoSend.ts`** (phone parts): `deskPhotoAfterAsk(answer, memberId, adult): Promise<DeskPhotoNext | null>`
  (`{memberId, askedAt}` = open the page; it reads the stored key), `markDeskPhotoShown(next)`, `pickDeskPhoto('camera' | 'gallery')`,
  `sendDeskPhoto()`, `clearDeskPhoto()`.
- **`src/shop/deskPhotoOpen.ts`**: `openDeskPhoto(next, from)`: `await markDeskPhotoShown(next)`, then
  `router.push('/desk-photo?from=<from>')`.
- **`src/shop/DeskPhotoScreen.tsx`** (all states) and the route `src/app/desk-photo.tsx`. The gym's name comes from `useGymShop`.

| `from` | Who opens it | First state | When the page goes away in any way |
| --- | --- | --- | --- |
| `ask` | the ask in Find my gym, the Gym tab and the verify page with host `app` | S1 | `clearDeskPhoto()`, then `askWhenDrawn()` |
| `welcome` | `_layout.tsx`, after the welcome | S1 | `clearDeskPhoto()` |
| `card` | the link on the Gym tab card; `&has=1` when the card says `photo: true` | S1, with `has=1` S16 | `clearDeskPhoto()` |

- The last column runs in the clean-up of one effect of the page, so the iPhone swipe does the same as "Skip for now". The same
  effect sets `deskPhotoPage.open` to true and back to false.
- **Verify page:** `useGymFirst` gets `photoNext: DeskPhotoNext | null`, beside `landOnGym` and NOT in `START` (a reset must not
  clear it), and `takeDeskPhotoNext()` (gives it one time). `askDesk` sets it after `comeBack: 'asked'`. Host `app`: an effect in
  `VerifyMembership.tsx` takes it and calls `openDeskPhoto(next, 'ask')`. Host `welcome`: it waits for `_layout.tsx`.
- The app-to-front read in `VerifyMembership.tsx` (`isComeBack`) does nothing while `deskPhotoPage.open` is true, so the page below
  never moves her away when she comes back from the camera.
- **After the welcome:** in the start block of `_layout.tsx`, after the landing on the Workout tab: `takeDeskPhotoNext()`. The page opens
  when no gym link, check-in or gym pick waits, she is not verified meanwhile, the member id is the one of the gym link, and
  `adultHere()` says yes. If the app was closed before that, the card on the Gym tab is the way.
- **Send:** `apiSendDeskPhoto` and `apiRemoveDeskPhoto` in `gymApi.ts` with their own limit `DESK_PHOTO_MS = 15_000`. One at a time.
- **Files:** our small copy is in `<cache>/share/desk-photo/`; no phone backup copies the cache. The camera's or gallery's own file is
  deleted when our copy is made, only inside the app's cache. `clearDeskPhoto()` deletes the folder and, with
  `takePendingPick('desk-photo')`, a file that Android left behind. It runs when the page goes away, at each start of the app's
  main screens, and first in `signOutAccount`.

## Screen states (`DeskPhotoScreen`, title "Add your photo"; with a photo already on the request "Change your photo"; after the send "Photo added"; after a remove "Photo removed"; there is no S14)

| # | State | Words (draft) | Controls |
| --- | --- | --- | --- |
| S1 | Ask | Small line on top: "Your request is with the {gym} desk." Heading: "Help the desk know it is you". Text: "Add a clear, recent photo of your face. This is optional. Your request is already sent." Then, above the hints, so it is never under the buttons: "Only the staff at {gym} can see this photo. Other members never see it. If {gym} adds you, they keep it in your member record. If not, we delete it." Hints: "Be alone in the photo.", "Stand in good light.", "Show your whole face." | "Take a photo" (main), "Choose from gallery", "Skip for now" |
| S2 | Getting ready | "Getting your photo ready…" | none; over 20 s: S7, and the report names the step (never the picture) |
| S3 | Preview | The square photo, large. Heading: "Is your face clear?" Text: "When you tap “Use this photo”, we send it to the {gym} front desk with your request." | "Use this photo" (main), "Take another" (from the gallery: "Choose another"), "Skip for now" |
| S4 | Sending | "Sending your photo…" The photo stays | "Sending…" (off); Back closes |
| S5 | Sent | "Your photo is added. The staff at {gym} can see it with your request." | "Done" |
| S6 | Not sent (no internet, slow, server error) | The photo stays. "We could not send your photo. Please try again. You can also continue without a photo and add it later on the Gym tab." When a photo is already with the request: "We could not send your new photo. Please try again, or keep the photo that is with your request." | "Try again" (main), "Continue without a photo"; with a photo already there "Keep my old photo" (closes the page, sends nothing) |
| S7 | Cannot be used | "We could not use this photo. Please take or choose another one." | S1 buttons |
| S8 | Camera refused | "MettleUp cannot use your camera. Allow the camera in your phone's settings, or choose a photo from your gallery." | "Choose from gallery" (main), "Open settings", "Skip for now" |
| S9 | No camera | "This phone has no camera. Choose a photo from your gallery." | "Choose from gallery", "Skip for now" |
| S10 | Gallery did not open | "We could not open your gallery. Please try again, or take a photo." | S1 buttons |
| S11 | Closed with no photo | S1 (or S3 with the photo she had) | same |
| S12 | `JOINED` | "{gym} added you to their member list. To add or change your photo, please ask the front desk." | "Done" |
| S13 | `DECLINED` | The page closes; the page below shows its closed card | - |
| S15 | `TOO_MANY`, `NO_PHOTO`, `NO_REQUEST`, `GYM_CLOSED`, `NO_GYM`, `BAD_PHOTO` | "We cannot add a photo to your request now. Please ask the front desk." | "Done" |
| S16 | "Change photo" | S1 with the small line "Your photo is with your request." and the text "Your new photo replaces the photo that is with your request." (no picture) | "Take a photo", "Choose from gallery", "Remove my photo", Back |
| S17 | Remove | Question: "Remove your photo? The front desk will not see it any more. Your request stays with them." While it runs, the button says "Removing…" (off). After: "Your photo is removed. Your request is still with the desk." Failed: "We could not remove your photo. The desk may still see it. Please try again." `JOINED`: S12 | "Remove photo", "Keep photo"; then "Done", or "Try again" and "Keep photo" |

Gym tab waiting card, under its line and above "Refresh", only for adults: `photo: false` -> "Add a photo of your face, so the desk
knows it is you." with the link "Add your photo"; `photo: true` -> "Your photo is with your request." with "Change photo"; no `photo`
-> nothing.

Android and iPhone: the same page; the crop page is the phone's own. iPhone gallery: Apple's own picker, no permission is needed, also
with "Limited access" or "None". Dark and light, 360 x 800, text 1.0. Every button is at least 48 high. A screen reader reads the
heading first and the preview as "Your photo".

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Member, request sent in the app | the page at once (S1) | take, choose, skip |
| New member, request sent on the welcome | "Request sent" as today, then the page when the app opens | take, choose, skip |
| Member, request waits | the card with "Add your photo" or "Change photo" | add, change, remove |
| Member on the list, or added while the page is open | no page, or S12 | ask the front desk |
| Member with an open "Become a member" request | no page (that page had its own photo step) | - |
| Member under 18 | no "Ask the desk", no page | contact the desk, as today |
| Owner and every signed-in staff member of that gym | the photo on the request, the form and the member page | keep, change, remove, make big |
| Other members, other gyms, HQ | nothing | nothing |

Paused, expired and active plans: these members are on the list, so they never see this request. Watches: no screen.

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| Request sent | Desk | Today, bell | the alert of today | at once |
| Photo sent, changed or removed by her | Desk | the open request row, the open form | no alert; they read again | 70 seconds |
| Desk adds her, or closes the request | Member | Gym tab, message; the request photo is gone | as today | as today |
| Desk removes the photo on the form | Member | none: the request is answered in the same save | the message of today | as today |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `member_ask_desk`, `_join_waiting` | Find my gym, Gym tab card, verify page | still works: the request goes out without a photo; still works: every other answer to the ask (Find my gym, Gym tab card, verify page) | supabase/tests/0167_desk_ask.sql; test/shop/deskAskCard, deskAskFront; flows uat-gym-tab-join, uat-lab-1b-desk, ios-gym-tab-join |
| `join_photos`, `owner_join_photo` | web join page, Enquiries | still works: a "Become a member" request with a photo (web join page, Enquiries) | supabase/tests/0951_join_photo.sql; e2e r1082-desk-ask |
| `gym_member_photos` | member page, Add member, list pictures | still works: the desk takes, changes and removes a photo (member page, Add member, list pictures) | supabase/tests/0043_member_photos.sql; dashboard photo tests |
| `crm_records` trigger | every save of the desk, member import | still works: the desk saves when the photo step fails; an import has no requests, so the trigger does not run | new test `<N>_desk_ask_photo.sql` |
| `gym_members` trigger | leave the gym, a reinstall | leave: scenario "she leaves"; a reinstall keeps the request and its photo | new test `<N>_desk_ask_photo.sql`; tests 0151, 0167 |
| `member_account_delete`, `gym_member_under18_delete` | Delete account, under 18 delete | still works: sign out and Delete account; under 18 delete: scenario "found to be under 18" | tests 0032, 0125, 0144, 0151 |
| `MemberFormSheet`, `updateEnquiry` | Joined online form, plain Add member, decline | still works: two desks on one request (also Joined online and decline); plain Add member saves its photo as today | test/crm/r978OneForm, deskAsk; e2e r1082-desk-ask |
| `keep_rules`, nightly copy | nightly clean-up, restore drill | still works: the nightly clean-up and copy | tests 0136, 0169; restore drill in CI |
| `askWhenDrawn` | the ask, a sent join request | still works: the question about notifications after a request (the ask, a sent join request) | test/onboarding/deskPhotoAfterAsk; flow uat-gym-tab-join |
| `_layout.tsx` start block | landing after the welcome, check-in link, gym link | scenario "request sent on the welcome": the landing, a check-in link and a gym link go first, as today | flow uat-desk-photo; flow uat-lab-1b-desk |
| `lib/pendingPick.ts` | profile, progress, exercise, chat and workout photos | still works: the profile photo and the other photos (progress, exercise, chat, workout) | test/tracker/phase3PhoneReview; flow backup-m-photos |
| `signOutAccount` | sign out | still works: sign out and Delete account | test/shop/deskPhotoSend; account tests |
| Notice date, `TERMS_AGREED_VERSION` | the question at start | still works: one tick, one time (the question at start) | test/shop/termsReask |
| Permission words in app.json | none: only the words of the phone's question change, no code | - | read in the build of D1 |
| `membershipQa.ts` | none: test builds only; without `deskphoto` every answer is as today | - | flow uat-lab-1b-desk |

System map rows to update: F-server-625, F-server-412, F-panel-3904, F-phone-941; one new row for the page.

## Design call

A new page and new lines on a card: real cloud pictures (360 x 800, dark, text 1.0) of S1, S3, S5, S6, S8 and the two card lines, one
iPhone picture of S1, from branch lab/r1135-design, with today's Gym tab card beside them. His yes goes in the Gate after he saw them.
