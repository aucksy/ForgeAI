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
• You also get your trainer's workout and diet plans, the gym's shop, and a monthly challenge, if your gym offers these.
• If your gym uses MettleUp, share your workouts, see what your gym mates train, and find your place in the ranking.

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
1. Cancel Apple's sign-in token when a member deletes an account (Apple rule 5.1.1(v); its own card).
2. R-1062: a member who loses her sign-in can get her account back.
3. The review number: the Worker accepts one review phone number with a fixed code (Worker secret
   REVIEW_PHONE_CODE through the "Add a key" box), only for the demo gym 3A9DE2, every use logged.
   Without it the reviewer cannot finish the gym verify step (rule 2.1, full access). Not built yet.
Also `docs/ios/PARITY.yaml`, feature apple-sign-in.

**Notes** (for the App Store review; send only when the three blockers are done):
```
MettleUp asks you to sign in on the first screen. Please use your own Apple ID: tap "Continue with Apple". Tick the box first to confirm you are 18 or older and agree to the terms.

1. After signing in, answer the short setup questions.
2. To test the main flow, start a workout from the Workout tab, log a set, and let the rest timer run. Lock the phone to see the "Rest is over" notification. Finish the workout to see the summary, then open the Progress tab and History.
3. Your workouts are backed up to your account by themselves. To see them come back, delete the app, install it again and sign in with the same Apple ID.
4. To see the gym features, open the Gym tab and join the demo gym with the code 3A9DE2. To verify the membership, use the review phone number REVIEW_NUMBER and the code REVIEW_CODE (filled in at submission). The gym's messages and offers, and its replies to you, arrive as push notifications on iPhone after you allow notifications (Apple asks once: when your first workout starts, or before that in Settings, Reminders: tap the row "Messages from your gym do not pop up yet" under "Messages from my gym", then tap "Allow").
5. In Settings, Help and feedback sends the member's message to us. An AI service writes an instant answer from our help pages, and the screen says so. If a member sends a voice message, an AI service turns it into text and does not keep the audio. The screen says this before recording.

The app asks for each permission only when the member uses that feature. Camera: scan the gym's QR poster, or take a progress photo, profile photo or exercise video. Photos: choose a photo or video to add. Microphone and speech recognition: voice input in a text box, and voice messages in Help and feedback. Notifications: the "Rest is over" alert, and the messages, offers and replies from your gym.

To delete an account, go to Settings > Your data > Backup and restore > Delete my account.

MettleUp is for adults aged 18 and over. There are no in-app purchases on iPhone.
```

From the first build that sells MettleUp Plus (IPHONE_PAYMENTS_LIVE on; R-899), replace the last
line of the notes with this, and submit the three in-app purchases with that build:
(FIRST change the 3 products in App Store Connect to 99, 599 and 2,499. They still have the old prices, and the text below names the new ones.)
```
MettleUp is for adults aged 18 and over. MettleUp Plus is optional: a monthly or yearly auto-renewable subscription, or a one-time purchase for life. In India the prices are Rs 99 a month, Rs 599 a year and Rs 2,499 once; Apple sets the price in other countries. To see it, open Settings > Plan. The buy buttons show during the free month too, so no waiting is needed. The page shows the price, the renewal terms, Restore purchases, and links to the Terms of Use and the privacy policy. Refunds are handled by Apple.
```

The demo gym code is 3A9DE2 (Crispy Curves, a test gym). REVIEW_NUMBER and REVIEW_CODE are filled
in only at submission, from the review-number blocker above; never write the code into this file.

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
| User Content > Other User Content | Yes | Messages to the gym desk, questions to the trainer (`member_talk_send`, `member_ask_trainer`), and the optional gym-mates bio and workout summaries (`member_mate_share`) |
| Purchases > Purchase History | Yes | Orders from a gym's shop (`member_place_order`); no App Store purchases. From the first build that sells MettleUp Plus (R-899): also MettleUp Plus purchases (plan, dates, refunded or not, kept with the account; `plus-check`). Card and bank details stay with Apple, so Financial Info stays "not collected" |
| Identifiers > User ID | Yes | Cloud account id and gym member id |
| Identifiers > Device ID | Yes | Random install ID sent with help messages (not the advertising ID); the push address (APNs device token) that lets the gym's pop-ups reach this iPhone, from F444 iphone-gym-alerts, kept until the member leaves the gym, turns "Messages from my gym" off, or 60 days unused |
| Usage Data > Product Interaction | Yes | Last-opened time and machine use shown to the member's gym |
| Audio Data | No | Voice message sent through our server to the speech-to-text service; not kept (`src/lib/feedbackVoice.ts`) |
| Diagnostics > Crash Data | No | Crash reports to our Worker `/api/crash`; no personal data and no install ID (`src/lib/crashReport.ts`), kept 90 days; a report can wait on the phone |

**From the version with the Gym feed (R-1402):** Photos or Videos and Name are also collected, linked, by choice; the
answers are in `docs/launch/GYM-FEED-STORE-FORMS.md`.

**Not collected:** physical address, precise or coarse location, contacts, photos or
videos (before the Gym feed: progress and profile photos stay on the phone), browsing or search history, financial
info, sensitive info, advertising data, performance data, other diagnostic data.

Sources: `docs/legal/privacy.body.html` (29 Nov 2026), `docs/launch/PLAY-DATA-SAFETY-2026-11-03.md`,
and the code files named above. The hidden AI coach (`app/settings/coach.tsx`, off in this build)
is not counted; if it is ever turned on, add its data flows first.

---

## 4. Age rating (Apple's 2025 questionnaire)

| Question | Answer |
|---|---|
| Parental controls / age assurance in the app | No / No |
| Unrestricted web access | No |
| User-generated content (shared with other users) | Yes. From the version with the Gym feed: see `docs/launch/GYM-FEED-STORE-FORMS.md`. Before it: inside a gym only, and only if the member turns on "Let my gym mates see my workouts": a bio of up to 160 characters and workout names (`supabase/migrations/0040_gym_mate_profiles.sql`). Desk messages go only to gym staff |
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
  prices Rs 99, Rs 599, Rs 2,499 (his words, 31 Dec 2026; the products in App Store Connect still have the old prices); Apple sets the other countries from India. Each product's
  display name and description name what it gives and its length. Same country list as the app
  (no EU, EEA or UK).
- **iPad:** not offered (`supportsTablet: false`).
- **Permission texts:** already in `app.json` and plugins (camera, photos, add to photos,
  microphone, speech recognition). Each names the feature and when it is asked. No change needed.

## 6. Known gaps before or soon after submitting

- The privacy notice still says "on Android phones and Wear OS watches". It should also say
  iPhone before the listing goes live (Apple checks the policy matches the app).
- Guideline 5.1.2(i) (Nov 2025): the help box says "Answer written by AI from our help pages" but
  does not say the message goes to an outside AI company. The voice line does. Widening the help
  box line (one sentence, `src/lib/feedback.ts`) closes this; it needs its own card and a build.
- Guideline 1.2 (user-generated content): a gym mate's profile shows their free-text bio
  (`src/shop/MateProfileScreen.tsx`), but there is no way to report it or block that member, and no
  word filter. Apple asks for all three in any app where users see each other's text. A reviewer
  only reaches it inside a gym, so it may pass, but the fix is either a "Report" and "Hide this
  member" on the mate profile, or hiding the bio on iPhone. Needs its own card and a build.
