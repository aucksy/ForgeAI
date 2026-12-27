import Foundation

// Heart rate and steps on the watch: what shows, and until when (plan apple-watch-health-and-testflight, design.md
// section 3). PURE: the watch app reads Apple Health and gives the numbers in. Neither number is ever stored or sent.

/// What the watch knows about the heart rate now. Times are ms.
struct HeartNow: Equatable, Sendable {
  enum Run: Equatable, Sendable { case none, running, paused }

  /// The session with Apple; `.none` = never allowed, lost to another app, or no workout.
  var run: Run = .none
  /// When the session started, or went on after a pause.
  var since: Int64 = 0
  /// The newest number of THIS session; nil = none came yet.
  var bpm: Int?
  /// The END of the time in which it was measured, not the moment it arrived.
  var at: Int64 = 0
  /// A number came in this workout or in an earlier one (`asks.json`).
  var seen = false
  /// One minute with no number was shown already (`asks.json`).
  var tried = false
}

/// The steps of the day as Apple Health gave them, and when, ms.
struct StepsNow: Equatable, Sendable {
  var count: Int
  var at: Int64
}

enum VitalRules {
  /// A white number.
  static let whiteMs: Int64 = 7000
  /// A grey number, until this age.
  static let holdMs: Int64 = 10_000
  /// "Check strap" after so long with no number.
  static let strapMs: Int64 = 60_000
  /// A session of this length with no number at all: heart rate was refused.
  static let emptyRunMs: Int64 = 300_000
  /// A number may be so much newer than our clock.
  static let aheadMs: Int64 = 2000

  /// nil = the place stays empty.
  static func heart(_ v: HeartNow, now: Int64) -> Heart? { nil }

  /// The one minute of "Reading…" has passed with no number: from now on the place is empty for a member who refused.
  static func isTried(_ v: HeartNow, now: Int64) -> Bool { false }

  /// `seen` and `tried` after a session of `ms`.
  static func afterRun(_ v: HeartNow, ms: Int64) -> (seen: Bool, tried: Bool) { (seen: v.seen, tried: v.tried) }

  /// The moments after `now` at which the heart rate changes by itself.
  static func changes(_ v: HeartNow, now: Int64) -> [Int64] { [] }

  /// The steps of the day; nil = none, or a number of another day. `at` = when it was read.
  static func steps(_ count: Int?, at: Int64, now: Int64, calendar: Calendar) -> Int? { nil }
}
