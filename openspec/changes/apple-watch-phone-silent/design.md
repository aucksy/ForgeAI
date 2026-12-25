# Design: the phone does not answer, the gym's colour, the spoken line, the tip, a turned number stays (R-1273)

`LINK` = apps/mobile/modules/forge-rest/ios/Link/Sources/WatchLink (Foundation only, tested on Linux), `LINKTEST` = apps/mobile/modules/forge-rest/ios/Link/Tests/WatchLinkTests, `WATCH` = apps/mobile/targets/watch, `SCREENS` = WATCH/Screens, `PICS` = apps/mobile/targets/watch-pictures, `WEAR` = apps/mobile/android/wear/src/main/java/com/forgeai/wear. Marks: [CODE] = read in the code on 25 Dec 2026 at 769220ccc; [SUM] = computed on 25 Dec 2026 with our font files, with the sum of `BrandColour.kt`, or with a small copy of `SilentPhone`; [NOT KNOWN] = only a real watch shows it; [CHOICE] = my decision; [MAIN n] = decision n of the main chat on the 14 points of the fresh reader and on point 15 (`review.md`). "Point" = a real point of the watch screen. "iPhone" stands only in these papers: on the watch the word is always "phone" [MAIN 10].

## 1. What is there today [CODE]
- `WatchPages.newestLeft`: iPhone out of reach = "Saved on your watch"; `received`: an answer "saved" = "Saved"; iPhone in reach and no answer = nothing at all. That is the gap.
- `phoneNear` = `WCSession` is active and `isReachable`. On the watch that means "the iPhone is in range". Its app may be closed. When our watch app sleeps, `isReachable` may go to false and come back at the next raise of the arm [NOT KNOWN]. So the rules below never start a minute again only because it went off and on.
- A message of the watch wakes the iPhone app. A message of the iPhone does **not** wake the watch app (`apple-watch-foundation`, design.md, "What Apple gives us"). So an answer that comes while the arm is down is read only at the next raise. A dim page that starts to say "the phone does not answer" could be wrong for as long as the arm is down.
- The watch sends all waiting sets at each Done, at each raise of the arm (`WatchModel.woke`), when the session starts and when the iPhone comes in range. Each set has one id, and the iPhone answers an id that it knows with the same answer (`findHandled`). So one more sending never makes a second set.
- `settings.accent` reaches the watch and nothing reads it. `SetFace.tip` and the words `tapThenTurn` are there (picture W42); nothing sets `tip`. `Heart`, steps and the question belong to R-1168 and stay as they are.
- `WatchWords.updatePhoneApp` is the only text of the watch that says "iPhone". All others say "phone".
- `PhoneEngine` does not change. The message of the iPhone gets one optional field, for section 9 only. `ForgeRestWatch.podspec` compiles every file of `LINK` into **each** iPhone build, also into one without the watch app; there the link sleeps, because `Info.plist` has no `MettleUpWatchLink`.

**What the old plan (R-1168) had wrong for the code of now:** the minute "since the iPhone came near" could begin again at each raise of the arm. The words would go for 5 seconds at each raise and come back. The words could start on a dim page. The limit "saturation under 0.08" let `#101214` through, which becomes a grey. `PICS/project.yml` names each file of LINK, so a new file must be added there. And a member with no rest timer got no sign at all before his final set.

## 2. The phone does not answer
New file `LINK/SilentPhone.swift`, PURE: no clock, no engine, only memory. One value of it lives in `WatchPages`.

**Unanswered** = the sets of `engine.waitingSets` without the one whose effort question is open, and without each one that has any answer in `seen.answers` (`update` has its own page; an unknown answer is an answer too).

| Name | Value | Meaning |
|---|---|---|
| `askAgainMs` | 45 000 | The watch sends everything one time more when the newest unanswered set is this old |
| `noAnswerMs` | 60 000 | The words come when the oldest unanswered set is this old |
| `raiseMs` | 5 000 | After a raise of the arm the iPhone has this long before the words come for the first time |
| `returnMs` | 15 000 | The same after "in range again" [MAIN 5]: the link needs up to 10 seconds after both can talk |

- **The age of a set** = `now` minus its start. Its start = the latest of three: its Done (`set.at`); the first "in range" since the watch app started; and, only for a set that was done while the iPhone was out of range, the moment at which the iPhone came back. A set that was done before he went away keeps its own minute [MAIN 4].
- **The arm is down** (`isAsleep`): the words never start. They stay when they stood there before. Nothing is sent [MAIN 1].
- `sets` below = the unanswered sets in the order of their Done.

```swift
import Foundation

/// Is the phone in reach and silent (plan apple-watch-phone-silent, design.md section 2)? Only memory: after a new
/// start of the watch app the minute begins again.
struct SilentPhone: Equatable, Sendable {
  static let noAnswerMs: Int64 = 60_000
  static let askAgainMs: Int64 = 45_000
  static let raiseMs: Int64 = 5_000
  static let returnMs: Int64 = 15_000

  /// The words are on the page. They then stay over a raise of the arm.
  private(set) var isSaying = false
  /// The arm is down, or another app is in front.
  private(set) var isAsleep = false

  private var isNear = false
  /// The first "in range" since the app started: no minute begins before it.
  private var firstNear: Int64?
  /// The sets that were done while the phone was out of range.
  private var doneAway: Set<String> = []
  /// Their minute begins when the phone is back.
  private var starts: [String: Int64] = [:]
  /// The words do not come for the first time before this.
  private var quietUntil: Int64 = 0
  /// The newest set that was sent one time more.
  private var askedFor: String?

  mutating func near(_ near: Bool, now: Int64) {
    if near == isNear { return }
    isNear = near
    guard near else { return }
    if firstNear == nil { firstNear = now }
    for id in doneAway { starts[id] = now }
    doneAway = []
    quietUntil = max(quietUntil, now + Self.returnMs)
  }

  mutating func slept() { isAsleep = true }

  mutating func woke(now: Int64) {
    isAsleep = false
    quietUntil = max(quietUntil, now + Self.raiseMs)
  }

  /// This set left the page while the phone was out of range.
  mutating func leftWithoutPhone(_ id: String) { doneAway.insert(id) }

  /// Do the words show now?
  mutating func says(_ sets: [WatchSet], now: Int64) -> Bool {
    guard let oldest = sets.map({ start($0) }).min(), now - oldest >= Self.noAnswerMs else {
      isSaying = false
      return false
    }
    guard isNear else { return false }
    // A message of the phone does not wake the watch, so on the dim page the words could be wrong for minutes.
    if !isAsleep && now >= quietUntil { isSaying = true }
    return isSaying
  }

  /// True one time for each newest set: send everything again. With the arm down nothing goes out: the raise sends all.
  mutating func asksAgain(_ sets: [WatchSet], now: Int64) -> Bool {
    guard isNear, !isAsleep, let newest = sets.last, askedFor != newest.id,
      now - start(newest) >= Self.askAgainMs
    else { return false }
    askedFor = newest.id
    return true
  }

  /// The moments after `now` at which one of the two answers above changes by itself.
  func nextChanges(_ sets: [WatchSet], now: Int64) -> [Int64] {
    guard isNear, !isAsleep, let oldest = sets.map({ start($0) }).min(), let newest = sets.last else { return [] }
    var moments: [Int64] = []
    if askedFor != newest.id { moments.append(start(newest) + Self.askAgainMs) }
    if !isSaying { moments.append(max(oldest + Self.noAnswerMs, quietUntil)) }
    return moments.filter { $0 > now }
  }

  private func start(_ set: WatchSet) -> Int64 { max(set.at, firstNear ?? 0, starts[set.id] ?? 0) }
}
```
A Python copy of these lines passed 14 cases on 25 Dec 2026 [SUM]: each number of this section and of the tests in tasks.md 2.3 and 2.4 comes from it.

**In `LINK/WatchPages.swift`:**
1. `var phoneNear = false { didSet { silent.near(phoneNear, now: clock.now()) } }`. New: `private var silent = SilentPhone()`; `private var saidIn: Int64?` (the start of the rest in which the pill already said it); `private var isSpoken = false` and `private var toSpeak: String?` (point 9); `private var isAsleep: Bool { silent.isAsleep }`.
2. `private var unanswered: [WatchSet]`: `let answered = Set((seen?.answers ?? []).map { $0.id })`, then `engine.waitingSets.filter { !answered.contains($0.id) && $0.id != asking?.id }`. `private func isSilent(_ now: Int64) -> Bool`: `let isIt = silent.says(unanswered, now: now)`, then `if !silent.isSaying { isSpoken = false }`, then `return isIt`.
3. The end of `sync`: `if silent.asksAgain(unanswered, now: now) { engine.connected() }`. `sync` already sends sets today (it closes the effort question), so this is no new way.
4. `leaveScreen(now:)`: `silent.slept()` and `toSpeak = nil` come first, then the line that closes the effort question, then `sync(now)`. The end of the question asks whether the phone is silent (point 5); with the arm still counted as up the words would start on the dim page [code-review.md, find 1]. `woke(at:)` also calls `silent.woke(now: at)`. `init` has `isAsleep: Bool = false`: `WatchModel` keeps "the arm is down" itself (`isArmDown`, set in `left()` and `woke()`), for pages that are made only after the arm went down [find 6].
5. `newestLeft`: `guard let newest else { return }`, `if !phoneNear { silent.leftWithoutPhone(newest.id) }`, `guard !phoneNear || isSilent(now) else { return }`, then the mark `savedOnWatch` as today. So while the phone is silent, each new set says "Saved on your watch", also for a member with no rest timer.
6. `workoutPage`, the branch of the running rest, after `show(...)`: `let silentNow = isSilent(now)`. When `silentNow && !isAsleep && saidIn != rest.startedAt`: `saidIn = rest.startedAt`, and when `pill(now) == .none`: `mark = SavedMark(pill: .savedOnWatch, at: now, isForSetPage: false)`. So the pill waits for the raised arm too [MAIN 2]. Then `restFace(..., silent: silentNow)`: inside `if let shown`, when `silent` is true: `face.previous = ""`, `face.status = WatchWords.openOnPhoneShort` and `speak("\(WatchWords.savedOnWatch). \(WatchWords.openOnPhoneShort)")`. With no set left the status stays "Tap Finish on your phone": it sends him to the same place.
7. New `private func openPhonePage(_ now: Int64) -> WatchFace?`: nil when not `isSilent(now)`; else `let text = WatchWords.safeOnWatch(unanswered.count)`, `speak("\(WatchWords.openOnPhone). \(text)")`, `return message(.phone, WatchWords.openOnPhone, [text])`, no button. Called at two places: in `workoutPage` before the final message ("All sets done", "Add an exercise"), after `show(.message, now)`; and in `page(now:)` after "Workout saved" and before "Phone not connected".
8. `nextChange`: `moments += silent.nextChanges(unanswered, now: now)`. **`dimMoments` stays letter for letter as it is:** with the arm down nothing new starts, so no new moment is needed.
9. **A screen reader hears the words one time** [MAIN 14]: `private func speak(_ words: String) { if isAsleep || isSpoken { return }; isSpoken = true; toSpeak = words }` and `func takeSpoken() -> String? { defer { toSpeak = nil }; return toSpeak }`. `isSpoken` goes back only when the silence is over (point 2), not when the arm goes down. In `WATCH/WatchModel.swift`, `drew(at:)`, as its first line, before the `guard`: `if let words = pages?.takeSpoken() { AccessibilityNotification.Announcement(words).post() }`, with `import Accessibility` at the top of the file. The watch app needs watchOS 11, the call exists since watchOS 10.

**The order of the pages** (table of `apple-watch-screens`, design.md section 7) gets two new lines and changes no old one: locked, effort question, "Not saved" and notices, "Update your phone app", rest, "Rest over", next set, **7b "Open MettleUp on your phone" (workout open, no set left)**, "All sets done", "Workout saved", **9b the same page (no workout open)**, "Phone not connected", "Start a workout on your phone".

**The hard cases:**

| Case | What happens |
|---|---|
| Can the words cover a set? | No. The set page comes before 7b, and the rest page changes only its quiet line and, for 2 seconds, the name |
| Can they stay after the answer? | Not on a bright page: the answer takes the set out of the outbox, `WatchModel.heard` draws at once, `says` gives false for an empty list. On a dim page the answer may be read only at the next raise [NOT KNOWN]; then they are gone at the first drawing |
| The minute ends with the arm down | Nothing starts and nothing is sent. The raise sends all sets; when no answer came 5 seconds later, the words and the pill come |
| Do they come again at each raise of the arm? | They stay, they do not blink: `isSaying` lives until the answer. The pill comes one time for each rest |
| The iPhone app is only slow (10 to 50 seconds) | Nothing shows. "Saved" comes with the answer |
| The set WAS saved, only the answer got lost | At 45 seconds the watch sends all again, the iPhone gives the same answer again: "Saved", and the words never come. The set is ticked one time |
| The answer comes after the final set | No word "Saved" there: the next page is the answer. 7b becomes "All sets done. Tap Finish on your phone.", 9b becomes "Start a workout on your phone" [MAIN 6] |
| No rest timer | "Saved on your watch" for 2 seconds after each set done while the phone is silent; the page 7b after the final set |
| Two sets, one answered | The words follow the set that still waits, and its own minute. The page then says "Your set is safe" |
| The iPhone was out of reach, he logged sets, it comes back | The minute of these sets begins at "in range again". No words when the answer comes in it |
| One set before he went away, one while he was away | The first set keeps its own minute: the words come at 60 seconds after its Done, and never earlier than 15 seconds after the return. Set 1 is 40 seconds old and he is away for 1 second: 60 seconds. Set 1 is 50 seconds old: 66 seconds, not 111 [MAIN 4 and 5 together] |
| Out of reach with no new set in that time | The set had its minute, or a part of it, before: the words come 15 seconds after the return when no answer came. An answer after 9 seconds: no words |
| The words stood there, he goes away and comes back | They are back at once and go with the answer. They are true: the set still has no answer |
| The workout was finished on the iPhone | The iPhone answers the sets that it gets then: "Set waiting on phone" (notices). A set without an answer: "Workout saved" for 4 seconds, then page 9b |
| The iPhone app was told to update | That set has the answer `update`: its own page, never these words |
| The iPhone was restarted and not unlocked | Our iPhone part cannot read its files and gives no answer: the words come, and opening MettleUp helps |
| The watch app starts again | The minute begins again: 60 seconds after "in range" |
| The workout was finished on the iPhone, sets of the watch arrive late, and he corrects an old workout there; or a tick of the iPhone did nothing | No answer comes until the correction is closed, or the app starts again. After 1 minute the watch says "Open MettleUp on your phone" while it is open. Left as it is: rare, no set is lost, and the tap does no harm [find 4] |
| The clock of the watch is set back | The words come later, never earlier than they should. Set forward: they may come early and go with the answer |

## 3. The words, and do they fit
All in `LINK/WatchWords.swift`:

| Name | Text | Where |
|---|---|---|
| `savedNextSet` | `Saved · Next set` | Set page, for 2 seconds, when no rest came |
| `openOnPhoneShort` | `Open MettleUp on phone` | The quiet line of the rest |
| `openOnPhone` | `Open MettleUp on your phone` | Title of the page |
| `safeOnWatch(1)` | `Your set is safe on your watch.` | Text of the page |
| `safeOnWatch(3)` | `Your 3 sets are safe on your watch.` | The same |
| `updatePhoneApp` (there today, new text) | `Your sets are safe on your watch. Update MettleUp on your phone to send them.` | Page "Update your phone app", picture W29 |
| `restLineSpoken("Next: 62.5 kg × 8")` | `Next: 62.5 kg × 8. End the rest and open the next set` | Only spoken |
| `restLineSpoken("End rest")` | `End the rest and open the next set` | Only spoken |

Spoken one time, made of the words of the page: in the rest `Saved on your watch. Open MettleUp on phone`; on the page `Open MettleUp on your phone. Your set is safe on your watch.`

**The sums [SUM], real points:**

| Words | 40 mm (162 wide) | 44 mm (184) | 45 mm (198) | 46 mm (208) | 49 mm (205) |
|---|---|---|---|---|---|
| "Open MettleUp on phone", semibold (the weight of the status line today), width of room | 135.9 of 138 at 11.5 | 141.9 of 160 at 12 | 165.5 of 170 at 14 | 165.5 of 180 at 14 | 165.5 of 177 at 14 |
| To compare: "Tap Finish on your phone", there today (W20) | 134.8 at 11.5 | 140.7 | 164.1 | 164.1 | 164.1 |
| "Open MettleUp on your phone" on this line | 148.7 at 10.5: does not fit | | | | |
| Pill "Saved on your watch", bold (there today, W18) | 119.4 of 124 at 12 | 119.4 | 139.2 | 139.2 | 139.2 |
| "Saved · Next set" with its tick, bold | 107.9 of 148 at 12 | 110.0 of 170 | 126.8 of 178 at 14 | 127.7 of 188 at 14 | 127.4 of 185 |
| "Saved on your watch · Next set" without the tick | 176.1 of 148: too wide, so "Saved on your watch" stays | too wide | too wide | too wide | too wide |

- The quiet line keeps its weight, size, colour and room: `RestPage.quietWords` does not change. 11.5 is over the 11.4 that the picture check wants.
- **Distance to the orange line around the glass** (the check wants 6): 7.3 points on 40 mm with no steps on the page, 7.6 with steps; 13.6 and 14.2 on 46 mm [SUM with `to_ring`]. Height: the line stands in the row of "Previous workout ...", so nothing moves by more than 0.3 points (11.5 in the place of 12).
- **The page "Open MettleUp on your phone"** on 40 mm (room 146.4 wide, 157 high): title in 2 lines at 14.8 ("Open MettleUp" 108.9, "on your phone" 103.7); text in 2 lines at 12 ("Your set is safe" 84.1, "on your watch." 84.4; "Your 100 sets are safe" 121.6). Needed with symbol and edges: 102.5 of 166.7. The symbol `iphone` fits. On 46 mm: title 2 lines at 19 (139.9 of 188), text 2 lines at 15.
- **W29 "Update your phone app"** keeps its 4 lines on 40 mm and 46 mm; only the third line gets shorter ("on your phone to send").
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

| The colour that the iPhone app hands over | `bright` (contrast) | `dim` (contrast) | `picked` |
|---|---|---|---|
| `#0A1F44` very dark blue | `#3473E1` (4.69) | `#3B72D2` (4.52) | `#081224` |
| `#1E3A8A` navy | `#4B6FD8` (4.57) | `#5773C5` (4.66) | `#0C1223` |
| `#1DB954` green | `#1DB954` (8.12) | `#168E40` (4.98) | `#051E0D` |
| `#986C52` brown | `#986C52` (4.60) | `#966B51` (4.52) | `#18110D` |
| `#B00020` red | `#ED002B` (4.64) | `#EE002B` (4.67) | `#260007` |
| `#000000`, `#FFFFFF`, `#808080`, `#101214` | `#FFFFFF` (21) | `#C4C4C4` (12.0) | `#292929` |
| "", "red", "#abc", "#12345G" | none: orange | orange | orange |

None of these stands on a border: one step less light gives 4.33 to 4.498, and sums with `Double` give the same colours [SUM]. The iPhone app hands over the colour as its own pages show it (`watchAccent`): it may already be a little lighter or darker than the one the gym typed in. The Android watch gets the same one [CODE].

- **`SCREENS/Look.swift`:** the environment value `gymColour: GymColour?` (an `EnvironmentKey`, nil by itself). `Paint` gets `var gym: GymColour? = nil`. `accent` = `gym` ? (`dim` ? `gym.dim` : `gym.bright`) : the two oranges of today; `doneFill` bright = `gym.bright` or `0xF26B2A`; `pickedFill` bright = `gym.picked` or `0x2A1A12`. All else in `Paint` stays.
- **Pages:** `SetPage`, `EffortPage`, `RestPage`, `RestOverPage`, `MessagePage`, `QuestionPage`, `NewsPage` get `@Environment(\.gymColour) private var gym` and make `Paint(dim: dim, gym: gym)`. No other place makes a `Paint`.
- **What takes it:** Done, "Continue", "Got it", the line of the next set, the line around the glass in a rest, the ticks, "New exercise", the loud words, the line and the ground of the picked box, the crown line, the heart, and the whole page "Rest over". **What stays:** white and grey text, grey buttons, the lock and phone symbols, the effort numbers and their grey line, Apple's clock.
- **`LINK/WatchPages.swift`:** `var accent: String { seen?.settings.accent ?? "" }`. **`WATCH/WatchModel.swift`:** `func gym() -> GymColour?` reads `change`, compares the text with the one before and makes a new `GymColour` only when it changed. **`WATCH/WatchRoot.swift`:** `.environment(\.gymColour, model.gym())` on `WatchPageView`.
- **A finger on the line "Next: ..."** makes it white, as before. With a gym it also gets 60 % opacity, because the line of a black, white or grey gym is white already [find 5].
- A change in a workout shows at the next message; the page, his numbers and the rest stay, because the colour is in no face. A restart keeps it (`phone-state.json`). A locked member sees it too, as on Android.

**The way of the colour, and what proves each step** [MAIN 3]: the pictures take their colour from the picture app, so they stay green when the real app never hands a colour over.

| Step | Proof |
|---|---|
| The iPhone app puts the gym's colour into the message | new test in `appleWatchLink.test.ts` (today only "no gym" is tested) |
| The message is read, a change in a workout, "" after he left, a restart | `testTheGymColourFollowsTheMessages` in `WatchPagesTests` |
| `WatchRoot` hands it to the pages, and each page uses it | `test_the_watch_app_hands_the_gym_colour_to_every_page` in `test_watch_pictures.py`: it reads the Swift files |
| The real watch app draws it | part 7 of the pair test (section 7): `gym #3473E1`, and its picture is looked at |

## 5. The spoken line
`RestPage.nextLine`: `.accessibilityLabel(Text(verbatim: WatchWords.restLineSpoken(face.line)))`. Android's rule [CODE, `WatchLayout.kt`, `restLineSpoken`]: "End rest" gives only what the tap does; each other line is spoken first, with a full stop after it. `face.line` has no arrow and keeps "kg" also when the page leaves it out on a small watch. The dim page has no button and speaks its own words, as today.

## 6. The tip
Android [CODE, `WatchLog.kt`]: `TIP_USES` 3, `TIP_EXERCISES` 10, `showsTip`, `isUse`.

New `LINK/TipRules.swift`, PURE:
```swift
struct TipCount: Codable, Equatable, Sendable {
  var uses = 0
  var shown = 0
  /// The exercise that was counted newest: the id of the workout, a space, `exKey`. It is in the file, so that a new
  /// start of the app in the 10th exercise does not take the tip away.
  var countedFor: String?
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
- `WatchPages`: `private var tips: TipCount` from `tip.json` (`try storage.load(...) ?? TipCount()`, as `rest.json`). `isHere` = `tips.countedFor` is this workout and exercise [MAIN 12]. The set page gets `tip: TipRules.shows(...)`. It **counts** one time for an exercise when `isAsleep` is false (section 2), `saved` is nil and `LogRules.thirdLine(face).text` is `tapThenTurn`, so only when he can see it: `shown` goes up by 1 and `countedFor` changes, in one write. `tap` and `crown` count a use while `uses` is under 3. A write that fails changes only the memory.
- **On the page** (all [CODE] today, `LogRules.thirdLine`, `SetPageBody.shownFace`): "Log this set on your phone" and "Set reps first" win over the tip; a picked box shows "Turn the crown"; a hold has no box, so no tip; a set with one box has the tip (the tap and the crown work there too); the dim page shows "Previous workout ..." (`addTip` gives no tip while `isAsleep`, and `shownFace` takes it away too); "Saved · Next set" stands over it for 2 seconds.
- 40 mm: 143.2 of 148 at 12 points; 46 mm: 167.0 of 188 at 14 [SUM]. Picture W42 is approved.

## 7. Pictures and the pair test
**`PICS/Samples.swift` and `NAMES` in `scripts/ci/watch_pictures.py`, after W44, in this order:**

| Name | Face |
|---|---|
| `W70-rest-open-phone` | `.rest(rest(previous: "", status: WatchWords.openOnPhoneShort, heart: nil, steps: nil))`: as the live app is before R-1168, and the line nearest to the ring |
| `W71-open-mettleup-on-phone` | `message(.phone, WatchWords.openOnPhone, [WatchWords.safeOnWatch(2)])` |
| `W72-gym-dark-blue-set` | `.set(benchPress())` |
| `W73-gym-dark-blue-rest` | `.rest(rest())` |
| `W74-gym-dark-blue-rest-over` | `restOver(nextSet, left: 0.8)` |
| `W75-gym-green-rest` | `.rest(rest())` |
| `W76-gym-black-set` | `.set(benchPress())` |
| `W77-gym-dark-blue-question` | the face of W41 |
| `W78-set-saved-long-new-exercise` | `.set(SetFace(workout: 1, row: row(longName, "Warm-up 1 of 2", last: "20 kg × 10", w: 20, r: 10, warm: true), unit: "kg", w: 20, r: 10, picked: .none, isNew: true, heart: heart, saved: .phone))` |
| `D73-gym-dark-blue-rest` | `.rest(rest(seconds: 60))`, as D13 |

- `Samples.gym(_ name: String) -> GymColour?`: the name holds "gym-dark-blue" = `#0A1F44`, "gym-green" = `#1DB954`, "gym-black" = `#000000`, else nil. `PictureView` sets `.environment(\.gymColour, Samples.gym(name))`. `W70` joins `NO_HEART`.
- **Two old pictures change on purpose:** W37 ("Saved · Next set") and W29 ("phone" in the place of "iPhone"). W01 to W67 and the D pictures otherwise stay the same.
- New check `gym` in `watch_pictures.py`: a picture with `gym-` in its name must have no pixel near one of our two oranges (`#F26B2A`, `#B9592C`: each channel less than 24 away). It finds a page that forgot the colour.
- **New command `same`** [MAIN 8]: `watch_pictures.py same --old <folder> --new <folder> [<folder>] --changed W29,W37 --added W24,W70,W71,W72,W73,W74,W75,W76,W77,W78,D73 --sizes 40mm,46mm`. With two new folders the second one wins for the names that it has. For each size and each name of `NAMES` it prints one line for each fault, and it ends with 1 when it printed one, else with 0:

  | The name | It is a fault when |
  |---|---|
  | in `--added` (the old run has no such picture) | the new run has none. It is not compared; the reader of task 5.4 looks at it |
  | in `--changed` | one of the runs has none, or both are equal |
  | every other name | one of the runs has none ("missing in the old run", "missing in the new run"), the facts differ, or a pixel under the band of Apple's clock (`T`) differs |
- The list `ONLY` of the job `pictures` in `.github/workflows/apple-watch.yml` gets `W24` after `W23`, and `W70,W71,W72,W73,W74,W75,W76,W77,W78` at its end; `D` is there and takes D73. The run then takes each of the 68 names. The sizes stay 40 mm and 46 mm. The old run has no W24, because its list had none.

**Part 7 of the pair test, `7 colour`** (`scripts/ci/apple_watch_pair.py`) [MAIN 3]. It runs inside part 3, while the iPhone is off: only then can no new message take the colour away. It puts the colour into the message that the watch keeps, opens the real app and reads what it draws with.
- `DARK_BLUE = "#0A1F44"`. `PARTS` gets `"7 colour"` at its end. `main` goes over `flows` in the place of `PARTS`, because part 7 starts from part 3; `verdict` says "NOT RUN" when part 3 did not get that far.
- `link_file(self, name) -> Path` holds the path that `watch_file` makes today, and `watch_file` uses it.
- In `away`, after `self.picture("3-away-iphone-off")` and before the comment "The watch app is closed": `self.part("7 colour", self.colour)`.
```python
    def colour(self) -> str:
        """The gym's colour, from the message that the watch keeps to its pages (R-1273). The iPhone is off."""
        file = self.link_file("phone-state.json")
        kept = file.read_text(encoding="utf-8")
        state = json.loads(kept)
        sent = (state.get("settings") or {}).get("accent")
        if sent != "":
            raise Bad(f"this member has no gym, and the iPhone sent the colour {sent!r}")
        try:
            for accent, wanted in ((DARK_BLUE, "gym #3473E1"), ("", "gym none")):
                self.sim("terminate", self.watch, WATCH_ID, must=False)
                state["settings"]["accent"] = accent
                file.write_text(json.dumps(state), encoding="utf-8")
                self.command("look")
                shown = self.wait("the watch shows its workout", 60, lambda: pages(self.log()["other"], "set") or pages(self.log()["other"], "rest"))
                said = lambda: [x for x in self.log()["other"] if x.startswith("gym ")]  # noqa: E731
                right = self.wait(f"the watch says '{wanted}'", 20, lambda: said()[-1:] == [wanted])
                self.picture("7-colour-" + wanted.split()[1].strip("#"))
                if not shown or not right:
                    raise Bad(f"with the colour {accent!r} the watch says {said()} and not '{wanted}'; its page: {shown}")
        finally:
            self.sim("terminate", self.watch, WATCH_ID, must=False)
            file.write_text(kept, encoding="utf-8")
        return "gym #3473E1 for #0A1F44, and none without a gym"
```
- The app may say `gym none` for a moment, before its files are read; so only the newest line counts. A message that Apple still holds has the number that was used already, and the engine refuses it (`WatchSession.readStored`), so it does not take the colour away.
- The test app: `look` in `WATCH/LinkTestCommands.swift` writes the line `gym <bright of WatchModel.shared.gym() as #RRGGBB, or none>` one time at its start and at each change, before the line `page ...` of the same second; its lines `page ...` stay letter for letter.

## 8. What a cloud run cannot show
These go to `openspec/changes/apple-watch-phone-silent/real-watch.md` and to his first test version:
1. Swipe MettleUp away on the iPhone, log 2 sets with a rest on the watch, wait 1 minute with the arm up. Write down: did the sets go to the iPhone by themselves, or did "Open MettleUp on phone" come? Then open the iPhone app: do the words go, and is each set there one time?
2. The same with the arm down for more than 1 minute, then raise it and count: the words come after about 5 seconds, and they stay at the next raise. About 15 seconds = "in range" goes off and on with our app; then we shorten that case with this number in hand.
3. iPhone in another room, log 2 sets, come back: "Open MettleUp on phone" must not come in the first minute.
4. Between two sets with the arm down for the whole rest, 5 times: does the watch open on the page of the workout at once, or does MettleUp start anew (its start picture, or the clock first)? After a new start the minute begins again [MAIN 13]. No code for it now.
5. With VoiceOver on, point 1 again: it says "Saved on your watch. Open MettleUp on phone" one time, and not again at each second or raise.

## 9. A number that they turned stays [MAIN 15]
**The fault** [CODE, `LogRules.fromPhone` of `build/apple-watch-live`, lines 154 to 171]: when the numbers of the set do not come from the set above (`taken` false), a box takes each new number of the phone, also when the member turned that box. The code takes each new number for one that was typed on the phone. But the iPhone app also changes numbers by itself: when it opens it sends the numbers of the workout before, and a moment later the targets (`useTargets.subscribe(publish)` in `appleWatchLink.ts`). So 8 turned to 10 becomes 9, and Done saves 9.

**The rule, the same as on the Android watch (R-1274):** a number that they turned stays until that set is done. A number that they did not touch follows the phone. A number that they type on the phone for the same set still wins in its box. It takes the place of point 6 in design.md section 5 of `apple-watch-screens`; the scenario there ("the phone changes a number") speaks of a typed weight and stays true.

**How the watch knows that a number was typed.** Android compares the box with the grey hint in `values`. Here that cannot work [CODE, `rowsAhead.ts`]: `values` of the Apple Watch message is what a tick saves, typed numbers included, so box and `values` always agree. The iPhone app itself knows it exactly: `DraftSet.weightKg` and `DraftSet.reps` are null while a box shows only the grey hint. So the row gets **one optional field**; the link version stays 1:

| Field | Values | Absent |
|---|---|---|
| `typed` in a row | `"w"` = the weight was typed on the phone for this set, `"r"` = the reps, `"wr"` = both | Nothing was typed, or an older phone app |

At most 13 bytes for a row. An older watch app does not read it (`testUnknownFieldAndUnknownAnswerKind`).

**The iPhone app** (three files in `apps/mobile/src/tracker/services/appleWatch/`; they run on an iPhone only):
```ts
// linkTypes.ts, in LinkRow after `rest`
  /** R-1273: the boxes whose number was typed on the phone for this set; absent = only grey hints. */
  typed?: 'w' | 'r' | 'wr';

// rowsAhead.ts
export type AheadRow = PlanStep & { exKey: string; setKey: string; typed?: LinkRow['typed'] };

/** R-1273: the boxes of this row that hold a typed number; null in the row = the box shows the grey hint. PURE. */
function typedBoxes(s: DraftSet): LinkRow['typed'] {
  if (s.weightKg != null) return s.reps != null ? 'wr' : 'w';
  return s.reps != null ? 'r' : undefined;
}
// in rowsAhead, before rows.push:            const typed = typedBoxes(s);
// in rows.push, after the line of `from`:    ...(typed ? { typed } : {}),

// phoneState.ts, linkRow, after the line of `from`
    ...(row.typed ? { typed: row.typed } : {}),
```
The comment at the top of `rowsAhead.ts` gets one sentence: "`typed` is only here: the Android card tells a typed number from its hint by `values`."

**The watch.** `LINK/LinkTypes.swift`, `LinkRow`: `var typed: String?` after `from`, with the comment "The boxes whose number was typed on the phone for this set: "w", "r" or "wr". nil = none, or an older phone app."; `case from, typed` in `CodingKeys`; `self.typed = box.maybe(.typed)` in `init(from:)`. After it:
```swift
extension LinkRow {
  var typedW: Bool { typed?.contains("w") == true }
  var typedR: Bool { typed?.contains("r") == true }
}
```
`LINK/LogRules.swift`:
- `SetPlace` gets at its end `var typedW: Bool = false` and `var typedR: Bool = false` ("The number was typed on the phone for this set."). `isSameSet` does not change.
- `SetEdit` gets at its end `var mineW: Bool = false` and `var mineR: Bool = false` ("They turned this number on the watch."). `own` does not change: a new copy has both false. `tap` sets none.
- `crown`, in its loop: after the weight step `if mine.w != before.w { mine.mineW = true }`, after the reps step `if mine.r != before.r { mine.mineR = true }`. A turn at the limit sets nothing.
- `fromPhone`, whole:
```swift
  /// The phone sent the same set again. A box that they turned keeps its number until Done; only a number that was typed
  /// on the phone for this set wins over it. A box that they did not turn follows the phone. `place` always follows the
  /// phone, so the same message again changes nothing.
  static func fromPhone(_ edit: SetEdit, place: SetPlace) -> SetEdit {
    var mine = edit
    let was = edit.place
    // When the set above has left the watch and the phone's row is still empty for a moment, "empty" is no number.
    if !(was.taken && place.w == nil) && (place.w != was.w || (place.typedW && !was.typedW)) {
      if place.typedW || !edit.mineW {
        mine.w = place.w
        mine.mineW = false
      }
      mine.place.w = place.w
    }
    if !(was.taken && place.r == nil) && (place.r != was.r || (place.typedR && !was.typedR)) {
      if place.typedR || !edit.mineR {
        mine.r = place.r
        mine.mineR = false
      }
      mine.place.r = place.r
    }
    mine.place.typedW = place.typedW
    mine.place.typedR = place.typedR
    if place.w != nil || place.r != nil { mine.place.taken = place.taken }
    return mine
  }
```
- `takeAbove` does not change. A row with a typed number never has `from` [CODE, `aboveOf` in `livePlan.ts`, asked by `carryFrom` and `fromAbove`], so the numbers of the set above and a typed number never meet: set 2 with 70 kg typed on the phone keeps 70 kg and its own planned reps when set 1 is done with another weight while the phone is away.

`LINK/WatchPages.swift`: `opened(_:)` fills `typedW: row.typedW, typedR: row.typedR` when it makes the `SetPlace`; `opensWith(_:)` sets both back to false, next to `taken`: the mark is no number, so it never makes Done wait. After "Not saved" his copy stays, with its marks; after Done it is gone.

**Each set keeps its own copy** [find 2]: `private var edits: [RowKey: SetEdit]` takes the place of `edit`; `tap`, `crown`, `done` and `numbersNow` use the one of the set in front. `followEdits()`, called in `sync` after `followRow`, hands each copy the newest row of its set (`fromPhone`), also while another row stands in front. It drops a copy only when the unit or the workout is another one. A set that the message does not name keeps its copy: the list may stop before it.

| What happens after the turn | The box that they turned | The other box |
|---|---|---|
| The iPhone app opens and sends the numbers of the workout before, then the targets | Keeps theirs, also when one of these numbers was theirs by chance | Follows the phone |
| They type a number for THIS set on the phone | Takes it when it is the same box, also when it is the number of the grey hint; else keeps theirs | Follows the phone |
| They type a number for ANOTHER set and the plan of this set changes | Keeps theirs | Follows the phone |
| They empty the typed box on the phone again | Follows the phone, until they turn it again | Follows the phone |
| They typed on the phone while it was out of reach, then turned the same box on the watch | Takes the typed number when the message comes: the watch cannot know which was first. Done waits one second, as at each change under the finger | Follows the phone |
| Another row stands in front for a moment (a hold when the phone comes in reach, an earlier set that was unticked), also when they turn or log that one | Keeps theirs; it never goes to the other row | Follows the phone |
| They tick this set on the phone, and untick it before the workout ends | The turned number is there again | Follows the phone |
| An older phone app | Keeps theirs, also when they type on the phone | Follows the phone |
| The watch app starts again before Done, or the unit changes | The turn is gone, as today; the box shows the phone's number | The same |

After each new number of the phone Done waits one second, as today, also when the box keeps theirs.

## User states
| State | What this change gives |
|---|---|
| Workout with rests | Section 2, the rest page |
| Workout with no rest timer | "Saved on your watch" for 2 seconds; the page after the final set; "Saved · Next set" when the answer comes |
| Workout paused | The same as open: the sets wait in the same way |
| No workout open, a set waits | The page 9b |
| Locked (no Plus) | The locked page comes before all; the gym's colour |
| iPhone out of reach | "Saved on your watch", as today; never the new words |
| iPhone app too old | "Update your phone app", as today, with the word "phone" in its text |
| Turned a number, and the iPhone app opens | Section 9: the number stays |
| New member | The tip |
| Screen reader on | The words spoken one time; the orange line with its numbers |
| Gym with a colour, no gym, left the gym in a workout | Section 4 |
| Signed out, unverified, pending | The watch shows only the member's own workout; nothing of a gym but its colour |

## Android and iPhone
Android: no file changes. It has the gym's colour, the spoken line and the tip. It has no words for a silent phone: there a set with no answer shows "Not saved" after 10 seconds (`CONFIRM_MS`) and the set stays on the watch. "Saved · Next set" comes there in R-1274. The rule of section 9 comes there in R-1274 (its point J); there the watch finds a typed number by `values`. iPhone: the phone app says in its message which numbers were typed (section 9), and nothing on its screens changes; the Apple Watch app gets all of it.

## Source of truth and refresh
| Data | Truth | Refresh |
|---|---|---|
| Did the iPhone answer | The outbox of the watch (`outbox.json`) and the answers of the newest message | Each message; the moments of section 2 |
| Is the iPhone in reach | `WCSession.isReachable` | Apple's call, and each raise of the arm |
| The gym's colour | The iPhone app (`settings.accent`) | Each message; kept in `phone-state.json` |
| The tip | `tip.json` on the watch | When it changes, at most 13 times |
| Was a number typed on the phone | The iPhone app's open workout (`DraftSet`), field `typed` of the row | Each message |
| A number that they turned | The watch, in memory, until Done | Each turn |

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| `WatchPages.swift` (order of pages, `restFace`) | The pages of R-1167 | still works: the pages when the phone answers | `WatchPagesTests`: all old cases unchanged |
| `WatchPages.nextChange` (bright) and `dimMoments` (dim) | When the watch draws | still works: when the watch draws | `WatchPagesTests`: `testTheEffortQuestionStaysFourSeconds`, `testTheDimMomentsHoldTheEndOfTheRest` unchanged, and the new `testNoExtraDrawingWithoutASet` |
| `sync` sends one time more | No lost and no double sets | still works: no lost and no double sets | `LinkEngineTests` (`testALostAnswerIsGivenAgain`, `testARepeatedAndAMixedUpDelivery`), `BadConnectionTests` unchanged; new `testALostAnswerIsAskedForAgain` |
| `newestLeft` | "Saved on your watch" with the iPhone away | still works: Saved on your watch with the phone away | `testSavedOnTheWatchWhenThePhoneIsAway`, `testSavedNeverShowsAfterNotSaved` unchanged |
| `face.status` of the rest | The quiet line of the rest, "Tap Finish on your phone" | still works: the quiet line of the rest and Tap Finish on your phone | pictures W13, W16, W20, W50, W53, W63, W64, D13 by the command `same` |
| `SetPage.savedLine` | "Saved on your watch" on the set page; the pill of the rest | still works: the pill of the rest and Saved on your watch on the set page | pictures W17, W18, W38 by the command `same` |
| `WatchWords.updatePhoneApp` | The page "Update your phone app" | still works: the page Update your phone app | `testNoForbiddenWord`; picture W29 read by task 5.4 |
| `Paint` in `Look.swift` | Every page with no gym | still works: every page with no gym is orange | pictures W01 to W67 and D by the command `same` |
| `RestPage.nextLine`, the spoken words | A tap on the orange line | still works: a tap on the orange line | `testTheOrangeLineOpensTheBoxesAtOnce` unchanged; `apple_watch_pair.py` part 5 |
| `SetFace.tip` is set in the live app | The crown, Done and "New exercise" on the first set | still works: the crown, Done and New exercise on the first set | `testTheCrown`, `testAWholeWorkoutWithThePhoneNear`, `testDoneDoesNothingWithAnEmptyBox` unchanged |
| New file `tip.json` | A watch app that is updated during a rest | still works: a watch app that is updated during a rest | `testTheRestIsThereAfterANewStart` unchanged (a folder without `tip.json`) |
| `LinkRow.typed`, a new optional field; `settings.accent` is read now | An older iPhone app, an older watch app, the iPhone app itself | still works: an older phone app and the phone app itself | new `testTheTypedMarkIsOptional`, `testUnknownFieldAndUnknownAnswerKind` unchanged; `phoneState.test.ts`: only a row with a typed number has the field |
| `fromPhone`, `crown`, `SetEdit` | A box that they did not touch, "Not saved" and OK, the effort question | still works: a number that they did not touch | new `testNumbersThatWereNotTurnedFollowThePhone`, `testNotSavedAndTheEffortQuestionKeepTheTurn`; `testHisNumberStaysWhenThePhoneComesBack`, `testHisOwnNumberForTheNextSetWins` unchanged |
| `opened`, and `fromPhone` with `taken` | A row with a typed number has no `from` (R-1172) | still works: a number typed on the phone before the set above is done | the case `typed` in `numbersCarry.test.ts` (`a set with its own numbers names no other set`, `the row for the Apple Watch says the same`) and `NumbersCarryTests` unchanged; one typed box alone: `phoneState.test.ts` |
| `fromPhone` with `taken` | The next set follows the set above it (R-1172) | still works: the next set follows the set above it | `testTheNextSetFollowsTheNumbersThatWereUsed`, `testASetAsPlannedChangesNothingOnTheNextOne`, `NumbersCarryTests` unchanged |
| `PICS`, `watch_pictures.py`, the job `pictures` | The picture check of R-1167 | still works: the picture check | `test_watch_pictures.py`, X01-broken still found |
| `apple_watch_pair.py`, `LinkTestCommands.swift` | Parts 1 to 6 of the pair test | still works: parts 1 to 6 of the pair test | `test_apple_watch_pair.py`; the run of the job `pair` |
| `WATCH` files; `ForgeRestWatch.podspec` compiles the three new `LINK` files into each iPhone build | A normal iPhone build without the watch switch | still works: a normal iPhone build | `appleWatchSwitch.test.ts` unchanged; the job `watch` builds the app; `ios.yml` at the next iPhone build |
| The Wear OS app | none: no file of it changes | none | none |

## Who sees what
| Who | What he sees | What he can do |
|---|---|---|
| Rest runs, iPhone silent for 1 minute, arm up | "Open MettleUp on phone" under "Next: ..."; "Saved on your watch" for 2 seconds, one time in this rest | −15s, +15s, end the rest, open the iPhone app |
| The same with the arm down | The dim page as it was; the words 5 seconds after he raises the arm | Raise the arm |
| Set page, iPhone silent | The set as always; after a new Done with no rest "Saved on your watch" for 2 seconds | Log on |
| No set left or no workout open, iPhone silent | "Open MettleUp on your phone. Your 2 sets are safe on your watch." | Open the iPhone app; the page goes by itself |
| The iPhone answers, no rest came | "Saved · Next set" for 2 seconds | Log on after 1 second |
| First set of an exercise, new member | "Tap a box, turn the crown" | Tap, turn, or just Done |
| Turned a number, and MettleUp opens on the iPhone | Their number stays; the box that they did not turn shows the phone's number | Done, or turn on |
| Turned a number, then typed another one on the iPhone for the same set | The typed number in that box; the other box keeps its number | The same |
| Android member, gym, HQ | Nothing of this change | The same as today |

## Other side
| Who acts | Who must know | What the other screen shows | How it is told | How fast |
|---|---|---|---|---|
| Member taps Done, the iPhone app gives no answer | The member; the iPhone app | The watch: section 2. The iPhone gets all sets one time more | The watch's own clock; the link | 45 seconds: sent again; 60 seconds: the words |
| Member opens MettleUp on the iPhone while a rest runs | His watch | The words go, "Saved" comes | The link | 2 seconds |
| Member opens MettleUp on the iPhone after his final set | His watch | The page goes and the next page is the answer: "All sets done. Tap Finish on your phone.", or with no workout open "Start a workout on your phone". No word "Saved" | The link | 2 seconds |
| Member types a number on the iPhone for the set that the watch shows | Their watch | The typed number in that box, the other box keeps its number | The link | About 1 second |
| Member turns a number on the watch | Nobody until Done; then the iPhone app | The set with the number of the watch | The link | With the set |
| A gym changes its colour in the panel | Its members with a watch | The iPhone app takes the colour as today, the watch at the next message | The iPhone app, then the link | At the next message |
| Gym, staff, HQ | Nobody: a set is the member's own | Nothing | None | None |

## Cloud time (estimate)
- **Linux, no Mac** [MAIN 9]: the job `kit` of `.github/workflows/try-apple-watch-screens.yml`, about 5 minutes for each push to `check/try/apple-watch-kit`, 4 pushes (stubs, red tests, rules, pages): 20 minutes. A red Swift test makes that run red.
- **Mac, one time at the end:** the run of `apple-watch.yml` from `try/apple-watch-silent`: `watch` 35, `pictures` 40 at most, `pair` about 45 (its limit is 115). `pictures` runs beside the others. Together about 2 hours of Mac time. A second run of `pictures` (40) only for a find.
- No money: the repo is public.
