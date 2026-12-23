import Foundation

// The rules of the set page and of the countdown: the same as LogMath and RestText of the Wear OS app, and
// design.md sections 4 and 7 of the plan apple-watch-screens. Nothing here holds a state or reads a clock.

enum LogRules {
  /// The numbers of the effort question, in the order of the page.
  static let efforts: [Double] = [6, 6.5, 7, 7.5, 8, 8.5, 9, 10]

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
