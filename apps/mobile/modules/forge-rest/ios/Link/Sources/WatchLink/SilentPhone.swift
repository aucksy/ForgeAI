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

  mutating func near(_ near: Bool, now: Int64) {}

  mutating func slept() {}

  mutating func woke(now: Int64) {}

  /// This set left the page while the phone was out of range.
  mutating func leftWithoutPhone(_ id: String) {}

  /// Do the words show now?
  mutating func says(_ sets: [WatchSet], now: Int64) -> Bool { false }

  /// True one time for each newest set: send everything again. With the arm down nothing goes out: the raise sends all.
  mutating func asksAgain(_ sets: [WatchSet], now: Int64) -> Bool { false }

  /// The moments after `now` at which one of the two answers above changes by itself.
  func nextChanges(_ sets: [WatchSet], now: Int64) -> [Int64] { [] }
}
