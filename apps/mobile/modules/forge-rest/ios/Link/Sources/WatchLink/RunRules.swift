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
  /// After so much of the workout another app takes only what comes next.
  static let ownPartMs: Int64 = 600_000
  static let mostTries = 3
  static let mostLost = 2

  static func session(_ view: RunView, book: RunBook, now: Int64) -> RunStep {
    guard let session = view.session else { return start(view, book: book, now: now) }
    if view.locked || !view.allowed || view.fate?.id == session.id { return .end }
    guard let open = view.workout else {
      // The word that says how it ended may still be on its way.
      guard let closedAt = session.closedAt else { return .none }
      return within(noFateMs, since: closedAt, now: now) ? .none : .end
    }
    guard open == session.id, let run = book.run(open), isUsed(run, now: now) else { return .end }
    if view.paused == session.paused { return .none }
    return view.paused ? .pause : .resume
  }

  private static func start(_ view: RunView, book: RunBook, now: Int64) -> RunStep {
    guard let id = view.workout, !view.locked, view.allowed, !view.failedInFront else { return .none }
    guard view.front || (view.openedFor == id && within(openedMs, since: view.openedAt, now: now)) else { return .none }
    guard book.lostInARow < mostLost, let run = book.run(id), isUsed(run, now: now) else { return .none }
    guard run.state == .fresh || run.state == .waiting, run.takenAt == nil, run.tries < mostTries else { return .none }
    return .start(id)
  }

  /// `inSession`: the session of this workout runs. `pausedMs`: the pauses of that session together.
  static func entry(_ run: RunEntry, fate: LinkFate?, inSession: Bool, pausedMs: Int64, now: Int64) -> RunWrite {
    if run.isSettled || run.state == .fresh { return .nothing }
    guard let fate, fate.id == run.id else { return .wait }
    if fate.how == "discarded" { return .drop }
    guard fate.how == "saved", let endedAt = fate.endedAt else { return .wait }
    guard endedAt > run.id else { return .drop }
    // The phone counts the time trained from the start; the session has its pauses in between.
    let isLive = run.whole && inSession
    let end = min(isLive ? endedAt + pausedMs : endedAt, run.takenAt ?? now, now)
    // Our clock is before the start of the workout: later.
    guard end > run.id else { return .wait }
    return isLive ? .live(end: end) : .plain(start: run.id, end: end)
  }

  private static func isUsed(_ run: RunEntry, now: Int64) -> Bool { abs(now - run.lastUse) < idleMs }

  /// False too when the clock was set back: nothing waits for hours.
  private static func within(_ length: Int64, since: Int64, now: Int64) -> Bool {
    now >= since && now - since < length
  }
}
