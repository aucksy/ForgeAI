import Foundation
import XCTest

@testable import WatchLink

/// The one question (design.md section 5 of apple-watch-health-and-testflight).
final class AskRulesTests: XCTestCase {
  private let now: Int64 = 1_766_500_000_000

  /// No workout, in front for `ms`.
  private func calm(_ ms: Int64, _ change: (inout AskView) -> Void = { _ in }) -> AskView {
    var view = AskView()
    view.frontSince = now - ms
    change(&view)
    return view
  }

  private func shows(_ view: AskView, _ book: AskBook = AskBook()) -> Bool {
    AskRules.shows(book, view, now: now)
  }

  func testItComesAfterThreeCalmSeconds() {
    XCTAssertFalse(shows(calm(2999)))
    XCTAssertTrue(shows(calm(3000)))
    XCTAssertEqual(AskRules.comesAt(AskBook(), calm(1000)), now + 2000)
  }

  func testLaterWhenThePhoneOpenedIt() {
    XCTAssertFalse(shows(calm(14_999) { $0.openedByPhone = true }))
    XCTAssertTrue(shows(calm(15_000) { $0.openedByPhone = true }))
  }

  func testAfterWorkoutSaved() {
    func after(_ ms: Int64) -> AskView {
      calm(3_600_000) {
        $0.openedByPhone = true
        $0.workoutSavedAt = now - ms
      }
    }
    XCTAssertFalse(shows(after(3999)), "the page \"Workout saved\" still stands there")
    XCTAssertTrue(shows(after(4000)))
  }

  func testNeverOverAWorkoutTheLockOrAnotherApp() {
    XCTAssertFalse(shows(calm(9000) { $0.workoutOpen = true }))
    XCTAssertFalse(shows(calm(9000) { $0.locked = true }))
    XCTAssertFalse(shows(calm(9000) { $0.frontSince = nil }))
    XCTAssertFalse(shows(calm(9000) { $0.workoutOpen = true; $0.isOpen = true }), "a workout takes it away")
    XCTAssertFalse(shows(calm(9000) { $0.workoutOpen = true; $0.wanted = true }))
    XCTAssertFalse(shows(calm(9000) { $0.locked = true; $0.wanted = true }))
    XCTAssertNil(AskRules.comesAt(AskBook(), calm(0) { $0.workoutOpen = true }))
  }

  func testThreeTimesInAll() {
    XCTAssertTrue(shows(calm(9000), AskBook(shown: 2)))
    XCTAssertFalse(shows(calm(9000), AskBook(shown: 3)))
    XCTAssertTrue(shows(calm(9000) { $0.isOpen = true }, AskBook(shown: 3)), "the third one stays while he reads it")
  }

  func testNeverAgainAfterApplesPage() {
    XCTAssertFalse(shows(calm(9000), AskBook(asked: true)))
    XCTAssertFalse(shows(calm(9000) { $0.isOpen = true }, AskBook(asked: true)))
    XCTAssertFalse(shows(calm(9000) { $0.appleWouldAsk = false }), "answered before, for example after a new install")
  }

  func testHisOwnTapOpensItAtOnce() {
    XCTAssertTrue(shows(calm(0) { $0.wanted = true }, AskBook(shown: 3)))
    XCTAssertTrue(
      shows(
        calm(0) {
          $0.wanted = true
          $0.appleWouldAsk = false
        }, AskBook(asked: true)), "two workouts were lost to another app")
  }

  func testTheButton() {
    XCTAssertTrue(AskRules.showsButton(calm(0), lostInARow: 0))
    XCTAssertFalse(AskRules.showsButton(calm(0) { $0.appleWouldAsk = false }, lostInARow: 1))
    XCTAssertTrue(AskRules.showsButton(calm(0) { $0.appleWouldAsk = false }, lostInARow: 2))
    XCTAssertFalse(AskRules.showsButton(calm(0) { $0.locked = true }, lostInARow: 2))
    XCTAssertFalse(AskRules.showsButton(calm(0) { $0.workoutOpen = true }, lostInARow: 2))
  }

  func testTheAnswerGivesTheHeartItsMinuteBack() {
    var book = AskBook(asked: false, shown: 2, seen: false, tried: true)
    book.answered()
    XCTAssertEqual(book, AskBook(asked: true, shown: 2, seen: false, tried: false))
  }
}
