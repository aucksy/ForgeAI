import Foundation
import XCTest

@testable import WatchLink

/// R-1167 (task B.21): the next set after a set that was done with other numbers than planned, with the phone away.
///
/// The cases are the ones of the Android phone (NumbersCarryTest.kt) and of the app (numbersCarry.test.ts), which also
/// holds this copy of the table to its own. `closed` = what a side that cannot ask the app must show.
final class NumbersCarryTests: XCTestCase {
  private struct Move: Decodable {
    let logType: String?
  }

  private struct Input: Decodable {
    let exercise: String
    let units: String
  }

  private struct Done: Decodable {
    let set: String
    let w: Double?
    let r: Int?
  }

  private struct First: Decodable {
    let w: Double?
    let r: Int?
  }

  private struct Plan: Decodable {
    let set: String
    let w: Double?
    let r: Int?
    let values: String
    let text: String
  }

  private struct Shown: Decodable {
    let w: Double?
    let r: Int?
    let text: String
  }

  private struct Case: Decodable {
    let about: String
    let input: Input
    let first: First?
    let done: [Done]
    let plan: Plan
    let from: LinkFrom?
    let closed: Shown
  }

  private struct Table: Decodable {
    let exercises: [String: Move]
    let cases: [Case]
  }

  private func readTable() throws -> Table {
    let url = try XCTUnwrap(
      Bundle.module.url(forResource: "numbers-carry", withExtension: "json", subdirectory: "Fixtures")
    )
    return try LinkWire.read(Table.self, text: String(contentsOf: url, encoding: .utf8))
  }

  /// The row after the sets of `done`, as the phone sends it.
  private func row(_ one: Case, _ table: Table) -> LinkRow {
    let type = table.exercises[one.input.exercise]?.logType ?? "weight_reps"
    let parts = one.plan.text.components(separatedBy: " · ")
    return Make.row(one.plan.set, ex: String(one.plan.set.prefix(1)), w: one.plan.w, r: one.plan.r).with {
      $0.open = false
      $0.wOn = ["weight_reps", "weighted", "assisted"].contains(type)
      $0.rOn = type != "time"
      $0.set = parts.dropLast().joined(separator: " · ")
      $0.goal = parts.last ?? ""
      $0.warm = one.plan.text.hasPrefix("Warm-up")
      $0.values = one.plan.values
      $0.from = one.from
    }
  }

  private func unit(_ one: Case) -> String { one.input.units == "imperial" ? "lb" : "kg" }

  /// The sets of `done`, logged on the watch. `first` = a Done before it that the watch could not write.
  private func logged(_ one: Case) throws -> Outbox {
    let disk = MemoryStorage()
    var outbox = try Outbox(storage: disk)
    for done in one.done {
      let row = Make.row(done.set, ex: String(done.set.prefix(1)))
      if let first = one.first {
        disk.isFull = true
        XCTAssertThrowsError(
          try outbox.freeze(row: row, workout: Make.workout, w: first.w, r: first.r, unit: unit(one), at: 1))
        disk.isFull = false
      }
      _ = try outbox.freeze(row: row, workout: Make.workout, w: done.w, r: done.r, unit: unit(one), at: 2)
    }
    return outbox
  }

  private func words(_ w: Double?, _ r: Int?, _ text: String) -> String {
    let weight = w.map { WatchWords.num($0) } ?? "no weight"
    let reps = r.map { String($0) } ?? "no reps"
    return "\(weight), \(reps), \(text)"
  }

  /// What the boxes and the orange line say for `row`.
  private func shown(_ row: LinkRow, _ outbox: Outbox, unit: String) -> String {
    guard let taken = LogRules.takeAbove(row: row, waiting: outbox.sets, workout: Make.workout, unit: unit) else {
      return words(row.w, row.r, "\(row.set) · \(row.goal)")
    }
    return words(taken.w, taken.r, "\(row.set) · \(taken.goal)")
  }

  /// Each line that differs is named, so that one run shows them all.
  private func assertAsInTheTable(_ cases: [Case], _ table: Table) throws {
    var wrong: [String] = []
    for one in cases {
      let now = shown(row(one, table), try logged(one), unit: unit(one))
      let want = words(one.closed.w, one.closed.r, one.closed.text)
      if now != want { wrong.append("\(one.about) is now \(now); the table says \(want)") }
    }
    XCTAssertTrue(wrong.isEmpty, "\n" + wrong.joined(separator: "\n"))
  }

  private func find(_ about: String, _ table: Table) throws -> Case {
    try XCTUnwrap(table.cases.first { $0.about == about })
  }

  // Scenario: the next set follows the weight that was used. Red when: it keeps the planned numbers, or the sum differs
  // from the one of the Android phone.
  func testTheNextSetTakesTheNumbersThatWereUsed() throws {
    let table = try readTable()
    let cases = table.cases.filter { $0.from != nil }
    XCTAssertEqual(cases.count, 33)
    try assertAsInTheTable(cases, table)
  }

  // Scenario: a set with numbers of its own keeps them.
  func testASetWithItsOwnNumbersStaysAsPlanned() throws {
    let table = try readTable()
    let cases = table.cases.filter { $0.from == nil }
    XCTAssertEqual(cases.map { $0.about }, ["back-off", "typed", "own drop set", "warm-up", "hold"])
    try assertAsInTheTable(cases, table)
  }

  // Scenario: a set that never counted changes nothing. Red when: the numbers of a set that the phone did not save stay.
  func testASetThatNeverCountedChangesNothing() throws {
    let table = try readTable()
    let one = try find("C1", table)
    let next = row(one, table)
    for kind in [AnswerKind.kept, .noWorkout, .unreadable] {
      var outbox = try logged(one)
      let id = try XCTUnwrap(outbox.sets.first?.id)
      _ = try outbox.answer([Make.answer(id, kind)])
      XCTAssertEqual(shown(next, outbox, unit: "kg"), words(60, 8, one.plan.text), kind.rawValue)
    }
    // "Update your phone app": that set still waits.
    var waits = try logged(one)
    let id = try XCTUnwrap(waits.sets.first?.id)
    _ = try waits.answer([Make.answer(id, .update)])
    XCTAssertEqual(shown(next, waits, unit: "kg"), words(62.5, 8, one.closed.text))
  }

  // Red when: 62.5 kg is shown as 62.5 lb.
  func testNothingIsTakenWhenTheUnitChanged() throws {
    let table = try readTable()
    let one = try find("C1", table)
    XCTAssertEqual(shown(row(one, table), try logged(one), unit: "lb"), words(60, 8, one.plan.text))
  }

  // Two drop sets that the plan holds with the same numbers. Red when: a drop set never follows the one above it.
  func testASecondDropSetFollowsTheDropSetAboveIt() throws {
    let table = try readTable()
    let one = try find("C1", table)
    let drop = row(one, table).with { $0.set = "Set 3 of 3 · drop" }
    XCTAssertEqual(shown(drop, try logged(one), unit: "kg"), words(62.5, 8, "Set 3 of 3 · drop · 62.5 kg × 8"))
  }
}
