# Design: desk-ask-photo (F584, R-1135)

Member words are drafts: **member-words pass before the build** (task 0.2). "N" is the number of the database step.

## How it works today (code facts, 23 Dec 2026, branch build/join-one-engine e7f695b15)

- The ask: `member_ask_desk(p_key)` (0167; 0173 raised the gym limit to 100 a day). It writes one enquiry `ask-<id>`
  with a `deskAsk` block (`at`, `appMember`, `name`, `oldRecord`, `asks`, `asksOn`) and one alert `desk_ask`.
  Answer: `{ok, linked, sent, gymName}`. 3 asks a day for one member.
- 3 places in the app call it: Find my gym (`apps/mobile/src/app/find-gym.tsx` `askTheDesk`), the Gym tab card
  (`src/shop/MembershipCard.tsx` `askTheDesk`) and the verify page (`src/onboarding/gymFirstApi.ts` `askDesk`, drawn by
  `src/shop/VerifyMembership.tsx`). After it, `askWhenDrawn()` opens the phone's question about notifications.
- The waiting card: `member_membership` -> `_join_waiting(gym, phone, member)` -> `{deskAsk: {at}}`; read by
  `src/shop/membership.ts`, drawn by `MembershipCard.tsx` (test id `gym-desk-ask-card`).
- The request closes: `_r1082_closed` (she is linked = 'joined', she leaves = 'lost'), "Close as not a member" ('lost'
  with a `declined` block), `_desk_ask_tidy` (30 days), `_r1082_forget` (under 18: `appMember` goes).
- **A member photo exists in two stores already, both private tables with no web address:**
  - `join_photos` (0148, live): one photo for one enquiry, from the web join page: 320 x 320 JPEG, base64, at most
    80,000 characters, "about 20 KB". Read by `owner_join_photo(p_key, p_enquiry)`. Deleted after 30 days
    (`keep_rules`). Panel: `apps/dashboard/src/crm/ui/JoinPhoto.tsx`; `MemberFormSheet.tsx` takes it as the form photo
    when it gets `enquiryId` (F453).
  - `gym_member_photos` (0043, live): one photo for one member on the gym's list, JPEG at most 100,000 bytes. Take,
    change and remove on the member page and on Add member (`owner_save_member_photo`, `owner_remove_member_photo`).
  - Shop and gym page pictures are in public storage buckets (0004). Not usable for a face.
- **The gap on the panel:** `DeskAskCard.tsx` shows no photo, and `MakeMemberFlow` (`Enquiries.tsx`, last return) opens
  `MemberFormSheet` without `enquiryId`, so a photo on a desk request would never reach the form.
- The photo part of the app: `src/tracker/services/profilePhoto.ts` (camera and gallery with a square crop),
  `src/tracker/services/photoBackup.ts` `shrinkPhoto` (makes a new JPEG), `src/lib/pendingPick.ts` (a photo that Android
  left behind when it closed the app). Words for "camera not allowed" and "no camera": `src/app/edit-profile.tsx`.
- Under 18: the app is for 18 and over (tick at sign-in). For a profile age under 18, "Ask the desk to add me" is not
  shown (`adultHere`), and the server keeps no number of an under 18, so `member_ask_desk` answers NO_PROOF.
- The nightly copy takes every table, pictures too, as text (0169), so 20 KB of photo is about 27 KB in each copy.

## Decisions

| # | Decision | Reason |
| --- | --- | --- |
| D1 | The step comes AFTER the request was sent, as its own page `/desk-photo`. Never before or inside the request | The request must never wait for a photo; nobody leaves because of it |
| D2 | It opens only when the ask answered `linked: false`, no `joinWaiting`, and `photo: false`. No `photo` in the answer = an older server = no page. `photo: true` = a photo is there already = no page | One signal for "the server can take it"; no dead end with any mix of versions |
| D3 | The page opens by itself one time for one request. Skip, Back and the iPhone swipe back are the same: close. The way back is "Add your photo" on the Gym tab card | Asked, never pushed |
| D4 | One photo for one request. A new one takes the place of the old one | Smallest data |
| D5 | 320 x 320 pixels, square, JPEG quality 0.7, about 20 KB. Over 58,000 bytes: once more with quality 0.5. Still over: "Please try another photo." The server takes at most 80,000 characters (60,000 bytes) | The same as the web join page, so the same store, reader and panel part work. 400 pixels would need about 1.5 times the space and downloads |
| D6 | Crop: the square crop of the phone's own camera and gallery page, as for the profile photo. The app always makes a new JPEG from the picture (never sends the file itself), so place, time and phone model are not in it | "Data about the picture" never leaves the phone |
| D7 | Camera: opens the front camera (`cameraType: front`); the member can turn it | It is a photo of herself |
| D8 | Store: `join_photos`, under the enquiry id of her request. When the gym accepts, the server copies it to `gym_member_photos` and deletes the request copy | No new table, no new read right, F453 works at once |
| D9 | Who reads: only `owner_join_photo` and `owner_member_photos`, with a key of that gym (owner, or staff who can see the members list). No member function returns a photo, not even her own. No web address. HQ has no screen for it | Private by build |
| D10 | A photo of the desk always wins: the copy is made only when the member has no photo yet | A member must not replace the face that the desk checked (same rule as F454, question 1 A) |
| D11 | How long: accepted -> member record, until the gym removes it. Closed as not a member, or she leaves the gym -> deleted at once. No answer -> deleted 30 days after it was sent. Account deleted or under 18 -> deleted at once. The nightly copy keeps deleted photos up to 7 days (the notice says so for all data; keep that line) | The gym needs no photo of a person who is not its member. 30 days is what the notice promises today |
| D12 | Change and remove: in the app while the request waits. After the gym added her: at the desk (his question 2; pick A) | The photo is then a record of the gym |
| D13 | Under 18: no photo page. App: `adultHere()` is asked again before the page opens. Server: only an open desk request can take a photo, and an under 18 cannot have one | No face photo of a child |
| D14 | Consent: one line above the button "Use this photo" says who gets it. That tap is the yes for this one photo. No new tick box | The same way as "Ask the desk to add me" |
| D15 | Notice: sections 2, 4B and 6 change, so its date moves, and a test ties `TERMS_AGREED_VERSION` to that date. Members with a gym are asked once more at the next app start. It rides with the app release: when another change of the same release moves the date too, both use one date | One re-ask for one release |
| D16 | Face quality: no face recognition and no face check by a computer. Three hints, then a preview with "Use this photo" and "Take another". Is the photo good enough? The desk decides | His words need a clear face; a machine check adds a new kind of private data |
| D17 | The desk gets no button "ask for a new photo" here. It can take one at the counter (exists), and F454 is that button | Smallest way |
| D18 | No second alert when the photo comes. The alert of the request goes at once, without waiting for the photo. The open request shows the photo by itself | One request, one alert |
| D19 | No analytics. One log line in test builds with the size of the picture (never the picture, a name or a number) | Private |
| D20 | Watches: nothing. HQ: nothing | Not needed |
| D21 | The question about notifications (`askWhenDrawn`) waits until the photo page is closed. Without a photo page it comes as today | Two questions must not lie on top of each other |
| D22 | Order: database step, then panel, then app. Every order is safe: see "Versions" | - |

## Storage: numbers and choice

Estimate: 20 KB for one photo (the web join page makes about 20 KB; task D6 measures the app's real size).

| | 500 members with photo | 5,000 members with photo |
| --- | --- | --- |
| Database (55 of 500 MB used now) | + 10 MB = 65 MB | + 100 MB = 155 MB |
| Each nightly copy (text, 4/3) | + 13 MB | + 133 MB |
| Download for the nightly copy in a month (5 GB free) | 0.4 GB | 4 GB |

Photos of open requests are small beside that: at most one for each request, gone after the answer.

- **Choice: the database tables that exist.** Reading by gym key, deleting with the gym, the panel parts and the tests
  are there. No money, no second place to delete from.
- Cloudflare R2 (cheap for files) is not set up in our main account; the one we have is a separate account that holds
  only the nightly copies, and that must stay so. D1 at Cloudflare gives no saving, and one record would live in 2 places.
- **The limit is the download of the nightly copy, not the space.** When there are 3,000 member photos, or the database
  passes 300 MB (HQ storage line, R-1187), photos move to R2 in their own change. Not now.
- **Why the small-pieces nightly copy comes first (0188):** the whole copy is about 5 MB today. 500 photos make it about
  4 times as big.

## Database step N (exact behaviour; `supabase/migrations/<N>_desk_ask_photo.sql`)

N = the next free number after 0188 when the build starts. Safe to run twice. Undo written in the file's head.

1. **`_desk_photo_req(m)`**: helper, no grants: her newest open enquiry with a `deskAsk` object, `appMember` = her id, and
   no `selfJoin` object, for update.
2. **`member_desk_photo(p_key text, p_photo text) -> jsonb`** (anon, authenticated). Steps in this order:
   1. `_member(p_key)`; no member or left -> `{error: 'NO_GYM'}`.
   2. `_join_photo_ok(p_photo)` false -> `{error: 'BAD_PHOTO'}`.
   3. Gym row lock first (as 0167). `_self_join_closed` -> `{error: 'GYM_CLOSED'}`.
   4. Open request (helper 1). If there is one: the same picture is stored already -> `{ok: true, photo: true}`, nothing
      is counted (this makes a retry safe). 5 pictures stored for this request on this India day (`deskAsk.photos`,
      `deskAsk.photosOn`) -> `{error: 'TOO_MANY'}`. The gym has 300 photos of open desk requests and hers is new ->
      `{error: 'TOO_MANY'}`. Else store it in `join_photos` (`on conflict` replace, `created_at` now), set
      `deskAsk.photoAt` (ms), `photos`, `photosOn` and `updatedAt`, next records version with `_r1082_version`, so an
      open panel reads the row again -> `{ok: true, photo: true}`.
   5. No open request, but one of hers was closed as 'joined' in the past 24 hours, and her list record is known and not
      deleted: no member photo yet -> insert into `gym_member_photos` (`by_name` 'MettleUp app') ->
      `{ok: true, joined: true, kept: true}`; a photo is there -> `{ok: true, joined: true, kept: false}`.
   6. One of hers has a `declined` block -> `{error: 'DECLINED'}`. Else `{error: 'NO_REQUEST'}`.
3. **`member_desk_photo_remove(p_key text) -> jsonb`**: deletes the photo of her open request, `photoAt` null, version up
   -> `{ok: true, removed: true|false}`. No open request -> `{ok: true, removed: false}`.
4. **Trigger `crm_records_desk_photo`** after update on `crm_records` for `kind = 'enquiry'`, when old or new has a
   `deskAsk` object and new has no `selfJoin` object and a `join_photos` row exists:
   - status 'joined' and `memberId` set: copy into `gym_member_photos` with `on conflict do nothing` when
     `memberId` is a live member of that gym's list, then delete the request copy;
   - status 'lost', or `deleted`, or `deskAsk.appMember` is gone: delete the request copy;
   - everything inside `exception when others` with a warning: it never stops the desk's save.
5. **Counted text swaps** (each must find its text exactly once, else the file stops; skipped when done, the way of 0173):
   - `member_ask_desk`, final answer: `'sent', true, 'gymName', g.name)` gets `'photo', <a join_photos row exists for eid>`;
   - `_join_waiting(uuid, text, uuid)`, first branch: `{at}` gets `photo` (true or false) the same way;
   - `member_account_delete()`: before `delete from public.member_items where member_id = uid;` a call of a new helper
     `_desk_photo_forget_account(uid)` that deletes the request photos of all app entries in `gym_member_signins` of uid.
6. **`keep_rules`** row `join_photos`: 30 days stays; `notice_line` becomes the new row of the notice (E1).
7. Grants: the 2 member functions for anon and authenticated; helpers and the trigger function for nobody.

## Versions

| App | Server | Panel | Result |
| --- | --- | --- | --- |
| old | with N | any | Reads only `at`; no page; as today |
| new | without N | any | No `photo` in the answer: no page, no link on the card |
| new | with N | old | The desk does not see the photo on the request; when the member is added it is on her record |
| new | with N | new | Everything |

## App: data and sending

- New file `src/shop/deskPhoto.ts` (rules and words, no screen, tested alone), `src/shop/deskPhotoSend.ts` (pick, shrink,
  keep, send, retry), page `src/app/desk-photo.tsx`.
- The picture: `launchFor('desk-photo', ..., memberId)`; then `shrinkPhoto(from, <cache folder>/desk-photo/<id>.jpg,
  {longSide: 320, compress: 0.7})`. The cache folder is not in any phone backup.
- The note: storage key `mettleup.deskPhoto` = `{memberId, uri, at, state: 'sending'}`. It is written BEFORE the send.
- Send: `apiSendDeskPhoto` with the 15 second write limit of `gymApi`. An answer: the file and the note go. No answer
  (offline, time-out, server down): both stay, and the app sends again when it comes to the front, when it starts and when
  the Gym tab opens, at most once a minute, for 24 hours. After 24 hours both go, and the card shows "Add your photo".
- One send at a time. A new picture replaces a waiting one. Another gym or member, "leave gym", "Erase all data" and
  "Delete account": file and note go.
- Android closed the app behind the camera: at the next start `deskPhotoAtStart()` reads only the pick note (no database,
  so F443's start fault cannot touch it). It is a 'desk-photo' for this member: open `/desk-photo` with the preview.
- Source of truth for "has a photo": the server (`deskAsk.photo`). The card reads it with the membership (app to the
  front, pull, tab open).

## Screen states (page `/desk-photo`, title "Add your photo")

| # | State | Words (draft) | Controls |
| --- | --- | --- | --- |
| S1 | Ask | Small line on top: "Your request is with the {gym} desk." Heading: "Help the desk know it is you". Text: "Add a clear, recent photo of your face. {gym} keeps it with your member record, so the front desk can recognise you." Hints: "Only you in the photo", "Good light on your face", "Your whole face can be seen". Small: "Only {gym}'s team can see this photo. Other members never see it. If the gym does not add you, we delete it." | "Take a photo" (main), "Choose from gallery", "Skip for now" |
| S2 | Getting the picture ready | "Getting your photo ready…" | none; over 10 s: S7 |
| S3 | Preview | The square photo, large. Heading: "Is your face clear?" Text: "When you tap “Use this photo”, we send it to {gym}." | "Use this photo" (main), "Take another" (from the gallery: "Choose another"), "Skip for now" |
| S4 | Sending | "Sending your photo…" The photo stays | Main button shows "Sending…", off; Back closes, the send goes on |
| S5 | Sent | "Photo added. {gym} can see it with your request." | "Done" |
| S6 | No internet or no answer | "No internet right now. We will send your photo when you are back online." | "Done" |
| S7 | Picture cannot be read, or too big | "We could not use this photo. Please try another photo." | S1 buttons |
| S8 | Camera refused | "MettleUp may not use your camera. Allow it in your phone's settings, or choose a photo from your gallery." | "Choose from gallery" (main), "Open settings", "Skip for now" |
| S9 | No camera | "This phone has no camera. Choose a photo from your gallery." | "Choose from gallery", "Skip for now" |
| S10 | Gallery did not open | "Your gallery did not open. Please try again, or take a photo." | S1 buttons |
| S11 | Camera or gallery closed with no photo | S1 (or S3 with the photo she had) | same |
| S12 | The gym added her meanwhile | "{gym} added you to their list. Your photo is on your member record." No room for it (`kept: false`): "{gym} added you to their list. They already have a photo of you." | "Done" -> Gym tab, which reads again |
| S13 | The gym closed the request meanwhile | The page closes; the Gym tab shows its closed card. Photo deleted on the phone | - |
| S14 | Too many | "You changed your photo many times today. The front desk can take one when you visit." | "Done" |
| S15 | The request is gone, or the gym takes no requests now | "Your request is not open any more. Please talk to the front desk." | "Done" |
| S16 | Opened from "Change photo" | S1 with the small line "Your photo is with your request." (no picture: the phone does not keep it) | "Take a photo", "Choose from gallery", "Remove my photo", Back |
| S17 | Remove | Question: "Remove your photo? The desk will not see it any more." Then: "Photo removed." Offline: "Your photo is still there. Please try again when you are online." | "Remove photo", "Keep photo" |

Gym tab waiting card (under its line, above "Refresh"):

| Server says | Note on the phone | Line | Link |
| --- | --- | --- | --- |
| photo missing (older server) | any | none | none |
| `photo: false` | none | "Add a photo so the desk knows it is you." | "Add your photo" |
| `photo: false` | waiting | "We will send your photo when you are back online." | "Change photo" |
| `photo: true` | any | "Your photo is with your request." | "Change photo" |
| Under 18 | any | none | none |

Verify page, after its "asked" view: the photo page opens over it; Done, Skip or Back show the "asked" view as today.

Android and iPhone: the same page. Android Back button = Skip. iPhone: the crop page is Apple's; swipe back = Skip.
Dark and light, his phone's settings (360 x 800, dark, text 1.0). Every button at least 48 high. The heading is read
first by a screen reader; the preview is read as "Your photo"; the hints are text, not a picture.

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Member, request just sent | S1 | take, choose, skip |
| Member, request waits, no photo | the card with "Add your photo" | add later |
| Member, request waits, photo sent | "Your photo is with your request." | change, remove |
| Member on the list already, or added at once | no photo page | - |
| Member with an open "Become a member" request | no photo page (that page had its own photo step) | - |
| Member under 18 | no "Ask the desk", no photo page | contact the desk, as today |
| Owner, staff who see the members list | the photo on the request and on the form | keep, change, remove, make big |
| Other members, other gyms, HQ | nothing | nothing |

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| Request sent | Desk | Today, bell | the alert of today | at once |
| Photo sent or changed | Desk | the open request row | no alert; the row reads again | 70 seconds |
| Photo removed | Desk | the row without a photo | none | 70 seconds |
| Desk adds her | Member | Gym tab, message | as today | as today |
| Desk closes the request | Member | closed card, message | as today; photo deleted | at once |

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `member_ask_desk`, `_join_waiting` | 3 places in the app, Gym tab, deskAskFront | still works: the request goes out without a photo | supabase/tests/0167_desk_ask.sql runs again; test/shop/deskAskCard, deskAskFront |
| `join_photos`, `owner_join_photo` | web join page, F453 form, Enquiries | still works: a "Become a member" request with a photo | supabase/tests/0951_join_photo.sql; e2e r1082-desk-ask |
| `gym_member_photos` | member page, Add member, list pictures | still works: the desk takes, changes and removes a photo | supabase/tests/0043_member_photos.sql; dashboard photo tests |
| `crm_records` update trigger | every save of the desk | still works: the desk saves when the photo step fails | new test in <N>_desk_ask_photo.sql |
| `member_account_delete` | Delete account | still works: Delete account | tests of 0125 and 0032 run again |
| `hq_keep_rules_run`, nightly copy | nightly clean-up, restore drill | still works: the nightly clean-up and copy | supabase/tests of 0136, 0169; restore drill in CI |
| `askWhenDrawn` | request, join, verify | still works: the question about notifications after a request | new unit test; flow uat-gym-tab-join |
| `lib/pendingPick.ts` | profile, progress, exercise, chat, workout photos | still works: a profile photo after Android closed the app | test of pendingPick; flow backup-m-photos |
| `shrinkPhoto` (used, not changed) | photo backup | still works: the profile photo and its copy | profilePhoto tests |
| Permission words in app.json | all camera and gallery uses | still works: scan the gym's QR | flow with p0-permissions-off |
| Notice date and `TERMS_AGREED_VERSION` | the re-ask at start | still works: one tick, one time | test/shop/termsReask.test.ts |
| find-gym, MembershipCard, gymFirstApi | R-1131, R-1134 | still works: every other answer to the ask | uat-gym-tab-join, ios-gym-tab-join, uat-lab-1b-desk |

System map rows to update: F-server-625, F-server-412, F-panel-3904, F-phone-941; one new row for the page.

## Design call

A new page and new lines on a card: real cloud pictures (360 x 800, dark, text 1.0) of S1, S3, S5, S6, S8 and the three
card lines, one iPhone picture of S1, from branch lab/r1135-design, with today's Gym tab card beside them. His yes goes
in the Gate.
