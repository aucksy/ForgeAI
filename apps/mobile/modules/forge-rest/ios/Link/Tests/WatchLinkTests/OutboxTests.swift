import Foundation
import XCTest

@testable import WatchLink

/// On real files, each test in its own folder.
final class OutboxTests: XCTestCase {
  private func log(_ box: inout Outbox, _ key: String, at: Int64 = 100, asking: Bool = false) throws -> WatchSet {
    try box.freeze(
      row: Make.row(key), workout: Make.workout, w: 62.5, r: 8, unit: "kg", at: at, askingEffort: asking
    )
  }

  // Scenario: Done is saved before it is sent. Red when: `freeze` does not write, or a restart makes a new id.
  func testDoneIsSavedBeforeItIsSent() throws {
    let folder = freshFolder(self)
    var box = try Outbox(storage: LinkFolder(folder: folder))
    let set = try log(&box, "s1")
    let again = try Outbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(again.waiting().sets, [set])
    XCTAssertEqual(set.w, 62.5)
    XCTAssertEqual(set.r, 8)
    XCTAssertEqual(set.at, 100)
  }

  // Red when: `freeze` hides a failed write, or keeps the set in memory after one.
  func testAFailedWriteIsNotCalledSaved() throws {
    let folder = freshFolder(self)
    var box = try Outbox(storage: LinkFolder(folder: folder))
    try FileManager.default.removeItem(at: folder)
    XCTAssertThrowsError(try log(&box, "s1"))
    XCTAssertEqual(box.sets, [])
  }

  // Scenario: a phone tick during the effort question does not move the set. Red when: `setEffort` writes to the
  // newest set, or to the row on the screen, instead of the set with this id.
  func testEffortGoesToTheFrozenSet() throws {
    var box = try Outbox(storage: LinkFolder(folder: freshFolder(self)))
    let first = try log(&box, "s1")
    let second = try log(&box, "s2", asking: true)
    XCTAssertEqual(box.waiting().sets.map { $0.id }, [first.id])
    XCTAssertTrue(try box.setEffort(id: second.id, rpe: 8.5))
    XCTAssertEqual(box.waiting().sets.map { $0.setKey }, ["s1", "s2"])
    XCTAssertEqual(box.waiting().sets.map { $0.rpe }, [nil, 8.5])
  }

  // Scenario: the app ends during the effort question. Red when: the open question is stored, or the set is written
  // only after the answer.
  func testTheAppEndsDuringTheEffortQuestion() throws {
    let folder = freshFolder(self)
    var box = try Outbox(storage: LinkFolder(folder: folder))
    let set = try log(&box, "s1", asking: true)
    XCTAssertEqual(box.waiting().sets, [])
    let again = try Outbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(again.waiting().sets, [set])
    XCTAssertNil(again.waiting().sets.first?.rpe)
  }

  // Red when: an effort changes a set that may already be on its way.
  func testALateEffortChangesNothing() throws {
    var box = try Outbox(storage: LinkFolder(folder: freshFolder(self)))
    let set = try log(&box, "s1", asking: true)
    XCTAssertTrue(try box.setEffort(id: set.id, rpe: nil))
    XCTAssertFalse(try box.setEffort(id: set.id, rpe: 9))
    XCTAssertEqual(box.sets, [set])
  }

  // Scenario: more than 100 sets wait. Red when: the limit, the order or the count of the rest changes.
  func testMoreThan100SetsWait() throws {
    let storage = MemoryStorage()
    var box = try Outbox(storage: storage)
    for number in 1...130 { _ = try log(&box, "s\(number)") }
    let part = box.waiting(max: 100)
    XCTAssertEqual(part.sets.count, 100)
    XCTAssertEqual(part.sets.first?.setKey, "s1")
    XCTAssertEqual(part.more, 30)
    _ = try box.answer(part.sets.map { Make.answer($0.id, .saved) })
    XCTAssertEqual(box.waiting(max: 100).sets.map { $0.setKey }, (101...130).map { "s\($0)" })
    XCTAssertEqual(box.waiting(max: 100).more, 0)
  }

  // Red when: `isFinal` leaves out a final answer, or the removal is not written.
  func testEveryFinalAnswerRemovesItsSetAlsoOnTheDisk() throws {
    let kinds: [AnswerKind] = [.saved, .already, .differs, .kept, .noWorkout, .unreadable]
    for kind in kinds {
      let folder = freshFolder(self)
      var box = try Outbox(storage: LinkFolder(folder: folder))
      let set = try log(&box, "s1")
      let other = try log(&box, "s2")
      let answered = try box.answer([Make.answer(set.id, kind)])
      // The set comes back with its numbers, for the words "Not saved: 62.5 kg × 8".
      XCTAssertEqual(answered, [AnsweredSet(set: set, answer: Make.answer(set.id, kind))])
      XCTAssertEqual(try Outbox(storage: LinkFolder(folder: folder)).sets, [other], kind.rawValue)
    }
  }

  // Got it does not remove a set. Red when: anything but a final answer removes one.
  func testGotItAndUpdateAndUnknownKindsKeepTheSet() throws {
    var box = try Outbox(storage: LinkFolder(folder: freshFolder(self)))
    let set = try log(&box, "s1")
    XCTAssertEqual(try box.answer([]), [])
    _ = try box.answer([Make.answer(set.id, .update)])
    _ = try box.answer([Make.answer(set.id, AnswerKind(rawValue: "gotIt"))])
    _ = try box.answer([Make.answer("another id", .saved)])
    XCTAssertEqual(box.sets, [set])
  }

  // Red when: a double tap on Done makes a second set for the same row.
  func testADoubleTapIsOneSet() throws {
    var box = try Outbox(storage: LinkFolder(folder: freshFolder(self)))
    let first = try log(&box, "s1", at: 100)
    let second = try log(&box, "s1", at: 200)
    XCTAssertEqual(first, second)
    XCTAssertEqual(box.sets.count, 1)
  }

  // Red when: the outbox counter starts again after the outbox was empty or the app started again.
  func testTheOrderNumberGoesOn() throws {
    let folder = freshFolder(self)
    var box = try Outbox(storage: LinkFolder(folder: folder))
    let first = try log(&box, "s1")
    _ = try box.answer([Make.answer(first.id, .saved)])
    var again = try Outbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(try log(&again, "s2").n, first.n + 1)
  }

  // Red when: a broken file is deleted, or stops the app at every start.
  func testABrokenFileIsKeptAside() throws {
    let folder = freshFolder(self)
    let storage = try LinkFolder(folder: folder)
    try storage.write(Data("not json".utf8), to: "outbox.json")
    XCTAssertEqual(try Outbox(storage: storage).sets, [])
    let names = try FileManager.default.contentsOfDirectory(atPath: folder.path)
    XCTAssertEqual(names.filter { $0.hasPrefix("outbox.json.broken-") }.count, 1)
  }

  // Red when: a file that exists but cannot be read counts as "no sets"; the next Done would write over them.
  func testAFileThatCannotBeReadIsNotEmpty() throws {
    let folder = freshFolder(self)
    let storage = try LinkFolder(folder: folder)
    // A folder in the place of the file: it is there, and reading it fails.
    try FileManager.default.createDirectory(
      at: folder.appendingPathComponent("outbox.json"), withIntermediateDirectories: true
    )
    XCTAssertThrowsError(try Outbox(storage: storage))
  }
}
