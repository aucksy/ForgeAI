import Foundation

// The one question for heart rate and steps: when it comes, and how often (plan apple-watch-health-and-testflight,
// design.md section 5). PURE.

/// `asks.json`: only counts and yes or no, never a heart rate or a step count.
struct AskBook: Codable, Equatable, Sendable {
  static let file = "asks.json"

  /// Apple's own page was answered.
  var asked = false
  /// Openings of the app in which the question stood there.
  var shown = 0
  /// For `VitalRules`: a heart rate came once, and the one minute without a number has passed.
  var seen = false
  var tried = false

  /// Apple's page was answered: the place of the heart rate gets its minute again.
  mutating func answered() {
    asked = true
    tried = false
  }
}

struct AskView: Equatable, Sendable {
  var workoutOpen = false
  /// No MettleUp Plus.
  var locked = false
  /// Since when MettleUp is in front, ms; nil = it is not.
  var frontSince: Int64?
  /// The phone opened it this time.
  var openedByPhone = false
  /// When "Workout saved" came in this opening, ms; nil = it did not.
  var workoutSavedAt: Int64?
  /// Apple would still show its page.
  var appleWouldAsk = true
  /// The question stands there now.
  var isOpen = false
  /// He tapped "Turn on heart rate and steps".
  var wanted = false
}

enum AskRules {
  static let afterMs: Int64 = 3000
  static let afterOpenedMs: Int64 = 15_000
  static let mostShown = 3

  static func shows(_ book: AskBook, _ view: AskView, now: Int64) -> Bool {
    guard let at = comesAt(book, view) else { return false }
    return view.isOpen || now >= at
  }

  /// The moment at which it may come by itself; nil = not in this opening.
  static func comesAt(_ book: AskBook, _ view: AskView) -> Int64? {
    guard isCalm(view), let front = view.frontSince else { return nil }
    if view.wanted { return front }
    guard !book.asked, view.appleWouldAsk, view.isOpen || book.shown < mostShown else { return nil }
    if let saved = view.workoutSavedAt { return max(front + afterMs, saved + WatchPages.savedPageMs) }
    return front + (view.openedByPhone ? afterOpenedMs : afterMs)
  }

  /// The button on "Start a workout on your phone".
  static func showsButton(_ view: AskView, lostInARow: Int) -> Bool {
    isCalm(view) && (view.appleWouldAsk || lostInARow >= RunRules.mostLost)
  }

  private static func isCalm(_ view: AskView) -> Bool { !view.workoutOpen && !view.locked }
}
