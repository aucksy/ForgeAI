import Foundation
import XCTest

@testable import WatchLink

/// When the watch says that the phone gives no answer (plan apple-watch-phone-silent, design.md section 2). All times are
/// ms from 0. "Guard" = green before the code too: it holds what must not come.
final class SilentPhoneTests: XCTestCase {
  private func set(_ id: String, at: Int64) -> WatchSet {
    var set = Make.set(id)
    set.at = at
    return set
  }

  private func near() -> SilentPhone {
    var phone = SilentPhone()
    phone.near(true, now: 0)
    return phone
  }

  func testTheMinute() {
    var phone = near()
    let sets = [set("a", at: 0)]
    XCTAssertFalse(phone.says(sets, now: 59_999))
    XCTAssertTrue(phone.says(sets, now: 60_000))
    XCTAssertTrue(phone.isSaying)
  }

  // Guard.
  func testNeverWhenOutOfReach() {
    var phone = SilentPhone()
    let sets = [set("a", at: 0)]
    for now: Int64 in [45_000, 60_000, 600_000] {
      XCTAssertFalse(phone.says(sets, now: now))
      XCTAssertFalse(phone.asksAgain(sets, now: now))
      XCTAssertEqual(phone.nextChanges(sets, now: now), [])
    }
  }

  func testFiveSecondsAfterARaise() {
    var phone = near()
    let sets = [set("a", at: 0)]
    phone.woke(now: 80_000)
    XCTAssertFalse(phone.says(sets, now: 84_999))
    XCTAssertTrue(phone.says(sets, now: 85_000))
  }

  func testFifteenSecondsAfterAReturn() {
    var phone = near()
    let sets = [set("a", at: 0)]
    phone.near(false, now: 10_000)
    phone.near(true, now: 1_200_000)
    XCTAssertFalse(phone.says(sets, now: 1_214_999))
    XCTAssertTrue(phone.says(sets, now: 1_215_000))
  }

  func testNothingStartsWithTheArmDown() {
    var phone = near()
    let sets = [set("a", at: 0)]
    phone.slept()
    for now: Int64 in [45_000, 60_000, 90_000] {
      XCTAssertFalse(phone.says(sets, now: now))
      XCTAssertFalse(phone.asksAgain(sets, now: now))
      XCTAssertEqual(phone.nextChanges(sets, now: now), [])
    }
    phone.woke(now: 100_000)
    XCTAssertFalse(phone.says(sets, now: 104_999))
    XCTAssertTrue(phone.says(sets, now: 105_000))
  }

  func testTheWordsStayOverTheArm() {
    var phone = near()
    let sets = [set("a", at: 0)]
    XCTAssertTrue(phone.says(sets, now: 60_000))
    phone.slept()
    XCTAssertTrue(phone.says(sets, now: 70_000))
    phone.woke(now: 80_000)
    XCTAssertTrue(phone.says(sets, now: 80_000))
  }

  func testOnlyASetDoneAwayStartsAnew() {
    // Set b is done while the phone is away, 1 second before it is back.
    func back(_ done: Int64) -> SilentPhone {
      var phone = near()
      phone.near(false, now: done - 1000)
      phone.leftWithoutPhone("b")
      phone.near(true, now: done + 1000)
      return phone
    }
    let first = set("a", at: 0)
    var phone = back(40_000)
    XCTAssertFalse(phone.says([first, set("b", at: 40_000)], now: 59_999))
    XCTAssertTrue(phone.says([first, set("b", at: 40_000)], now: 60_000))
    phone = back(50_000)
    XCTAssertFalse(phone.says([first, set("b", at: 50_000)], now: 65_999))
    XCTAssertTrue(phone.says([first, set("b", at: 50_000)], now: 66_000))
    phone = back(40_000)
    XCTAssertFalse(phone.says([set("b", at: 40_000)], now: 100_999))
    XCTAssertTrue(phone.says([set("b", at: 40_000)], now: 101_000))
  }

  func testTheReachAloneBeginsNoMinute() {
    var phone = near()
    let sets = [set("a", at: 0)]
    phone.near(false, now: 20_000)
    phone.near(true, now: 20_000)
    XCTAssertFalse(phone.says(sets, now: 59_999))
    XCTAssertTrue(phone.says(sets, now: 60_000))
  }

  // Guard.
  func testNoSets() {
    var phone = near()
    XCTAssertFalse(phone.says([], now: 100_000))
    XCTAssertFalse(phone.asksAgain([], now: 100_000))
    XCTAssertEqual(phone.nextChanges([], now: 0), [])
  }

  // Guard.
  func testAClockSetBackByAnHour() {
    var phone = near()
    let sets = [set("a", at: 3_700_000)]
    XCTAssertFalse(phone.says(sets, now: 100_000))
    XCTAssertFalse(phone.asksAgain(sets, now: 100_000))
  }

  func testAskOneTimeForEachNewestSet() {
    var phone = near()
    let first = set("a", at: 0)
    let second = set("b", at: 50_000)
    XCTAssertFalse(phone.asksAgain([first], now: 44_999))
    XCTAssertTrue(phone.asksAgain([first], now: 45_000))
    XCTAssertFalse(phone.asksAgain([first], now: 45_000))
    XCTAssertFalse(phone.asksAgain([first], now: 49_000))
    XCTAssertFalse(phone.asksAgain([first, second], now: 94_999))
    XCTAssertTrue(phone.asksAgain([first, second], now: 95_000))
    XCTAssertFalse(phone.asksAgain([first, second], now: 200_000))
  }

  func testTheNextChanges() {
    var phone = near()
    let sets = [set("a", at: 0)]
    XCTAssertEqual(phone.nextChanges(sets, now: 0), [45_000, 60_000])
    XCTAssertEqual(phone.nextChanges(sets, now: 45_000), [60_000], "nothing at or before now")
    XCTAssertEqual(phone.nextChanges(sets, now: 60_000), [])
    XCTAssertTrue(phone.asksAgain(sets, now: 45_000))
    XCTAssertEqual(phone.nextChanges(sets, now: 44_000), [60_000])
    XCTAssertTrue(phone.says(sets, now: 60_000))
    XCTAssertEqual(phone.nextChanges(sets, now: 59_000), [])
  }
}
