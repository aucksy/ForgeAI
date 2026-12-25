import Foundation
import XCTest

@testable import WatchLink

/// A watch with its disk; the test writes the phone's messages itself.
private final class Wrist {
  let clock = TestClock()
  let disk = MemoryStorage()
  let air = Wire()
  private(set) var engine: WatchEngine
  private var seq: Int64 = 0

  init(_ rows: [LinkRow]) throws {
    engine = try WatchEngine(watch: "watch-1", app: "1", storage: disk, transport: air, clock: clock)
    tell(Make.state(rows))
  }

  func restart() throws {
    engine = try WatchEngine(watch: "watch-1", app: "1", storage: disk, transport: air, clock: clock)
  }

  @discardableResult
  func tell(_ state: PhoneState) -> [AnsweredSet] {
    seq += 1
    var new = state
    new.seq = seq
    guard let message = try? LinkWire.pack(new) else { return [] }
    return engine.receive(message, fresh: true)
  }

  func log() throws -> WatchSet {
    let shown = try XCTUnwrap(engine.shown)
    return try engine.done(shown, w: shown.row.w, r: shown.row.r)
  }
}

final class NoticesTests: XCTestCase {
  private let rows = [
    Make.row("s1", w: 60).with { $0.label = "Bench Press, set 1" },
    Make.row("s2", w: 62.5).with { $0.label = "Bench Press, set 2" },
    Make.row("s3", w: 65).with { $0.label = "Bench Press, set 3" },
  ]

  private var closed: PhoneState { .nothingOpen }

  private func answers(_ sets: [WatchSet], _ kind: AnswerKind, in state: PhoneState) -> PhoneState {
    var new = state
    new.link = "phone-1"
    new.answers = sets.map { Make.answer($0.id, kind) }
    return new
  }

  // Scenario: the app ends while a notice waits. Red when: the notice is only in memory.
  func testTheNoticeIsThereAfterANewStart() throws {
    let wrist = try Wrist(rows)
    let set = try wrist.log()
    wrist.tell(answers([set], .noWorkout, in: closed))
    XCTAssertEqual(wrist.engine.waitingSets, [])
    try wrist.restart()
    let page = try XCTUnwrap(NoticePage.first(of: wrist.engine.notices))
    XCTAssertEqual(page.face.title, "Not saved")
    XCTAssertEqual(page.face.blocks, ["This workout is no longer on your phone. Your set was 60 kg × 8."])
    XCTAssertTrue(page.face.ok)
  }

  // Scenario: the notice cannot be written. Red when: the set leaves the outbox although nobody was told: it is lost.
  func testAFullDiskKeepsTheSetInTheOutbox() throws {
    let wrist = try Wrist(rows)
    let set = try wrist.log()
    // The state is written, the notice is not.
    wrist.disk.writesLeft = 1
    XCTAssertEqual(wrist.tell(answers([set], .noWorkout, in: closed)), [])
    XCTAssertEqual(wrist.engine.waitingSets, [set])
    XCTAssertEqual(wrist.engine.notices, [])
    // The notice is written, the outbox is not: the set is here two times, never zero times.
    wrist.disk.writesLeft = 2
    wrist.tell(answers([set], .noWorkout, in: closed))
    XCTAssertEqual(wrist.engine.waitingSets, [set])
    XCTAssertEqual(wrist.engine.notices.count, 1)
    wrist.disk.writesLeft = Int.max
    wrist.tell(answers([set], .noWorkout, in: closed))
    XCTAssertEqual(wrist.engine.waitingSets, [])
    XCTAssertEqual(wrist.engine.notices.map { $0.id }, [set.id], "the same answer again is one notice")
  }

  func testTheSameAnswerTwoTimesIsOneNotice() throws {
    let wrist = try Wrist(rows)
    let set = try wrist.log()
    let message = answers([set], .unreadable, in: Make.state(rows))
    wrist.tell(message)
    wrist.tell(message)
    XCTAssertEqual(wrist.engine.notices.count, 1)
  }

  // Red when: OK closes all notices, or comes back after a start.
  func testOKTakesAwayOne() throws {
    let wrist = try Wrist(rows)
    let sets = [try wrist.log(), try wrist.log()]
    wrist.tell(answers(sets, .noWorkout, in: closed))
    wrist.engine.noticeSeen(id: sets[0].id)
    XCTAssertEqual(wrist.engine.notices.map { $0.id }, [sets[1].id])
    try wrist.restart()
    XCTAssertEqual(wrist.engine.notices.map { $0.id }, [sets[1].id])
  }

  func testSavedAlreadyAndUpdateMakeNone() throws {
    let wrist = try Wrist(rows)
    for kind in [AnswerKind.saved, .already, .update, AnswerKind(rawValue: "moved")] {
      let set = try wrist.log()
      wrist.tell(answers([set], kind, in: Make.state(rows)))
      XCTAssertEqual(wrist.engine.notices, [], kind.rawValue)
    }
  }

  // Scenario: three sets of one deleted workout. Red when: he must tap OK three times, or a set is not named.
  func testThreeSetsOfOneDeletedWorkoutAreOnePage() throws {
    let wrist = try Wrist(rows)
    let sets = [try wrist.log(), try wrist.log(), try wrist.log()]
    wrist.tell(answers(sets, .noWorkout, in: closed))
    let page = try XCTUnwrap(NoticePage.first(of: wrist.engine.notices))
    XCTAssertEqual(page.ids, sets.map { $0.id })
    XCTAssertEqual(page.face.title, "3 sets not saved")
    XCTAssertEqual(page.face.blocks, ["This workout is no longer on your phone. These were your sets:"])
    XCTAssertEqual(
      page.face.list,
      ["Bench Press, set 1: 60 kg × 8", "Bench Press, set 2: 62.5 kg × 8", "Bench Press, set 3: 65 kg × 8"])
    for id in page.ids { wrist.engine.noticeSeen(id: id) }
    XCTAssertNil(NoticePage.first(of: wrist.engine.notices))
  }

  // Red when: sets of two kinds or two workouts stand on one page with one wrong sentence.
  func testOtherKindsAndOtherWorkoutsHaveTheirOwnPage() {
    func notice(_ id: String, _ kind: AnswerKind, workout: Int64 = 1) -> Notice {
      var set = Make.set(id)
      set.workout = workout
      return Notice(set: set, answer: Make.answer(id, kind), why: nil)
    }
    let all = [notice("a", .noWorkout), notice("b", .unreadable), notice("c", .noWorkout, workout: 2), notice("d", .noWorkout)]
    XCTAssertEqual(NoticePage.first(of: all)?.ids, ["a", "d"])
    XCTAssertEqual(NoticePage.first(of: [all[1]])?.face.blocks, ["Log this set on your phone: 60 kg × 8"])
  }

  // Scenario: the phone needs the weight. Red when: it says that the set was removed.
  func testKeptSaysFinishedRemovedOrWeight() throws {
    let wrist = try Wrist([rows[0].with { $0.w = nil }] + rows.dropFirst())
    let set = try wrist.log()
    XCTAssertNil(set.w)
    let answer = [Make.answer(set.id, .kept)]
    func page(_ state: PhoneState, _ set: WatchSet) -> MessageFace? {
      NoticePage.first(of: Notice.made(by: state, waiting: [set]))?.face
    }
    XCTAssertEqual(page(Make.state(rows, answers: answer), set)?.title, "Weight needed")
    XCTAssertEqual(
      page(Make.state(rows, answers: answer), set)?.blocks, ["This set needs a weight. Add it on your phone."])
    let without = Make.state(Array(rows.dropFirst()), answers: answer)
    XCTAssertEqual(
      page(without, set)?.blocks, ["You deleted this set on your phone. Open your phone to add it back."])
    var heavy = set
    heavy.w = 60
    XCTAssertEqual(page(without, heavy)?.title, "Set not added", "a deleted row does not wait")
    let two = [set, heavy].enumerated().map { index, one in
      Notice(set: one, answer: Make.answer("\(index)", .kept), why: .removed)
    }
    XCTAssertEqual(NoticePage.first(of: two)?.face.title, "2 sets not added")
    XCTAssertEqual(page(answers([set], .kept, in: closed), set)?.title, "Set waiting on phone")
    XCTAssertEqual(
      page(answers([set], .kept, in: closed), set)?.blocks,
      ["You finished this workout. Open your phone to add Bench Press, set 1."])
  }

  func testAlreadyLoggedHasThePhonesNumbers() {
    var answer = Make.answer("a", .differs)
    answer.w = 57.5
    answer.r = 6
    let page = NoticePage.first(of: [Notice(set: Make.set("a"), answer: answer, why: nil)])
    XCTAssertEqual(page?.face.title, "Already logged")
    XCTAssertEqual(page?.face.blocks, ["You logged this set on your phone. It stays at 57.5 kg × 6."])
  }

  // Scenario: he logs the set on the phone after all.
  func testNotSavedGoesWhenThePhoneHasTheSet() {
    let failed = NotSaved(shown: ShownSet(workout: Make.workout, row: rows[0], unit: "kg"), w: 62.5, r: 8)
    XCTAssertEqual(failed.page.blocks, ["Log this set on your phone: 62.5 kg × 8"])
    XCTAssertFalse(failed.isLogged(in: Make.state(rows)))
    XCTAssertTrue(failed.isLogged(in: Make.state(Array(rows.dropFirst()))))
  }

  // Red when: a workout that closed counts as "logged": the set is then lost and the page is gone.
  func testNotSavedStaysWhenTheWorkoutCloses() {
    let failed = NotSaved(shown: ShownSet(workout: Make.workout, row: rows[0], unit: "kg"), w: 62.5, r: 8)
    XCTAssertFalse(failed.isLogged(in: closed))
    XCTAssertFalse(failed.isLogged(in: Make.state([], workout: 5)))
    XCTAssertFalse(failed.isLogged(in: nil))
  }
}
