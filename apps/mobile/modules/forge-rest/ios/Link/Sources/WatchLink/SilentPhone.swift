import Foundation

/// Is the phone in reach and silent (plan apple-watch-phone-silent, design.md section 2)? Only memory: after a new
/// start of the watch app the minute begins again.
struct SilentPhone: Equatable, Sendable {
  static let noAnswerMs: Int64 = 60_000
  static let askAgainMs: Int64 = 45_000
  static let raiseMs: Int64 = 5_000
  static let returnMs: Int64 = 15_000

  /// The words are on the page. They then stay over a raise of the arm.
  private(set) var isSaying = false
  /// The arm is down, or another app is in front.
  private(set) var isAsleep = false

  private var isNear = false
  /// The first "in range" since the app started: no minute begins before it.
  private var firstNear: Int64?
  /// The sets that were done while the phone was out of range.
  private var doneAway: Set<String> = []
  /// Their minute begins when the phone is back.
  private var starts: [String: Int64] = [:]
  /// The words do not come for the first time before this.
  private var quietUntil: Int64 = 0
  /// The newest set that was sent one time more.
  private var askedFor: String?

  mutating func near(_ near: Bool, now: Int64) {
    if near == isNear { return }
    isNear = near
    guard near else { return }
    if firstNear == nil { firstNear = now }
    for id in doneAway { starts[id] = now }
    doneAway = []
    quietUntil = max(quietUntil, now + Self.returnMs)
  }

  mutating func slept() { isAsleep = true }

  mutating func woke(now: Int64) {
    isAsleep = false
    quietUntil = max(quietUntil, now + Self.raiseMs)
  }

  /// This set left the page while the phone was out of range.
  mutating func leftWithoutPhone(_ id: String) { doneAway.insert(id) }

  /// Do the words show now?
  mutating func says(_ sets: [WatchSet], now: Int64) -> Bool {
    guard let oldest = sets.map({ start($0) }).min(), now - oldest >= Self.noAnswerMs else {
      isSaying = false
      return false
    }
    guard isNear else { return false }
    // A message of the phone does not wake the watch, so on the dim page the words could be wrong for minutes.
    if !isAsleep && now >= quietUntil { isSaying = true }
    return isSaying
  }

  /// True one time for each newest set: send everything again. With the arm down nothing goes out: the raise sends all.
  mutating func asksAgain(_ sets: [WatchSet], now: Int64) -> Bool {
    guard isNear, !isAsleep, let newest = sets.last, askedFor != newest.id,
      now - start(newest) >= Self.askAgainMs
    else { return false }
    askedFor = newest.id
    return true
  }

  /// The moments after `now` at which one of the two answers above changes by itself.
  func nextChanges(_ sets: [WatchSet], now: Int64) -> [Int64] {
    guard isNear, !isAsleep, let oldest = sets.map({ start($0) }).min(), let newest = sets.last else { return [] }
    var moments: [Int64] = []
    if askedFor != newest.id { moments.append(start(newest) + Self.askAgainMs) }
    if !isSaying { moments.append(max(oldest + Self.noAnswerMs, quietUntil)) }
    return moments.filter { $0 > now }
  }

  private func start(_ set: WatchSet) -> Int64 { max(set.at, firstNear ?? 0, starts[set.id] ?? 0) }
}
