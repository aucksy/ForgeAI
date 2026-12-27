import Foundation
import XCTest

@testable import WatchLink

/// The heart rate, the steps and the buzz on the pages (R-1168; plan apple-watch-health-and-testflight, design.md
/// sections 3 and 4), and the mixed cases that the check of R-1273 asked for.
final class VitalPagesTests: XCTestCase {
  private let four = [Make.row("s1"), Make.row("s2"), Make.row("s3"), Make.row("s4")]
  private var noRest: [LinkRow] { four.map { $0.with { $0.rest = 0 } } }

  private func rest(_ start: Int64, _ seconds: Int64, alertAt: Int64? = nil) -> RestState {
    RestState(startedAt: start, endsAt: start + seconds * 1000, next: "", alertAt: alertAt)
  }

  /// Apple gave a number just now.
  private func beat(_ desk: Desk, _ bpm: Int = 132, run: HeartNow.Run = .running) {
    desk.pages.heartNow = HeartNow(run: run, since: desk.now, bpm: bpm, at: desk.now, seen: true, tried: false)
  }

  // MARK: The heart rate

  func testTheHeartOnTheSetTheEffortAndTheRest() throws {
    let desk = try Desk(four.map { $0.with { $0.askEffort = true } })
    beat(desk)
    XCTAssertEqual(desk.set?.heart, .bpm(132))
    try desk.log()
    beat(desk, 141)
    guard case .effort(let face) = desk.page else { return XCTFail("no effort question") }
    XCTAssertEqual(face.heart, .bpm(141))
    desk.clock.pass(WatchEngine.effortMs)
    beat(desk, 118)
    XCTAssertEqual(desk.rest?.heart, .bpm(118))
    desk.clock.pass(8000)
    XCTAssertEqual(desk.rest?.heart, .held(118))
    desk.clock.pass(3000)
    XCTAssertEqual(desk.rest?.heart, .reading)
    desk.clock.pass(50_000)
    XCTAssertEqual(desk.rest?.heart, .checkStrap)
  }

  func testTheHeartOnThePagesAboutASet() throws {
    let full = try Desk(four)
    _ = full.page
    full.clock.pass(1000)
    let face = try XCTUnwrap(full.set)
    full.disk.isFull = true
    full.press(face)
    beat(full)
    XCTAssertEqual(full.message?.title, "Not saved")
    XCTAssertEqual(full.message?.heart, .bpm(132))

    for (kind, title) in [(AnswerKind.unreadable, "Not saved"), (.update, "Update your phone app")] {
      let desk = try Desk(four)
      let set = try desk.log()
      desk.tell(answers: [Make.answer(set.id, kind)])
      beat(desk)
      XCTAssertEqual(desk.message?.title, title)
      XCTAssertEqual(desk.message?.heart, .bpm(132), title)
    }
  }

  // A guard: green before the code too. The approved pictures of these pages have no heart rate.
  func testNoHeartOnTheOtherPages() throws {
    let desk = try Desk([])
    beat(desk)
    XCTAssertEqual(desk.message?.title, "Push day")
    XCTAssertNil(desk.message?.heart)
    desk.send(.nothingOpen)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")
    XCTAssertNil(desk.message?.heart)
    var locked = desk.state()
    locked.lock = LinkLock(title: "MettleUp Plus", text: "Your watch needs MettleUp Plus.")
    desk.send(locked)
    XCTAssertEqual(desk.message?.symbol, .lock)
    XCTAssertNil(desk.message?.heart)
  }

  // A guard: green before the code too.
  func testNoSessionShowsAndDrawsNothing() throws {
    let desk = try Desk(noRest)
    beat(desk, run: .none)
    XCTAssertNotNil(desk.set)
    XCTAssertNil(desk.set?.heart)
    XCTAssertNil(desk.pages.nextChange(now: desk.now))
    XCTAssertEqual(desk.pages.dimMoments(now: desk.now), [])
  }

  func testThePageIsDrawnWhenTheHeartChanges() throws {
    let desk = try Desk(noRest)
    beat(desk)
    let at = desk.now
    XCTAssertEqual(desk.pages.nextChange(now: desk.now), at + 7001)
    XCTAssertEqual(desk.pages.dimMoments(now: desk.now), [at + 7001, at + 10_001, at + 60_000])
    desk.live(7001)
    XCTAssertEqual(desk.set?.heart, .held(132))
    XCTAssertEqual(desk.pages.nextChange(now: desk.now), at + 10_001)
  }

  func testTheDimMomentsStandInOrder() throws {
    let desk = try Desk(four)
    beat(desk)
    let at = desk.now
    desk.tell(rest(at, 40))
    let moments = desk.pages.dimMoments(now: desk.now)
    XCTAssertEqual(moments, Array(Set(moments)).sorted())
    for moment in [at + 7001, at + 10_001, at + 40_000, at + 45_000, at + 60_000] {
      XCTAssertTrue(moments.contains(moment), "\(moment - at) ms")
    }
  }

  // MARK: The steps

  func testTheStepsAreThereWhenTheyWereKnownAtTheStart() throws {
    let desk = try Desk(four)
    desk.pages.stepsNow = StepsNow(count: 4210, at: desk.now)
    desk.tell(rest(desk.now, 90))
    XCTAssertEqual(desk.rest?.steps, 4210)
    desk.clock.pass(30_000)
    desk.pages.stepsNow = StepsNow(count: 4260, at: desk.now)
    XCTAssertEqual(desk.rest?.steps, 4260)
  }

  func testStepsThatComeLateWaitForTheNextRest() throws {
    let desk = try Desk(four)
    desk.tell(rest(desk.now, 90))
    XCTAssertNil(desk.rest?.steps)
    desk.clock.pass(10_000)
    desk.pages.stepsNow = StepsNow(count: 4210, at: desk.now)
    XCTAssertNil(desk.rest?.steps, "the page does not jump while he looks at it")
    desk.clock.pass(90_000)
    desk.tell(rest(desk.now, 90))
    XCTAssertEqual(desk.rest?.steps, 4210)
  }

  func testMidnightTakesTheStepsAway() throws {
    let desk = try Desk(four)
    let tomorrow = Date(timeIntervalSince1970: Double(desk.now) / 1000 + 86_400)
    let midnight = Int64(Calendar.current.startOfDay(for: tomorrow).timeIntervalSince1970 * 1000)
    desk.clock.pass(midnight - 30_000 - desk.now)
    desk.pages.stepsNow = StepsNow(count: 4210, at: desk.now)
    desk.tell(rest(desk.now, 90))
    XCTAssertEqual(desk.rest?.steps, 4210)
    desk.clock.pass(30_000)
    XCTAssertNil(desk.rest?.steps)
    desk.pages.stepsNow = StepsNow(count: 12, at: desk.now)
    XCTAssertEqual(desk.rest?.steps, 12)
  }

  func testTheStepsStayWhenTheRestGetsThePhonesStart() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.pages.stepsNow = StepsNow(count: 4210, at: desk.now)
    XCTAssertEqual(desk.rest?.steps, 4210)
    desk.pages.stepsNow = nil
    XCTAssertNil(desk.rest?.steps)
    desk.save(set, .already, rest: rest(set.at - 5000, 90))
    desk.pages.stepsNow = StepsNow(count: 4230, at: desk.now)
    XCTAssertEqual(desk.rest?.startedAt, set.at - 5000)
    XCTAssertEqual(desk.rest?.steps, 4230, "it is the same rest, and its row was there at the start")
  }

  // MARK: The buzz

  func testOneBuzzForEachRest() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), start + 90_000)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now))
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now))
    XCTAssertNil(desk.pages.buzzAt(now: desk.now))
    desk.clock.pass(2000)
    desk.tell(rest(start, 90))
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now), "the same rest comes again")
    desk.tell(rest(desk.now, 60))
    desk.clock.pass(60_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch, "the next rest")
  }

  func testNoBuzzForARestThatHeEnded() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), set.at + 90_000)
    desk.endRest()
    XCTAssertNil(desk.pages.buzzAt(now: desk.now))
    XCTAssertNil(desk.pages.buzz(place: .bright, session: true, now: desk.now))
    desk.clock.pass(set.at + 90_000 - desk.now)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: true, now: desk.now))
  }

  func testMinus15NearTheEndGivesOneBuzz() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    _ = desk.page
    desk.clock.pass(87_000)
    desk.pages.minus15(now: desk.now)
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), start + 88_000)
    desk.clock.pass(1000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    desk.clock.pass(2000)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now), "none at the old end")
  }

  // He ticked the set on the phone 3 seconds before he tapped Done, and the answer comes just after the end.
  func testNoSecondBuzzWhenTheRestGetsThePhonesStart() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    desk.save(set, .already, rest: rest(set.at - 3000, 90))
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now))
    let late = RestAlert(startedAt: set.at - 3000, endsAt: set.at + 87_000)
    XCTAssertTrue(desk.pages.hides(late, place: .bright, session: false, now: desk.now))
  }

  func testThePhoneRingsWhenAnotherAppIsInFront() throws {
    let desk = try Desk(four)
    let end = desk.now + 90_000
    desk.tell(rest(desk.now, 90, alertAt: end))
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .away, session: true, now: desk.now), .phone)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: true, now: desk.now), "it was the phone's turn")

    // The phone went away: its alert does not reach the wrist.
    let far = try Desk(four)
    far.tell(rest(far.now, 90, alertAt: far.now + 90_000))
    far.pages.phoneNear = false
    far.clock.pass(90_000)
    XCTAssertEqual(far.pages.buzz(place: .away, session: true, now: far.now), .watch)
  }

  func testTheAlertOfThePhoneIsNeverSwallowed() throws {
    func atTheEnd(rings: Bool) throws -> (Desk, RestAlert) {
      let desk = try Desk(four)
      let end = desk.now + 90_000
      let alert = RestAlert(startedAt: desk.now, endsAt: end)
      desk.tell(rest(desk.now, 90, alertAt: rings ? end : nil))
      desk.clock.pass(90_000)
      return (desk, alert)
    }
    let (bright, one) = try atTheEnd(rings: true)
    XCTAssertTrue(bright.pages.hides(one, place: .bright, session: false, now: bright.now), "the watch buzzes itself")
    XCTAssertEqual(bright.pages.buzz(place: .bright, session: false, now: bright.now), .watch)
    let (dim, two) = try atTheEnd(rings: true)
    XCTAssertFalse(dim.pages.hides(two, place: .front, session: false, now: dim.now))
    // The watch only tries here, so nobody knows that he felt it.
    let (dark, three) = try atTheEnd(rings: false)
    XCTAssertEqual(dark.pages.buzz(place: .front, session: false, now: dark.now), .tryWatch)
    XCTAssertFalse(dark.pages.hides(three, place: .front, session: false, now: dark.now))
    XCTAssertNil(dark.pages.buzz(place: .front, session: false, now: dark.now), "one try")
  }

  // MARK: From the review of 27 Dec

  /// No session, the arm is down: the app sleeps, the iPhone's alert is on his wrist, and he raises his arm for it.
  func testNoSecondBuzzWhenHeRaisesHisArmForTheAlert() throws {
    // The app was not asked about the alert.
    let slept = try Desk(four)
    slept.tell(rest(slept.now, 90, alertAt: slept.now + 90_000))
    slept.clock.pass(92_000)
    XCTAssertEqual(slept.pages.buzz(place: .bright, session: false, now: slept.now), .phone)
    XCTAssertNil(slept.pages.buzz(place: .bright, session: false, now: slept.now))

    // It was asked, and it let the alert through.
    let asked = try Desk(four)
    let alert = RestAlert(startedAt: asked.now, endsAt: asked.now + 90_000)
    asked.tell(rest(asked.now, 90, alertAt: alert.endsAt))
    asked.clock.pass(90_000)
    XCTAssertFalse(asked.pages.hides(alert, place: .front, session: false, now: asked.now))
    asked.clock.pass(500)
    XCTAssertNil(asked.pages.buzz(place: .bright, session: false, now: asked.now))

    // The iPhone had no alert: late is better than nothing.
    let silent = try Desk(four)
    silent.tell(rest(silent.now, 90))
    silent.clock.pass(92_000)
    XCTAssertEqual(silent.pages.buzz(place: .bright, session: false, now: silent.now), .watch)
  }

  /// "+15s" on the phone, and its alert wakes the watch app before the message is here.
  func testTheAlertOfAMovedRestShowsBeforeItsMessage() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90, alertAt: start + 90_000))
    desk.clock.pass(105_000)
    let alert = RestAlert(startedAt: start, endsAt: start + 105_000)
    XCTAssertFalse(desk.pages.hides(alert, place: .front, session: false, now: desk.now))
    desk.tell(rest(start, 105, alertAt: start + 105_000))
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now), "he felt it")
  }

  /// The phone's clock is 1.2 seconds ahead: for the phone the rest ran out, for the watch 1.2 seconds are left.
  func testARestThatRanOutOnAFastPhoneIsNotEndedByHand() throws {
    func over(phoneSays: Int64) throws -> Desk {
      let desk = try Desk(four)
      let start = desk.now
      desk.tell(rest(start, 90))
      desk.clock.pass(88_800)
      var state = desk.state(over: start)
      state.at = start + phoneSays
      desk.send(state)
      desk.clock.pass(1200)
      return desk
    }
    let fast = try over(phoneSays: 90_000)
    XCTAssertEqual(fast.pages.buzz(place: .bright, session: false, now: fast.now), .watch)
    let ended = try over(phoneSays: 88_800)
    XCTAssertNil(ended.pages.buzz(place: .bright, session: false, now: ended.now), "he ended it on the phone")
  }

  /// The watch buzzed for its own rest. Then the phone says that this rest began earlier and still runs.
  func testAJoinedRestThatGoesOnBuzzesAtItsEnd() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    desk.save(set, .already, rest: rest(set.at - 3000, 123))
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), set.at + 120_000)
    desk.clock.pass(set.at + 120_000 - desk.now)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
  }

  /// The alert comes half a second early and is held back, then the arm goes down before the end.
  func testAnAlertThatWasHeldBackGetsItsBuzz() throws {
    let desk = try Desk(four)
    let alert = RestAlert(startedAt: desk.now, endsAt: desk.now + 90_000)
    desk.tell(rest(desk.now, 90, alertAt: alert.endsAt))
    desk.clock.pass(89_500)
    XCTAssertTrue(desk.pages.hides(alert, place: .bright, session: false, now: desk.now))
    desk.clock.pass(500)
    XCTAssertEqual(desk.pages.buzz(place: .front, session: false, now: desk.now), .watch)
  }

  /// He ended a rest and logged the next set, and the phone has heard neither.
  func testTheAlertOfTheRestBeforeHides() throws {
    let desk = try Desk(four)
    let first = try desk.log()
    desk.endRest()
    let second = try desk.log()
    XCTAssertGreaterThanOrEqual(second.at - first.at, WatchPages.sameRestMs)
    desk.clock.pass(first.at + 90_000 - desk.now)
    let alert = RestAlert(startedAt: first.at, endsAt: first.at + 90_000)
    XCTAssertTrue(desk.pages.hides(alert, place: .front, session: false, now: desk.now))
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), second.at + 90_000, "the new rest keeps its buzz")
  }

  func testAnOldAlertOfThePhoneHides() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90, alertAt: start + 90_000))
    _ = desk.page
    let alert = RestAlert(startedAt: start, endsAt: start + 90_000)
    desk.clock.pass(10_000)
    XCTAssertFalse(desk.pages.hides(alert, place: .front, session: false, now: desk.now))
    desk.pages.minus15(now: desk.now)
    XCTAssertTrue(desk.pages.hides(alert, place: .front, session: false, now: desk.now), "the rest has another end")
    desk.endRest()
    let moved = RestAlert(startedAt: start, endsAt: start + 75_000)
    XCTAssertTrue(desk.pages.hides(moved, place: .front, session: false, now: desk.now), "he ended it")
  }

  func testTheBuzzIsRememberedOverANewStart() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    try desk.restart()
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now))
    let alert = RestAlert(startedAt: start, endsAt: start + 90_000)
    XCTAssertTrue(desk.pages.hides(alert, place: .front, session: false, now: desk.now))
  }

  // The iPhone's clock is a little ahead: "no rest" comes half a second before the end, and its alert still rings.
  func testTheAlertStillCountsWhenTheRestLeftTheMessage() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90, alertAt: start + 90_000))
    desk.clock.pass(89_500)
    desk.tell(over: start)
    desk.clock.pass(500)
    XCTAssertEqual(desk.pages.buzz(place: .away, session: true, now: desk.now), .phone, "one buzz, not two")
  }

  func testARestThatGoesOnBuzzesAtItsNewEnd() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    // "+15s" on the phone in the final moment, heard here after the end.
    desk.tell(rest(start, 105))
    XCTAssertEqual(desk.pages.buzzAt(now: desk.now), start + 105_000)
    desk.clock.pass(15_000)
    XCTAssertEqual(desk.pages.buzz(place: .bright, session: false, now: desk.now), .watch)
    XCTAssertNil(desk.pages.buzz(place: .bright, session: false, now: desk.now))
  }

  func testAnAlertIsNotHiddenForABuzzThatNeverComes() throws {
    // It was the iPhone's turn, then he raised his arm, and the alert came a moment later.
    let raised = try Desk(four)
    let start = raised.now
    let alert = RestAlert(startedAt: start, endsAt: start + 90_000)
    raised.tell(rest(start, 90, alertAt: start + 90_000))
    raised.clock.pass(90_000)
    XCTAssertEqual(raised.pages.buzz(place: .front, session: false, now: raised.now), .phone)
    XCTAssertFalse(raised.pages.hides(alert, place: .bright, session: false, now: raised.now))

    // The app slept over the end: it does not buzz late.
    let asleep = try Desk(four)
    asleep.tell(rest(start, 90, alertAt: start + 90_000))
    asleep.clock.pass(90_000 + BuzzRules.lateMs + 1)
    XCTAssertNil(asleep.pages.buzz(place: .bright, session: false, now: asleep.now))
    XCTAssertFalse(asleep.pages.hides(alert, place: .bright, session: false, now: asleep.now))
  }

  // MARK: From the check of R-1273

  // Find 6: in the rest after the final set a screen reader heard nothing.
  func testTheWordsAreSpokenInTheFinalRest() throws {
    let desk = try Desk([four[0].with { $0.rest = 120 }])
    try desk.log()
    desk.live(59_999)
    XCTAssertNil(desk.pages.takeSpoken())
    desk.live(1)
    XCTAssertEqual(desk.rest?.status, "Tap Finish on your phone")
    XCTAssertEqual(desk.pages.takeSpoken(), "Saved on your watch. Open MettleUp on phone")
    desk.live(70_000)
    XCTAssertEqual(desk.message?.title, "Open MettleUp on your phone")
    XCTAssertNil(desk.pages.takeSpoken(), "one time for each silence")
  }

  // Find 5, four mixed cases. They are guards: green before the code too.
  func testThePhoneGoesAwayAfterTheWordsAndHeLogsTheNextSet() throws {
    let desk = try Desk(four.map { $0.with { $0.rest = 120 } })
    try desk.log()
    desk.live(60_000)
    XCTAssertTrue(desk.saysOpen)
    desk.pages.phoneNear = false
    XCTAssertFalse(desk.saysOpen)
    desk.endRest()
    try desk.log()
    XCTAssertEqual(desk.rest?.pill, .savedOnWatch)
    XCTAssertFalse(desk.saysOpen)
    XCTAssertEqual(desk.engine.waitingSets.map { $0.setKey }, ["s1", "s2"])
  }

  func testTheTipTogetherWithNewExercise() throws {
    let end = Make.row("Set 3 of 3").with { $0.rest = 0 }
    let desk = try Desk([end, Make.row("Set 1 of 3", ex: "ex-2")])
    try desk.log()
    let face = try XCTUnwrap(desk.set)
    XCTAssertTrue(face.isNew)
    XCTAssertTrue(face.tip)
    XCTAssertEqual(LogRules.thirdLine(face).text, WatchWords.tapThenTurn)
  }

  func testAFirstSetWithOnlyAWeight() throws {
    let row = Make.row("Set 1 of 3").with {
      $0.rOn = false
      $0.r = nil
    }
    let desk = try Desk([row])
    XCTAssertEqual(desk.set?.tip, true)
    XCTAssertTrue(desk.pages.crown(steps: 1, now: desk.now))
    XCTAssertEqual(desk.set?.tip, false)
    XCTAssertEqual(desk.set?.picked, .weight)
    let set = try desk.log()
    XCTAssertEqual(set.w, 62.5)
    XCTAssertNil(set.r)
  }

  func testAWeightTypedOnThePhoneWhileTheSetAboveWaits() throws {
    let typed = Make.row("s2", w: 70).with { $0.typed = "w" }
    let desk = try Desk([Make.row("s1").with { $0.rest = 0 }, typed], near: false)
    _ = desk.page
    desk.pages.tapWeight()
    desk.pages.crown(steps: 1, now: desk.now)
    XCTAssertEqual(try desk.log().w, 62.5)
    let set = try desk.log()
    XCTAssertEqual(set.setKey, "s2")
    XCTAssertEqual(set.w, 70)
    XCTAssertEqual(set.r, 8)
  }
}
