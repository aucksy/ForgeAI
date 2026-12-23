import Foundation
import XCTest

@testable import WatchLink

final class LinkSeqTests: XCTestCase {
  // Scenario: older message arrives after a newer one. Red when: `accept` stops comparing the counter.
  func testOlderMessageArrivesAfterANewerOne() {
    XCTAssertFalse(LinkSeq.accept(seq: 9, link: "p", lastSeq: 10, lastLink: "p", fresh: true))
    XCTAssertFalse(LinkSeq.accept(seq: 10, link: "p", lastSeq: 10, lastLink: "p", fresh: true))
    XCTAssertTrue(LinkSeq.accept(seq: 11, link: "p", lastSeq: 10, lastLink: "p", fresh: true))
  }

  // Scenario: clock moved back. Red when: `nextSeq` uses only the clock.
  func testClockMovedBack() {
    XCTAssertEqual(LinkSeq.nextSeq(saved: 7_200_000, now: 0), 7_200_001)
    XCTAssertEqual(LinkSeq.nextSeq(saved: 5, now: 7_200_000), 7_200_000)
  }

  // Scenario: reinstall or a new phone. Red when: a fresh message of another sender must have a higher counter.
  func testReinstallOrANewPhone() {
    XCTAssertTrue(LinkSeq.accept(seq: 3, link: "new", lastSeq: 10, lastLink: "old", fresh: true))
    XCTAssertFalse(LinkSeq.accept(seq: 3, link: "", lastSeq: 10, lastLink: "old", fresh: true))
  }

  // Red when: a message read again from storage counts as fresh.
  func testAStoredMessageReadAgainAtStartDoesNotResetTheCounter() {
    XCTAssertFalse(LinkSeq.accept(seq: 3, link: "old", lastSeq: 10, lastLink: "new", fresh: false))
    XCTAssertFalse(LinkSeq.accept(seq: 10, link: "new", lastSeq: 10, lastLink: "new", fresh: false))
  }

  // Red when: a number is used before it is stored, or the stored number is not read at start.
  func testTheCounterGoesOnAfterARestartAndNeverRepeats() throws {
    let storage = MemoryStorage()
    var first = try SentCounter(storage: storage)
    XCTAssertEqual(try first.next(now: 1000), 1000)
    storage.isFull = true
    XCTAssertThrowsError(try first.next(now: 1001))
    storage.isFull = false
    var second = try SentCounter(storage: storage)
    XCTAssertEqual(try second.next(now: 10), 1001)
  }
}
