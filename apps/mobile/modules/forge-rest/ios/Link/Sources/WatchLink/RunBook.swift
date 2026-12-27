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
  mutating func follow(link new: String) -> Bool { false }

  /// A set, a touch or a message with something new. True = the file must be written.
  mutating func used(_ id: Int64, now: Int64) -> Bool { false }

  /// Apple's session runs.
  mutating func started(_ id: Int64, now: Int64) {}

  /// The session ended and no word came yet: the watch asks the phone.
  mutating func stopped(_ id: Int64) {}

  /// Another workout app took over.
  mutating func lost(_ id: Int64) {}

  /// Any other error of the session, also at its start.
  mutating func failed(_ id: Int64) {}

  /// Apple Health said yes. `inSession`: the session ran to the end of the workout.
  mutating func written(_ id: Int64, inSession: Bool) {}

  /// The phone said that the workout was thrown away.
  mutating func dropped(_ id: Int64, inSession: Bool) {}

  /// The app starts again. `recovered` = the workout whose session Apple gave back.
  mutating func restarted(recovered: Int64?) {}

  /// He tapped "Turn on heart rate and steps" and Continue.
  mutating func wanted() {}

  /// The workouts whose end the phone must still tell, oldest first; `open` = the workout that is open now.
  func asks(open: Int64?) -> [Int64] { [] }
}
