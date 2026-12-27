import Foundation
import XCTest

@testable import WatchLink

/// The session and the entry in Apple Health (design.md section 2 of apple-watch-health-and-testflight).
final class RunRulesTests: XCTestCase {
  private let id: Int64 = 1_766_500_000_000
  private let minute: Int64 = 60_000
  private var other: Int64 { id + 7_200_000 }

  private func saved(_ end: Int64, id: Int64? = nil) -> LinkFate {
    LinkFate(id: id ?? self.id, how: "saved", endedAt: end)
  }

  private var thrownAway: LinkFate { LinkFate(id: id, how: "discarded", endedAt: nil) }

  /// Everything is right for a start.
  private func open(_ change: (inout RunView) -> Void = { _ in }) -> RunView {
    var view = RunView()
    view.workout = id
    view.allowed = true
    view.front = true
    change(&view)
    return view
  }

  private func inSession(_ change: (inout RunView) -> Void = { _ in }) -> RunView {
    open {
      $0.session = RunView.Session(id: id)
      change(&$0)
    }
  }

  private func used(at time: Int64) -> RunBook {
    var book = RunBook()
    _ = book.used(id, now: time)
    return book
  }

  private func running(at time: Int64) -> RunBook {
    var book = used(at: time)
    book.started(id, now: time)
    return book
  }

  private func step(_ view: RunView, _ book: RunBook, at now: Int64) -> RunStep {
    RunRules.session(view, book: book, now: now)
  }

  // MARK: - Start

  func testAnOpenWorkoutInFrontStarts() {
    XCTAssertEqual(step(open(), used(at: id), at: id), .start(id))
  }

  func testNoStartWithoutItsConditions() {
    let book = used(at: id)
    XCTAssertEqual(step(open { $0.allowed = false }, book, at: id), .none, "never asked, or refused")
    XCTAssertEqual(step(open { $0.locked = true }, book, at: id), .none)
    XCTAssertEqual(step(open { $0.front = false }, book, at: id), .none)
    XCTAssertEqual(step(open { $0.workout = nil }, book, at: id), .none)
    XCTAssertEqual(step(open { $0.failedInFront = true }, book, at: id), .none)
    XCTAssertEqual(step(open(), RunBook(), at: id), .none, "nobody used this workout here")
  }

  func testOpenedByThePhoneCountsForOneWorkoutAndOneMinute() {
    func view(_ forId: Int64) -> RunView {
      open {
        $0.front = false
        $0.openedFor = forId
        $0.openedAt = id
      }
    }
    XCTAssertEqual(step(view(id), used(at: id), at: id + 59_999), .start(id))
    XCTAssertEqual(step(view(id), used(at: id), at: id + 60_000), .none)
    XCTAssertEqual(step(view(other), used(at: id), at: id), .none)
  }

  func testAfterAnHourOnlyAUseStartsAgain() {
    var book = running(at: id)
    let late = id + 60 * minute
    XCTAssertEqual(step(inSession(), book, at: late - 1), .none)
    XCTAssertEqual(step(inSession(), book, at: late), .end)
    XCTAssertEqual(step(inSession { $0.paused = true }, book, at: late), .end, "also in a pause")
    book.stopped(id)
    XCTAssertEqual(step(open(), book, at: late + minute), .none, "a reconnect or an opening of the app")
    _ = book.used(id, now: late + 2 * minute)
    XCTAssertEqual(step(open(), book, at: late + 2 * minute), .start(id), "a set, a touch or a changed message")
  }

  func testAnotherErrorThreeTriesAndOnlyInFront() {
    var book = used(at: id)
    for _ in 1...3 {
      XCTAssertEqual(step(open(), book, at: id), .start(id))
      book.failed(id)
      XCTAssertEqual(step(open { $0.failedInFront = true }, book, at: id), .none)
    }
    XCTAssertEqual(step(open(), book, at: id), .none)
  }

  func testAnotherWorkoutAppTakesOver() {
    var book = running(at: id)
    book.lost(id, now: id)
    XCTAssertEqual(step(open(), book, at: id), .none, "it is never stopped again in this workout")
    _ = book.used(other, now: other)
    XCTAssertEqual(step(open { $0.workout = other }, book, at: other), .start(other))
    book.started(other, now: other)
    book.lost(other, now: other)
    let third = other + 7_200_000
    _ = book.used(third, now: third)
    XCTAssertEqual(step(open { $0.workout = third }, book, at: third), .none, "two in a row")
    book.wanted()
    XCTAssertEqual(step(open { $0.workout = third }, book, at: third), .start(third))
  }

  func testAnotherWorkoutAppLateIsNotStoppedEither() {
    var book = running(at: id)
    let late = id + 40 * minute
    _ = book.used(id, now: late)
    XCTAssertEqual(step(open(), book, at: late), .none, "a session that runs is not started")
    book.lost(id, now: late)
    XCTAssertEqual(step(open(), book, at: late), .none, "his cardio goes on")
    _ = book.used(other, now: other)
    XCTAssertEqual(step(open { $0.workout = other }, book, at: other), .start(other), "the next workout has its session")
  }

  // MARK: - Pause and end

  func testPauseAndGoOn() {
    let book = running(at: id)
    XCTAssertEqual(step(inSession(), book, at: id + minute), .none)
    XCTAssertEqual(step(inSession { $0.paused = true }, book, at: id + minute), .pause)
    let paused = RunView.Session(id: id, paused: true)
    XCTAssertEqual(step(inSession { $0.session = paused }, book, at: id + minute), .resume)
    XCTAssertEqual(
      step(
        inSession {
          $0.paused = true
          $0.session = paused
        }, book, at: id + minute), .none)
  }

  func testClosedWithAWordEndsAtOnce() {
    let closed = inSession {
      $0.workout = nil
      $0.session?.closedAt = id + minute
      $0.fate = saved(id + minute)
    }
    XCTAssertEqual(step(closed, running(at: id), at: id + minute), .end)
  }

  func testClosedWithNoWordEndsAfterTenSeconds() {
    let closed = inSession {
      $0.workout = nil
      $0.session?.closedAt = id + minute
    }
    XCTAssertEqual(step(closed, running(at: id), at: id + minute + 9999), .none)
    XCTAssertEqual(step(closed, running(at: id), at: id + minute + 10_000), .end)
  }

  func testTheWordForAnotherWorkoutEndsNothing() {
    let view = inSession { $0.fate = saved(id, id: other) }
    XCTAssertEqual(step(view, running(at: id), at: id + minute), .none)
  }

  func testAnotherWorkoutTheLockAndAWithdrawnYesEnd() {
    let book = running(at: id)
    XCTAssertEqual(step(inSession { $0.workout = other }, book, at: id + minute), .end)
    XCTAssertEqual(step(inSession { $0.locked = true }, book, at: id + minute), .end)
    XCTAssertEqual(step(inSession { $0.allowed = false }, book, at: id + minute), .end)
  }

  func testTheArmDownEndsNothing() {
    XCTAssertEqual(step(inSession { $0.front = false }, running(at: id), at: id + 5 * minute), .none)
  }

  // MARK: - What Apple Health gets

  private func entry(
    _ book: RunBook, _ fate: LinkFate?, inSession: Bool = false, pausedMs: Int64 = 0, now: Int64
  ) throws -> RunWrite {
    let run = try XCTUnwrap(book.run(id))
    return RunRules.entry(run, fate: fate, inSession: inSession, pausedMs: pausedMs, now: now)
  }

  func testFinishGivesOneLiveEntry() throws {
    var book = running(at: id + 59_000)
    let end = id + 50 * minute
    XCTAssertEqual(try entry(book, saved(end), inSession: true, now: end + 900), .live(end: end))
    book.written(id, inSession: true)
    XCTAssertEqual(try entry(book, saved(end), inSession: true, now: end + 1000), .nothing, "one id, one entry")
    XCTAssertEqual(try entry(book, saved(end), now: end + minute), .nothing)
  }

  func testALateSessionIsWrittenThePlainWay() throws {
    let end = id + 50 * minute
    XCTAssertEqual(
      try entry(running(at: id + 61_000), saved(end), inSession: true, now: end), .plain(start: id, end: end))
    XCTAssertEqual(
      try entry(running(at: id + 60_000), saved(end), inSession: true, now: end), .plain(start: id, end: end))
    XCTAssertEqual(try entry(running(at: id + 59_999), saved(end), inSession: true, now: end), .live(end: end))
  }

  func testThePausesAreNoTraining() throws {
    // 40 minutes trained and 5 minutes of a break: the phone's end is start + 40 minutes.
    let end = id + 40 * minute
    let live = try entry(
      running(at: id), saved(end), inSession: true, pausedMs: 5 * minute, now: id + 46 * minute)
    XCTAssertEqual(live, .live(end: id + 45 * minute))
    let never = try entry(
      running(at: id), saved(end), inSession: true, pausedMs: 5 * minute, now: id + 44 * minute)
    XCTAssertEqual(never, .live(end: id + 44 * minute), "never later than now")
  }

  func testThrownAwayGivesNothing() throws {
    var book = running(at: id)
    XCTAssertEqual(try entry(book, thrownAway, inSession: true, now: id + minute), .drop)
    book.stopped(id)
    XCTAssertEqual(try entry(book, thrownAway, now: id + minute), .drop, "asked later")
    book.dropped(id, inSession: false)
    XCTAssertEqual(try entry(book, thrownAway, now: id + minute), .nothing)
    XCTAssertEqual(try entry(book, saved(id + minute), now: id + minute), .nothing)
  }

  func testNoWordYetWaits() throws {
    let book = running(at: id)
    XCTAssertEqual(try entry(book, nil, now: id + minute), .wait)
    XCTAssertEqual(try entry(book, saved(id, id: other), now: id + minute), .wait)
    XCTAssertEqual(try entry(book, LinkFate(id: id, how: "saved", endedAt: nil), now: id + minute), .wait)
    XCTAssertEqual(try entry(book, LinkFate(id: id, how: "moved", endedAt: id + 1), now: id + minute), .wait)
  }

  func testAfterTheHourAndAfterACrashThePlainWay() throws {
    let end = id + 95 * minute
    var hour = running(at: id)
    hour.stopped(id)
    XCTAssertEqual(try entry(hour, saved(end), now: end), .plain(start: id, end: end))
    // A second session of the same workout only holds the screen.
    hour.started(id, now: id + 80 * minute)
    XCTAssertEqual(try entry(hour, saved(end), inSession: true, now: end), .plain(start: id, end: end))
    var crash = running(at: id)
    crash.restarted(recovered: nil)
    XCTAssertEqual(try entry(crash, saved(end), now: end), .plain(start: id, end: end))
    var back = running(at: id)
    back.restarted(recovered: id)
    XCTAssertEqual(try entry(back, saved(end), inSession: true, now: end), .live(end: end), "Apple gave it back")
  }

  func testAFailedSaveIsTriedAgain() throws {
    let end = id + 30 * minute
    var book = running(at: id)
    book.stopped(id)
    for _ in 1...2 { XCTAssertEqual(try entry(book, saved(end), now: end), .plain(start: id, end: end)) }
    book.written(id, inSession: false)
    XCTAssertEqual(try entry(book, saved(end), now: end), .nothing)
  }

  func testAnotherAppsWorkoutAndOneWithNoSessionGiveNothing() throws {
    var lost = running(at: id)
    lost.lost(id, now: id)
    XCTAssertEqual(try entry(lost, saved(id + minute), now: id + minute), .nothing)
    XCTAssertEqual(try entry(used(at: id), saved(id + minute), now: id + minute), .nothing)
  }

  /// 40 minutes of lifting, then Apple's cardio workout, then Finish on the phone after 60 minutes.
  func testHisLiftingBeforeAnotherAppIsWritten() throws {
    var book = running(at: id)
    let taken = id + 40 * minute
    book.lost(id, now: taken)
    let end = id + 60 * minute
    XCTAssertEqual(try entry(book, saved(end), now: end), .plain(start: id, end: taken), "no time is counted two times")
    XCTAssertEqual(
      try entry(book, saved(taken - minute), now: end), .plain(start: id, end: taken - minute), "he finished before it")
    XCTAssertEqual(try entry(book, thrownAway, now: end), .drop)
  }

  func testAnEndBeforeTheStartIsNoWorkout() throws {
    XCTAssertEqual(try entry(running(at: id), saved(id), now: id + minute), .drop)
  }
}
