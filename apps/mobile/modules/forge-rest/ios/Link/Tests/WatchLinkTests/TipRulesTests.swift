import Foundation
import XCTest

@testable import WatchLink

/// The three tests of the tip in WatchLogTest.kt of the Wear OS app, with the same names.
final class TipRulesTests: XCTestCase {
  private let first = Make.row("Set 1 of 3")

  private func edit(_ row: LinkRow, _ picked: Box) -> SetEdit {
    SetEdit(
      place: SetPlace(workout: 1, exKey: row.exKey, setKey: row.setKey, unit: "kg", w: row.w, r: row.r), w: row.w,
      r: row.r, picked: picked)
  }

  func testTheTipRetiresAfterThreeUsesOrTenExercises() {
    func shows(uses: Int, shown: Int, isHere: Bool = false) -> Bool {
      TipRules.shows(TipCount(uses: uses, shown: shown), isHere: isHere, row: first, picked: .none)
    }
    XCTAssertTrue(shows(uses: 0, shown: 0))
    XCTAssertTrue(shows(uses: 2, shown: 9))
    XCTAssertFalse(shows(uses: 3, shown: 0))
    XCTAssertFalse(shows(uses: 0, shown: 10))
    XCTAssertTrue(shows(uses: 0, shown: 10, isHere: true), "the 10th exercise keeps it")
    XCTAssertFalse(shows(uses: 3, shown: 10, isHere: true))
  }

  func testOnlyOnTheFirstSetWithABoxAndNothingPicked() {
    func shows(_ row: LinkRow, _ picked: Box = .none) -> Bool {
      TipRules.shows(TipCount(), isHere: false, row: row, picked: picked)
    }
    XCTAssertTrue(shows(first))
    XCTAssertTrue(shows(Make.row("Warm-up 1 of 2")))
    XCTAssertTrue(shows(first.with { $0.wOn = false }))
    XCTAssertFalse(shows(Make.row("Set 2 of 3")))
    XCTAssertFalse(shows(first, .weight))
    XCTAssertFalse(shows(first, .reps))
    XCTAssertFalse(
      shows(
        first.with {
          $0.wOn = false
          $0.rOn = false
        }))
  }

  func testAUseIsATapOrTheFirstTurnNotEachStep() {
    let second = Make.row("Set 2 of 3")
    XCTAssertTrue(TipRules.isUse(before: nil, after: edit(first, .weight)))
    XCTAssertTrue(TipRules.isUse(before: edit(first, .weight), after: edit(first, .reps)))
    XCTAssertTrue(TipRules.isUse(before: edit(first, .reps), after: edit(second, .reps)))
    XCTAssertFalse(TipRules.isUse(before: edit(first, .reps), after: edit(first, .reps)))
    XCTAssertFalse(TipRules.isUse(before: nil, after: edit(first, .none)))
    XCTAssertFalse(TipRules.isUse(before: nil, after: nil))
  }
}
