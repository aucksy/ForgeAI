# desk-ask-photo: "Ask the desk to add me" also asks for a photo of the face (F584, R-1135)

## Owner summary

**Your words (23 Dec 2026, 22:39):** "I'm thinking even for add me to the list journey, there should be a screen for
them to capture their image, which can be then saved in the database. We can show them a convincing message. Please
share your picture for our record or something like that. And then we can use the same module we have, which lets them
take a photograph or use it from the gallery. But it's just that their face picture should be clear and recent. This
is for record keeping and identification."

**My view:** yes, build it. The request goes to the desk first and the photo comes right after, so a photo can never
stop a join. This page only reaches members who are not on the gym's list (question 1).

**What changes**

| Who | Today | After |
| --- | --- | --- |
| Member who taps "Ask the desk to add me" | The request goes to the desk | The same. Then one new page: "Add your photo", with "Take a photo", "Choose from gallery" and "Skip for now" |
| New member who asks while she sets up the app | The request goes to the desk | The same. The new page comes first when the app opens after the set-up |
| Member who skipped | - | The "Your request is with the desk" card on the Gym tab keeps a small "Add your photo" |
| Member whose photo could not be sent | - | The page keeps the photo: "Try again" or "Continue without a photo". The phone keeps nothing after she leaves the page |
| Every member who has a gym | - | **Agrees to the privacy notice one more time**, at the first start of the new version, because the notice names a new photo |
| Desk (owner and every signed-in staff member) | Name and number of the person who asks | Also the photo, beside the name. A tap makes it big |
| Desk, after "Add as member" | They take a photo themselves | The photo of the member is already on the form. The desk can keep it, change it or remove it |

**What the page says (draft):** "Help the desk know it is you. You can add a clear, recent photo of your face. If {gym} adds you, they keep it in your member record, so the front desk can recognise you." Near the buttons: "Only the staff at {gym} can see this photo. Other members never see it. If {gym} does not add you, we delete it."

**Who is told:** the desk gets the alert of today, one time. The photo then shows on the open request within 70 seconds.
The member gets the messages of today.

**Space:** one new photo is about 20 KB, so 5,000 new photos need about 100 MB; we use 55 of 500 MB now. When all photos
together reach 60 MB, we move them to a cheaper store. No monthly cost now.

**Pictures:** it is a new page, so you get real pictures from a cloud phone before you say yes.

**Questions for you**

1. **Should members who are on the gym's list already be asked for a photo too?** Most members of a gym are on its list
   before they open the app. They never tap "Ask the desk to add me", so this new page never reaches them and the gym
   gets no photo of them.
   - A: build only the page for members who ask to be added. Later, the desk gets a button "Ask for a photo" on each
     member's page (tracker row F454, already planned), and that button opens the same page in the app. Cost now:
     nothing extra. The gym has fewer photos until F454 is built.
   - B: also show every verified member a card "Add your photo" on the Gym tab, one time, in this change. Cost: one
     more card to build and test on Android and iPhone, one more thing on the screen for every member, and more photos
     to store (up to the 5,000 photos above, not the few who ask to be added).
   - My pick: A. We first see how many people add a photo, and members get no extra card on their first day.
2. **After the gym has added a member, may she change or remove her photo in the app herself?** While her request to the
   desk waits, she can always change or remove the photo in the app. The question is only about later, when the photo is on
   her member record at the gym.
   - A: she asks the front desk, and the desk changes or removes it. Cost: nothing, the desk has these buttons today.
   - B: she can do it in the app. Cost: one more page state and one more database function, tested on Android and
     iPhone. The gym's record can then change without the desk knowing it.
   - My pick: A.

**Needs your own yes before it goes live (we do the steps):** the database step (number N), the admin panel update, the
pictures of the new page, and the "Photos" answer in the Play Store and App Store privacy forms.

## Mentor view

- **Is it the right problem?** Yes. A name and a number do not tell the desk who is standing there. A photo does.
- **Is this the best place?** Yes, right after the request is sent. Before the request, people who do not want to give a
  photo would leave, and the desk would never hear of them. After the desk said yes, the photo cannot help the desk to decide.
- **Where I push back:** this page is not enough for "record keeping" of a whole gym, because most members never use this
  path. The place that reaches everybody is "Ask for a photo" from the desk (F454). It uses this page again.
- **What we do not build:** face recognition, a second alert, a photo history, a send that runs by itself later, a way to
  add the photo in the app after the join, a photo that comes back after Android closed the app behind the camera.
- **What it costs:** one database step, small changes on the admin panel, one new page in the app, new lines in the privacy
  notice, and one more agreement tap for members with a gym. No monthly cost.
- **Risk:** a face photo is private data. It has no web address, only that gym's team can see it, and it goes away by a rule.
- **Recommendation:** build as you asked, with the photo after the request, and with "Skip for now".

## Agreed-behaviour lock

| # | Behaviour | Where he said it |
| --- | --- | --- |
| L1 | A page to capture the picture in the "add me to the list" journey, saved in the database | 23 Dec 2026, 22:39 |
| L2 | A convincing message on why the gym wants it; the face is clear and recent; for records and identification | same |
| L3 | The photo part the app has: camera or gallery | same, and R-1103 #7 (19 Dec 2026) |
| L4 | A member can skip; a join is never blocked | order of the main chat, 23 Dec 2026; join page photo (9 Dec 2026) |
| L5 | Android and iPhone in one batch; real cloud pictures and his yes before it ships; a database step or a panel deploy needs his own yes | his rules |
| L6 | A join photo becomes the member photo when the gym adds the person | F453, 19 Dec 2026 |
| L7 | A photo without an answer goes after 30 days | build decision B8 of the join page, 9 Dec 2026 |

## What changes

- supabase: one new step, number N. No new table. Two new functions for the member, two triggers, four small text swaps.
- apps/dashboard: the photo on the request and on the "Add as member" form (Admin chat, handoff-admin.md).
- apps/mobile: the page `/desk-photo`, the Gym tab card, the three places with "Ask the desk to add me", the start after the welcome.
- docs/legal, help articles, What's new, permission words in app.json.

**Out of scope:** F454, a photo for members on the list (question 1), a photo from the app after the join (question 2), the
Profile photo (it stays on the phone), the watches. **Goes away for users:** nothing.
**Impact map:** design.md, each connected journey with its "still works" scenario and its proof.

## Order

1. The join changes (R-1131, R-1134) are on main: they change the same files. The small landing that corrects one older
   sentence of the notice on progress photos ("MettleUp never gets these photos") is on main too. It is NOT part of this change.
2. The nightly copy in small pieces is live (Websites chat, number 0188): photos make the nightly copy bigger.
3. Real cloud pictures of the page (lab/r1135-design), then his yes.
4. Database step N live with his yes, then the panel (Admin chat) with his yes, then the app in the next release.

N = 0190 (main manager, 24 Dec 2026).

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work (his idea, 23 Dec 2026, 22:39 IST)
- Critic review: two fresh critics, 24 Dec 2026, both NOT READY; the plan was repaired after each the same day (review.md, last table)
- Preview: yes: a new page that members see in the Android app
- Design board: not yet: real cloud pictures from lab/r1135-design (design.md, "Screen states")
- Pictures only: "1A 2wait 3A 4A 5A" (24 Dec 2026 09:19, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
