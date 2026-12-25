# Design: the iPhone does not answer, the gym's colour, the spoken line, the tip (R-1273)

`LINK` = apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink (Foundation only, tested on Linux), `LINKTEST` = apps/mobile/modules/forge-rest/ios/Link/Tests/WatchLinkTests, `WATCH` = apps/mobile/targets/watch, `SCREENS` = WATCH/Screens, `PICS` = apps/mobile/targets/watch-pictures, `WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear. Marks: [CODE] = read in the code on 25 Dec 2026 at 769220ccc; [SUM] = computed on 25 Dec 2026 with our font files or with the sum of `BrandColour.kt`; [NOT KNOWN] = only a real watch shows it; [CHOICE] = my decision. "Point" = a real point of the watch screen.

## 1. What is there today [CODE]
- `WatchPages.newestLeft`: iPhone out of reach = "Saved on your watch"; `received`: an answer "saved" = "Saved"; iPhone in reach and no answer = nothing at all. That is the gap.
- `phoneNear` = `WCSession` is active and `isReachable`. On the watch that means "the iPhone is in range". Its app may be closed. When our watch app sleeps, `isReachable` may go to false and come back at the next raise of the arm [NOT KNOWN]. So the rules below never start a minute again only because it went off and on.
- The watch sends all waiting sets at each Done, at each raise of the arm (`WatchModel.woke`), when the session starts and when the iPhone comes in range. Each set has one id, and the iPhone answers an id that it knows with the same answer (`findHandled`). So one more sending never makes a second set.
- `settings.accent` reaches the watch and nothing reads it. `SetFace.tip` and the words `tapThenTurn` are there (picture W42); nothing sets `tip`. `Heart`, steps and the question belong to R-1168 and stay as they are.
- `PhoneEngine`, the message and the iPhone app do not change.

**What the old plan (R-1168) had wrong for the code of now:** the line "Open MettleUp on iPhone" does not fit in the weight of the status line: at 40 mm it goes down to 11.0 points [SUM], because `Fitter` goes down in steps of 0.5 (12, 11.5, 11), and the picture check wants 11.4 or more. The minute "since the iPhone came near" could begin again at each raise of the arm. The words would go for 5 seconds at each raise and come back. The limit "saturation under 0.08" let `#101214` through, which becomes a grey. `PICS/project.yml` names each file of LINK, so a new file must be added there. And a member with no rest timer got no sign at all before his final set.

## 2. The iPhone does not answer
New file `LINK/SilentPhone.swift`, PURE: no clock, no engine, only memory. One value of it lives in `WatchPages`.

**Unanswered** = the sets of `engine.waitingSets` without the one whose effort question is open, and without each one that has any answer in `seen.answers` (`update` has its own page; an unknown answer is an answer too).

| Name | Value | Meaning |
|---|---|---|
| `noAnswerMs` | 60 000 | The words come when the oldest unanswered set is this old |
| `askAgainMs` | 45 000 | The watch sends everything one time more when the newest unanswered set is this old |
| `calmMs` | 5 000 | After a raise of the arm, after "in range again" and after that extra sending, the iPhone has this long before the words come for the first time |

The age of a set = `now` minus the later of its Done (`set.at`) and `nearSince`.

```swift
import Foundation

/// Is the iPhone in reach and silent (plan apple-watch-phone-silent, design.md section 2)? Only memory: after a new
/// start of the watch app the minute begins again.
struct SilentPhone: Equatable, Sendable {
  static let noAnswerMs: Int64 = 60_000
  static let askAgainMs: Int64 = 45_000
  static let calmMs: Int64 = 5_000

  private var isNear = false
  /// No set's minute begins before this: the app started, or the iPhone came back after a set that he did without it.
  private var nearSince: Int64 = 0
  /// The next "near" begins the minute again.
  private var startsAgain = true
  /// The newest moment at which everything went out for another reason than Done.
  private var sentAt: Int64 = 0
  /// The newest set that was sent one time more.
  private var askedFor: String?
  /// The words are on the page. They then stay over a raise of the arm.
  private var isSaying = false

  mutating func near(_ near: Bool, now: Int64) {
    if near == isNear { return }
    isNear = near
    guard near else { return }
    sentAt = now
    if startsAgain { nearSince = now }
    startsAgain = false
  }

  mutating func woke(now: Int64) { sentAt = now }

  /// A set left the page while the iPhone was out of reach.
  mutating func leftWithoutPhone() { startsAgain = true }

  /// Do the words show now?
  mutating func says(_ sets: [WatchSet], now: Int64) -> Bool {
    guard let oldest = sets.map({ $0.at }).min(), now - max(oldest, nearSince) >= Self.noAnswerMs else {
      isSaying = false
      return false
    }
    guard isNear else { return false }
    if now - sentAt >= Self.calmMs { isSaying = true }
    return isSaying
  }

  /// True one time for each newest set: send everything again.
  mutating func asksAgain(_ sets: [WatchSet], now: Int64) -> Bool {
    guard isNear, let newest = sets.last, askedFor != newest.id, now - max(newest.at, nearSince) >= Self.askAgainMs
    else { return false }
    askedFor = newest.id
    sentAt = now
    return true
  }

  /// The moments after `now` at which one of the two answers above changes by itself.
  func nextChanges(_ sets: [WatchSet], now: Int64) -> [Int64] {
    guard isNear, let oldest = sets.map({ $0.at }).min(), let newest = sets.last else { return [] }
    var moments: [Int64] = []
    if askedFor != newest.id { moments.append(max(newest.at, nearSince) + Self.askAgainMs) }
    if !isSaying { moments.append(max(max(oldest, nearSince) + Self.noAnswerMs, sentAt + Self.calmMs)) }
    return moments.filter { $0 > now }
  }
}
```

**In `LINK/WatchPages.swift`:**
1. `var phoneNear = false { didSet { silent.near(phoneNear, now: clock.now()) } }`, and `private var silent = SilentPhone()`, `private var saidIn: Int64?` (the start of the rest in which the pill already said it).
2. `private var unanswered: [WatchSet]`: `let answered = Set((seen?.answers ?? []).map { $0.id })`, then `engine.waitingSets.filter { !answered.contains($0.id) && $0.id != asking?.id }`. `private func isSilent(_ now: Int64) -> Bool { silent.says(unanswered, now: now) }`.
3. The end of `sync`: `if silent.asksAgain(unanswered, now: now) { engine.connected() }`. `sync` already sends sets today (it closes the effort question), so this is no new way.
4. `woke(at:)` also calls `silent.woke(now: at)`.
5. `newestLeft`: `guard let newest else { return }`, `if !phoneNear { silent.leftWithoutPhone() }`, `guard !phoneNear || isSilent(now) else { return }`, then the mark `savedOnWatch` as today. So while the iPhone is silent, each new set says "Saved on your watch", also for a member with no rest timer.
6. `workoutPage`, the branch of the running rest, after `show(...)`: `let silentNow = isSilent(now)`; when true and `saidIn != rest.startedAt`: `saidIn = rest.startedAt`, and when `pill(now) == .none`: `mark = SavedMark(pill: .savedOnWatch, at: now, isForSetPage: false)`. Then `restFace(..., silent: silentNow)`: inside `if let shown`, when `silent` is true: `face.previous = ""` and `face.status = WatchWords.openOnIphoneShort`. With no set left the status stays "Tap Finish on your phone": it sends him to the same place.
7. New `private func openIphonePage(_ now: Int64) -> WatchFace?`: nil when not `isSilent(now)`; else `message(.phone, WatchWords.openOnIphone, [WatchWords.safeOnWatch(unanswered.count)])`, no button. Called at two places: in `workoutPage` before the final message ("All sets done", "Add an exercise"), after `show(.message, now)`; and in `page(now:)` after "Workout saved" and before "Phone not connected".
8. `nextChange`: `moments += silent.nextChanges(unanswered, now: now)`. `dimMoments`: with no rest it gives `silent.nextChanges(unanswered, now: now)` in the place of `[]`; with a rest it gives the old moments and these, sorted.

**The order of the pages** (table of `apple-watch-screens`, design.md section 7) gets two new lines and changes no old one: locked, effort question, "Not saved" and notices, "Update your phone app", rest, "Rest over", next set, **7b "Open MettleUp on your iPhone" (workout open, no set left)**, "All sets done", "Workout saved", **9b the same page (no workout open)**, "Phone not connected", "Start a workout on your phone".

**The hard cases:**

| Case | What happens |
|---|---|
| Can the words cover a set? | No. The set page comes before 7b, and the rest page changes only its quiet line and, for 2 seconds, the name |
| Can they stay after the answer? | No. The answer takes the set out of the outbox, `WatchModel.heard` draws at once, `says` gives false for an empty list |
| Do they come again at each raise of the arm? | They stay, they do not blink: `isSaying` lives until the answer. The pill comes one time for each rest |
| The iPhone app is only slow (10 to 50 seconds) | Nothing shows. "Saved" comes with the answer |
| The set WAS saved, only the answer got lost | At 45 seconds the watch sends all again, the iPhone gives the same answer again: "Saved", and the words never come. The set is ticked one time |
| No rest timer | "Saved on your watch" for 2 seconds after each set done while the iPhone is silent; the page 7b after the final set |
| Two sets, one answered | The words follow the set that still waits, and its own minute. The page then says "Your set is safe" |
| The iPhone was out of reach, he logged sets, it comes back | The minute begins at "in range again". No words when the answer comes in it |
| Out of reach with no new set in that time | The set had its minute, or a part of it, before: the words may come 5 seconds after the return, and go with the answer. Known, rare |
| The workout was finished on the iPhone | The iPhone answers the sets that it gets then: "Set waiting on phone" (notices). A set without an answer: "Workout saved" for 4 seconds, then page 9b |
| The iPhone app was told to update | That set has the answer `update`: its own page, never these words |
| The iPhone was restarted and not unlocked | Our iPhone part cannot read its files and gives no answer: the words come, and opening MettleUp helps |
| The watch app starts again | The minute begins again: 60 seconds after "in range" |
| The clock of the watch is set back | The words come later, never earlier than they should. Set forward: they may come early and go with the answer |

## 3. The words, and do they fit
All in `LINK/WatchWords.swift`:

| Name | Text | Where |
|---|---|---|
| `savedNextSet` | `Saved · Next set` | Set page, for 2 seconds, when no rest came |
| `openOnIphoneShort` | `Open MettleUp on iPhone` | The quiet line of the rest |
| `openOnIphone` | `Open MettleUp on your iPhone` | Title of the page |
| `safeOnWatch(1)` | `Your set is safe on your watch.` | Text of the page |
| `safeOnWatch(3)` | `Your 3 sets are safe on your watch.` | The same |
| `restLineSpoken("Next: 62.5 kg × 8")` | `Next: 62.5 kg × 8. End the rest and open the next set` | Only spoken |
| `restLineSpoken("End rest")` | `End the rest and open the next set` | Only spoken |

**The sums [SUM], real points:**

| Words | 40 mm (162 wide) | 44 mm (184) | 45 mm (198) | 46 mm (208) | 49 mm (205) |
|---|---|---|---|---|---|
| "Open MettleUp on iPhone", weight medium, room | 137.1 of 138 at 11.5 | 143.1 of 160 at 12 | 166.9 of 170 at 14 | 166.9 of 180 at 14 | 166.9 of 177 at 14 |
| The same in semibold (the weight of the status line today) | 133.2 at 11.0: too small | 145.3 at 12 | 169.5 at 14 | 169.5 at 14 | 169.5 at 14 |
| "Open MettleUp on your iPhone" on this line | 156.4 at 11: does not fit | | | | |
| Pill "Saved on your watch", bold (there today, W18) | 119.4 of 124 at 12 | 119.4 | 139.2 | 139.2 | 139.2 |
| "Saved · Next set" with its tick, bold | 107.9 of 148 at 12 | 110.0 of 170 | 126.8 of 178 at 14 | 127.7 of 188 at 14 | 127.4 of 185 |
| "Saved on your watch · Next set" without the tick | 176.1 of 148: too wide, so "Saved on your watch" stays | too wide | too wide | too wide | too wide |

- So the quiet line takes the weight **medium** for these words only, the weight of "Previous workout ..." whose place it takes. `RestPage.quietWords`: `let weight: Weight = face.status == WatchWords.openOnIphoneShort ? .medium : .semibold`, then `paint.weight(weight)`. Size, colour (grey), room and the smallest size stay.
- **Distance to the orange line around the glass** (the check wants 6): 6.7 points on 40 mm with no steps on the page, 7.0 with steps; 12.9 and 13.5 on 46 mm [SUM with `to_ring`]. Height: the line stands in the row of "Previous workout ...", so nothing moves by more than 0.3 points (11.5 in the place of 12).
- **The page "Open MettleUp on your iPhone"** on 40 mm (room 146.4 wide, 157 high): title in 2 lines at 14.8 ("Open MettleUp" 108.9, "on your iPhone" 108.5); text in 2 lines at 12 ("Your set is safe" 84.1, "on your watch." 84.4; "Your 100 sets are safe" 121.6). Needed with symbol and edges: 102.5 of 166.7. The symbol `iphone` fits. On 46 mm: title 2 lines at 19 (139.9 of 188), text 2 lines at 15.
- **"Saved · Next set" with "New exercise · Warm-up" and a name of two lines, 40 mm:** it stands in the row of the line that it covers and takes that row's height (`third.like`), so no height changes. The page then uses, from the letters of the first row to the lower edge of Done, 24.0 (name) + 7 + 10.1 (label) + 5 + 10.1 (this line) + 13 + 33 (boxes) + 13 + 34 (Done) = 149.2 of 176.5 points, the same as W33 today: 13.6 free over it and under it. Width: 107.9 of 148.

**"Saved · Next set":** `SetPage.savedLine`: the text for `.phone` = `WatchWords.savedNextSet`, for `.watch` = `WatchWords.savedOnWatch` as today. The dot is the one of "New exercise · Warm-up". The rest page keeps "Saved". Done still does nothing in the first second after the set changed; that rule is not touched.

## 4. The gym's colour
New `LINK/GymColour.swift`, PURE, the twin of `WEAR/BrandColour.kt` (parse, contrast on black, lighter with the hue kept in steps of 0.01 until 4.5). Colours are `UInt32` `0xRRGGBB`; the sums for hue use `Float` as on Android.

```swift
struct GymColour: Equatable, Sendable {
  let bright: UInt32
  let dim: UInt32
  let picked: UInt32
  /// nil = no colour, or a text that is none: the pages stay orange.
  init?(hex: String)
  static func parse(_ hex: String) -> UInt32?            // "#RRGGBB" or "RRGGBB", spaces around it do not count
  static func contrastOnBlack(_ rgb: UInt32) -> Double
  static func readable(_ rgb: UInt32) -> UInt32
  static func times(_ rgb: UInt32, _ share: Float) -> UInt32   // each channel, rounded down (Android's `dim`)
  static func toHsl(_ rgb: UInt32) -> (h: Float, s: Float, l: Float)
  static func fromHsl(_ h: Float, _ s: Float, _ l: Float) -> UInt32
}
```
- `bright` = `readable(parse)`; when its largest and its smallest channel are less than 40 apart it is a grey, and `bright` = white. Reason: a grey Done reads as a Done that cannot be tapped (Android gives `#757575` for a black gym) [CHOICE].
- `dim` = `readable(times(bright, 0.77))`. Android stops after × 0.77; for a dark gym that has a contrast of only 3.1, and the next numbers stand in this colour on the dim screen [CHOICE].
- `picked` (the ground of the picked box) = each channel of `bright` × 0.16, rounded to the nearest number (`UInt32((Float(channel) * 0.16).rounded())`), not by `times`, which rounds down.

| Gym | `bright` (contrast) | `dim` (contrast) | `picked` |
|---|---|---|---|
| `#0A1F44` very dark blue | `#3473E1` (4.69) | `#3B72D2` (4.52) | `#081224` |
| `#1E3A8A` navy | `#4B6FD8` (4.57) | `#5773C5` (4.66) | `#0C1223` |
| `#1DB954` green | `#1DB954` (8.12) | `#168E40` (4.98) | `#051E0D` |
| `#986C52` brown | `#986C52` (4.60) | `#966B51` (4.52) | `#18110D` |
| `#B00020` red | `#ED002B` (4.64) | `#EE002B` (4.67) | `#260007` |
| `#000000`, `#FFFFFF`, `#808080`, `#101214` | `#FFFFFF` (21) | `#C4C4C4` (12.0) | `#292929` |
| "", "red", "#abc", "#12345G" | none: orange | orange | orange |

None of these stands on a border: one step less light gives 4.33 to 4.498, and sums with `Double` give the same colours [SUM].

- **`SCREENS/Look.swift`:** the environment value `gymColour: GymColour?` (an `EnvironmentKey`, nil by itself). `Paint` gets `var gym: GymColour? = nil`. `accent` = `gym` ? (`dim` ? `gym.dim` : `gym.bright`) : the two oranges of today; `doneFill` bright = `gym.bright` or `0xF26B2A`; `pickedFill` bright = `gym.picked` or `0x2A1A12`. All else in `Paint` stays.
- **Pages:** `SetPage`, `EffortPage`, `RestPage`, `RestOverPage`, `MessagePage`, `QuestionPage`, `NewsPage` get `@Environment(\.gymColour) private var gym` and make `Paint(dim: dim, gym: gym)`. No other place makes a `Paint`.
- **What takes it:** Done, "Continue", "Got it", the line of the next set, the line around the glass in a rest, the ticks, "New exercise", the loud words, the line and the ground of the picked box, the crown line, the heart, and the whole page "Rest over". **What stays:** white and grey text, grey buttons, the lock and phone symbols, the effort numbers and their grey line, Apple's clock.
- **`LINK/WatchPages.swift`:** `var accent: String { seen?.settings.accent ?? "" }`. **`WATCH/WatchModel.swift`:** `func gym() -> GymColour?` reads `change`, compares the text with the one before and makes a new `GymColour` only when it changed. **`WATCH/WatchRoot.swift`:** `.environment(\.gymColour, model.gym())` on `WatchPageView`.
- A change in a workout shows at the next message; the page, his numbers and the rest stay, because the colour is in no face. A restart keeps it (`phone-state.json`). A locked member sees it too, as on Android.

## 5. The spoken line
`RestPage.nextLine`: `.accessibilityLabel(Text(verbatim: WatchWords.restLineSpoken(face.line)))`. Android's rule [CODE, `WatchLayout.kt`, `restLineSpoken`]: "End rest" gives only what the tap does; each other line is spoken first, with a full stop after it. `face.line` has no arrow and keeps "kg" also when the page leaves it out on a small watch. The dim page has no button and speaks its own words, as today.

## 6. The tip
Android [CODE, `WatchLog.kt`]: `TIP_USES` 3, `TIP_EXERCISES` 10, `showsTip`, `isUse`.

New `LINK/TipRules.swift`, PURE:
```swift
struct TipCount: Codable, Equatable, Sendable {
  var uses = 0
  var shown = 0
}

enum TipRules {
  static let mostUses = 3
  static let mostExercises = 10
  /// `isHere`: the tip was counted for this exercise already, so the 10th one keeps it for its whole first set.
  static func shows(_ count: TipCount, isHere: Bool, row: LinkRow, picked: Box) -> Bool
  /// A tap that picks another box, or the first turn on a set.
  static func isUse(before: SetEdit?, after: SetEdit?) -> Bool
}
```
- `shows` = `uses` under 3, and (`isHere` or `shown` under 10), and `picked == .none`, and the row has a box, and `LogRules.firstSet(row.set)`.
- `isUse` = `after` has a picked box, and `before` is nil, or of another set (`isSameSet`), or had another picked box.
- `WatchPages`: `private var tips: TipCount` from `tip.json` (`try storage.load(...) ?? TipCount()`, as `rest.json`), `private var tipFor: String?` = workout id, a space, `exKey`; `private var isAsleep = false` (true in `leaveScreen`, false in `woke`). The set page gets `tip: TipRules.shows(...)`. It **counts** one time for an exercise when the page is awake, `saved` is nil and `LogRules.thirdLine(face).text` is `tapThenTurn`, so only when he can see it. `tap` and `crown` count a use while `uses` is under 3. A write that fails changes only the memory.
- **On the page** (all [CODE] today, `LogRules.thirdLine`, `SetPageBody.shownFace`): "Log this set on your phone" and "Set reps first" win over the tip; a picked box shows "Turn the crown"; a hold has no box, so no tip; a set with one box has the tip (the tap and the crown work there too); the dim page shows "Previous workout ..."; "Saved · Next set" stands over it for 2 seconds.
- 40 mm: 143.2 of 148 at 12 points; 46 mm: 167.0 of 188 at 14 [SUM]. Picture W42 is approved.

## 7. Pictures
`PICS/Samples.swift` and `NAMES` in `scripts/ci/watch_pictures.py`, after W44, in this order:

| Name | Face |
|---|---|
| `W70-rest-open-iphone` | `.rest(rest(previous: "", status: WatchWords.openOnIphoneShort, heart: nil, steps: nil))`: as the live app is before R-1168, and the line nearest to the ring |
| `W71-open-mettleup-on-iphone` | `message(.phone, WatchWords.openOnIphone, [WatchWords.safeOnWatch(2)])` |
| `W72-gym-dark-blue-set` | `.set(benchPress())` |
| `W73-gym-dark-blue-rest` | `.rest(rest())` |
| `W74-gym-dark-blue-rest-over` | `restOver(nextSet, left: 0.8)` |
| `W75-gym-green-rest` | `.rest(rest())` |
| `W76-gym-black-set` | `.set(benchPress())` |
| `W77-gym-dark-blue-question` | the face of W41 |
| `W78-set-saved-long-new-exercise` | `.set(SetFace(workout: 1, row: row(longName, "Warm-up 1 of 2", last: "20 kg × 10", w: 20, r: 10, warm: true), unit: "kg", w: 20, r: 10, picked: .none, isNew: true, heart: heart, saved: .phone))` |
| `D73-gym-dark-blue-rest` | `.rest(rest(seconds: 60))`, as D13 |

- `Samples.gym(_ name: String) -> GymColour?`: the name holds "gym-dark-blue" = `#0A1F44`, "gym-green" = `#1DB954`, "gym-black" = `#000000`, else nil. `PictureView` sets `.environment(\.gymColour, Samples.gym(name))`. `W70` joins `NO_HEART`.
- **W37 changes on purpose** ("Saved · Next set"). W01 to W67 and the D pictures otherwise stay the same.
- New check `gym` in `watch_pictures.py`: a picture with `gym-` in its name must have no pixel near one of our two oranges (`#F26B2A`, `#B9592C`: each channel less than 24 away). It finds a page that forgot the colour.
- New command `same --old <folder> --new <folder>`: for each picture that both runs have, the facts are equal and all pixels under the band of Apple's clock (`T`) are equal; it prints each name that differs. `W37-set-saved` is the only one that may differ.
- The list `ONLY` of the job `pictures` in `.github/workflows/apple-watch.yml` gets `W70,W71,W72,W73,W74,W75,W76,W77,W78` at its end; `D` is there and takes D73. The sizes stay 40 mm and 46 mm.

## 8. What a cloud run cannot show
These go to `openspec/changes/apple-watch-phone-silent/real-watch.md` and to his first test version:
1. Swipe MettleUp away on the iPhone, log 2 sets with a rest on the watch, wait 1 minute with the arm up. Write down: did the sets go to the iPhone by themselves, or did "Open MettleUp on iPhone" come? Then open the iPhone app: do the words go, and is each set there one time?
2. The same with the arm down, then raise it: do the words stand still, or do they go and come?
3. iPhone in another room, log 2 sets, come back: "Open MettleUp on iPhone" must not come in the first minute.

## User states
| State | What this change gives |
|---|---|
| Workout with rests | Section 2, the rest page |
| Workout with no rest timer | "Saved on your watch" for 2 seconds; the page after the final set; "Saved · Next set" when the answer comes |
| Workout paused | The same as open: the sets wait in the same way |
| No workout open, a set waits | The page 9b |
| Locked (no Plus) | The locked page comes before all; the gym's colour |
| iPhone out of reach | "Saved on your watch", as today; never the new words |
| iPhone app too old | "Update your phone app", as today |
| New member | The tip |
| Gym with a colour, no gym, left the gym in a workout | Section 4 |
| Signed out, unverified, pending | The watch shows only the member's own workout; nothing of a gym but its colour |

## Android and iPhone
Android: no file changes. It has the gym's colour, the spoken line and the tip. It has no words for a silent phone: there a set with no answer shows "Not saved" after 10 seconds (`CONFIRM_MS`) and the set stays on the watch. "Saved · Next set" comes there in R-1274. iPhone: the phone app does not change; the Apple Watch app gets all of it.

## Source of truth and refresh
| Data | Truth | Refresh |
|---|---|---|
| Did the iPhone answer | The outbox of the watch (`outbox.json`) and the answers of the newest message | Each message; the moments of section 2 |
| Is the iPhone in reach | `WCSession.isReachable` | Apple's call, and each raise of the arm |
| The gym's colour | The iPhone app (`settings.accent`) | Each message; kept in `phone-state.json` |
| The tip | `tip.json` on the watch | When it changes, at most 13 times |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `WatchPages.swift` (order of pages, `restFace`) | The pages of R-1167 | still works: the pages when the iPhone answers | `WatchPagesTests`: all old cases unchanged |
| `WatchPages.nextChange`, `dimMoments` | When the watch draws | still works: when the watch draws | `WatchPagesTests`: `testTheEffortQuestionStaysFourSeconds`, `testTheDimMomentsHoldTheEndOfTheRest` unchanged, and the new `testNoExtraDrawingWithoutASet` |
| `sync` sends one time more | No lost and no double sets | still works: no lost and no double sets | `LinkEngineTests` (`testALostAnswerIsGivenAgain`, `testARepeatedAndAMixedUpDelivery`), `BadConnectionTests` unchanged; new `testALostAnswerIsAskedForAgain` |
| `newestLeft` | "Saved on your watch" with the iPhone away | still works: Saved on your watch with the iPhone away | `testSavedOnTheWatchWhenThePhoneIsAway`, `testSavedNeverShowsAfterNotSaved` unchanged |
| `RestPage.quietWords` | The quiet line of the rest, "Tap Finish on your phone" | still works: the quiet line of the rest and Tap Finish on your phone | pictures W13, W16, W20, W50, W53, W63, W64, D13 by the command `same` |
| `SetPage.savedLine` | "Saved on your watch" on the set page; the pill of the rest | still works: the pill of the rest and Saved on your watch on the set page | pictures W17, W18, W38 by the command `same` |
| `Paint` in `Look.swift` | Every page with no gym | still works: every page with no gym is orange | pictures W01 to W67 and D by the command `same` |
| `RestPage.nextLine`, the spoken words | A tap on the orange line | still works: a tap on the orange line | `testTheOrangeLineOpensTheBoxesAtOnce` unchanged; `apple_watch_pair.py` part 5 |
| `SetFace.tip` is set in the live app | The crown, Done and "New exercise" on the first set | still works: the crown, Done and New exercise on the first set | `testTheCrown`, `testAWholeWorkoutWithThePhoneNear`, `testDoneDoesNothingWithAnEmptyBox` unchanged |
| New file `tip.json` | A watch app that is updated during a rest | still works: a watch app that is updated during a rest | `testTheRestIsThereAfterANewStart` unchanged (a folder without `tip.json`) |
| `settings.accent` is read, the message is not changed | An older iPhone app, the iPhone app itself | still works: an older iPhone app and the iPhone app itself | `LinkTypesTests` with `contract-v1.json` as it is; no file under `apps/mobile/src` in the change |
| `PICS`, `watch_pictures.py`, the job `pictures` | The picture check of R-1167 | still works: the picture check | `test_watch_pictures.py`, X01-broken still found |
| `WATCH` files | A normal iPhone build without a watch app | still works: a normal iPhone build | `appleWatchSwitch.test.ts` unchanged |
| The Wear OS app | none: no file of it changes | none | none |

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Rest runs, iPhone silent for 1 minute | "Open MettleUp on iPhone" under "Next: ..."; "Saved on your watch" for 2 seconds, one time in this rest | −15s, +15s, end the rest, open the iPhone app |
| Set page, iPhone silent | The set as always; after a new Done with no rest "Saved on your watch" for 2 seconds | Log on |
| No set left or no workout open, iPhone silent | "Open MettleUp on your iPhone. Your 2 sets are safe on your watch." | Open the iPhone app; the page goes by itself |
| The iPhone answers, no rest came | "Saved · Next set" for 2 seconds | Log on after 1 second |
| First set of an exercise, new member | "Tap a box, turn the crown" | Tap, turn, or just Done |
| Android member, gym, HQ | Nothing of this change | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Done, the iPhone app gives no answer | The member; the iPhone app | The watch: section 2. The iPhone gets all sets one time more | The watch's own clock; the link | 45 seconds: sent again; 60 seconds: the words |
| Member opens MettleUp on the iPhone | His watch | The words go, "Saved" comes | The link | 2 seconds |
| A gym changes its colour in the panel | Its members with a watch | The iPhone app takes the colour as today, the watch at the next message | The iPhone app, then the link | At the next message |
| Gym, staff, HQ | Nobody: a set is the member's own | Nothing | None | None |

## Cloud time (estimate, minutes of one Mac)
The job `kit` runs on Linux: 2 runs of 5 minutes. The job `watch` 20 and `pictures` 40, two rounds: 120. The job `pair` one time with the kept app: 40. No money: the repo is public.
