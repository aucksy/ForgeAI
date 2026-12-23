# desk-ask-photo: "Ask the desk to add me" also asks for a photo of the face (F584, R-1135)

## Owner summary

**Your words (23 Dec 2026, 22:39):** "I'm thinking even for add me to the list journey, there should be a screen for
them to capture their image, which can be then saved in the database. We can show them a convincing message. Please
share your picture for our record or something like that. And then we can use the same module we have, which lets them
take a photograph or use it from the gallery. But it's just that their face picture should be clear and recent. This
is for record keeping and identification."

**My view:** yes, build it. The request goes to the desk first and the photo comes right after, so a photo can never
stop a join. This step only reaches members who are not on the gym's list. The members who are on the list already
never see it (question 1).

**What changes**

| Who | Today | After |
| --- | --- | --- |
| Member who taps "Ask the desk to add me" | The request goes to the desk | The same. Then one new page: "Add your photo", with "Take a photo", "Choose from gallery" and "Skip for now" |
| Member who skipped | - | The "Your request is with the desk" card on the Gym tab keeps a small "Add your photo" |
| Desk (owner and staff) | Name and number of the person who asks | Also the photo, beside the name. A tap makes it big |
| Desk, after "Add as member" | They take a photo themselves | The photo of the member is already on the form. The desk can keep it, change it or remove it |
| MettleUp HQ | Nothing | Nothing |

**What the page says (draft):** "Help the desk know it is you. Add a clear, recent photo of your face. {gym} keeps it
with your member record, so the front desk can recognise you." Near the buttons: "Only {gym}'s team can see this photo.
Other members never see it. If the gym does not add you, we delete it."

| Action | Who must know | How they are told | How fast |
| --- | --- | --- | --- |
| Member asks to be added | Desk | The alert of today, unchanged | At once |
| Member sends the photo | Desk | The photo shows on the open request. No second alert | Within 70 seconds |
| Desk adds the member | Member | The message of today, unchanged | As today |
| Desk closes the request | Member | The message of today, unchanged. The photo is deleted | At once |

**Space:** one photo is about 20 KB. 500 members need about 10 MB, 5,000 members about 100 MB. We use 55 of 500 MB now.

**Pictures:** it is a new page, so you get real pictures from a cloud phone before the build is finished.

**Questions for you**

1. **Should members who are on the gym's list already be asked for a photo too?** Most members of a gym are on its list
   before they open the app. They never tap "Ask the desk to add me", so this new page never reaches them and the gym
   gets no photo of them.
   - A: build only the page for members who ask to be added. Later, the desk gets a button "Ask for a photo" on each
     member's page (tracker row F454, already planned), and that button opens the same page in the app. Cost now:
     nothing extra. The gym has fewer photos until F454 is built.
   - B: also show every verified member a card "Add your photo" on the Gym tab, one time, in this change. Cost: one
     more card to build and test on Android and iPhone, one more thing on the screen for every member, and more photos
     to store (the 5,000 members line above, not the few who ask to be added).
   - My pick: A. We first see how many people add a photo, and members get no extra card on their first day.
2. **After the gym has added a member, may she change or remove her photo in the app herself?** While the request
   waits she can always change or remove it in the app. The question is only about later, when the photo is on her member
   record at the gym.
   - A: she asks the front desk, and the desk changes or removes it. Cost: nothing, the desk has these buttons today.
   - B: she can do it in the app. Cost: one more page state and one more database function, tested on Android and
     iPhone. Risk: a member can put a friend's face on her record, and the friend trains on her plan.
   - My pick: A.

**Needs your own yes before it goes live:** the database step (number N), the admin panel update, the pictures of the
new page, and the "Photos" answer in the Play Store and App Store privacy forms (only you: your store accounts).

## Mentor view

- **Is it the right problem?** Yes. A name and a number do not tell the desk who is standing there. A photo does.
- **Is this the best place?** For the member who is not on the list: yes, right after the request is sent.
  - Before the request: worse. People who do not want to give a photo would leave, and the desk would never hear of them.
  - After the desk said yes: the photo cannot help the desk to decide, and she has no reason left to open the page.
  - At the first check-in: the desk can see her and can take the photo with the camera button it has today. This gives
    the most reliable photo (nobody can send a friend's face), but it costs the desk time with a queue at the counter.
- **Where I push back:** this step is not enough for "record keeping" of a whole gym, because most members never use
  this path. The place that reaches everybody is "Ask for a photo" from the desk (F454). So the new page is built one
  time and F454 uses it again. That makes F454 smaller.
- **What we do not build:** face recognition, a face check by a computer, a second alert, a photo history, a web page
  for the upload. The join page on the web has its own photo step already (live since 10 Dec).
- **What it costs:** one database step, two small changes on the admin panel, one new page in the app, new lines in the
  privacy notice. 47 small tasks in 5 parts: the database (A) and the panel (B) each ship on their own before the app (C),
  so it stays one change. No monthly cost.
- **Risk:** a face photo is private data. It is never public, only that gym's team can read it, and it goes away by a rule.
- **Recommendation:** build as you asked, with the photo after the request, and with "Skip for now".

## Agreed-behaviour lock

| # | Behaviour | Where he said it |
| --- | --- | --- |
| L1 | A page to capture the picture in the "add me to the list" journey, saved in the database | 23 Dec 2026, 22:39 |
| L2 | A convincing message on why the gym wants it | same |
| L3 | The photo part the app has: camera or gallery | same, and R-1103 #7 (19 Dec 2026) |
| L4 | The face is clear and recent; for records and identification | same |
| L5 | A member can skip; a join is never blocked | order of the main chat, 23 Dec 2026; "recommended, not required" for the join page photo (9 Dec 2026) |
| L6 | Android and iPhone in one batch | his rule 7 |
| L7 | New page: real cloud pictures and his yes before it ships | his rule, 19 Dec 2026 |
| L8 | A database step or a panel deploy needs his own yes | his rule |
| L9 | A join photo becomes the member photo when the gym adds the person | F453, 19 Dec 2026 |
| L10 | A photo without an answer goes after 30 days | build decision B8 of the join page, 9 Dec 2026 |

## What changes

- supabase: one new step, number N. No new table. Two new functions for the member, one trigger, three small text swaps.
- apps/dashboard: the photo on the request and on the "Add as member" form (Admin chat, handoff-admin.md).
- apps/mobile: a new page, the Gym tab card, the three places with "Ask the desk to add me", the send and the retry.
- docs/legal, help articles, What's new, permission words in app.json.

**Out of scope:** F454 (its plan stays, it uses this page later), a photo for members on the list (question 1), a
change of the Profile photo (it stays on the phone), the watches.

**Goes away for users:** nothing.

## Impact map (short; the full table with proofs is in design.md)

| Connected journey | Still works |
| --- | --- |
| Ask the desk to add me (3 places in the app) | The request goes out at once, with or without a photo |
| "Become a member" on the web join page and its photo | The same steps, the same 30 days |
| Desk: Add as member, Update number, Close as not a member | The same buttons and results |
| Desk photos on the member page and on Add member | Take, change and remove as before |
| The phone's question about notifications after a request | It still comes, after the photo page is closed |
| Profile photo and progress photos | They stay on the phone; the new page never changes them |
| Leave the gym, delete the account, the under 18 delete | The same, and a waiting photo goes too |
| The nightly copy and the nightly clean-up | They run as before |
| An older app, an older panel | No new page, no error |

## Order

1. The join changes (R-1131, R-1134) are on main: they change the same files.
2. The nightly copy in small pieces is live (Websites chat, number 0188): photos make the nightly copy bigger.
3. Pictures of the real page (lab/r1135-design), his yes.
4. Database step N live with his yes, then the panel (Admin chat) with his yes, then the app in the next release.

## Gate

- Lane: Full
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work (his idea, 23 Dec 2026, 22:39 IST)
- Critic review: not yet
- Preview: yes: a new page that members see in the Android app
- Design board: not yet: real cloud pictures from lab/r1135-design (design.md, "Screen states")
- Owner yes: not yet
