import Foundation
import XCTest

@testable import WatchLink

/// A watch with its disk and its pages. The test plays the phone and the finger; nothing happens by itself.
private final class Desk {
  struct NoSetPage: Error {}

  let clock = TestClock()
  let disk = MemoryStorage()
  let air = Wire()
  private(set) var engine: WatchEngine
  private(set) var pages: WatchPages
  /// The rows that the phone has still to do.
  var rows: [LinkRow]
  private var seq: Int64 = 0

  init(_ rows: [LinkRow], near: Bool = true) throws {
    self.rows = rows
    engine = try WatchEngine(watch: "watch-1", app: "1", storage: disk, transport: air, clock: clock)
    pages = try WatchPages(engine: engine, storage: disk, clock: clock)
    pages.phoneNear = near
    tell()
  }

  func restart() throws {
    engine = try WatchEngine(watch: "watch-1", app: "1", storage: disk, transport: air, clock: clock)
    pages = try WatchPages(engine: engine, storage: disk, clock: clock)
  }

  // MARK: The phone

  func send(_ state: PhoneState) {
    let answered = arrive(state)
    pages.received(answered, state: engine.state, now: now)
  }

  /// The engine has the message, and the pages have not heard of it yet.
  func arrive(_ state: PhoneState) -> [AnsweredSet] {
    seq += 1
    var new = state
    new.seq = seq
    new.link = "phone-1"
    guard let message = try? LinkWire.pack(new) else {
      XCTFail("a state that cannot be packed")
      return []
    }
    return engine.receive(message, fresh: true)
  }

  /// `heard` = the button that the phone has settled, `over` = the start of the newest rest that is over there.
  func state(
    _ rest: RestState? = nil, answers: [SetAnswer] = [], heard: String? = nil, over: Int64? = nil
  ) -> PhoneState {
    var state = Make.state(rows, answers: answers)
    state.rest = rest
    state.restHeard = heard
    state.restOver = over
    return state
  }

  func tell(_ rest: RestState? = nil, answers: [SetAnswer] = [], heard: String? = nil, over: Int64? = nil) {
    send(state(rest, answers: answers, heard: heard, over: over))
  }

  /// The phone ticked this set and answers "saved", or another answer when he had ticked it there.
  func save(
    _ set: WatchSet, _ kind: AnswerKind = .saved, rest: RestState? = nil, heard: String? = nil, over: Int64? = nil
  ) {
    rows.removeAll { $0.setKey == set.setKey && $0.exKey == set.exKey }
    tell(rest, answers: [Make.answer(set.id, kind)], heard: heard, over: over)
  }

  /// The button that the watch asks for now.
  func button() throws -> RestAsk { try XCTUnwrap(try said().restAsk) }

  /// What the watch says to the phone now.
  func said() throws -> WatchState {
    engine.connected()
    return try watchState(air.context)
  }

  // MARK: The eye

  var now: Int64 { clock.now() }
  var page: WatchFace { pages.page(now: now) }

  var set: SetFace? {
    if case .set(let face) = page { return face }
    return nil
  }

  var rest: RestFace? {
    if case .rest(let face) = page { return face }
    return nil
  }

  var over: RestOverFace? {
    if case .restOver(let face) = page { return face }
    return nil
  }

  var message: MessageFace? {
    if case .message(let face) = page { return face }
    return nil
  }

  var asks: Bool {
    if case .effort = page { return true }
    return false
  }

  // MARK: The finger

  func press(_ face: SetFace) {
    pages.done(
      shown: ShownSet(workout: face.workout, row: face.row, unit: face.unit), w: face.w, r: face.r, now: now)
  }

  /// Looks at the set for a second and taps Done with the numbers on the page.
  @discardableResult
  func log() throws -> WatchSet {
    _ = page
    clock.pass(1000)
    guard let face = set else { throw NoSetPage() }
    press(face)
    return try XCTUnwrap(engine.waitingSets.last)
  }

  /// Taps the orange line after a second.
  func endRest() {
    _ = page
    clock.pass(1000)
    _ = page
    pages.endRest(now: now)
  }
}

final class WatchPagesTests: XCTestCase {
  private let four = [Make.row("s1"), Make.row("s2"), Make.row("s3"), Make.row("s4")]
  private var noRest: [LinkRow] { four.map { $0.with { $0.rest = 0 } } }
  private var asking: [LinkRow] { four.map { $0.with { $0.askEffort = true } } }

  private func rest(_ start: Int64, _ seconds: Int64) -> RestState {
    RestState(startedAt: start, endsAt: start + seconds * 1000, next: "")
  }

  // MARK: Whole workouts

  // Scenarios: start and end of a workout; -15s and +15s; Rest over. Red when: a page has the wrong moment.
  func testAWholeWorkoutWithThePhoneNear() throws {
    let desk = try Desk([])
    desk.send(.nothingOpen)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")

    desk.rows = [
      Make.row("Set 1 of 2", ex: "Bench", askEffort: true).with { $0.last = "60 kg × 7" },
      Make.row("Set 2 of 2", ex: "Bench").with {
        $0.last = "60 kg × 6"
        $0.goal = "62.5 kg × 8"
      },
      Make.row("Set 1 of 1", ex: "Squat").with { $0.goal = "60 kg × 8" },
    ]
    desk.tell()
    XCTAssertEqual(desk.set?.isNew, false)
    let first = try desk.log()
    XCTAssertTrue(desk.asks)
    desk.clock.pass(500)
    desk.pages.effort(8)
    XCTAssertEqual(try desk.said().sets.first?.rpe, 8)
    desk.save(first, rest: rest(first.at, 90))
    XCTAssertEqual(desk.rest?.pill, .saved)
    XCTAssertEqual(desk.rest?.name, "Bench")
    XCTAssertEqual(desk.rest?.previous, "Previous workout 60 kg × 6")
    XCTAssertEqual(desk.rest?.line, "Next: 62.5 kg × 8")
    desk.clock.pass(2000)
    XCTAssertEqual(desk.rest?.pill, Pill.none)
    desk.clock.pass(88_000)
    XCTAssertEqual(desk.over?.goal, "62.5 kg × 8")
    XCTAssertEqual(desk.over?.name, "", "the same exercise goes on")
    desk.clock.pass(5000)
    XCTAssertEqual(desk.set?.row.setKey, "Set 2 of 2")

    let second = try desk.log()
    XCTAssertFalse(desk.asks)
    desk.save(second, rest: rest(second.at, 90))
    desk.clock.pass(90_000)
    XCTAssertEqual(desk.over?.name, "Squat")
    desk.clock.pass(5000)
    XCTAssertEqual(desk.set?.isNew, true)

    let third = try desk.log()
    desk.save(third, rest: rest(third.at, 90))
    XCTAssertEqual(desk.rest?.name, "All sets done")
    XCTAssertEqual(desk.rest?.status, "Tap Finish on your phone")
    XCTAssertEqual(desk.rest?.line, "End rest")
    desk.endRest()
    XCTAssertEqual(desk.message?.title, "Push day")
    XCTAssertEqual(desk.message?.blocks, ["All sets done. Tap Finish on your phone."])
    var closed = PhoneState.nothingOpen
    closed.ended = LinkEnded(id: Make.workout, how: "saved")
    desk.send(closed)
    XCTAssertEqual(desk.message?.title, "Workout saved")
    desk.clock.pass(4000)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")
  }

  // Scenario: the phone is away. Red when: a page stands in the way, a set is lost, or it says "Not saved".
  func testAWholeWorkoutWithThePhoneAway() throws {
    let desk = try Desk(four, near: false)
    for key in ["s1", "s2", "s3", "s4"] {
      XCTAssertEqual(desk.set?.row.setKey, key)
      try desk.log()
      XCTAssertEqual(desk.rest?.pill, .savedOnWatch)
      desk.clock.pass(2000)
      XCTAssertEqual(desk.rest?.pill, Pill.none)
      desk.clock.pass(88_000)
      XCTAssertNotNil(desk.over)
      desk.clock.pass(5000)
    }
    XCTAssertEqual(desk.message?.blocks, ["All sets done. Tap Finish on your phone."])
    XCTAssertEqual(try desk.said().sets.map { $0.setKey }, ["s1", "s2", "s3", "s4"])
  }

  // MARK: The rows of the table

  func testLockedComesBeforeAll() throws {
    let desk = try Desk(asking)
    try desk.log()
    var state = desk.state()
    state.workout = nil
    state.lock = LinkLock(title: "MettleUp Plus", text: "One. Two.")
    desk.send(state)
    XCTAssertEqual(desk.message?.title, "MettleUp Plus")
    XCTAssertEqual(desk.message?.blocks, ["One.", "Two."])
    XCTAssertEqual(desk.message?.ok, false)
  }

  func testTheEffortQuestionStaysFourSeconds() throws {
    let desk = try Desk(asking)
    try desk.log()
    guard case .effort(let face) = desk.page else { return XCTFail("no question") }
    XCTAssertEqual(face.line, "60 kg × 8")
    XCTAssertEqual(face.left, 1)
    XCTAssertEqual(desk.pages.nextChange(now: desk.now), desk.now + 4000)
    desk.clock.pass(3999)
    XCTAssertTrue(desk.asks)
    desk.clock.pass(1)
    XCTAssertNotNil(desk.rest)
    XCTAssertEqual(desk.engine.waitingSets.first?.rpe, nil)
  }

  // Red when: the question starts at the time of the save, which is read a moment after the tap: it then closes at once.
  func testTheEffortQuestionStaysOpenOnAClockThatRuns() throws {
    let desk = try Desk(asking)
    desk.clock.runs = 1
    try desk.log()
    XCTAssertTrue(desk.asks)
    desk.clock.pass(3000)
    XCTAssertTrue(desk.asks)
    desk.clock.pass(1000)
    XCTAssertFalse(desk.asks)
  }

  func testANoticeStaysUntilOK() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.tell(answers: [Make.answer(set.id, .unreadable)])
    XCTAssertEqual(desk.message?.blocks, ["Log this set on your phone: 60 kg × 8"])
    desk.clock.pass(3_600_000)
    XCTAssertEqual(desk.message?.title, "Not saved")
    desk.pages.ok()
    XCTAssertEqual(desk.set?.row.setKey, "s1")
  }

  // Red when: OK closes a notice that came after the page was drawn, or a double tap closes two pages.
  func testOKClosesOnlyWhatHeSaw() throws {
    let desk = try Desk(four, near: false)
    let first = try desk.log()
    desk.endRest()
    let second = try desk.log()
    desk.tell(answers: [Make.answer(first.id, .unreadable)])
    XCTAssertEqual(desk.message?.list, [])
    desk.clock.pass(1000)
    // The other answer arrives, and he taps before the page is drawn again.
    desk.tell(answers: [Make.answer(first.id, .unreadable), Make.answer(second.id, .kept)])
    desk.pages.ok()
    XCTAssertEqual(desk.message?.title, "Set not added")
    desk.pages.ok()
    XCTAssertEqual(desk.message?.title, "Set not added")
    desk.clock.pass(1000)
    desk.pages.ok()
    XCTAssertEqual(desk.engine.notices, [])
  }

  func testAPhoneAppThatIsTooOld() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.tell(answers: [Make.answer(set.id, .update)])
    XCTAssertEqual(desk.message?.title, "Update your phone app")
    desk.clock.pass(1000)
    _ = desk.page
    desk.pages.ok()
    XCTAssertNotNil(desk.rest)
    XCTAssertEqual(desk.engine.waitingSets, [set])
    try desk.restart()
    XCTAssertEqual(desk.message?.title, "Update your phone app")
  }

  func testAWorkoutWithNoExercise() throws {
    let desk = try Desk([])
    var state = desk.state()
    state.workout?.text = "Add an exercise to start"
    state.workout?.empty = true
    desk.send(state)
    XCTAssertEqual(desk.message?.title, "Push day")
    XCTAssertEqual(desk.message?.blocks, ["Add an exercise on your phone."])
    // Only warm-ups, all done: the phone's text counts none of them and says the same sentence.
    state.workout?.empty = nil
    desk.send(state)
    XCTAssertEqual(desk.message?.blocks, ["All sets done. Tap Finish on your phone."])
  }

  // Scenario: a hold with no time while the phone is away. Red when: a set that only the phone can log stops the watch,
  // is lost, or is passed over with the phone near.
  func testASetForThePhoneDoesNotStopTheWatch() throws {
    let hold = Make.row("p1", ex: "Plank", w: nil, r: nil).with {
      $0.wOn = false
      $0.rOn = false
    }
    let desk = try Desk([hold, Make.row("s1"), Make.row("s2")], near: false)
    XCTAssertEqual(desk.set?.row.setKey, "s1")
    desk.pages.tapReps()
    XCTAssertTrue(desk.pages.crown(steps: 1, now: desk.now))
    XCTAssertEqual(desk.set?.r, 9)
    try desk.log()
    XCTAssertEqual(desk.rest?.name, "ex-1")
    desk.clock.pass(90_000)
    XCTAssertNotNil(desk.over)
    desk.clock.pass(5000)
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    // The phone is near again: its set shows. Then away again.
    desk.pages.phoneNear = true
    XCTAssertEqual(desk.set?.row.setKey, "p1")
    desk.pages.phoneNear = false
    try desk.log()
    desk.endRest()
    let left = try XCTUnwrap(desk.set)
    XCTAssertEqual(left.row.setKey, "p1")
    XCTAssertEqual(LogRules.thirdLine(left).text, "Log this set on your phone")
    XCTAssertEqual(desk.engine.waitingSets.map { $0.setKey }, ["s1", "s2"])
  }

  func testThePhoneIsNotConnected() throws {
    let clock = TestClock()
    let disk = MemoryStorage()
    let engine = try WatchEngine(watch: "w", app: "1", storage: disk, transport: Wire(), clock: clock)
    let pages = try WatchPages(engine: engine, storage: disk, clock: clock)
    guard case .message(let away) = pages.page(now: clock.now()) else { return XCTFail("no message") }
    XCTAssertEqual(away.title, "Phone not connected")
    pages.phoneNear = true
    guard case .message(let near) = pages.page(now: clock.now()) else { return XCTFail("no message") }
    XCTAssertEqual(near.title, "Start a workout on your phone")
  }

  // MARK: Done

  // Scenario: Done saves the set that he saw. Red when: Done takes the row that is next at the tap.
  func testDoneSavesTheRowThatWasDrawn() throws {
    let desk = try Desk(Array(four.dropFirst()))
    let drawn = try XCTUnwrap(desk.set)
    XCTAssertEqual(drawn.row.setKey, "s2")
    desk.clock.pass(1000)
    desk.rows.removeFirst()
    desk.tell()
    desk.press(drawn)
    XCTAssertEqual(desk.engine.waitingSets.map { $0.setKey }, ["s2"])
  }

  // Scenario: a late second tap. Red when: Done works in the first second of a new set page.
  func testTheSecondTapOnSkipDoesNotLogTheNextSet() throws {
    try secondTap(nil)
  }

  func testTheSecondTapOnAnEffortNumberDoesNotLogTheNextSet() throws {
    try secondTap(8)
  }

  private func secondTap(_ rpe: Double?) throws {
    let desk = try Desk(asking.map { $0.with { $0.rest = 0 } })
    try desk.log()
    XCTAssertTrue(desk.asks)
    desk.clock.pass(500)
    desk.pages.effort(rpe)
    let next = try XCTUnwrap(desk.set)
    XCTAssertEqual(next.row.setKey, "s2")
    desk.press(next)
    desk.clock.pass(300)
    desk.press(next)
    XCTAssertEqual(desk.engine.waitingSets.map { $0.setKey }, ["s1"])
  }

  func testTheSecondTapOnOkDoesNotLogASet() throws {
    let desk = try Desk(noRest)
    let set = try desk.log()
    desk.tell(answers: [Make.answer(set.id, .unreadable)])
    XCTAssertNotNil(desk.message)
    desk.clock.pass(1000)
    desk.pages.ok()
    let next = try XCTUnwrap(desk.set)
    desk.clock.pass(300)
    desk.press(next)
    XCTAssertEqual(desk.engine.waitingSets, [])
  }

  func testDoneWorksAfterOneSecond() throws {
    let desk = try Desk(four)
    let face = try XCTUnwrap(desk.set)
    desk.clock.pass(999)
    desk.press(face)
    XCTAssertEqual(desk.engine.waitingSets, [])
    desk.clock.pass(1)
    desk.press(face)
    XCTAssertEqual(desk.engine.waitingSets.count, 1)
    // The same button again before the page is drawn again: one set.
    desk.press(face)
    desk.clock.pass(2000)
    desk.press(face)
    XCTAssertEqual(desk.engine.waitingSets.count, 1)
  }

  // SwiftUI may ask for a page more times than it draws it. Red when: a second call for the same moment gives another
  // page, starts the first second again, closes a notice, or sends or loses something.
  func testAskingForAPageManyTimesChangesNothing() throws {
    let desk = try Desk(four)
    let sent = desk.air.contextCount
    let face = desk.page
    for _ in 0..<5 { XCTAssertEqual(desk.page, face) }
    desk.clock.pass(500)
    for _ in 0..<5 { XCTAssertEqual(desk.page, face) }
    XCTAssertEqual(desk.air.contextCount, sent)
    XCTAssertEqual(desk.engine.waitingSets, [])
    // The first second counts from the first call, not from the last one.
    desk.clock.pass(500)
    desk.press(try XCTUnwrap(desk.set))
    XCTAssertEqual(desk.engine.waitingSets.count, 1)

    let resting = desk.page
    for _ in 0..<5 { XCTAssertEqual(desk.page, resting) }
    desk.clock.pass(1000)
    XCTAssertEqual(desk.rest?.lineWorks, true)

    desk.tell(answers: [Make.answer(try XCTUnwrap(desk.engine.waitingSets.first).id, .unreadable)])
    let notice = desk.page
    for _ in 0..<5 { XCTAssertEqual(desk.page, notice) }
    XCTAssertEqual(desk.engine.notices.count, 1)
  }

  // Scenario: Done cannot be written. Red when: the page says "Saved", a rest starts, or his number is gone.
  func testDoneCannotBeWritten() throws {
    let desk = try Desk(four, near: false)
    _ = desk.page
    desk.pages.tapWeight()
    desk.pages.crown(steps: 1, now: desk.now)
    desk.clock.pass(1000)
    let face = try XCTUnwrap(desk.set)
    desk.disk.isFull = true
    desk.press(face)
    XCTAssertEqual(desk.message?.title, "Not saved")
    XCTAssertEqual(desk.message?.blocks, ["Log this set on your phone: 62.5 kg × 8"])
    XCTAssertEqual(desk.engine.waitingSets, [])
    desk.disk.isFull = false
    desk.clock.pass(1000)
    desk.pages.ok()
    XCTAssertEqual(desk.set?.w, 62.5)
    XCTAssertEqual(try desk.log().w, 62.5)
  }

  func testNotSavedGoesWhenHeLogsItOnThePhone() throws {
    let desk = try Desk(four)
    _ = desk.page
    desk.clock.pass(1000)
    desk.disk.isFull = true
    desk.press(try XCTUnwrap(desk.set))
    desk.disk.isFull = false
    XCTAssertEqual(desk.message?.title, "Not saved")
    desk.rows.removeFirst()
    desk.tell()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
  }

  // Scenario: a set with no numbers. Red when: Done logs an empty box.
  func testDoneDoesNothingWithAnEmptyBox() throws {
    let desk = try Desk([Make.row("s1", w: nil, r: nil)])
    let face = try XCTUnwrap(desk.set)
    desk.clock.pass(1000)
    desk.press(face)
    XCTAssertEqual(desk.engine.waitingSets, [])
    XCTAssertNotNil(desk.set)
  }

  // MARK: Effort

  // Scenario: the wrist goes down during the effort question. Red when: the set waits for a timer that may stand still.
  func testTheWristGoesDownDuringTheEffortQuestion() throws {
    let desk = try Desk(asking)
    let set = try desk.log()
    XCTAssertEqual(try desk.said().sets, [])
    desk.clock.pass(1000)
    desk.pages.leaveScreen(now: desk.now)
    XCTAssertEqual(try watchState(desk.air.context).sets.map { $0.id }, [set.id])
    XCTAssertNil(try watchState(desk.air.context).sets.first?.rpe)
    XCTAssertNotNil(desk.rest)
  }

  // Scenario: a double tap on Done. Red when: the second tap answers "Skip", which stands where Done was.
  func testTheSecondTapOnDoneDoesNotAnswerTheEffortQuestion() throws {
    let desk = try Desk(asking)
    let set = try desk.log()
    XCTAssertTrue(desk.asks)
    desk.clock.pass(300)
    desk.pages.effort(nil)
    XCTAssertTrue(desk.asks)
    desk.clock.pass(199)
    desk.pages.effort(nil)
    XCTAssertTrue(desk.asks)
    XCTAssertEqual(try desk.said().sets, [])
    desk.clock.pass(1)
    desk.pages.effort(8)
    XCTAssertFalse(desk.asks)
    XCTAssertEqual(try desk.said().sets.map { $0.id }, [set.id])
    XCTAssertEqual(try desk.said().sets.first?.rpe, 8)
  }

  // Scenario: a double tap on an effort number. Red when: the second tap lands on −15s or +15s of the new rest page.
  func testTheSecondTapOnAnEffortNumberDoesNotChangeTheRest() throws {
    for isPlus in [false, true] {
      let desk = try Desk(asking)
      let set = try desk.log()
      desk.clock.pass(500)
      desk.pages.effort(8)
      XCTAssertEqual(desk.rest?.endsAt, set.at + 90_000)
      let tap = { isPlus ? desk.pages.plus15(now: desk.now) : desk.pages.minus15(now: desk.now) }
      desk.clock.pass(300)
      tap()
      desk.clock.pass(699)
      tap()
      XCTAssertEqual(desk.rest?.endsAt, set.at + 90_000)
      XCTAssertNil(try desk.said().restAsk)
      desk.clock.pass(1)
      tap()
      tap()
      XCTAssertEqual(desk.rest?.endsAt, set.at + (isPlus ? 120_000 : 60_000))
    }
  }

  // MARK: Numbers

  // Scenario: a number changes under his finger. Red when: Done saves a number that stood there for a moment only, or
  // his own turn of the crown makes him wait.
  func testDoneWaitsASecondAfterTheNumbersChanged() throws {
    var lb = Make.state([Make.row("s1")])
    lb.settings.unit = "lb"
    let changed = [Make.state([Make.row("s1", w: 70)]), Make.state([Make.row("s1", r: 5)]), lb]
    for state in changed {
      let desk = try Desk(four)
      _ = desk.page
      desk.clock.pass(5000)
      desk.send(state)
      let face = try XCTUnwrap(desk.set)
      desk.clock.pass(999)
      desk.press(face)
      XCTAssertEqual(desk.engine.waitingSets, [])
      desk.clock.pass(1)
      desk.press(face)
      let saved = try XCTUnwrap(desk.engine.waitingSets.first)
      XCTAssertEqual(saved.w, face.w)
      XCTAssertEqual(saved.r, face.r)
      XCTAssertEqual(saved.unit, face.unit)
    }

    let desk = try Desk(four)
    _ = desk.page
    desk.clock.pass(1000)
    XCTAssertTrue(desk.pages.crown(steps: 1, now: desk.now))
    desk.press(try XCTUnwrap(desk.set))
    XCTAssertEqual(desk.engine.waitingSets.first?.r, 9)
  }

  // Scenario: his number stays when the phone comes back. The whole order of section 5, point 7.
  func testHisNumberStaysWhenThePhoneComesBack() throws {
    let from = LinkFrom(setKey: "s1", w: "{w} kg × {r}", bare: nil)
    let empty = Make.row("s2", w: nil, r: nil).with { $0.from = from }
    let desk = try Desk([Make.row("s1", w: nil, r: nil), empty], near: false)
    _ = desk.page
    desk.pages.tapWeight()
    desk.pages.crown(steps: 24, now: desk.now)
    desk.pages.tapReps()
    desk.pages.crown(steps: 8, now: desk.now)
    let first = try desk.log()
    XCTAssertEqual(first.w, 60)
    XCTAssertEqual(first.r, 8)
    XCTAssertEqual(desk.rest?.line, "Next: 60 kg × 8")
    desk.endRest()
    XCTAssertEqual(desk.set?.w, 60)
    XCTAssertEqual(desk.set?.r, 8)
    XCTAssertEqual(desk.set?.row.last, "")
    desk.pages.tapWeight()
    XCTAssertTrue(desk.pages.crown(steps: 1, now: desk.now))
    // The phone is back: it has set 1, and it sends its numbers for set 2.
    desk.rows = [Make.row("s2", w: 60, r: 8)]
    desk.tell(answers: [Make.answer(first.id, .saved)])
    XCTAssertEqual(desk.set?.w, 62.5)
    XCTAssertEqual(desk.set?.r, 8)
    XCTAssertEqual(try desk.log().w, 62.5)
  }

  /// A row planned with 60 kg × 8 that follows the set `above`, as the phone sends it (R-1167, task B.21).
  private func planned(_ set: String, after above: String) throws -> LinkRow {
    let text = """
      {"setKey":"\(above)","w":"{w} kg × {r}","carry":{"w":60,"r":8,"goal":8,"target":60,
       "own":{"w":60,"goal":8,"least":7},"extra":2}}
      """
    let from = try LinkWire.read(LinkFrom.self, text: text)
    return Make.row(set).with {
      $0.goal = "60 kg × 8"
      $0.from = from
    }
  }

  // Scenario: the next set follows the weight that was used. Red when: the watch says 60 and Done saves 60.
  func testTheNextSetFollowsTheNumbersThatWereUsed() throws {
    let rows = [Make.row("s1"), try planned("s2", after: "s1"), try planned("s3", after: "s2")]
    let desk = try Desk(rows, near: false)
    _ = desk.page
    desk.pages.tapWeight()
    desk.pages.crown(steps: 1, now: desk.now)
    XCTAssertEqual(try desk.log().w, 62.5)
    XCTAssertEqual(desk.rest?.line, "Next: 62.5 kg × 8")
    desk.endRest()
    XCTAssertEqual(desk.set?.w, 62.5)
    XCTAssertEqual(desk.set?.r, 8)
    // The watch app ends and starts again: the set waits in its file, and the rule stands in the phone's message.
    try desk.restart()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    XCTAssertEqual(desk.set?.w, 62.5)
    let second = try desk.log()
    XCTAssertEqual(second.setKey, "s2")
    XCTAssertEqual(second.w, 62.5)
    XCTAssertEqual(second.r, 8)
    XCTAssertEqual(desk.rest?.line, "Next: 62.5 kg × 8")
  }

  // Scenario: still works: a set as planned. Red when: a set as planned changes the next one.
  func testASetAsPlannedChangesNothingOnTheNextOne() throws {
    let second = try planned("s2", after: "s1").with { $0.goal = "60 kg × 8 to 12" }
    let desk = try Desk([Make.row("s1"), second], near: false)
    _ = try desk.log()
    XCTAssertEqual(desk.rest?.line, "Next: 60 kg × 8 to 12")
    desk.endRest()
    XCTAssertEqual(desk.set?.w, 60)
    XCTAssertEqual(desk.set?.r, 8)
  }

  // Scenario: his own number for the next set stays. Red when: the reps go to 9, or the weight goes back to 60.
  func testHisOwnNumberForTheNextSetWins() throws {
    let desk = try Desk([Make.row("s1"), try planned("s2", after: "s1")], near: false)
    _ = desk.page
    desk.pages.tapWeight()
    desk.pages.crown(steps: -1, now: desk.now)
    let first = try desk.log()
    XCTAssertEqual(first.w, 57.5)
    desk.endRest()
    XCTAssertEqual(desk.set?.w, 57.5)
    desk.pages.tapReps()
    XCTAssertTrue(desk.pages.crown(steps: 2, now: desk.now))
    XCTAssertEqual(desk.set?.r, 10)
    // The phone is back, and its own rule asks for one rep more than the watch's short sum.
    desk.rows = [Make.row("s2", w: 57.5, r: 9)]
    desk.tell(answers: [Make.answer(first.id, .saved)])
    XCTAssertEqual(desk.set?.w, 57.5)
    XCTAssertEqual(desk.set?.r, 10)
    XCTAssertEqual(try desk.log().r, 10)
  }

  // Scenarios: the first turn after waking; one click for each value.
  func testTheCrown() throws {
    let desk = try Desk([Make.row("s1", r: 1)])
    XCTAssertEqual(desk.set?.picked, Box.none)
    desk.pages.woke(at: desk.now)
    desk.clock.pass(699)
    XCTAssertFalse(desk.pages.crown(steps: 1, now: desk.now))
    XCTAssertEqual(desk.set?.r, 1)
    desk.clock.pass(1)
    XCTAssertFalse(desk.pages.crown(steps: -1, now: desk.now), "at the limit there is no click")
    XCTAssertTrue(desk.pages.crown(steps: 2, now: desk.now))
    XCTAssertEqual(desk.set?.r, 3)
    XCTAssertEqual(desk.set?.picked, .reps)
  }

  // Red when: a tap that only wakes the screen logs a set, changes a rest or closes a page.
  func testNothingIsTappedJustAfterWaking() throws {
    let desk = try Desk(four)
    let face = try XCTUnwrap(desk.set)
    desk.clock.pass(5000)
    desk.pages.woke(at: desk.now)
    desk.press(face)
    desk.pages.tapWeight()
    XCTAssertEqual(desk.engine.waitingSets, [])
    XCTAssertEqual(desk.set?.picked, Box.none)
    desk.clock.pass(700)
    desk.press(face)
    let end = try XCTUnwrap(desk.rest?.endsAt)
    desk.clock.pass(5000)
    desk.pages.woke(at: desk.now)
    desk.pages.plus15(now: desk.now)
    desk.pages.endRest(now: desk.now)
    XCTAssertEqual(desk.rest?.endsAt, end)
  }

  // MARK: Rest

  // Scenario: the orange line ends the rest. Red when: "Rest over" comes in between, or it works in its first second.
  func testTheOrangeLineOpensTheBoxesAtOnce() throws {
    let desk = try Desk(four)
    try desk.log()
    XCTAssertEqual(desk.rest?.lineWorks, false)
    desk.pages.endRest(now: desk.now)
    XCTAssertNotNil(desk.rest)
    desk.clock.pass(1000)
    XCTAssertEqual(desk.rest?.lineWorks, true)
    desk.pages.endRest(now: desk.now)
    XCTAssertEqual(desk.set?.row.setKey, "s2")
  }

  // Scenario: the rest does not come back. Red when: the phone's old message opens the rest again.
  func testTheRestDoesNotComeBackAfterTheOrangeLine() throws {
    let desk = try Desk(four)
    let first = try desk.log()
    desk.save(first, rest: rest(first.at, 90))
    desk.endRest()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    // Written before the phone heard the button.
    desk.clock.pass(1000)
    desk.tell(rest(first.at, 90))
    XCTAssertNotNil(desk.set)
    desk.clock.pass(10_000)
    XCTAssertNotNil(desk.set)
    try desk.restart()
    XCTAssertNotNil(desk.set)
    // Now it has.
    desk.tell(heard: try desk.button().id, over: first.at)
    XCTAssertNotNil(desk.set)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Red when: the watch's own end is kept although the phone made the same rest longer, or two clocks that differ by
  // almost 2 seconds count two rests.
  func testSameStartThePhonesEndCounts() throws {
    for off: Int64 in [-1899, 900, 1899] {
      let desk = try Desk(four)
      let set = try desk.log()
      desk.save(set, rest: rest(set.at + off, 120))
      XCTAssertEqual(desk.rest?.startedAt, set.at)
      XCTAssertEqual(desk.rest?.endsAt, set.at + off + 120_000)
      desk.tell(rest(set.at + off, 135))
      XCTAssertEqual(desk.rest?.endsAt, set.at + off + 135_000)
    }
    // 1900 off is another rest: an older one does not count, a newer one does.
    let older = try Desk(four)
    let first = try older.log()
    older.save(first, rest: rest(first.at - 1900, 120))
    XCTAssertEqual(older.rest?.endsAt, first.at + 90_000)
    let newer = try Desk(four)
    let second = try newer.log()
    newer.save(second, rest: rest(second.at + 1900, 120))
    XCTAssertEqual(newer.rest?.startedAt, second.at + 1900)
  }

  func testAnOlderRestOfThePhoneNeverComesBack() throws {
    let desk = try Desk(four)
    // The phone's rest of ten minutes, ended by a tap; then a set with its own rest, ended by a tap.
    desk.tell(rest(desk.now, 600))
    desk.endRest()
    desk.clock.pass(5000)
    try desk.log()
    XCTAssertNotNil(desk.rest)
    desk.endRest()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    desk.clock.pass(20_000)
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    try desk.restart()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
  }

  // Red when: the phone's rest counts before the phone has heard his button, after some time, or never.
  func testThePhonesRestCountsWhenItHasHeardTheButton() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.plus15(now: desk.now)
    let first = try desk.button()
    desk.pages.plus15(now: desk.now)
    XCTAssertEqual(desk.rest?.endsAt, start + 120_000)
    desk.tell(rest(start, 60))
    // The phone has heard the first of the two taps.
    desk.tell(rest(start, 105), heard: first.id)
    desk.clock.pass(20_000)
    XCTAssertEqual(desk.rest?.endsAt, start + 120_000)
    // It has heard the second one too, and he made the rest shorter there.
    desk.tell(rest(start, 60), heard: try desk.button().id)
    XCTAssertEqual(desk.rest?.endsAt, start + 60_000)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Red when: his button for an old rest hides a newer rest of the phone.
  func testANewerRestOfThePhoneEndsTheButton() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    desk.endRest()
    desk.clock.pass(5000)
    desk.tell(rest(desk.now, 60))
    XCTAssertEqual(desk.rest?.endsAt, desk.now + 60_000)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: a message on its way does not end the rest.
  func testAMessageWithNoRestDoesNotEndTheRestOfASetOnItsWay() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.tell()
    XCTAssertNotNil(desk.rest)
    // The rest before this one is over: that says nothing about this one.
    desk.tell(over: set.at - 60_000)
    XCTAssertNotNil(desk.rest)
    // The phone has the set and he ended its rest there: now it counts.
    desk.save(set, over: set.at)
    XCTAssertEqual(desk.set?.row.setKey, "s2")
  }

  // Scenario: the iPhone app starts again during a rest. Red when: "no rest" of an app that knows of none ends the rest,
  // or takes his button away.
  func testTheIPhoneAppStartsAgainDuringARest() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.save(set, rest: rest(set.at, 90))
    XCTAssertNotNil(desk.rest)
    desk.clock.pass(20_000)
    desk.tell()
    XCTAssertEqual(desk.rest?.endsAt, set.at + 90_000)
    desk.pages.plus15(now: desk.now)
    desk.clock.pass(10_000)
    desk.tell()
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    XCTAssertEqual(try desk.button().startedAt, set.at)
    // The phone started that rest again.
    desk.tell(rest(set.at, 105), heard: try desk.button().id)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    XCTAssertNil(try desk.said().restAsk)
    desk.clock.pass(75_000)
    XCTAssertNotNil(desk.over)
  }

  // Scenario: +15s when the first end is already over on the phone. Red when: "this rest is over" from before the tap
  // was heard ends the longer rest.
  func testPlus15NearTheEndGoesOnWhenThePhonesRestIsOver() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.save(set, rest: rest(set.at, 90))
    _ = desk.page
    desk.clock.pass(89_000)
    desk.pages.plus15(now: desk.now)
    desk.clock.pass(1000)
    desk.tell(over: set.at)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    desk.clock.pass(5000)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    desk.tell(rest(set.at, 105), heard: try desk.button().id)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    desk.clock.pass(10_000)
    XCTAssertNotNil(desk.over)
  }

  // Scenario: the same set on both sides. Red when: watch and phone count two rests, so no button reaches the other side.
  func testTheSameSetOnBothSidesHasOneRest() throws {
    for kind: AnswerKind in [.already, .differs] {
      // No button waits: the phone's rest counts, and a later button names it.
      let desk = try Desk(four)
      let set = try desk.log()
      let there = set.at - 5000
      desk.save(set, kind, rest: rest(there, 90))
      if kind == .differs {
        _ = desk.page
        desk.clock.pass(1000)
        desk.pages.ok()
      }
      XCTAssertEqual(desk.rest?.startedAt, there)
      XCTAssertEqual(desk.rest?.endsAt, there + 90_000)
      desk.clock.pass(1000)
      desk.pages.plus15(now: desk.now)
      XCTAssertEqual(try desk.button().startedAt, there)
      XCTAssertEqual(try desk.button().endsAt, there + 105_000)
      // +15s on the phone reaches the watch.
      desk.tell(rest(there, 120), heard: try desk.button().id)
      XCTAssertEqual(desk.rest?.endsAt, there + 120_000)
    }
  }

  // The same, with +15s or the orange line before the answer.
  func testAButtonBeforeTheAnswerNamesThePhonesRest() throws {
    let plus = try Desk(four)
    let set = try plus.log()
    let there = set.at - 5000
    _ = plus.page
    plus.clock.pass(1000)
    plus.pages.plus15(now: plus.now)
    let old = try plus.button()
    // The phone knows no rest with that start; it may even say that the old button is settled.
    plus.save(set, .already, rest: rest(there, 90), heard: old.id)
    let new = try plus.button()
    XCTAssertNotEqual(new.id, old.id)
    XCTAssertEqual(new.startedAt, there)
    XCTAssertEqual(new.endsAt, set.at + 105_000)
    XCTAssertEqual(plus.rest?.endsAt, set.at + 105_000)
    plus.tell(rest(there, 110), heard: new.id)
    XCTAssertEqual(plus.rest?.endsAt, there + 110_000)
    XCTAssertNil(try plus.said().restAsk)

    let end = try Desk(four)
    let other = try end.log()
    end.endRest()
    end.save(other, .already, rest: rest(other.at - 5000, 90))
    XCTAssertEqual(end.set?.row.setKey, "s2")
    XCTAssertEqual(try end.button().startedAt, other.at - 5000)
    XCTAssertEqual(try end.button().endsAt, try end.button().at)
  }

  // Scenario: -15s and +15s reach the phone. Red when: a page drawn after the engine has the message and before the
  // pages use it drops the waiting button ("heard"), so that nothing is left to name the phone's rest ("already").
  func testAPageBetweenAMessageAndItsUseKeepsTheButton() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    let there = set.at - 5000
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.plus15(now: desk.now)
    let old = try desk.button()

    desk.rows.removeFirst()
    let message = desk.state(rest(there, 90), answers: [Make.answer(set.id, .already)], heard: old.id)
    let answered = desk.arrive(message)
    XCTAssertEqual(answered.map { $0.set.id }, [set.id])
    let state = desk.engine.state
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    XCTAssertEqual(try desk.button(), old, "the page in between drops nothing")

    desk.pages.received(answered, state: state, now: desk.now)
    let new = try desk.button()
    XCTAssertNotEqual(new.id, old.id)
    XCTAssertEqual(new.startedAt, there)
    XCTAssertEqual(new.endsAt, set.at + 105_000)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
  }

  // Red when: an older state that is handed in late takes the place of the newer one.
  func testAnOlderStateThatComesLateChangesNothing() throws {
    let desk = try Desk(four)
    let first = desk.arrive(desk.state())
    let open = desk.engine.state
    let last = desk.arrive(.nothingOpen)
    let closed = desk.engine.state
    desk.pages.received(last, state: closed, now: desk.now)
    desk.pages.received(first, state: open, now: desk.now)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")
  }

  // Scenario: the rest does not come back, "a phone that comes back ... ends its rest too". Red when: the ask is sent
  // one time only, or for ever.
  func testTheButtonIsSentUntilThePhoneHasHeardIt() throws {
    let desk = try Desk(four, near: false)
    let set = try desk.log()
    desk.endRest()
    let tap = desk.now
    desk.clock.pass(120_000)
    XCTAssertNotNil(desk.set)
    let ask = try XCTUnwrap(try desk.said().restAsk)
    XCTAssertEqual(ask.startedAt, set.at)
    XCTAssertEqual(ask.endsAt, tap)
    try desk.restart()
    XCTAssertEqual(try desk.said().restAsk, ask, "the same button after a new start")
    // The answer to the set says nothing about the button.
    desk.save(set, rest: rest(set.at, 90))
    XCTAssertNotNil(desk.set)
    XCTAssertEqual(try desk.said().restAsk, ask)
    desk.tell(heard: ask.id, over: set.at)
    XCTAssertNil(try desk.said().restAsk)
    XCTAssertNotNil(desk.set)
  }

  // Scenario: -15s and +15s reach the phone. Red when: the phone's end from before the tap takes the 30 seconds away.
  func testPlus15TwoTimes() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.save(set, rest: rest(set.at, 90))
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.plus15(now: desk.now)
    desk.pages.plus15(now: desk.now)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    XCTAssertEqual(try desk.said().restAsk?.endsAt, set.at + 120_000)
    desk.clock.pass(4000)
    desk.tell(rest(set.at, 90))
    desk.tell(rest(set.at, 105))
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    desk.tell(rest(set.at, 120), heard: try desk.button().id)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: start and end of a workout, "also in the middle of a rest".
  func testAFinishedWorkoutEndsTheRest() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.plus15(now: desk.now)
    XCTAssertNotNil(try desk.said().restAsk)
    var closed = PhoneState.nothingOpen
    closed.ended = LinkEnded(id: Make.workout, how: "saved")
    closed.answers = [Make.answer(set.id, .saved)]
    desk.send(closed)
    XCTAssertEqual(desk.message?.title, "Workout saved")
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: the watch app ends during a rest. Red when: the own rest or his +15s is only in memory.
  func testTheRestIsThereAfterANewStart() throws {
    let desk = try Desk(four, near: false)
    let set = try desk.log()
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.plus15(now: desk.now)
    desk.clock.pass(20_000)
    try desk.restart()
    XCTAssertEqual(desk.rest?.startedAt, set.at)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 105_000)
    desk.clock.pass(200_000)
    try desk.restart()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
  }

  // Scenario: -15s near the end. Red when: the end goes before now or before the start: Apple's countdown would crash.
  func testMinus15NeverGoesUnderOneSecond() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 5))
    _ = desk.page
    desk.clock.pass(1000)
    desk.pages.minus15(now: desk.now)
    desk.pages.minus15(now: desk.now)
    let face = try XCTUnwrap(desk.rest)
    XCTAssertEqual(face.endsAt, start + 2000)
    XCTAssertLessThan(face.startedAt, face.endsAt)
    desk.clock.pass(1000)
    XCTAssertNotNil(desk.over)
  }

  // Scenario: Rest over. Red when: it also shows after a tap or after an end on the phone.
  func testRestOverOnlyWhenTheRestRanOut() throws {
    let ran = try Desk(four)
    ran.tell(rest(ran.now, 90))
    ran.clock.pass(90_000)
    XCTAssertEqual(ran.over?.left, 1)
    ran.tell()
    XCTAssertNotNil(ran.over, "the phone says it a moment later")
    ran.clock.pass(5000)
    XCTAssertNotNil(ran.set)

    let early = try Desk(four)
    let begun = early.now
    early.tell(rest(begun, 90))
    early.clock.pass(89_500)
    early.tell(over: begun)
    XCTAssertNotNil(early.over, "the phone's clock is half a second ahead")

    let onThePhone = try Desk(four)
    let start = onThePhone.now
    onThePhone.tell(rest(start, 90))
    onThePhone.clock.pass(30_000)
    onThePhone.tell(over: start)
    XCTAssertNotNil(onThePhone.set)

    let byHisTap = try Desk(four)
    let tapped = byHisTap.now
    byHisTap.tell(rest(tapped, 90))
    byHisTap.endRest()
    XCTAssertNotNil(byHisTap.set)
    byHisTap.clock.pass(3000)
    byHisTap.tell(heard: try byHisTap.button().id, over: tapped)
    XCTAssertNotNil(byHisTap.set)
  }

  // Scenario: Rest over on the dim screen. Red when: only full minutes are drawn.
  func testTheDimMomentsHoldTheEndOfTheRest() throws {
    let desk = try Desk(four)
    XCTAssertEqual(desk.pages.dimMoments(now: desk.now), [])
    let start = desk.now
    desk.tell(rest(start, 150))
    let moments = desk.pages.dimMoments(now: desk.now)
    XCTAssertEqual(Array(moments.suffix(2)), [start + 150_000, start + 155_000])
    let minutes = moments.dropLast(2)
    XCTAssertTrue(minutes.count == 2 || minutes.count == 3)
    for minute in minutes {
      XCTAssertEqual(minute % 60_000, 0)
      XCTAssertGreaterThan(minute, start)
    }
    desk.clock.pass(151_000)
    XCTAssertEqual(desk.pages.dimMoments(now: desk.now), [start + 155_000])
  }

  // MARK: "Saved" with no rest

  // Scenario: Done with no rest after it.
  func testSavedShowsForTwoSecondsWithNoRest() throws {
    let desk = try Desk(noRest)
    let set = try desk.log()
    XCTAssertEqual(desk.set?.row.setKey, "s2")
    XCTAssertNil(desk.set?.saved, "the phone has not answered yet")
    desk.save(set)
    XCTAssertEqual(desk.set?.saved, .phone)
    desk.clock.pass(1999)
    XCTAssertEqual(desk.set?.saved, .phone)
    desk.clock.pass(1)
    XCTAssertNil(desk.set?.saved)

    // With a rest, the pill of the rest page says it.
    let resting = try Desk(four)
    let other = try resting.log()
    resting.endRest()
    resting.save(other)
    XCTAssertNotNil(resting.set)
    XCTAssertNil(resting.set?.saved)
  }

  func testSavedNeverShowsAfterNotSaved() throws {
    let desk = try Desk(noRest, near: false)
    try desk.log()
    XCTAssertEqual(desk.set?.saved, .watch)
    desk.clock.pass(1000)
    let face = try XCTUnwrap(desk.set)
    desk.disk.isFull = true
    desk.press(face)
    desk.disk.isFull = false
    XCTAssertEqual(desk.message?.title, "Not saved")
    desk.clock.pass(1000)
    desk.pages.ok()
    XCTAssertNotNil(desk.set)
    XCTAssertNil(desk.set?.saved)
  }

  func testSavedOnTheWatchWhenThePhoneIsAway() throws {
    let desk = try Desk(asking.map { $0.with { $0.rest = 0 } }, near: false)
    try desk.log()
    desk.clock.pass(3000)
    desk.pages.effort(9)
    // It counts from the moment the question closed: the question alone takes up to 4 seconds.
    XCTAssertEqual(desk.set?.saved, .watch)
    desk.clock.pass(2000)
    XCTAssertNil(desk.set?.saved)
  }

  // MARK: "Workout saved"

  func testWorkoutSavedShowsForFourSeconds() throws {
    let desk = try Desk(four)
    var closed = PhoneState.nothingOpen
    closed.ended = LinkEnded(id: Make.workout, how: "saved")
    desk.send(closed)
    desk.clock.pass(3999)
    XCTAssertEqual(desk.message?.title, "Workout saved")
    desk.clock.pass(1)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")

    let thrown = try Desk(four)
    closed.ended = LinkEnded(id: Make.workout, how: "discarded")
    thrown.send(closed)
    XCTAssertEqual(thrown.message?.title, "Start a workout on your phone")
  }

  func testWorkoutSavedDoesNotShowAfterANewStart() throws {
    let desk = try Desk(four)
    var closed = PhoneState.nothingOpen
    closed.ended = LinkEnded(id: Make.workout, how: "saved")
    desk.send(closed)
    try desk.restart()
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")
    desk.send(closed)
    XCTAssertEqual(desk.message?.title, "Start a workout on your phone")
  }
}
