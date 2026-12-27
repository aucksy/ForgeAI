import Foundation

// One buzz at the end of a rest: the watch's own, or the alert of the iPhone (plan apple-watch-health-and-testflight,
// design.md section 4). PURE. "Ring through Do Not Disturb" is not read here: the iPhone has no such switch, and only
// the member feels a buzz.

/// Where MettleUp is on the watch.
enum WatchPlace: Equatable, Sendable {
  /// In front and the screen is bright.
  case bright
  /// In front, the screen is dim or dark.
  case front
  /// Another app or the watch face is in front.
  case away
}

enum Buzzer: Equatable, Sendable {
  case watch, phone
  /// Nobody knows whether a buzz works here; trying costs nothing.
  case tryWatch
  /// A known limit: no session, not in front, and the iPhone will not ring.
  case nobody
}

/// A rest as the watch knows it now.
struct RestNow: Equatable, Sendable {
  var startedAt: Int64
  var endsAt: Int64
  /// He ended it by hand, or it ended early on the phone.
  var isCut: Bool
}

/// The iPhone's alert "Rest is over". An older iPhone app sends no start.
struct RestAlert: Equatable, Sendable {
  var startedAt: Int64?
  var endsAt: Int64
}

enum BuzzRules {
  /// The buzz never comes later than this after the end.
  static let lateMs: Int64 = 5000
  /// Two ends less than this apart are the same end.
  static let sameEndMs: Int64 = 1000

  /// `alertAt`: when the iPhone will ring for this rest; nil = it will not.
  static func who(place: WatchPlace, session: Bool, phoneNear: Bool, alertAt: Int64?, endsAt: Int64) -> Buzzer {
    if place == .bright { return .watch }
    let phoneRings = phoneNear && alertAt.map { abs($0 - endsAt) <= sameEndMs } == true
    // With a session a buzz works with the arm down and in the background. In front it is surer than the iPhone's alert.
    if session { return place == .front || !phoneRings ? .watch : .phone }
    if phoneRings { return .phone }
    return place == .front ? .tryWatch : .nobody
  }

  /// The rest ran out just now, and no buzz came for it. `buzzed` = the start of the rest that buzzed newest.
  static func due(_ rest: RestNow?, now: Int64, buzzed: Int64?) -> Bool {
    guard let rest, !rest.isCut, !isSame(rest.startedAt, buzzed) else { return false }
    return now >= rest.endsAt && now - rest.endsAt <= lateMs
  }

  /// The iPhone's alert came while MettleUp is in front: true = it shows nothing on the watch. Only when the watch
  /// buzzes or has buzzed for the same rest, he ended that rest, or it has another end now. Never when unsure.
  static func hides(_ alert: RestAlert, rest: RestNow?, buzzed: Int64?, who: Buzzer) -> Bool {
    if let start = alert.startedAt, isSame(start, buzzed) { return true }
    guard let rest else { return false }
    let hasSameEnd = abs(rest.endsAt - alert.endsAt) < sameEndMs
    guard let start = alert.startedAt else {
      // Of an older iPhone app: only the end says which rest it is.
      return hasSameEnd && (rest.isCut || who == .watch || isSame(rest.startedAt, buzzed))
    }
    guard isSame(start, rest.startedAt) else { return false }
    return rest.isCut || !hasSameEnd || who == .watch
  }

  private static func isSame(_ start: Int64, _ other: Int64?) -> Bool {
    other.map { abs($0 - start) < WatchPages.sameRestMs } == true
  }
}
