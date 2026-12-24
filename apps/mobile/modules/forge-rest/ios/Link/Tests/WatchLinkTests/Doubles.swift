import Foundation
import XCTest

@testable import WatchLink

// The doubles are `@unchecked Sendable`: each test runs on one thread and drives them itself.

/// Files in memory. They stay when an engine is made again, like a disk over a restart.
final class MemoryStorage: LinkStorage, @unchecked Sendable {
  struct DiskFull: Error {}

  private(set) var files: [String: Data] = [:]
  /// Every write fails while this is true.
  var isFull = false
  /// So many writes still work: for an app that ends between two of them.
  var writesLeft = Int.max

  func read(_ name: String) throws -> Data? {
    files[name]
  }

  func write(_ data: Data, to name: String) throws {
    if isFull || writesLeft == 0 { throw DiskFull() }
    writesLeft -= 1
    files[name] = data
  }

  func setAside(_ name: String) throws {
    let broken = files.removeValue(forKey: name)
    files[name + ".broken"] = broken
  }
}

final class TestClock: LinkClock, @unchecked Sendable {
  private var time: Int64
  private var planned: [(at: Int64, work: @Sendable () -> Void)] = []

  init(_ time: Int64 = 1_766_500_000_000) {
    self.time = time
  }

  /// So many ms pass at each look, as on a real watch: two looks in one tap do not give the same time.
  var runs: Int64 = 0

  func now() -> Int64 {
    defer { time += runs }
    return time
  }

  func after(_ ms: Int64, _ work: @escaping @Sendable () -> Void) {
    planned.append((at: time + ms, work: work))
  }

  /// Moves the time on and runs what is due.
  func pass(_ ms: Int64) {
    time += ms
    let due = planned.filter { $0.at <= time }
    planned.removeAll { $0.at <= time }
    for item in due { item.work() }
  }

  /// The member or the network changes the clock; nothing that was planned moves.
  func set(back ms: Int64) {
    time -= ms
  }
}

/// One direction of the air: what one app sent, for the test to deliver, lose, repeat or mix up.
final class Wire: LinkTransport, @unchecked Sendable {
  struct NotActive: Error {}

  var isReachable = true
  var refusesContext = false
  /// Fast messages on their way.
  var mail: [[String: Any]] = []
  /// The newest sure message.
  var context: [String: Any]?
  private(set) var contextCount = 0

  func sendNow(_ message: [String: Any]) {
    mail.append(message)
  }

  func putContext(_ message: [String: Any]) throws {
    if refusesContext { throw NotActive() }
    context = message
    contextCount += 1
  }
}

enum Make {
  static let workout: Int64 = 1_766_499_000_000

  static func row(_ set: String, ex: String = "ex-1", w: Double? = 60, r: Int? = 8, askEffort: Bool = false) -> LinkRow {
    LinkRow(
      exKey: ex, setKey: set, label: "\(ex) \(set)", title: ex, set: set, last: "", goal: "", values: nil,
      open: w == nil && r == nil, wOn: true, rOn: true, w: w, r: r, step: 2.5, warm: false, wNeed: false,
      askEffort: askEffort, rest: 90
    )
  }

  static func state(
    _ rows: [LinkRow], workout: Int64 = Make.workout, link: String = "phone-1", seq: Int64 = 1,
    answers: [SetAnswer] = []
  ) -> PhoneState {
    PhoneState(
      v: linkVersion, link: link, seq: seq, at: 0, settings: .empty, lock: nil,
      workout: LinkWorkout(id: workout, title: "Push day", text: "", paused: false, rows: rows),
      ended: nil, rest: nil, answers: answers
    )
  }

  static func set(_ id: String, n: Int64 = 1, key: String = "s1", w: Double? = 60) -> WatchSet {
    WatchSet(
      id: id, n: n, workout: workout, exKey: "ex-1", setKey: key, label: key, values: nil, w: w, r: 8, rpe: nil,
      unit: "kg", at: 1_766_500_000_000 + n
    )
  }

  static func message(_ sets: [WatchSet], seq: Int64, watch: String = "watch-1", v: Int = linkVersion) -> WatchState {
    WatchState(v: v, watch: watch, seq: seq, app: "1.0 (1)", sets: sets, more: 0)
  }

  static func answer(_ id: String, _ kind: AnswerKind) -> SetAnswer {
    SetAnswer(id: id, a: kind, label: "", w: nil, r: nil, unit: nil)
  }
}

extension LinkRow {
  /// The same row with some fields changed.
  func with(_ change: (inout LinkRow) -> Void) -> LinkRow {
    var copy = self
    change(&copy)
    return copy
  }
}

/// A new empty folder for one test, deleted after it.
func freshFolder(_ test: XCTestCase) -> URL {
  let folder = FileManager.default.temporaryDirectory.appendingPathComponent("watch-link-\(UUID().uuidString)")
  test.addTeardownBlock {
    // Some tests delete the folder themselves, so a failure here means nothing.
    _ = try? FileManager.default.removeItem(at: folder)
  }
  return folder
}

func phoneState(_ message: [String: Any]?) throws -> PhoneState {
  try LinkWire.unpack(PhoneState.self, from: try XCTUnwrap(message))
}

func watchState(_ message: [String: Any]?) throws -> WatchState {
  try LinkWire.unpack(WatchState.self, from: try XCTUnwrap(message))
}
