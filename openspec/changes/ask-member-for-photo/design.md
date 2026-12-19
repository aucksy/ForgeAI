# Design: ask the member for a photo (F454)

## How it works today (code facts, 19 Dec 2026)

- Desk photos: supabase/migrations/0043_member_photos.sql (`gym_member_photos`, `owner_save_member_photo`,
  `owner_member_photos`, `owner_remove_member_photo`); panel apps/dashboard/src/crm/shop/memberPhotoApi.ts and
  ui/MemberPhoto.tsx; member page apps/dashboard/src/crm/ui/screens/MemberDetail.tsx ("Take photo").
- Member alerts: 0054 `member_push_notes` (kind check, tag, tap target); sender deploy/hq/push.js
  (`hq_push_direct_next`); app tap routing apps/mobile/src/shop/pushPlan.ts.
- Owner alerts: the gym alert path of 0075/0076 and 0121 (bell: gymAlerts.ts, bellGroups.ts, alertHandled.ts).
- App photo pick: apps/mobile/src/tracker/services/profilePhoto.ts (ImagePicker camera and gallery, `launchFor`,
  `takePendingPick`), shrink in tracker/services/photoBackup.ts (`shrinkPhoto`, 512 px JPEG, at most 200 KB).
- A member "uses the app" when they have a member key at this gym (linked through the verify or a join).

## Decisions (his answers to the 3 questions replace the marked ones before the build)

- D1 Who asks: anyone who can take a desk photo today (owner and staff; a trainer is a ticked staff person, 0050, and
  can already take desk photos, MemberPhoto.tsx). The panel has no separate trainer role to hide it from.
- D2 Which member: the ask is keyed by (gym, gym list id). The server finds the member's app link through the proven or
  remembered link of 0104/0121, with no push filter (0073's `_roster_app_members` text returned only members with
  alerts on). The member side uses `_member_roster_link(p_key)` and takes no member id, so one member can never send
  for another. The panel button follows the server's answer (NO_APP), never `appUserId`.
- D3 One open ask per member (a unique index; 2 taps at once make 1 ask). An ask ends as 'sent', 'declined' ("Not
  now"), 'expired' (14 days) or 'closed' (the member leaves the app link, or is archived or deleted from the list).
  A new ask: not while one is open; 7 days after "Not now" (question 3 A). No reminder alert.
- D4 `owner_ask_member_photo(p_key, p_member)` → {ok, askedAt, alerted} | NO_APP | OPEN | TOO_SOON. `alerted` false
  (no push address: iPhone before F444, alerts off) → the panel says "{first} will see it when they next open the
  app." The note: kind 'photo_ask', route '/shop', body "Please add your photo so the desk knows you when you come
  in." (the title is the gym name, push.js:132).
- D5 The member side, all with `p_key`: `member_photo_ask_state(p_key)` → {open, askedAt} and it stamps the link
  `photo_ready_at` (an app that can show the card); until a link has `photo_ready_at`, D4 answers NO_APP, so an older
  app never gets a dead-end alert. `member_send_photo(p_key, p_jpeg, p_once)`: only while an ask is open, once per
  ask; the same `p_once` again answers ok; JPEG and size checks as 0043 (at most 100,000 bytes). Moves only
  open → sent. `member_decline_photo_ask(p_key)`: only open → declined.
- D6 The photo (question 1 A): a sent photo is stored with `source 'app'` and `sent_at`. When the gym has no photo of
  the member, or its photo came from the app, it saves at once. When the current photo was taken at the desk, the
  sent photo waits on the ask; the member page shows both with "Use this photo" and "Keep the current photo". The page
  always says "Sent by {first} from the app on {day}" under an app photo.
- D7 Size: the app makes a 400 px square JPEG at quality 0.7; if it is over 95,000 bytes, once more at quality 0.5;
  still over: "Your photo did not send. Please try another photo."
- D8 The pick: a new `pendingPick` purpose 'gym-photo' with the gym id as target (lib/pendingPick.ts), and 2 pick
  functions that only return the picture (camera, gallery), built from profilePhoto.ts's ImagePicker calls. The
  Profile photo is never written. The Gym tab takes a waiting 'gym-photo' pick when it opens (Android may close the app
  behind the camera).
- D9 New kinds: member notes use the self-updating kind check of 0147:321-326; gym alerts the pattern of 0121:34-52.
  A test proves every older kind still inserts.
- D10 Panel alerts: 'photo_added' in apps/dashboard src/crm/logic/gymAlerts.ts, bellGroups.ts and alertHandled.ts,
  urgent (never the digest). On that alert, and when the ask reads 'sent', the panel calls a new
  `forgetPhoto(memberId)` in memberPhotoApi.ts so the page re-reads the photo.
- D11 Not live yet: the button and the card stay hidden while the server answers PGRST202 (memberPhotoApi.ts:96
  pattern). The demo gym has no desk photo key, so the button stays hidden there (memberPhotoApi.ts:64).
- D12 A tap on the alert opens '/shop' (the Gym tab) with the card, cold start included (workoutAlerts.ts:641 route).
- D13 A send that times out may have saved: the retry uses the same `p_once` and reads ok.
- D14 Privacy (legal words are mine, his rule): the privacy notice (docs/legal/privacy.body.html and
  privacy-hi.body.html) gets a section 4B row and a section 6 row: the member may send a photo to their gym from the
  app; the gym's team sees it to know them at the desk; it is kept until the gym removes it or the member asks the gym
  to; MettleUp keeps a locked backup copy for 7 days (his yes on the backup finding, AUDIT-REPORT "Add member says only
  staff see photos"); plus a "What changed" line. docs/legal/data-flows.json gets the row. The member's tap on "Send"
  is the consent for this one photo, so the re-ask promise ("shares nothing new ... until you tick again") stays true
  with no TERMS_AGREED_VERSION change. Store forms: Play Data safety and Apple App Privacy "Photos" (collected, shared
  with your gym, optional) are updated before the release; that is his step.
- D15 The migration number: 0172 (0165 and 0167 are used by open changes). If 0172 is taken when the build starts,
  the next free number, and every task line is updated in the same commit.
- D16 app.json camera and photo library lines add "and a photo for your gym" (a native build carries it).

## Words (member-words, final pass before the board)

Panel: "Ask for a photo" / "Asked {first} for a photo on {day}." / "{first} will see it when they next open the app."
/ "{first} added their photo." / "Sent by {first} from the app on {day}" / "Use this photo" / "Keep the current photo"
/ "Not added yet." / "You can ask again on {day}." / "{first} does not use the app yet. Take the photo at the desk." /
"That did not send. Please try again."
App: alert body "Please add your photo so the desk knows you when you come in." / card title "Add your photo for {gym}"
/ "Take photo" / "Choose from gallery" / "Not now" / "{gym}'s team uses this photo to know you at the desk." /
"Sending…" / "Sent. {gym} can now see your photo." / "Your photo did not send. Please try again." / "Your photo did
not send. Please try another photo."

## Impact map

| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| gym_member_photos (0043) | desk "Take photo", Add member, member list avatars | still works: the desk takes a photo | supabase test, test/crm memberPhoto tests |
| member_push_notes kind check | gym replies, plan answers, report asks, orders, 1b desk notes | still works: a gym reply alert | supabase/tests 0054 + new test |
| pushPlan.ts tap routing | every member alert tap | still works: a gym reminder tap opens the Gym tab | test/shop/pushPlan tests |
| Gym tab card stack | the request card, verify card, membership card | still works: the Gym tab order | test/shop gym tab tests, uat flow |
| Bell (panel) | desk requests, joins | still works: the desk request line | dashboard tests |
| deploy/hq push sender | every member and owner alert | still works: other kinds send | push.test.mjs |

## Who sees what

| Role or state | Sees | Can do |
| --- | --- | --- |
| Owner, staff (trainers included) | "Ask for a photo", the asked line, the photo when it comes | Ask, take a photo at the desk, pick between a desk photo and a sent one |
| Member with the app, ask open | Alert + Gym tab card | Take, choose, Not now |
| Member with the app, offline | The card from the last read | The send says "Your photo did not send. Please try again." |
| Member without the app | Nothing | Nothing |
| Member who left the gym | Nothing; the ask closes | Nothing |

## Other side

| Action | Who must know | Their screen | How told | How fast |
| --- | --- | --- | --- | --- |
| Desk asks | Member | Gym tab card | Push alert (Android now; iPhone after F444) | 2 minutes |
| Member sends | Desk | Member page photo, bell line | Bell + admin push | 70 seconds |
| Member taps Not now | Desk | "Not added yet." | Page load | Next load |

## Sources of truth and refresh

`gym_photo_asks` and `gym_member_photos` on Supabase. The app reads the ask state when it comes to the front and
when an alert is tapped. The panel reads the member page on open and on its 15-second refresh.

## Android and iPhone

The same card and pick on both. Android: camera and gallery through ImagePicker, as the Profile photo. iPhone: the
same; the camera and photo library permission lines already exist in app.json. The iPhone alert needs F444.

## Design call

A board is needed: a new Gym tab card and a new panel control. Made with the product-ux method before his yes.
