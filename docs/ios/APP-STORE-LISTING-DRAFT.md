# MettleUp iPhone - App Store listing: audit and improvement draft (4 Dec 2026)

Owner's ask (4 Dec 2026): the Apple listing must be complete, strong in search, with good pictures,
so a first-time visitor feels it comes from a very good developer. This file is a DRAFT for his yes.
Nothing here has been saved in App Store Connect. The text that is live in App Store Connect today
is the one in `docs/ios/APP-STORE-LISTING.md` (2 Dec 2026); this file proposes changes on top of it.

Read on 4 Dec 2026 from App Store Connect (read only, app 6836681097, version 1.0, Prepare for
Submission) and the public Play page.

## 1. What the listing has today

| Item | Today | OK? |
|---|---|---|
| Name | MettleUp - Workout Tracker (26/30) | Good |
| Subtitle | Gym Log & Weight Lifting Plan (29/30) | Good: same pattern as the category leaders |
| Keywords | fitness,strength,training,exercise,routine,planner,bodybuilding,reps,progress,overload,rest,timer (97/100) | Fair: some weak words, a few strong true ones missing |
| Promotional text | 141 chars, plain facts | Fair: no hook in the first words |
| Description | 2,813 chars, true, well grouped | Good body, weak first 3 lines |
| Category | Health & Fitness, no secondary | OK |
| Screenshots | 8 iPhone 6.9" raw simulator captures, no captions | **Weak** (see below) |
| App preview video | none | Missing (optional) |
| Support / marketing / privacy URLs | set | OK |
| Copyright | 2026 Akash Pahuja | OK |
| Age rating | 18+ (override), health topics, chat, user content | OK, matches the terms |
| App Privacy | published 2 Dec, 12 data types, all App Functionality, no tracking | OK |
| Price / countries | Free, 144 of 175 countries (no EU, EEA, UK) | OK |
| App Review contact | name and phone empty | **Missing (only the owner)** |
| Build | none attached to version 1.0 | **Missing (blocks submit)** |
| Localisations | English (U.K.) only | OK for now |

### Gaps, most impact first

1. **Screenshots do not sell.** Raw screens with no words. The first one is the welcome slide, not
   the app in use. Every iPhone picture shows the orange "Demo data · Remove" bar. The one named
   "Progress" is really the Profile list scrolled half way. The photos one is an empty page with a
   grey silhouette. The gym one is a form. The strongest screens (record message, lift chart, body
   map) are not in the iPhone set at all. The first 3 pictures are what a searcher sees, so this
   matters more than any word.
2. **No build attached** to version 1.0, so nothing can be submitted (TestFlight work is running
   separately).
3. **App Review contact empty** (name, phone, email). Only the owner can fill these.
4. **Privacy notice says "Android phones and Wear OS watches".** Apple checks the policy matches
   the app; it should say iPhone too before submitting.
5. **First lines of the description and the promo text** state features, not the reason to install.
6. **Keywords** carry low-search words (overload, progress) and miss true high-search ones
   (muscle, home, 1rm, ppl).
7. **No app preview video.** Optional; most top trackers have one. Later, not now.
8. Two review risks already logged in `APP-STORE-LISTING.md` section 6 (AI help line wording, no
   report/block on a gym mate's bio) still stand.

## 2. What the leaders do (research, 4 Dec 2026)

- Name + subtitle stack the same search words: Hevy is "Workout Tracker Gym Log" with a subtitle
  like "Weight Lifting Routine Planner"; Strong is "Strong Workout Tracker Gym Log". Ours already
  follows this, so the name and subtitle stay.
- Screenshots: one big promise per frame, 3-6 words on top, the real screen below, a light or
  brand background, the same layout on every frame. Frame 1 is the core logging screen, frames 2-3
  are progress (records, charts). Gym and account features go last.
- They show Apple Watch, widgets and Apple Health. We must not: none of these are on iPhone yet.

Sources: [Hevy on the App Store](https://apps.apple.com/app/id1458862350).

## 3. Proposed text (needs his yes)

**Name:** keep `MettleUp - Workout Tracker`

**Subtitle:** keep `Gym Log & Weight Lifting Plan`

**Keywords (99/100)** - only true features; no word from the name or subtitle; no app names:
```
fitness,strength,training,exercise,routine,planner,bodybuilding,reps,rest,timer,muscle,home,1rm,ppl
```
Dropped: overload, progress (low search). Added: muscle (body map), home (no-equipment plan),
1rm (1-rep max calculator), ppl (Push Pull Legs program).

**Promotional text (152/170)** - can be changed any time without a new build:
```
Beat last time on every lift. See your last weight beside each set, get a record alert, and keep logging with no gym signal. No account needed to start.
```

**Description, new first 3 lines** (replace only the first paragraph; the rest stays as live):
```
Beat your last workout, every time.

MettleUp shows what you lifted last time beside every set, suggests today's weight, and tells you the moment you set a new record. It works with no internet in the gym, and you do not need an account to start.
```

**Secondary category:** none (Sports would pull the wrong searches).

No price, "free trial", Plus, Apple Watch, Apple Health or widget claims: none are live on iPhone.

## 4. Screenshot plan (design board for his yes)

Board: https://claude.ai/artifact/5oTwxCBnW7T6j4GedvDmmx

Size: iPhone 6.9" 1320 x 2868 (Apple scales it down for the smaller iPhones, so one set is
enough). iPad: not needed, the app is iPhone only (`supportsTablet: false`).

| # | Words on the picture | Small line | Real screen |
|---|---|---|---|
| 1 | Beat your **last workout** | Last time sits beside every set. | Logging sets (iPhone run: ios-11) |
| 2 | Know when you **set a record** | A message the moment you beat your best. | New record message (retake on iPhone) |
| 3 | See your **strength grow** | A progress chart for every lift. | Bench press chart (retake on iPhone) |
| 4 | A new number **to beat** | Every workout ends with your total. | Workout complete (ios-15) |
| 5 | See which muscles **you trained** | A body map of your last 7 days. | Body map (retake on iPhone) |
| 6 | Ready plans, or **build your own** | Push Pull Legs, Upper Lower and more. | Workout tab, up next (ios-03) |
| 7 | Logs with **no internet** | No signal in the gym? Keep going. | History (ios-16) |
| 8 | Join your gym **with one scan** | If your gym uses MettleUp. | Gym tab (ios-05) |

Look: light warm grey card, dark app screen in a thin dark frame, dark headline with one orange
(Slag #C9481A) phrase, as in the brand sheet. Same layout on all 8.

Before upload (after his yes):
- Add 3 screens to the iPhone simulator run: the record message, the bench press chart and the
  body map (all exist on Android in the Play run). Until then, frames 2, 3 and 5 on the board are
  the same screens taken on Android, marked orange.
- Retake every iPhone screen with a full demo history but WITHOUT the "Demo data · Remove" bar,
  and the finish screen after a real-length workout (not "2 min").
- Make the final 1320 x 2868 PNGs from the approved board, then upload in this order.

## 5. Only the owner can supply

- App Review contact: his name, phone and email.
- His yes on the words in section 3 and the board in section 4.
- Later, optional: a 15-30 second app preview video (screen recording of a real workout).
