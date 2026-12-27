import Foundation
import XCTest

@testable import WatchLink

/// Each line of the table in design.md section 3.1 of apple-watch-health-and-testflight, and its edges.
final class VitalRulesTests: XCTestCase {
  private let now: Int64 = 1_766_500_000_000

  /// A session that began 10 minutes ago, with a number of this age.
  private func number(_ bpm: Int?, age: Int64 = 0, run: HeartNow.Run = .running, seen: Bool = true) -> HeartNow {
    HeartNow(run: run, since: now - 600_000, bpm: bpm, at: now - age, seen: seen, tried: false)
  }

  /// A session with no number yet.
  private func empty(since passed: Int64, seen: Bool = false, tried: Bool = false) -> HeartNow {
    HeartNow(run: .running, since: now - passed, bpm: nil, at: 0, seen: seen, tried: tried)
  }

  private func heart(_ v: HeartNow) -> Heart? { VitalRules.heart(v, now: now) }

  func testNoSessionShowsNothing() {
    XCTAssertNil(heart(number(132, run: .none)))
    XCTAssertNil(heart(HeartNow()))
  }

  func testANumberIsWhiteForSevenSecondsAndGreyUntilTen() {
    XCTAssertEqual(heart(number(132, age: 0)), .bpm(132))
    XCTAssertEqual(heart(number(132, age: 7000)), .bpm(132))
    XCTAssertEqual(heart(number(132, age: 7001)), .held(132))
    XCTAssertEqual(heart(number(132, age: 10_000)), .held(132))
    XCTAssertEqual(heart(number(132, age: 10_001)), .reading, "an old number never shows")
  }

  func testAfterAMinuteWithNoNumberTheStrap() {
    XCTAssertEqual(heart(number(132, age: 59_999)), .reading)
    XCTAssertEqual(heart(number(132, age: 60_000)), .checkStrap)
    XCTAssertEqual(heart(empty(since: 59_999, seen: true)), .reading)
    XCTAssertEqual(heart(empty(since: 60_000, seen: true)), .checkStrap, "numbers came in an earlier workout")
  }

  func testAMinuteBeginsAgainAfterAPause() {
    var v = number(132, age: 300_000)
    v.since = now - 5000
    XCTAssertEqual(heart(v), .reading)
  }

  func testAPauseHoldsTheNumberForTenSecondsAndThenNothing() {
    XCTAssertEqual(heart(number(132, age: 3000, run: .paused)), .bpm(132))
    XCTAssertEqual(heart(number(132, age: 9000, run: .paused)), .held(132))
    XCTAssertNil(heart(number(132, age: 10_001, run: .paused)))
    XCTAssertNil(heart(number(nil, run: .paused)))
  }

  func testANumberOfZeroIsNoNumber() {
    XCTAssertEqual(heart(number(0)), .checkStrap, "10 minutes of a session, and no number that counts")
    XCTAssertEqual(heart(number(-3)), .checkStrap)
  }

  func testANumberFromTheTimeToCome() {
    XCTAssertEqual(heart(number(132, age: -2000)), .bpm(132), "the two clocks may differ a little")
    XCTAssertNotEqual(heart(number(132, age: -2001)), .bpm(132), "the clock was set back")
    XCTAssertNotEqual(heart(number(132, age: -2001)), .held(132))
  }

  func testRefusedSaysReadingForOneMinuteOneTime() {
    XCTAssertEqual(heart(empty(since: 0)), .reading)
    XCTAssertEqual(heart(empty(since: 59_999)), .reading)
    XCTAssertFalse(VitalRules.isTried(empty(since: 59_999), now: now))
    XCTAssertNil(heart(empty(since: 60_000)), "never \"Check strap\" when no number ever came")
    XCTAssertTrue(VitalRules.isTried(empty(since: 60_000), now: now))
    XCTAssertNil(heart(empty(since: 0, tried: true)), "the next workout stays empty from its start")
    XCTAssertEqual(heart(HeartNow(run: .running, since: now, bpm: 90, at: now, seen: false, tried: true)), .bpm(90))
  }

  func testAMemberWithNumbersIsNeverTried() {
    XCTAssertFalse(VitalRules.isTried(empty(since: 90_000, seen: true), now: now))
    XCTAssertFalse(VitalRules.isTried(number(132, age: 90_000), now: now))
    var paused = empty(since: 90_000)
    paused.run = .paused
    XCTAssertFalse(VitalRules.isTried(paused, now: now), "nothing is measured in a break")
    paused.run = .none
    XCTAssertFalse(VitalRules.isTried(paused, now: now))
  }

  func testSeenGoesAfterAWholeSessionWithNoNumber() {
    let short = VitalRules.afterRun(empty(since: 0, seen: true), ms: 299_999)
    XCTAssertTrue(short.seen)
    XCTAssertFalse(short.tried)
    let long = VitalRules.afterRun(empty(since: 0, seen: true), ms: 300_000)
    XCTAssertFalse(long.seen, "he switched heart rate off: the next workout is empty")
    XCTAssertTrue(long.tried)
    let good = VitalRules.afterRun(number(132, age: 200_000), ms: 3_600_000)
    XCTAssertTrue(good.seen)
    XCTAssertFalse(good.tried)
  }

  func testWhenItChangesByItself() {
    XCTAssertEqual(VitalRules.changes(number(132), now: now), [now + 7001, now + 10_001, now + 60_000])
    XCTAssertEqual(VitalRules.changes(number(132, age: 8000), now: now), [now + 2001, now + 52_000])
    XCTAssertEqual(VitalRules.changes(number(132, age: 60_000), now: now), [])
    XCTAssertEqual(VitalRules.changes(empty(since: 20_000), now: now), [now + 40_000])
    XCTAssertEqual(VitalRules.changes(number(132, run: .paused), now: now), [now + 7001, now + 10_001])
    XCTAssertEqual(VitalRules.changes(number(132, run: .none), now: now), [])
  }

  /// At each moment of `changes` the words are other words than one ms before, and between them nothing changes.
  func testTheMomentsAreTheRightOnes() {
    let v = number(132)
    var old = VitalRules.heart(v, now: now)
    XCTAssertEqual(VitalRules.changes(v, now: now).count, 3)
    for at in VitalRules.changes(v, now: now) {
      XCTAssertEqual(VitalRules.heart(v, now: at - 1), old)
      let new = VitalRules.heart(v, now: at)
      XCTAssertNotEqual(new, old)
      old = new
    }
  }

  func testStepsAreTheStepsOfThisDay() throws {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = try XCTUnwrap(TimeZone(identifier: "Asia/Kolkata"))
    let parts = DateComponents(year: 2026, month: 12, day: 28, hour: 0, minute: 0)
    let midnight = Int64(try XCTUnwrap(calendar.date(from: parts)).timeIntervalSince1970 * 1000)
    func steps(_ count: Int?, at: Int64, now: Int64) -> Int? {
      VitalRules.steps(count, at: at, now: now, calendar: calendar)
    }
    XCTAssertEqual(steps(4210, at: midnight, now: midnight), 4210)
    XCTAssertEqual(steps(4210, at: midnight + 1000, now: midnight + 86_399_000), 4210, "an old number of a day is right")
    XCTAssertNil(steps(4210, at: midnight - 1, now: midnight), "the steps of the day before")
    XCTAssertNil(steps(4210, at: midnight, now: midnight - 1))
    XCTAssertNil(steps(0, at: midnight, now: midnight))
    XCTAssertNil(steps(nil, at: midnight, now: midnight))
  }
}
