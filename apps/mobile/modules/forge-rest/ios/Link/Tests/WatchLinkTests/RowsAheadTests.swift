import Foundation
import XCTest

@testable import WatchLink

final class RowsAheadTests: XCTestCase {
  /// Logs the shown row until none is left; returns the rows in the order the watch showed them.
  private func logAll(_ state: PhoneState, _ outbox: inout Outbox) throws -> [String] {
    var seen: [String] = []
    while let row = nextRow(state: state, outbox: outbox), seen.count < 50 {
      seen.append("\(row.exKey) \(row.setKey)")
      _ = try outbox.freeze(row: row, workout: Make.workout, w: row.w, r: row.r, unit: "kg", at: 1)
    }
    return seen
  }

  // Scenario: phone away, three sets wait. Red when: the next row ignores the outbox, or changes the phone's order.
  func testASupersetGoesOnInThePhonesOrder() throws {
    var outbox = try Outbox(storage: MemoryStorage())
    let rows = [
      Make.row("s1", ex: "bench"), Make.row("s1", ex: "row"), Make.row("s2", ex: "bench"), Make.row("s2", ex: "row"),
    ]
    // The same set key in two exercises: comparing only the set key would leave out both "row" rows.
    XCTAssertEqual(try logAll(Make.state(rows), &outbox), ["bench s1", "row s1", "bench s2", "row s2"])
    XCTAssertEqual(outbox.waiting().sets.map { $0.n }, [1, 2, 3, 4])
    XCTAssertNil(nextRow(state: Make.state(rows), outbox: outbox))
  }

  // Scenario: new member with no earlier numbers. Red when: the list stops at a row without numbers.
  func testNineEmptyRowsAreAllReached() throws {
    var outbox = try Outbox(storage: MemoryStorage())
    var rows: [LinkRow] = []
    for ex in ["e1", "e2", "e3"] {
      for number in 1...3 { rows.append(Make.row("\(ex)-\(number)", ex: ex, w: nil, r: nil)) }
    }
    XCTAssertEqual(try logAll(Make.state(rows), &outbox).count, 9)
  }

  // Scenario: a hold with no time while the phone is away. Red when: a set with empty boxes, or a hold with a time, is
  // passed over too, or nothing shows when only the hold is left.
  func testOnlyASetForThePhoneIsPassedOver() throws {
    let outbox = try Outbox(storage: MemoryStorage())
    let hold = Make.row("p1", w: nil, r: nil).with {
      $0.wOn = false
      $0.rOn = false
    }
    let timed = hold.with { $0.open = false }
    let empty = Make.row("s1", w: nil, r: nil)
    func next(_ rows: [LinkRow], near: Bool) -> LinkRow? {
      nextRow(state: Make.state(rows), outbox: outbox, phoneNear: near)
    }
    XCTAssertEqual(next([hold, empty], near: false), empty)
    XCTAssertEqual(next([hold, empty], near: true), hold)
    XCTAssertEqual(next([timed, empty], near: false), timed)
    XCTAssertEqual(next([hold], near: false), hold)
  }

  // Red when: a set of another workout hides a row of this one.
  func testASetOfAnotherWorkoutHidesNothing() throws {
    var outbox = try Outbox(storage: MemoryStorage())
    _ = try outbox.freeze(row: Make.row("s1"), workout: 5, w: 60, r: 8, unit: "kg", at: 1)
    XCTAssertEqual(nextRow(state: Make.state([Make.row("s1")]), outbox: outbox)?.setKey, "s1")
  }

  // Red when: a row is shown with no workout open, with no message yet, or with the lock on.
  func testNoRowWithoutAWorkoutOrWithTheLock() throws {
    let outbox = try Outbox(storage: MemoryStorage())
    var locked = Make.state([Make.row("s1")])
    locked.lock = LinkLock(title: "MettleUp Plus", text: "")
    XCTAssertNil(nextRow(state: locked, outbox: outbox))
    XCTAssertNil(nextRow(state: .nothingOpen, outbox: outbox))
    XCTAssertNil(nextRow(state: nil, outbox: outbox))
  }
}
