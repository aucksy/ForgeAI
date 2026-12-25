import Foundation

// "Tap a box, turn the crown": for how long a member sees it. The same as WatchLog.kt of the Wear OS app (plan
// apple-watch-phone-silent, design.md section 6).

/// `tip.json`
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
  static func shows(_ count: TipCount, isHere: Bool, row: LinkRow, picked: Box) -> Bool {
    guard count.uses < mostUses, isHere || count.shown < mostExercises else { return false }
    return picked == .none && (row.wOn || row.rOn) && LogRules.firstSet(row.set)
  }

  /// A tap that picks another box, or the first turn on a set.
  static func isUse(before: SetEdit?, after: SetEdit?) -> Bool {
    guard let after, after.picked != .none else { return false }
    guard let before, before.place.isSameSet(as: after.place) else { return true }
    return before.picked != after.picked
  }
}
