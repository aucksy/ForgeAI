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
    seq += 1
    var new = state
    new.seq = seq
    new.link = "phone-1"
    guard let message = try? LinkWire.pack(new) else { return XCTFail("a state that cannot be packed") }
    pages.received(engine.receive(message, fresh: true), now: now)
  }

  func state(_ rest: RestState? = nil, answers: [SetAnswer] = []) -> PhoneState {
    var state = Make.state(rows, answers: answers)
    state.rest = rest
    return state
  }

  func tell(_ rest: RestState? = nil, answers: [SetAnswer] = []) {
    send(state(rest, answers: answers))
  }

  /// The phone ticked this set and answers "saved".
  func save(_ set: WatchSet, rest: RestState? = nil) {
    rows.removeAll { $0.setKey == set.setKey && $0.exKey == set.exKey }
    tell(rest, answers: [Make.answer(set.id, .saved)])
  }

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
    XCTAssertEqual(desk.message?.title, "Set waiting on phone")
    desk.pages.ok()
    XCTAssertEqual(desk.message?.title, "Set waiting on phone")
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
    desk.send(state)
    XCTAssertEqual(desk.message?.title, "Push day")
    XCTAssertEqual(desk.message?.blocks, ["Add an exercise on your phone."])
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

  // MARK: Numbers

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
  }

  // Red when: the watch's own end is kept although the phone made the same rest longer.
  func testSameStartThePhonesEndCounts() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.save(set, rest: rest(set.at + 900, 120))
    XCTAssertEqual(desk.rest?.endsAt, set.at + 900 + 120_000)
    desk.tell(rest(set.at + 900, 135))
    XCTAssertEqual(desk.rest?.endsAt, set.at + 900 + 135_000)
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

  // Red when: the phone's change is lost for good, or it takes his button away at once.
  func testAChangeOnThePhoneRightAfterHisTapCountsAfterThreeSeconds() throws {
    let desk = try Desk(four)
    let start = desk.now
    desk.tell(rest(start, 90))
    XCTAssertNotNil(desk.rest)
    desk.pages.plus15(now: desk.now)
    XCTAssertEqual(desk.rest?.endsAt, start + 105_000)
    desk.clock.pass(1000)
    desk.tell(rest(start, 60))
    XCTAssertEqual(desk.rest?.endsAt, start + 105_000)
    XCTAssertEqual(desk.pages.nextChange(now: desk.now), start + 3000)
    desk.clock.pass(2000)
    XCTAssertEqual(desk.rest?.endsAt, start + 60_000)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: a message on its way does not end the rest.
  func testAMessageWithNoRestDoesNotEndTheRestOfASetOnItsWay() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.tell()
    XCTAssertNotNil(desk.rest)
    // The phone has the set and has no rest: now it counts.
    desk.save(set)
    XCTAssertEqual(desk.set?.row.setKey, "s2")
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
    desk.save(set)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: -15s and +15s reach the phone. Red when: the phone's end from before the tap takes the 30 seconds away.
  func testPlus15TwoTimes() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    desk.save(set, rest: rest(set.at, 90))
    _ = desk.page
    desk.pages.plus15(now: desk.now)
    desk.pages.plus15(now: desk.now)
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    XCTAssertEqual(try desk.said().restAsk?.endsAt, set.at + 120_000)
    desk.clock.pass(4000)
    desk.tell(rest(set.at, 90))
    desk.tell(rest(set.at, 105))
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    desk.tell(rest(set.at, 120))
    XCTAssertEqual(desk.rest?.endsAt, set.at + 120_000)
    XCTAssertNil(try desk.said().restAsk)
  }

  // Scenario: start and end of a workout, "also in the middle of a rest".
  func testAFinishedWorkoutEndsTheRest() throws {
    let desk = try Desk(four)
    let set = try desk.log()
    _ = desk.page
    desk.pages.plus15(now: desk.now)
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
    desk.pages.minus15(now: desk.now)
    desk.pages.minus15(now: desk.now)
    let face = try XCTUnwrap(desk.rest)
    XCTAssertEqual(face.endsAt, start + 1000)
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
    early.tell(rest(early.now, 90))
    early.clock.pass(89_500)
    early.tell()
    XCTAssertNotNil(early.over, "the phone's clock is half a second ahead")

    let onThePhone = try Desk(four)
    onThePhone.tell(rest(onThePhone.now, 90))
    onThePhone.clock.pass(30_000)
    onThePhone.tell()
    XCTAssertNotNil(onThePhone.set)

    let byHisTap = try Desk(four)
    byHisTap.tell(rest(byHisTap.now, 90))
    byHisTap.endRest()
    XCTAssertNotNil(byHisTap.set)
    byHisTap.clock.pass(3000)
    byHisTap.tell()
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
