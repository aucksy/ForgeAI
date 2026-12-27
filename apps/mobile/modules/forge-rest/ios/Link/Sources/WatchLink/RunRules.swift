import Foundation

// When MettleUp holds a workout session with Apple, and what Apple Health gets (plan apple-watch-health-and-testflight,
// design.md section 2). PURE. The one rule: Apple Health gets a workout only after the phone said "saved" for its id,
// with the phone's own times, and one id gives one entry.

/// What the watch app sees at the moment it asks.
struct RunView: Equatable, Sendable {
  struct Session: Equatable, Sendable {
    var id: Int64
    var paused = false
    /// When the watch first saw that no workout is open any more; nil = one is open.
    var closedAt: Int64?
  }

  /// The workout that is open on the phone.
  var workout: Int64?
  var paused = false
  /// No MettleUp Plus.
  var locked = false
  /// He lets MettleUp add workouts to Apple Health.
  var allowed = false
  /// MettleUp is in front.
  var front = false
  /// The phone opened the app for this workout, and when.
  var openedFor: Int64?
  var openedAt: Int64 = 0
  /// A session failed since MettleUp came to the front: no new try before it comes there again.
  var failedInFront = false
  /// The session that runs now.
  var session: Session?
  /// The phone said how the workout of `session` ended.
  var fate: LinkFate?
}

enum RunStep: Equatable, Sendable { case none, start(Int64), pause, resume, end }

enum RunWrite: Equatable, Sendable {
  /// Nothing is owed: written, thrown away, another app's, or it never had a session.
  case nothing
  /// Nobody knows yet how it ended.
  case wait
  case drop
  /// The session's own record, with heart rate and energy, up to `end`.
  case live(end: Int64)
  case plain(start: Int64, end: Int64)
}

enum RunRules {
  /// No workout is open and no word came: the session ends after this.
  static let noFateMs: Int64 = 10_000
  /// A session ends after so long without use.
  static let idleMs: Int64 = 3_600_000
  /// A session that began this soon after the workout has its whole time.
  static let wholeMs: Int64 = 60_000
  /// An opening by the phone counts for so long.
  static let openedMs: Int64 = 60_000
  static let mostTries = 3
  static let mostLost = 2

  static func session(_ view: RunView, book: RunBook, now: Int64) -> RunStep { .none }

  /// `inSession`: the session of this workout runs. `pausedMs`: the pauses of that session together.
  static func entry(_ run: RunEntry, fate: LinkFate?, inSession: Bool, pausedMs: Int64, now: Int64) -> RunWrite {
    .nothing
  }
}
