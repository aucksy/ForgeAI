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
  static func heart(_ v: HeartNow, now: Int64) -> Heart? {
    guard v.run != .none else { return nil }
    if let beats = beats(v) {
      let age = now - v.at
      if age >= -aheadMs && age <= whiteMs { return .bpm(beats) }
      if age > whiteMs && age <= holdMs { return .held(beats) }
    }
    if v.run == .paused { return nil }
    let isNew = beats(v) == nil && !v.seen
    if isNew && v.tried { return nil }
    if now - quietSince(v) < strapMs { return .reading }
    // "Check strap" would be wrong for a member who refused: no number ever came.
    return isNew ? nil : .checkStrap
  }

  /// The one minute of "Reading…" has passed with no number: from now on the place is empty for a member who refused.
  static func isTried(_ v: HeartNow, now: Int64) -> Bool {
    if v.tried { return true }
    return v.run == .running && beats(v) == nil && !v.seen && now - v.since >= strapMs
  }

  /// `seen` and `tried` after a session of `ms`.
  static func afterRun(_ v: HeartNow, ms: Int64) -> (seen: Bool, tried: Bool) {
    if beats(v) != nil { return (seen: true, tried: v.tried) }
    return ms >= emptyRunMs ? (seen: false, tried: true) : (seen: v.seen, tried: v.tried)
  }

  /// The moments after `now` at which the heart rate changes by itself.
  static func changes(_ v: HeartNow, now: Int64) -> [Int64] {
    guard v.run != .none else { return [] }
    var moments: [Int64] = []
    if beats(v) != nil { moments += [v.at + whiteMs + 1, v.at + holdMs + 1] }
    if v.run == .running { moments.append(quietSince(v) + strapMs) }
    return moments.filter { $0 > now }
  }

  /// The steps of the day; nil = none, or a number of another day. `at` = when it was read.
  static func steps(_ count: Int?, at: Int64, now: Int64, calendar: Calendar) -> Int? {
    guard let count, count > 0, calendar.isDate(date(at), inSameDayAs: date(now)) else { return nil }
    return count
  }

  /// A 0 is no number.
  private static func beats(_ v: HeartNow) -> Int? {
    guard let bpm = v.bpm, bpm > 0 else { return nil }
    return bpm
  }

  /// Since when no number came.
  private static func quietSince(_ v: HeartNow) -> Int64 { beats(v) == nil ? v.since : max(v.since, v.at) }

  private static func date(_ ms: Int64) -> Date { Date(timeIntervalSince1970: Double(ms) / 1000) }
}
