import Foundation

// `run.json`: which workouts had a session with Apple, and what Apple Health still has to get (plan
// apple-watch-health-and-testflight, design.md section 2). No heart rate and no step count is ever in it.

struct RunEntry: Codable, Equatable, Sendable {
  enum State: String, Codable, Sendable {
    /// He used this workout on the watch; no session yet.
    case fresh
    case running
    /// No session runs any more, and nobody has said yet how the workout ended.
    case waiting
    /// Apple Health has it.
    case written
    /// It was thrown away: Apple Health gets nothing.
    case dropped
    /// Another workout app took over: that app writes the time, not we.
    case lost
  }

  /// The start time of the workout, ms.
  var id: Int64
  var state: State = .fresh
  /// One session from the start of the workout, without a gap: its own numbers may go to Apple Health.
  var whole = false
  /// The newest set, touch or changed message, ms.
  var lastUse: Int64
  /// Starts and sessions that failed for another reason than another workout app.
  var tries = 0
  /// Another workout app took over late in this workout, ms: Apple Health gets it up to here; nil = none did.
  var takenAt: Int64?
}

struct RunBook: Codable, Equatable, Sendable {
  static let file = "run.json"
  /// The newest workouts it remembers.
  static let most = 10
  /// So many ids at most in one question to the phone.
  static let mostAsks = 5
  /// A later use is written at most this often.
  static let useEveryMs: Int64 = 60_000

  /// The install id of the phone app that these workouts came from.
  var link = ""
  /// Oldest first.
  var runs: [RunEntry] = []
  /// Workouts in a row that another app took over.
  var lostInARow = 0

  func run(_ id: Int64) -> RunEntry? { runs.first { $0.id == id } }

  /// True = another phone app speaks now ("Erase or start over"): the book is empty, and a session must end with nothing
  /// written.
  mutating func follow(link new: String) -> Bool {
    if new.isEmpty || new == link { return false }
    let isOther = !link.isEmpty
    if isOther { self = RunBook() }
    link = new
    return isOther
  }

  /// A set, a touch or a message with something new. True = the file must be written.
  mutating func used(_ id: Int64, now: Int64) -> Bool {
    guard let place = place(id) else {
      runs.append(RunEntry(id: id, lastUse: now))
      runs = Array(runs.suffix(Self.most))
      return true
    }
    let was = runs[place].lastUse
    runs[place].lastUse = now
    // The minutes of the workout, so that the file needs no second time for its own writes.
    return (was - id) / Self.useEveryMs != (now - id) / Self.useEveryMs
  }

  /// Apple's session runs.
  mutating func started(_ id: Int64, now: Int64) {
    change(id) {
      // A second session of the same workout has a gap before it.
      $0.whole = $0.state == .fresh && abs(now - id) < RunRules.wholeMs
      $0.state = .running
    }
  }

  /// The session ended and no word came yet: the watch asks the phone.
  mutating func stopped(_ id: Int64) {
    change(id) { $0.stop() }
  }

  /// Another workout app took over. Early in the workout: he uses that app for it, so it writes the time. Later: he lifted
  /// first and does something else now, so his lifting still goes to Apple Health.
  mutating func lost(_ id: Int64, now: Int64) {
    guard let run = run(id), !run.isSettled else { return }
    if run.state != .fresh && now - id >= RunRules.ownPartMs {
      change(id) {
        $0.stop()
        $0.takenAt = now
      }
    } else {
      change(id) { $0.state = .lost }
      lostInARow += 1
    }
  }

  /// Any other error of the session, also at its start.
  mutating func failed(_ id: Int64) {
    change(id) {
      $0.tries += 1
      $0.stop()
    }
  }

  /// Apple Health said yes. `inSession`: the session ran to the end of the workout.
  mutating func written(_ id: Int64, inSession: Bool) {
    change(id) { $0.state = .written }
    if inSession { lostInARow = 0 }
  }

  /// The phone said that the workout was thrown away.
  mutating func dropped(_ id: Int64, inSession: Bool) {
    change(id) { $0.state = .dropped }
    if inSession { lostInARow = 0 }
  }

  /// The app starts again. `recovered` = the workout whose session Apple gave back.
  mutating func restarted(recovered: Int64?) {
    for run in runs where run.id != recovered { stopped(run.id) }
  }

  /// He tapped "Turn on heart rate and steps" and Continue.
  mutating func wanted() { lostInARow = 0 }

  /// The workouts whose end the phone must still tell, oldest first; `open` = the workout that is open now.
  func asks(open: Int64?) -> [Int64] {
    let waiting = runs.filter { $0.state == .waiting && $0.id != open }.map { $0.id }
    return Array(waiting.suffix(Self.mostAsks))
  }

  private func place(_ id: Int64) -> Int? { runs.firstIndex { $0.id == id } }

  /// False = no such workout, or it is settled: a settled one never changes again.
  @discardableResult
  private mutating func change(_ id: Int64, _ work: (inout RunEntry) -> Void) -> Bool {
    guard let place = place(id), !runs[place].isSettled else { return false }
    work(&runs[place])
    return true
  }
}

extension RunEntry {
  /// Apple Health needs nothing more for it.
  var isSettled: Bool { state == .written || state == .dropped || state == .lost }

  /// Its session is gone. A workout that never had one owes nothing.
  fileprivate mutating func stop() {
    guard state == .running else { return }
    state = .waiting
    whole = false
  }
}
