# The watch start journey: from "watch found" to the first set (row F353, card R-941)

This is a draft for his pick. There are no specs and no tasks yet. The journey as it is now, with pictures, is in journey.md.

## Owner summary

**What you asked (8 Dec 2026):** refine the watch journey from the moment we find a watch until the member has started, and see the whole journey first.

**What I found, in one line each**
- Nobody is fully stopped on the normal path: phone finds the watch, card, install, first workout, first set. (The one hard stop, a first-time exercise with no numbers, is already fixed in the code that waits for a release.)
- The weakest moment is the first workout. If the member never opened the watch app, it opens over his first set and asks questions there ("2 of 2", and he never saw "1 of 2").
- The phone stops too early. It says "Tap Install there" and never tells him that the app arrived or that he should open it.
- A member on the Basic plan is invited to install, and learns in his workout that the watch app is part of Plus.
- He cannot start a workout from the watch. Hevy says that its Wear OS app can.

**What I would make better, in order of worth**

| # | Change | Priority | Size |
|---|---|---|---|
| 1 | The watch asks its questions when no workout is open, never over a set | P2 | Small repair |
| 2 | The phone card stays with him until the app is on the watch, then says "Open it" | P2 | Changed card: your yes on pictures |
| 3 | Settings always says the truth about the watch | P3 | Small repair (words) |
| 4 | A Basic member hears "part of Plus" before he installs | P3 | Small repair, and one card goes away for him: your yes |
| 5 | The first watch screen says that he can log his sets there | P3 | Small repair (words) |
| 6 | A Start button on the watch | P3 | New screen and its own plan: your yes |

**Not proven:** the find in the first workout comes from the code. No picture and no real watch has shown it yet.

## Mentor view

- **Right problem?** Yes, but the journey is not broken. It loses people at the joints: between the phone and the watch, and between "installed" and "opened". I would repair the joints and not add a new welcome.
- **How often?** One time for each member with a Wear OS watch. We do not know how many members have one; the app does not count it. So nothing here is P1, and none of it goes before launch problems.
- **Simpler way?** Change 1 alone fixes the worst moment and needs no new look. If you want only one thing, take that.
- **What we do not build:** a watch welcome screen on the phone (you removed it on 18 Dec 2026, F446, and that was right); a tour on the watch; a copy of all routines on the watch; a watch app for iPhone members with a Wear OS watch (rare, and the Apple Watch app is its own row, F318).
- **Not here, because other rows have it:** the first set of a new exercise (F510), the rest screen with steps (F378), a lasting sign for a watch update (F222).

Priority: P1 = a member cannot start. P2 = most new watch members meet it. P3 = some meet it. P4 = rare.

## The changes

The words are drafts. They go through the member-words check before a build.

### 1. Questions never cover a set (P2, small repair)
- **State:** built as R-1171 (openspec/changes/watch-questions-wait); it waits for landing.
- **Now:** the watch asks about alerts as soon as it opens, also over a running workout. The heart rate question then takes the place of "Workout saved".
- **After:** he starts on the phone, the watch opens, and he sees his first set at once. When no workout is open, and after "Workout saved", the watch asks: heart rate, then rest alerts. The number is true ("1 of 3", "2 of 3", "3 of 3" when the watch needs three). The steps question waits for another day.
- **Screens:** the 3 question screens on the watch. Same look; only the moment and the number change.
- **Choice:** A. Ask after the first workout, or earlier when he opens the app himself. B. Ask at the start of the workout, with the right numbers. **My pick: A.** At the start he has a weight in his hands. The cost of A: in that first workout there is no heart rate, and the rest buzz comes from the phone's own alert. The build must prove that this buzz arrives.

### 2. The phone card goes with him to the end (P2, changed card)
- **Now:** after Install the phone says "Tap Install there" and "Got it". The card never comes back, also when he missed it.
- **After:** the card checks the watch again, as the update pop-up does now (every 15 seconds, up to 10 minutes). When the app is there: "MettleUp is on your watch. Open it once to get ready." with the button "Open on watch" and "Got it". When it is not there: "Nothing on your watch? Try again". If he closes the card and the app never arrives, the card comes one more time after the next saved workout, then never again.
- **Screens:** the watch card in the workout and on the Workout tab.
- **Worth:** he answers the questions before his first workout with the watch, so change 1 is needed less often.

### 3. Settings tells the truth about the watch (P3, small repair)
- **Now:** the "Your watch" row goes away when the watch is not near. With two watches it says "Install on watch" and not which one.
- **After:** once a watch was seen, the row stays: "Not connected. Turn on Bluetooth and keep your watch near." With two watches it names the watch: "Install on Galaxy Watch6".
- **Screens:** Settings, and Settings, "Your watch".

### 4. A Basic member hears it before he installs (P3)
- **Now:** he gets the install card, installs, reads "Start a workout on your phone", starts, and only then reads "MettleUp Plus".
- **After:** the install card does not come for a Basic member. Settings, "Your watch" says "The watch app is part of MettleUp Plus. It is free if your gym uses MettleUp." If the app is on his watch, the watch shows the MettleUp Plus screen that exists now, also with no workout open.
- **Needs his yes:** a card goes away for Basic members.

### 5. The first watch screen says what he can do (P3, small repair)
- **Now:** "Open MettleUp on your phone. Your rest timer shows up here."
- **After:** "Start a workout on your phone. Then log your sets here."

### 6. Start a workout from the watch (P3, new screen, its own plan)
- See the question below. It is not part of this repair and gets its own row if he says yes.

## Question for him

You open MettleUp on your watch at the gym and no workout is open. The watch can only say "Start a workout on your phone". Do you want a Start button on the watch?
- **A. Yes.** The watch shows your next workout, for example "Push Day A", and a Start button. The phone must be near. It costs a new watch screen, a new way to wake the phone app, and full tests, as its own plan after changes 1 to 5. Hevy offers this.
- **B. No.** The watch keeps sending the member to the phone, with better words (change 5). It costs almost nothing.
- **My pick: A, after changes 1 to 5.** Members leave the phone in a pocket or a locker. But a member who has just installed the app has his phone in his hand, so the start journey does not need it first.

## Who sees what (after changes 1 to 5)

| Who | What he sees | What he can do |
|---|---|---|
| Plus member (free month, or his gym uses MettleUp), watch without the app | The install card, then "MettleUp is on your watch" | Install, open on the watch, or close the card |
| The same, app installed and never opened, starts a workout | His first set on the watch, no question | Log the set at once |
| The same, after his first workout | "Workout saved", then the questions one time | Allow or Not now |
| Said "Not now" to the questions | The same workout screens without heart rate; the rest alert from the phone | Everything else |
| Basic member | No install card; "part of MettleUp Plus" in Settings and on the watch | Log on the phone; verify his gym membership |
| Watch not near | "Not connected" in Settings, with what to do | Try again |
| Two watches | The name of the watch without the app | Install on that one |
| Old watch app with a new phone app | The card and Settings as above; the questions as now, until he updates the watch | Update on watch |
| Member with no watch, or with an iPhone | Nothing new | The same as now |
| Gym owner, staff, trainer, HQ | Nothing new | The same as now |

## Other side

| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Install on the phone | His watch | The Play Store on MettleUp | Android opens it | Up to 15 seconds, as now |
| The app arrives on the watch | His phone | "MettleUp is on your watch" on the card | The phone asks again while the card is open | 15 seconds or less |
| Member taps "Open on watch" | His watch | MettleUp opens with the questions | The way that opens it at a workout start | A few seconds |
| Member starts a workout on the phone | His watch | His first set | As now | As now |
| His plan changes between Plus and Basic | His watch | The workout or the MettleUp Plus screen | Phone item; an open workout is never cut | At the next opening of the phone app |

The gym panel and HQ are not told anything, because no gym fact changes.

## Removed or hidden

The install card goes away for Basic members (change 4). It needs his yes by name. Nothing else goes away.

## Gate

- Lane: Full (watch sync, permissions and alerts)
- Source: his words, 8 Dec 2026 (R-941, F353)
- Critic review: waiting (after his pick)
- Preview: no: the preview build has no watch app
- Design: waiting: real cloud pictures of the card (change 2), and of the whole journey for him. Missing pictures: journey.md, N1 to N4
- Owner yes: waiting (he must see the whole journey first)
