# Ask the member for a photo (F454)

## Owner summary

**What you asked** (19 Dec 2026, R-1103 #7): "the admin user can take a photograph with their camera, or from there
they can send a request in the app for the user to take the photograph from the app. I think that's really valuable.
And they can, of course, using the same module, either take the photo or use it from the gallery."

**My view:** a good idea, built after onboarding. Part 1 (the photo row on the name step, with the join page photo
carried in) is in 1b already (F453). This part is a new journey on both sides, so it gets its own plan, a design board
and your yes. It works on Android and iPhone.

**What changes:**
- Owner and staff: the member's page gets "Ask for a photo" under the photo. After the tap it says "Asked {first}
  for a photo on {day}." When the photo comes, the bell says "{first} added their photo." and the photo shows.
- Member: an alert "{gym} asks for your photo", and a card on the Gym tab: "Add your photo for {gym}" with "Take
  photo", "Choose from gallery" and "Not now". After sending: "Sent. {gym} can now see your photo."

| Who | What they see | What they can do |
| --- | --- | --- |
| Owner, staff | "Ask for a photo" on a member's page (members who use the app only) | Ask; see when it was asked; see the photo when it comes |
| Trainer | The photo once it is saved, as today | Nothing new |
| Member who uses the app | The alert and the Gym tab card | Take a photo, choose one, or tap "Not now" |
| Member without the app | Nothing; the desk sees "{first} does not use the app yet. Take the photo at the desk." | Nothing |

| Action | Who must know | How told | How fast |
| --- | --- | --- | --- |
| Desk taps "Ask for a photo" | The member | Push alert + Gym tab card | Alert within 2 minutes; card when the app comes to the front |
| Member sends the photo | The desk | Bell + push alert to the admin devices | Within 70 seconds |
| Member taps "Not now" | The desk | Member page says "Not added yet." | When the page next loads |

Design board: to make before your yes (a new card in the app and a new button on the panel).

**Questions** (my pick first):
1. Who can ask? A: owner and staff (my pick: the desk takes photos today). B: the owner only.
2. A member who does not use the app: A: no button, and the line "Take the photo at the desk." (my pick: small and
   honest). B: a WhatsApp message with a web page to upload the photo (bigger: a new web page).
3. A photo already there: A: the new photo replaces it, and the desk can take another (my pick). B: the desk picks
   between the old and the new photo.
4. No answer: A: the card stays on the Gym tab until they send or tap "Not now"; no second alert (my pick). B: one
   reminder alert after 3 days.
5. Privacy line on the card: A: "Only {gym}'s staff see this photo." (my pick). B: no line.

## Mentor view

- Right problem: yes. A photo helps the desk know who walks in, and many members join without one.
- Most users: every gym with a desk check-in. Leading gym apps (Mindbody, Glofox) ask the member for a profile photo
  in their own app.
- Simpler way: reuse the desk photo store (0043, gym_member_photos), the member alert path (0054,
  member_push_notes) and the app's own camera and gallery code (profilePhoto.ts). No new store.
- Do not build: face checks, a web upload page (question 2 B), photo history.
- Cost: one database change (needs your yes naming it), one app card, one panel button. About 25 tasks.
- Risk: member data (a face photo). The photo goes only to that gym's own store; the member sends it by their own tap.

## Agreed-behaviour lock

- Desk photos (F107): "Take photo" on the member's page and on Add member; the photo is kept in the gym's own store,
  never a public link (0043). Unchanged.
- The join page photo (R-950, 0148): shown on the join request for 30 days. Unchanged.
- "Anything one side does that the other must see or act on raises a notification" (his rule): both alerts above.
- Every platform in the same batch (his rule 7): Android and iPhone. The iPhone alert needs F444 first.

## What Changes

- supabase: a migration with `gym_photo_asks`, `owner_ask_member_photo`, `member_photo_ask_state`,
  `member_send_photo`, a member note kind 'photo_ask' and an owner alert 'photo_added'.
- apps/dashboard: "Ask for a photo" on the member page, its states, and the bell line.
- apps/mobile: the Gym tab card, the camera and gallery pick, the send, the alert tap.

## Out of scope

A web upload page, reminders, face matching, the member's own Profile photo (it stays on the phone).

## Removals (his yes needed first)

None.

## Capabilities

- member-photo-ask (new).

## Impact

supabase (one migration + its test), apps/dashboard (MemberDetail.tsx, the bell, shop/memberPhotoApi.ts, Hinglish,
help), apps/mobile (Gym tab, shop/gymApi.ts, push note tap, a new shop/PhotoAskCard.tsx), deploy/hq push sender
(the new kinds), docs/system-map.

## Gate

- Lane: Full (member data, notifications)
- Chat: local_2181c11d (planning side session of local_3a80703d)
- Source: his test (combined Preview app, 19 Dec 2026, R-1103 #7 part 2)
- Critic review: review.md (goldfish-critic, 19 Dec 2026)
- Preview: yes: it adds a card members see in the Android app
- Design board: to be made before his yes (new app card, new panel button)
- Order: built after onboarding (1a, 1b, F396, F444); the iPhone alert needs F444
