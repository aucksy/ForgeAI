import Foundation

// The rules of the set page and of the countdown: the same as LogMath and RestText of the Wear OS app, and
// design.md sections 4 and 7 of the plan apple-watch-screens. Nothing here holds a state or reads a clock.

enum LogRules {
  /// The numbers of the effort question, in the order of the page: the phone's list (RPE_CHOICES in rpe.ts).
  static let efforts: [Double] = [6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10]

  /// A hold with no time or a distance with no number: it has no box, and only the phone can log it.
  static func onPhone(_ row: LinkRow) -> Bool { !row.wOn && !row.rOn && row.open }

  /// What is missing before Done works, by the same rule as the phone's tick; nil when nothing is missing.
  static func missing(_ row: LinkRow, w: Double?, r: Int?) -> String? {
    let noReps = row.rOn && (r ?? 0) <= 0
    let noWeight = row.wOn && w == nil && (row.wNeed || !row.rOn)
    if noReps && noWeight { return WatchWords.setWeightAndReps }
    if noReps { return WatchWords.setReps }
    if noWeight { return WatchWords.setWeight }
    return nil
  }

  static func canLog(_ row: LinkRow, w: Double?, r: Int?) -> Bool {
    !onPhone(row) && missing(row, w: w, r: r) == nil
  }

  /// The box that the crown changes when he tapped nothing.
  static func crownPick(_ row: LinkRow) -> Box {
    if row.rOn { return .reps }
    if row.wOn { return .weight }
    return .none
  }

  /// The box with the orange line.
  static func outlined(_ row: LinkRow, picked: Box) -> Box { picked == .none ? crownPick(row) : picked }

  /// "Warm-up 1 of 2"
  static func isWarmUp(_ setLine: String) -> Bool {
    WatchWords.trimmed(setLine).lowercased().hasPrefix(WatchWords.warmUp.lowercased())
  }

  /// The line under the set line. `loud` = in the accent colour.
  static func thirdLine(_ face: SetFace) -> (text: String, loud: Bool) {
    if onPhone(face.row) { return (WatchWords.logOnPhone, true) }
    if let words = missing(face.row, w: face.w, r: face.r) { return (words, true) }
    if face.picked != .none { return (WatchWords.turnTheCrown, true) }
    // A row with no box has no number to tap.
    if face.tip && (face.row.wOn || face.row.rOn) { return (WatchWords.tapThenTurn, true) }
    return (WatchWords.previous(face.row.last), false)
  }
}

// MARK: - The crown and the two boxes (design.md section 5)

/// One set, and the numbers its boxes open with.
struct SetPlace: Equatable, Sendable {
  var workout: Int64
  var exKey: String
  var setKey: String
  var unit: String
  var w: Double?
  var r: Int?
  /// The numbers come from the set above, which the phone has not heard of yet.
  var taken: Bool = false
  /// The number was typed on the phone for this set.
  var typedW: Bool = false
  var typedR: Bool = false

  /// The unit counts too: 60 typed as kg must never be saved as 60 lb.
  func isSameSet(as other: SetPlace) -> Bool {
    workout == other.workout && exKey == other.exKey && setKey == other.setKey && unit == other.unit
  }
}

/// His own copy of the numbers of one set, from the first tap or turn until Done.
struct SetEdit: Equatable, Sendable {
  /// The set, with the numbers that the phone had sent when they were last compared.
  var place: SetPlace
  var w: Double?
  var r: Int?
  var picked: Box = .none
  /// They turned this number on the watch.
  var mineW: Bool = false
  var mineR: Bool = false
}

/// The exercise that the watch shows now, for the words "New exercise".
struct ExerciseNow: Equatable, Sendable {
  var workout: Int64 = 0
  var name: String = ""
  /// The set it was named with first: "Set 1", "Warm-up 1".
  var first: String = ""
  /// Every exercise that was named in this workout.
  var seen: Set<String> = []
  /// Named for the first time, after another exercise.
  var isNew: Bool = false
}

extension LogRules {
  static let mostWeight: Double = 2000
  static let mostReps = 999
  /// A turn or a tap this soon after the screen woke only wakes it.
  static let wakeMs: Int64 = 700

  /// One step on the grid of `step`: 21 with step 2.5 goes up to 22.5 and down to 20.
  static func stepWeight(_ base: Double?, step: Double, up: Bool) -> Double {
    let from = base ?? 0
    guard step > 0, step.isFinite, from.isFinite else { return from }
    let place = from / step
    let near = place.rounded()
    let line: Double
    if abs(place - near) < 1e-6 {
      line = up ? near + 1 : near - 1
    } else {
      line = up ? place.rounded(.up) : place.rounded(.down)
    }
    let next = (max(0, line * step) * 1000).rounded() / 1000
    return min(next, mostWeight)
  }

  /// One rep up or down, from 1 to 999; an empty box goes to 1.
  static func stepReps(_ base: Int?, up: Bool) -> Int {
    let from = min(max(base ?? 0, 0), mostReps)
    return min(max(up ? from + 1 : from - 1, 1), mostReps)
  }

  /// His copy of this set: the one he has, or a new one with the numbers of `place`.
  static func own(_ edit: SetEdit?, place: SetPlace) -> SetEdit {
    if let edit, edit.place.isSameSet(as: place) { return edit }
    return SetEdit(place: place, w: place.w, r: place.r)
  }

  /// A tap on a box: the crown changes that one from now on. A second tap keeps it.
  static func tap(_ edit: SetEdit?, box: Box, row: LinkRow, place: SetPlace) -> SetEdit? {
    guard (box == .weight && row.wOn) || (box == .reps && row.rOn) else { return edit }
    var mine = own(edit, place: place)
    mine.picked = box
    return mine
  }

  /// Turns the crown. With nothing tapped the reps change, or the weight of a set with weight only. A timed set stays.
  static func crown(_ edit: SetEdit?, row: LinkRow, place: SetPlace, steps: Int) -> SetEdit? {
    guard steps != 0 else { return edit }
    var mine = own(edit, place: place)
    if mine.picked == .none { mine.picked = crownPick(row) }
    guard mine.picked != .none else { return edit }
    for _ in 0..<steps.magnitude {
      let before = mine
      if mine.picked == .weight {
        mine.w = stepWeight(mine.w, step: row.step, up: steps > 0)
        if mine.w != before.w { mine.mineW = true }
      } else {
        mine.r = stepReps(mine.r, up: steps > 0)
        if mine.r != before.r { mine.mineR = true }
      }
      if mine == before { break }  // At a limit.
    }
    return mine
  }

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

  /// Did the screen wake less than 700 ms ago? nil = it never slept.
  static func wakeTurn(_ wokeAt: Int64?, now: Int64) -> Bool {
    guard let wokeAt else { return false }
    return now >= wokeAt && now - wokeAt < wakeMs
  }

  /// Is the effort asked after Done? Not after a warm-up, and not after a set with no box: the phone cannot keep it.
  static func asksEffort(_ row: LinkRow) -> Bool {
    row.askEffort && !row.warm && (row.wOn || row.rOn)
  }
}

// MARK: - A set takes numbers from the set above (R-1164 and R-1172, as OfflinePlan.kt)

extension LogRules {
  /// The numbers that this set gets from the set above while only the watch knows that one, and their words
  /// ("60 kg × 8"). An empty set copies them; a set with planned numbers follows them by `carried`. nil = nothing to
  /// take. `waiting` = the sets that the phone has not answered; once it has, its own message brings the numbers.
  static func takeAbove(
    row: LinkRow, waiting: [WatchSet], workout: Int64, unit: String
  ) -> (w: Double?, r: Int?, goal: String)? {
    // The phone names a set above for a drop set only when that is a drop set right above it.
    guard let from = row.from, WatchWords.kindOfSet(row) != WatchWords.warmUp else { return nil }
    let same = waiting.filter { $0.workout == workout && $0.exKey == row.exKey && $0.setKey == from.setKey }
    guard let above = same.last, above.unit == unit, let done = above.r, done > 0 else { return nil }
    var w = above.w
    var r = done
    if let carry = from.carry {
      guard let numbers = carried(carry, planW: row.w, planR: row.r ?? 0, w: above.w, r: done) else { return nil }
      w = numbers.w
      r = numbers.r
    } else if !row.open || row.w != nil || row.r != nil {
      return nil  // The boxes and the words must never say two things.
    }
    let goal = words(from, w: w, r: r, unit: unit)
    if goal.isEmpty { return nil }
    return (w: row.wOn ? w : nil, r: row.rOn ? r : nil, goal: goal)
  }

  /// `carried` of OfflinePlan.kt, line by line: the row planned as `planW` × `planR`, after the set above was logged as
  /// `w` × `r`; `c` = the app's answers (`PlanCarry` in livePlan.ts). nil = the row stays as planned. The same cases run
  /// through the app's rule (numbers-carry.json).
  static func carried(_ c: LinkCarry, planW: Double?, planR: Int, w: Double?, r: Int) -> (w: Double?, r: Int)? {
    let used = w ?? c.w
    let asPlanned = isSame(used, c.w)
    // The planned weight: nothing new, or the next step of a pyramid, which has its own weight.
    if asPlanned && (r == c.r || !isSame(planW, c.w)) { return nil }
    // A row that is planned lighter than the set above it (a pyramid down) keeps its own weight.
    if (planW ?? 0) < (c.w ?? 0) - 0.005 { return nil }
    var own = c.own
    if let mine = own, !isSame(mine.w, used) { own = nil }
    let goal: Int
    if let own {
      goal = own.goal
    } else if let planned = c.goal {
      goal = goalAtWeight(planned, target: c.target, used: used)
    } else {
      goal = r
    }
    var reps = min(goal, r)
    if let own { reps = max(reps, own.least) }
    let top = own != nil ? planR : max(planR, goal)
    if reps < top { reps = min(top, reps + c.extra) }
    if asPlanned && r < (c.r ?? 0) { reps = min(reps, planR) }
    return isSame(used, planW) && reps == planR ? nil : (w: used, r: reps)
  }

  /// `goalAtWeight` of the open app: less weight, more reps; never fewer than the goal. At most 999, so that a very small
  /// weight never gives a number that the watch cannot hold.
  private static func goalAtWeight(_ goal: Int, target: Double?, used: Double?) -> Int {
    guard let target, let used, used > 0 else { return goal }
    let reps = min(Double(goal) * target / used + 1e-9, Double(mostReps))
    return max(goal, Int(reps.rounded(.down)))
  }

  /// An empty weight box is no weight: 0.
  private static func isSame(_ a: Double?, _ b: Double?) -> Bool { abs((a ?? 0) - (b ?? 0)) < 0.005 }

  /// "" when there is no form, or when a number that it needs is missing.
  private static func words(_ from: LinkFrom, w: Double?, r: Int?, unit: String) -> String {
    guard let r, r > 0 else { return "" }
    let namesWeight = (w ?? 0) > 0 || from.bare == nil
    guard let form = namesWeight ? from.w : from.bare else { return "" }
    if w == nil && form.contains("{w}") { return "" }
    // As the app writes a weight: two decimals for kg, one for lb.
    let parts: Double = unit == "lb" ? 10 : 100
    let weight = ((w ?? 0) * parts).rounded() / parts
    return form
      .replacingOccurrences(of: "{reps}", with: r == 1 ? "1 rep" : "\(r) reps")
      .replacingOccurrences(of: "{r}", with: "\(r)")
      .replacingOccurrences(of: "{w}", with: WatchWords.num(weight))
  }
}

// MARK: - "New exercise"

extension LogRules {
  /// Remembers the exercise of `row`, and each one of this workout. No workout: all is forgotten. No row: no change.
  static func named(_ was: ExerciseNow, workout: Int64?, row: LinkRow?) -> ExerciseNow {
    guard let workout else { return ExerciseNow() }
    guard let row else { return was }
    let name = WatchWords.trimmed(row.title)
    if name.isEmpty { return was }
    var now = was.workout == workout ? was : ExerciseNow(workout: workout)
    if name == now.name { return now }
    now.isNew = !now.seen.isEmpty && !now.seen.contains(name)
    now.name = name
    now.first = setName(row.set)
    now.seen.insert(name)
    return now
  }

  /// Does the page say "New exercise"? Only on the first set of an exercise that comes after another one.
  static func newExercise(_ now: ExerciseNow, row: LinkRow) -> Bool {
    now.isNew && now.name == WatchWords.trimmed(row.title) && firstSet(row.set) && setName(row.set) == now.first
  }

  /// "Set 1 of 4", "Warm-up 1 of 2"
  static func firstSet(_ setLine: String) -> Bool {
    WatchWords.trimmed(setLine).range(of: "^(Set|Warm-up) +1 +of +[0-9]+", options: .regularExpression) != nil
  }

  /// "Set 1" of "Set 1 of 4": the same set when he adds one ("Set 1 of 5").
  private static func setName(_ setLine: String) -> String {
    guard let of = setLine.range(of: " of ") else { return WatchWords.trimmed(setLine) }
    return WatchWords.trimmed(String(setLine[..<of.lowerBound]))
  }
}

// MARK: - The countdown

extension LogRules {
  /// Whole seconds left, rounded up: 0.2 seconds left still reads "0:01".
  static func secondsLeft(now: Int64, endsAt: Int64) -> Int64 {
    let ms = endsAt - now
    return ms <= 0 ? 0 : (ms + 999) / 1000
  }

  /// The share of the rest that is left, 1 at the start down to 0 at the end.
  static func shareLeft(now: Int64, startedAt: Int64, endsAt: Int64) -> Double {
    let total = endsAt - startedAt
    if total <= 0 { return 0 }
    return min(1, max(0, Double(endsAt - now) / Double(total)))
  }
}
