# Design: ask the member for a photo (F454)

## How it works today (code facts, 19 Dec 2026)

- Desk photos: supabase/migrations/0043_member_photos.sql (`gym_member_photos`, `owner_save_member_photo`,
  `owner_member_photos`, `owner_remove_member_photo`); panel apps/dashboard/src/crm/shop/memberPhotoApi.ts and
  ui/MemberPhoto.tsx; member page apps/dashboard/src/crm/ui/screens/MemberDetail.tsx ("Take photo").
- Member alerts: 0054 `member_push_notes` (kind check, tag, tap target); sender deploy/hq/push.js
  (`hq_push_direct_next`); app tap routing apps/mobile/src/shop/pushPlan.ts.
- Owner alerts: the bell and the admin push path that 1b's desk request uses (0167, 'desk_ask').
- App photo pick: apps/mobile/src/tracker/services/profilePhoto.ts (ImagePicker camera and gallery, `launchFor`,
  `takePendingPick`), shrink in tracker/services/photoBackup.ts (`shrinkPhoto`, 512 px JPEG, at most 200 KB).
- A member "uses the app" when they have a member key at this gym (linked through the verify or a join).

## Decisions (recommended answers; his answers to the 5 questions replace them before the build)

- D1 Who asks: owner and staff (question 1 A). Trainers see nothing new.
- D2 Only for a member with a member key at this gym (question 2 A). Without one the button is replaced by the line
  "{first} does not use the app yet. Take the photo at the desk.".
- D3 One open ask per member. A new tap while one is open says "Asked {first} on {day}." and sends nothing.
- D4 The server: `owner_ask_member_photo(p_key, p_member)` → {ok, askedAt} | NO_APP | OPEN; writes `gym_photo_asks`
  (gym, member, asked_at, asked_by, state open|sent|declined) and one `member_push_notes` row kind 'photo_ask', tag
  'photo_ask:<ask id>', tap target the Gym tab.
- D5 The member: `member_photo_ask_state(p_member_key)` → {open, gym, askedAt} read with the Gym tab's other reads
  (app to front). `member_send_photo(p_member_key, p_jpeg)` saves into `gym_member_photos` (same checks as 0043:
  JPEG, at most 200 KB), closes the ask as 'sent', and writes the owner alert 'photo_added'.
  `member_decline_photo_ask(p_member_key)` closes it as 'declined'.
- D6 A new photo replaces the old one (question 3 A).
- D7 No reminder (question 4 A). The card stays until "Send" or "Not now".
- D8 The card's privacy line "Only {gym}'s staff see this photo." (question 5 A).
- D9 The app shrinks the picked photo with `shrinkPhoto()` before the send. The member's own Profile photo is not
  changed.

## Words (member-words, final pass before the board)

Panel: "Ask for a photo" / "Asked {first} for a photo on {day}." / "{first} added their photo." / "Not added yet." /
"{first} does not use the app yet. Take the photo at the desk." / "That did not send. Please try again."
App: alert "{gym} asks for your photo" + "Add a photo so the desk knows you when you come in." / card title "Add your
photo for {gym}" / "Take photo" / "Choose from gallery" / "Not now" / "Only {gym}'s staff see this photo." /
"Sending…" / "Sent. {gym} can now see your photo." / "Your photo did not send. Please try again."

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
| Owner, staff | "Ask for a photo", the asked line, the photo when it comes | Ask, take a photo at the desk |
| Trainer | The saved photo | Nothing new |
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
