import Foundation
import XCTest

@testable import WatchLink

/// The tables of design.md section 4.1 of apple-watch-health-and-testflight.
final class BuzzRulesTests: XCTestCase {
  private let start: Int64 = 1_766_500_000_000
  private var end: Int64 { start + 90_000 }

  private func who(_ place: WatchPlace, session: Bool, near: Bool = true, alertAt: Int64?) -> Buzzer {
    BuzzRules.who(place: place, session: session, phoneNear: near, alertAt: alertAt, endsAt: end)
  }

  private func rest(endsAt: Int64? = nil, isCut: Bool = false) -> RestNow {
    RestNow(startedAt: start, endsAt: endsAt ?? end, isCut: isCut)
  }

  private func alert(startedAt: Int64?, endsAt: Int64? = nil) -> RestAlert {
    RestAlert(startedAt: startedAt, endsAt: endsAt ?? end)
  }

  // MARK: - Who

  func testABrightWatchBuzzesItself() {
    for session in [true, false] {
      for alertAt in [end, nil] {
        XCTAssertEqual(who(.bright, session: session, alertAt: alertAt), .watch)
      }
    }
  }

  func testInFrontAndDim() {
    XCTAssertEqual(who(.front, session: true, alertAt: end), .watch)
    XCTAssertEqual(who(.front, session: true, alertAt: nil), .watch)
    XCTAssertEqual(who(.front, session: false, alertAt: end), .phone)
    XCTAssertEqual(who(.front, session: false, alertAt: nil), .tryWatch)
  }

  func testAnotherAppInFront() {
    XCTAssertEqual(who(.away, session: true, alertAt: end), .phone)
    XCTAssertEqual(who(.away, session: true, alertAt: nil), .watch)
    XCTAssertEqual(who(.away, session: false, alertAt: end), .phone)
    XCTAssertEqual(who(.away, session: false, alertAt: nil), .nobody)
  }

  func testThePhoneAwayNeverCounts() {
    XCTAssertEqual(who(.away, session: true, near: false, alertAt: end), .watch)
    XCTAssertEqual(who(.front, session: false, near: false, alertAt: end), .tryWatch)
    XCTAssertEqual(who(.away, session: false, near: false, alertAt: end), .nobody)
  }

  func testTheAlertOfAnotherEndDoesNotCount() {
    XCTAssertEqual(who(.away, session: true, alertAt: end + 1000), .phone)
    XCTAssertEqual(who(.away, session: true, alertAt: end - 1000), .phone)
    XCTAssertEqual(who(.away, session: true, alertAt: end + 1001), .watch)
    XCTAssertEqual(who(.away, session: true, alertAt: end - 15_000), .watch)
  }

  /// The app slept over the end and he raised his arm because of the iPhone's alert.
  func testLateItWasThePhonesTurn() {
    func late(_ place: WatchPlace, session: Bool = false, near: Bool = true, alertAt: Int64?) -> Buzzer {
      BuzzRules.who(place: place, session: session, phoneNear: near, alertAt: alertAt, endsAt: end, isLate: true)
    }
    XCTAssertEqual(late(.bright, alertAt: end), .phone)
    XCTAssertEqual(late(.front, session: true, alertAt: end), .phone)
    XCTAssertEqual(late(.bright, alertAt: nil), .watch, "the iPhone did not ring")
    XCTAssertEqual(late(.bright, near: false, alertAt: end), .watch, "it rang far from his wrist")
    XCTAssertEqual(late(.bright, alertAt: end - 15_000), .watch, "that alert was for another end")
  }

  // MARK: - When

  func testOneBuzzAtTheEnd() {
    XCTAssertFalse(BuzzRules.due(rest(), now: end - 1, buzzed: nil))
    XCTAssertTrue(BuzzRules.due(rest(), now: end, buzzed: nil))
    XCTAssertFalse(BuzzRules.due(rest(), now: end + 10, buzzed: start), "it buzzed already")
    XCTAssertTrue(BuzzRules.due(rest(), now: end, buzzed: start - 200_000), "that was the rest before")
  }

  func testNeverLateAndNeverForARestThatHeEnded() {
    XCTAssertTrue(BuzzRules.due(rest(), now: end + 5000, buzzed: nil))
    XCTAssertFalse(BuzzRules.due(rest(), now: end + 5001, buzzed: nil))
    XCTAssertFalse(BuzzRules.due(rest(isCut: true), now: end, buzzed: nil))
    XCTAssertFalse(BuzzRules.due(nil, now: end, buzzed: nil))
  }

  func testAShortenedRestBuzzesAtItsNewEnd() {
    // 3 seconds were left, he tapped −15s: the rest ends 1 second later.
    let short = rest(endsAt: end - 2000)
    XCTAssertFalse(BuzzRules.due(short, now: end - 3000, buzzed: nil))
    XCTAssertTrue(BuzzRules.due(short, now: end - 2000, buzzed: nil))
    XCTAssertFalse(BuzzRules.due(short, now: end, buzzed: start), "none at the old end")
  }

  // MARK: - The iPhone's alert while MettleUp is in front

  func testTheAlertHidesWhenTheWatchBuzzesForTheSameRest() {
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: rest(), buzzed: nil, who: .watch))
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start + 1899), rest: rest(), buzzed: nil, who: .watch))
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: rest(), buzzed: start, who: .phone), "it has buzzed")
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: nil, buzzed: start, who: .nobody))
  }

  func testTheAlertShowsWhenNobodyElseBuzzes() {
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start), rest: rest(), buzzed: nil, who: .phone))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start), rest: rest(), buzzed: nil, who: .tryWatch))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start), rest: rest(), buzzed: nil, who: .nobody))
  }

  func testAnOldAlertHides() {
    let who = Buzzer.phone
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: rest(isCut: true), buzzed: nil, who: who), "he ended it")
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: rest(endsAt: end + 15_000), buzzed: nil, who: who))
    XCTAssertTrue(
      BuzzRules.hides(
        alert(startedAt: start), rest: rest(endsAt: end - 15_000), buzzed: nil, who: who, isAsked: true),
      "−15s on the watch, and the phone has not heard it")
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start), rest: rest(endsAt: end + 1000), buzzed: nil, who: who))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start), rest: rest(endsAt: end + 999), buzzed: nil, who: who))
  }

  /// "+15s" on the phone, and the alert is here before the message: the watch is the one that is behind.
  func testALaterAlertOfTheSameRestShows() {
    let later = alert(startedAt: start, endsAt: end + 15_000)
    XCTAssertFalse(BuzzRules.hides(later, rest: rest(), buzzed: nil, who: .phone))
    XCTAssertFalse(BuzzRules.hides(later, rest: rest(), buzzed: start, who: .nobody), "it buzzed for the old end")
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start, endsAt: end + 1000), rest: rest(), buzzed: start, who: .phone))
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: start, endsAt: end + 999), rest: rest(), buzzed: start, who: .phone))
    XCTAssertTrue(BuzzRules.hides(later, rest: rest(isCut: true), buzzed: nil, who: .phone), "he ended it")
  }

  /// He ended a rest and logged the next set, and the phone has handled neither.
  func testTheAlertOfAnOlderRestHides() {
    let older = alert(startedAt: start - 1900, endsAt: start + 30_000)
    XCTAssertTrue(BuzzRules.hides(older, rest: rest(), buzzed: nil, who: .nobody))
    XCTAssertTrue(BuzzRules.hides(older, rest: rest(), buzzed: nil, who: .phone))
  }

  func testTheAlertOfANewerRestShows() {
    let other = alert(startedAt: start + 1900, endsAt: end)
    XCTAssertFalse(BuzzRules.hides(other, rest: rest(), buzzed: start, who: .watch))
    XCTAssertFalse(BuzzRules.hides(other, rest: rest(isCut: true), buzzed: nil, who: .watch))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: start), rest: nil, buzzed: nil, who: .watch), "no rest is known")
  }

  func testAnAlertOfAnOlderIphoneAppHasOnlyItsEnd() {
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: nil), rest: rest(), buzzed: nil, who: .watch))
    XCTAssertTrue(BuzzRules.hides(alert(startedAt: nil), rest: rest(isCut: true), buzzed: nil, who: .phone))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: nil), rest: rest(), buzzed: nil, who: .phone))
    XCTAssertFalse(BuzzRules.hides(alert(startedAt: nil, endsAt: end + 20_000), rest: rest(), buzzed: nil, who: .watch))
  }
}
