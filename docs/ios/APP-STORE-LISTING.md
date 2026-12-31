# MettleUp iPhone - App Store listing and review answers

Decided 2 Dec 2026 by Claude under the owner's words of 2 Dec 2026 ("You have to decide what is
correct ... decide all those texts and submit the app"). Store text reviewed by Gemini
(gemini-4-neon, member-words brief); its rewrites were taken where they made a line clearer and
dropped where they added words. Every claim below is checked against `docs/ios/PARITY.yaml`
(what the iPhone build really has) and the app code.

App Store Connect app 6836681097, bundle com.mettleup.app, primary language English (U.K.).
Paste each block exactly as written.

---

## 1. Store text (version page, English U.K.)

**Name:** MettleUp - Workout Tracker (already set, owner's choice 19 Nov)

**Subtitle (29 of 30):**
```
Gym Log & Weight Lifting Plan
```

**Keywords (97 of 100; no word repeats the name or subtitle, no other app's name):**
```
fitness,strength,training,exercise,routine,planner,bodybuilding,reps,progress,overload,rest,timer
```

**Promotional text (159 of 170):**
```
Log every set, see what you lifted in your previous workout, and get a suggested weight for this one. The app works offline, so no internet in the gym is fine.
```

**Description:**
```
MettleUp is a gym workout tracker for weight lifting and strength training. Tap each set as you finish it, and see what you lifted in your previous workout right beside it.

LOG EVERY SET
• Log weight and reps, time or distance for more than 400 exercises with steps and drawings, or add your own.
• Mark warm-up, drop and failure sets, and rate how hard each set felt (RPE).
• Pair exercises into supersets and keep a note on any exercise.
• A rest timer starts after every set. When rest is over, you get an alert, even with your phone locked.
• The plate calculator shows which plates to load, using the plates and bars your gym really has.

BEAT YOUR PREVIOUS WORKOUT
• Each exercise suggests the weight and reps for this workout from your own history, so you add a little weight or one more rep at a time.
• Each exercise shows the weight to beat from the previous time you did it.
• After your workout, see which exercises went up, stayed the same or went down since your previous workout.
• A pop-up tells you the moment you set a new record: heaviest weight, most reps or best set.

PLANS AND ROUTINES
• Start a ready program: Push Pull Legs, Upper / Lower, Full Body Basics or Strength Starter.
• Or let the app build a plan for what you have: a full gym, dumbbells, a bar, or no equipment at home.
• Build your own routines and keep them in folders.
• Take an easy (deload) week every 6 weeks if you want one, without affecting your records.

SEE YOUR PROGRESS
• View a chart for every lift, plus weekly charts of kilos lifted, reps and time.
• A body map shows which muscles you trained in the last 7 days.
• See your strength level (Beginner, Intermediate or Advanced) for squat, bench press, deadlift and other main lifts, and calculate your 1-rep max.
• Track your body weight and measurements. Keep private progress photos on your phone and compare them side by side.
• Get a monthly report, a year in review and badges as you keep training.

YOUR WORKOUTS STAY YOURS
• The app works offline, so you can log a full workout with no internet in the gym.
• Sign in with Apple or Google, and your workouts are backed up to your account. On a new phone, sign in again and they come back.
• Export your workouts to an Excel file.
• If you are moving from another app, you can import your workout history from its export file.
• Track your weights in kg or pounds.

BETTER WITH YOUR GYM
• If your gym uses MettleUp, join it with the gym's code or QR poster.
• Check in with one scan, and see your gym plan, its end date and the days left.
• See your gym's messages and offers, its opening hours, and how busy it is right now.
• Ask the gym desk to pause or renew your plan from the app.
• You also get your trainer's workout and diet plans, the gym's shop, and a monthly challenge with a leaderboard, if your gym offers these.

There are no ads. Download MettleUp and start your first workout.
```

**Description, from the first build that sells MettleUp Plus (IPHONE_PAYMENTS_LIVE on; R-899).**
Apple 3.1.2 needs the Terms of Use link in the description (or a custom EULA in App Store
Connect; we keep Apple's standard EULA). Replace the last line above with these lines, and not
before: a build with the switch off sells nothing, and the listing must match the app.
```
METTLEUP PLUS (OPTIONAL)
• The app is free. Gym members whose gym uses MettleUp get every feature free. Everyone else gets a free month with no card, then the free Basic plan.
• MettleUp Plus adds the extra features. Buy it monthly or yearly, or once for life. The App Store shows the price in your local currency before you pay.
• Payment is taken from your Apple ID. Monthly and yearly plans renew automatically unless you cancel at least 24 hours before the end of the current period. Manage or cancel in your Apple ID settings.

There are no ads. Download MettleUp and start your first workout.

Terms of Use: https://mettleup.fit/terms.html
Apple's standard licence (EULA): https://www.apple.com/legal/internet-services/itunes/dev/stdeula/
Privacy policy: https://mettleup.fit/privacy
```

Left out on purpose (Android only today, per PARITY.yaml): live workout card in notifications,
Apple Health, Apple Watch, widgets, workout reminders, Google Drive backup, any
price, "free" or Plus. (R-1057, 15 Dec 2026: sign-in with Apple or Google is on iPhone, so the line above
about the account replaces "You do not need an account".) Other apps are not named (guideline 2.3.7).

**What's New (Apple hides it on a first version; keep for the next one):**
```
MettleUp is now on iPhone. Log every set, follow a plan, and see your progress, even with no internet in the gym.
```

**URLs:** support https://app.mettleup.fit/support, marketing https://mettleup.fit,
privacy https://mettleup.fit/privacy. **Copyright:** 2026 Akash Pahuja.
**Category:** Health & Fitness (primary). No secondary.

**Screenshots (6.9-inch, 1320 x 2868, from the iOS simulator run 46829078682, artifact
"iphone-screens"), in this order:** ios-01-first-screen, ios-11-set-1-rest, ios-03-workout-tab,
ios-15-finish-summary, ios-04-progress-tab, ios-16-history, ios-26-photos-page, ios-05-gym-tab.
No Android pictures.

---

## 2. App Review information

**Sign-in required:** ON (R-1058, 15 Dec 2026: every member signs in; the reviewer uses their own
Apple ID, so no demo login is given).
**Contact:** the owner's name, phone and email (only he fills these).

**BLOCKERS before the App Store review (review fixes S10, S18; R-1057 note sections 8.5 and 10.4).**
Owner decision, 17 Dec 2026: "So all those 3 items, can we just not backlog them and still release the iPhone app on
the public link for testing?" They block the App Store only, tracked as F439. External TestFlight (the "Friends test"
public link https://testflight.apple.com/join/g6kf32E3, with Beta App Review) goes ahead without them, on his
"release" for each build (as he already said for 0.83.0 on 11 Dec 2026: "Yes, public too"). The gym QR sends iPhones
to that link until the App Store listing is live (change onboarding-signup-fixes, D12). The three:
1. Cancel Apple's sign-in token when a member deletes an account (Apple rule 5.1.1(v)). Built in
   ios-store-review; live after its deploy and his TestFlight check.
2. R-1062: a member who loses her sign-in can get her account back. No blocker any more: its own change,
   after this one (his answer 1A, 21 Dec 2026).
3. The review number: the Worker accepts one review phone number with a fixed code (Worker secret
   REVIEW_PHONE_CODE through the "Add a key" box), only for the demo gym, every use logged. The
   review number is 8690560741. Built in ios-store-review; live after its deploy and his TestFlight check.
Also `docs/ios/PARITY.yaml`, feature apple-sign-in.

**Notes** (for the App Store review; send only when blockers 1 and 3 are live):
```
MettleUp asks you to sign in on the first screen. Please use your own Apple ID. First tick the box to confirm that you are 18 or older and agree to the terms. Then tap "Continue with Apple".

1. After you sign in, the app can ask a few short setup questions. If it shows "Find your gym", tap "Skip". Step 4 explains the gym.
2. Workout: open the Workout tab, start a workout, add an exercise and log a set. A rest timer starts. Lock the phone to see the "Rest is over" notification. Finish the workout to see its summary. To share it, tap "Picture" on the summary. Your chart, "Your progress" and all your workouts are on the Profile tab.
3. Your workouts are backed up to your account by themselves. To see them come back, delete the app, install it again and sign in with the same Apple ID.
4. Gym: open the Gym tab and tap "Type a gym code". Type <code in App Store Connect> and tap "Next". On the join screen, type the first name Review and the last name Apple. If your own name is already there, tap it and change it. For the phone number, type 8690560741. Tap "Join and verify with WhatsApp". For this phone number, the app does not use WhatsApp. It asks for a 6-digit review code: type REVIEW_CODE and tap "Verify". The app then says "Your Crispy Curves membership is verified." The Gym tab now shows the gym and the plan. The gym's messages and offers, and its replies to you, arrive as push notifications on iPhone after you allow notifications (Apple asks once: when your first workout starts, or before that in Settings, Reminders: tap the row "Messages from your gym do not pop up yet" under "Messages from my gym", then tap "Allow").
5. Check in: on the Gym tab, tap "My gym", then "Check in". The camera opens. Scan the gym's check-in QR code from the attached picture, then tap "Check in".
6. In Settings, Help and feedback sends the member's message to us. An AI service writes an instant answer from our help pages, and the screen says so. If a member sends a voice message, an AI service turns it into text. We do not keep the audio; that service can keep a log for up to 30 days. The screen says this before recording.

The app asks for each permission only when the member uses that feature. Camera: scan the gym's QR poster, or take a progress photo, profile photo or exercise video. Photos: choose a photo or video to add. Microphone and speech recognition: voice input in a text box, and voice messages in Help and feedback. Notifications: the "Rest is over" alert, and the messages, offers and replies from your gym.

To delete an account, tap the gear on the Profile tab, then go to Your data > Backup and restore > Delete my account. If you signed in with Apple, Apple asks you to confirm, and MettleUp is then removed from Sign in with Apple.

MettleUp is for adults aged 18 and over. There are no in-app purchases on iPhone.
```

From the first build that sells MettleUp Plus (IPHONE_PAYMENTS_LIVE on; R-899), replace the last
line of the notes with this, and submit the three in-app purchases with that build:
```
MettleUp is for adults aged 18 and over. MettleUp Plus is optional: a monthly or yearly auto-renewable subscription, or a one-time purchase for life. In India the prices are Rs 149 a month, Rs 999 a year and Rs 2,499 once; Apple sets the price in other countries. To see it, open Settings > Plan. The buy buttons show during the free month too, so no waiting is needed. The page shows the price, the renewal terms, Restore purchases, and links to the Terms of Use and the privacy policy. Refunds are handled by Apple.
```

The demo gym is Crispy Curves, a test gym. At submission, in App Store Connect only: type the gym code in place of
`<code in App Store Connect>`, type the review code in place of REVIEW_CODE, and attach a picture of the gym's check-in QR
(step 5). Never write either code into this file.

---

## 3. App Privacy (App Store Connect > App Privacy)

**Tracking:** No. No ads, no data brokers, no tracking SDK; `app.json` privacy manifest has
`NSPrivacyTracking: false`.

**Data collected** (all purposes: **App Functionality** only; never Third-Party Advertising,
Developer's Advertising, Analytics, Product Personalization or Other):

| Apple data type | Linked to the person | Why it is collected (source) |
|---|---|---|
| Contact Info > Name | Yes | The name Apple or Google gives at sign-in, kept with the account (R-1057, `src/cloud/appleSignIn.ts`); older phone accounts keep a hashed first name (edge function `phone-account`); a gym member's name is sent on joining a gym (`src/shop/gymApi.ts`) |
| Contact Info > Email Address | Yes | The email of the Apple or Google account used to sign in (with Apple it may be Apple's private relay address); every member signs in (R-1058) |
| Contact Info > Phone Number | Yes | Phone sign-in (hashed) and the mobile number a member gives their gym |
| Health & Fitness > Fitness | Yes | Workouts, routines and records in the account's cloud copy (every member signs in, R-1058); gym check-ins, leaderboard totals, trainer summary |
| Health & Fitness > Health | Yes | Body weight and measurements in the cloud copy (profile age, height, goal travel with it) |
| User Content > Customer Support | Yes | Help and feedback messages (`/api/help`, `/api/feedback`), kept 1 year |
| User Content > Other User Content | Yes | Messages to the gym desk, questions to the trainer (`member_talk_send`, `member_ask_trainer`), and the optional workout summaries for gym mates (`member_mate_share`; never the bio, R-862) |
| Purchases > Purchase History | Yes | Orders from a gym's shop (`member_place_order`); no App Store purchases. From the first build that sells MettleUp Plus (R-899): also MettleUp Plus purchases (plan, dates, refunded or not, kept with the account; `plus-check`). Card and bank details stay with Apple, so Financial Info stays "not collected" |
| Identifiers > User ID | Yes | Cloud account id and gym member id |
| Identifiers > Device ID | Yes | Random install ID sent with help messages (not the advertising ID); the push address (APNs device token) that lets the gym's pop-ups reach this iPhone, from F444 iphone-gym-alerts, kept until the member leaves the gym, turns "Messages from my gym" off, or 60 days unused |
| Usage Data > Product Interaction | Yes | Last-opened time and machine use shown to the member's gym |
| Audio Data | No | Voice message sent through our server to the speech-to-text service; not kept (`src/lib/feedbackVoice.ts`) |
| Diagnostics > Crash Data | No | Crash reports to our Worker `/api/crash`; no personal data and no install ID (`src/lib/crashReport.ts`), kept 90 days; a report can wait on the phone |

**Not collected:** physical address, precise or coarse location, contacts, photos or
videos (progress and profile photos stay on the phone), browsing or search history, financial
info, sensitive info, advertising data, performance data, other diagnostic data.

**When F444 is in the build** (alerts from the gym on iPhone; not in this build yet), add to Identifiers > Device ID (linked:
Yes, App Functionality only): the address that lets the gym's alerts reach this iPhone. Before that build, do not add it.

Sources: `docs/legal/privacy.body.html` (29 Nov 2026), `docs/launch/PLAY-DATA-SAFETY-2026-11-03.md`,
and the code files named above. The hidden AI coach (`app/settings/coach.tsx`, off in this build)
is not counted; if it is ever turned on, add its data flows first.

---

## 4. Age rating (Apple's 2025 questionnaire)

| Question | Answer |
|---|---|
| Parental controls / age assurance in the app | No / No |
| Unrestricted web access | No |
| User-generated content (shared with other users) | Yes, inside one gym only. Members cannot show a text about themselves to each other (R-862: the bio is not shared). Ranking (the gym's leaderboard): each member's number of workouts and kg lifted, as "A member"; the first name and the first letter of the last name show only if the member turns that on. If the member also turns on "Let my gym mates see my workouts": up to 30 workouts of the last 60 days, each with its name, date, time, kg lifted and the best set of up to 8 exercises. A name that the member gave to a workout or an exercise is her own text. No photo is shared: other members see initials (`src/shop/mateProfile.ts`, `src/shop/boardWords.ts`). Desk messages go only to gym staff |
| Messaging and chat | Yes (member to their gym desk and trainer only) |
| Advertising | No |
| Contests | No (a gym's monthly challenge is a training leaderboard; MettleUp runs no prizes) |
| Gambling, simulated gambling, loot boxes | No |
| Health or wellness topics | Yes |
| Medical or treatment information | No |
| Violence, horror, sexual content, nudity, profanity, drugs, alcohol, tobacco, weapons, mature themes | None |

**Age rating override:** 18+. The terms and privacy notice say MettleUp is for adults 18 and
over, so the store rating matches them.

---

## 5. Other answers

- **Export compliance:** the app uses no non-exempt encryption (only Apple's HTTPS).
  `ITSAppUsesNonExemptEncryption` is `false` in `app.json`, so App Store Connect asks nothing.
- **Content rights:** Yes, the app shows third-party content (exercise drawings, fonts) and we
  have the right to use it.
- **Availability:** every country except the EU, the EEA (Iceland, Liechtenstein, Norway) and the
  UK. The privacy notice says MettleUp is being removed from those stores, and EU trader status is
  not done.
- **Price:** Free tier (price is the owner's choice; it is already free).
- **In-app purchases (R-899, only with the first build that sells them):** MettleUp Plus monthly
  and yearly (auto-renewable, one subscription group) and lifetime (non-consumable). India base
  prices Rs 149, Rs 999, Rs 2,499; Apple sets the other countries from India. Each product's
  display name and description name what it gives and its length. Same country list as the app
  (no EU, EEA or UK).
- **iPad:** not offered (`supportsTablet: false`).
- **Permission texts:** already in `app.json` and plugins (camera, photos, add to photos,
  microphone, speech recognition). Each names the feature and when it is asked. No change needed.

## 6. Known gaps before or soon after submitting

- Guideline 1.2 (user-generated content): members of one gym no longer see each other's bio (R-862). The names a member
  gives to a workout, or to an exercise of her own, still show to gym mates when she shares her workouts (section 4). There
  is no way to report such a name in the app. Needs its own row before we call this closed.
