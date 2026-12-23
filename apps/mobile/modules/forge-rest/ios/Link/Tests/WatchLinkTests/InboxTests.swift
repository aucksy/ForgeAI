import Foundation
import XCTest

@testable import WatchLink

final class InboxTests: XCTestCase {
  // Scenario: the app is closed when the set arrives. Red when: `store` answers true without a written file.
  func testTheAppIsClosedWhenTheSetArrives() throws {
    let folder = freshFolder(self)
    var box = try Inbox(storage: LinkFolder(folder: folder))
    XCTAssertTrue(box.store(Make.message([Make.set("a")], seq: 1)))
    let again = try Inbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(again.waiting(), [Make.set("a")])
    XCTAssertEqual(again.lastSeq, 1)
    XCTAssertEqual(again.lastWatch, "watch-1")
  }

  // Red when: a failed write says "got it", or moves the counter so that the other road is refused.
  func testAFailedWriteIsNotStored() throws {
    let storage = MemoryStorage()
    var box = try Inbox(storage: storage)
    storage.isFull = true
    XCTAssertFalse(box.store(Make.message([Make.set("a")], seq: 1)))
    XCTAssertEqual(box.waiting(), [])
    XCTAssertEqual(box.lastSeq, 0)
  }

  // Scenario: a lost message is sent again. Red when: a second message with the same id makes a second entry, or its
  // numbers replace the first ones.
  func testTheSameSetAgainIsOneEntry() throws {
    var box = try Inbox(storage: LinkFolder(folder: freshFolder(self)))
    _ = box.store(Make.message([Make.set("a", w: 60)], seq: 1))
    _ = box.store(Make.message([Make.set("a", w: 70), Make.set("b", n: 2, key: "s2")], seq: 2))
    XCTAssertEqual(box.waiting().map { $0.id }, ["a", "b"])
    XCTAssertEqual(box.waiting().first?.w, 60)
  }

  // Red when: the sets are offered in the order of arrival.
  func testSetsAreOfferedInTheOrderTheyWereLogged() throws {
    var box = try Inbox(storage: LinkFolder(folder: freshFolder(self)))
    _ = box.store(Make.message([Make.set("c", n: 3)], seq: 1))
    _ = box.store(Make.message([Make.set("b", n: 2), Make.set("c", n: 3)], seq: 2))
    XCTAssertEqual(box.waiting().map { $0.id }, ["b", "c"])
  }

  // Red when: an answer is dropped before the watch's own message stops listing the id.
  func testAnAnswerIsRepeatedUntilTheWatchNoLongerListsTheSet() throws {
    let folder = freshFolder(self)
    var box = try Inbox(storage: LinkFolder(folder: folder))
    _ = box.store(Make.message([Make.set("a")], seq: 1))
    try box.settle(id: "a", answer: Make.answer("a", .kept))
    XCTAssertEqual(box.waiting(), [])
    var again = try Inbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(again.pendingAnswers(), [Make.answer("a", .kept)])
    _ = again.store(Make.message([Make.set("a")], seq: 2))
    XCTAssertEqual(again.pendingAnswers().count, 1)
    _ = again.store(Make.message([], seq: 3))
    XCTAssertEqual(again.pendingAnswers(), [])
    XCTAssertEqual(again.waiting(), [])
  }

  // Red when: a settled id is swallowed: the watch would wait for ever after a lost answer.
  func testASettledIdThatArrivesAgainIsOfferedAgain() throws {
    var box = try Inbox(storage: LinkFolder(folder: freshFolder(self)))
    _ = box.store(Make.message([Make.set("a")], seq: 1))
    try box.settle(id: "a", answer: Make.answer("a", .saved))
    _ = box.store(Make.message([Make.set("a")], seq: 2))
    XCTAssertEqual(box.waiting().map { $0.id }, ["a"])
    XCTAssertEqual(box.pendingAnswers(), [Make.answer("a", .saved)])
  }

  // Red when: a set that waits is dropped because a newer message does not list it (a reinstalled watch app).
  func testASetThatWaitsIsNeverDropped() throws {
    var box = try Inbox(storage: LinkFolder(folder: freshFolder(self)))
    _ = box.store(Make.message([Make.set("a")], seq: 1))
    _ = box.store(Make.message([], seq: 2))
    _ = box.store(Make.message([], seq: 1, watch: "watch-2"))
    XCTAssertEqual(box.waiting().map { $0.id }, ["a"])
  }

  // Two watches, one phone. Red when: a message of the second watch drops the answers for the first one.
  func testASecondWatchDoesNotDropTheAnswersOfTheFirst() throws {
    var box = try Inbox(storage: LinkFolder(folder: freshFolder(self)))
    _ = box.store(Make.message([Make.set("a")], seq: 1))
    try box.settle(id: "a", answer: Make.answer("a", .saved))
    _ = box.store(Make.message([Make.set("z")], seq: 9, watch: "watch-2"))
    XCTAssertEqual(box.pendingAnswers().map { $0.id }, ["a"])
  }

  // Red when: a failed write of the answer takes the set out of the waiting ones.
  func testAFailedSettleKeepsTheSetWaiting() throws {
    let storage = MemoryStorage()
    var box = try Inbox(storage: storage)
    _ = box.store(Make.message([Make.set("a")], seq: 1))
    storage.isFull = true
    XCTAssertThrowsError(try box.settle(id: "a", answer: Make.answer("a", .saved)))
    XCTAssertEqual(box.waiting().map { $0.id }, ["a"])
    XCTAssertEqual(box.pendingAnswers(), [])
  }

  // Red when: the answers of a watch that is gone grow without an end, or a waiting set counts as one of them.
  func testOldAnswersOfAWatchThatIsGoneAreLimited() throws {
    var box = try Inbox(storage: MemoryStorage(), maxAnswers: 2)
    let numbers: [Int64] = [1, 2, 3, 4]
    _ = box.store(Make.message(numbers.map { Make.set("\($0)", n: $0) }, seq: 1))
    for id in ["1", "2", "3"] { try box.settle(id: id, answer: Make.answer(id, .saved)) }
    XCTAssertEqual(box.pendingAnswers().map { $0.id }, ["2", "3"])
    XCTAssertEqual(box.waiting().map { $0.id }, ["4"])
  }

  // Erase or start over. Red when: a set or an answer of the old member stays on the disk.
  func testClearAllLeavesNothingOfTheOldMember() throws {
    let folder = freshFolder(self)
    var box = try Inbox(storage: LinkFolder(folder: folder))
    _ = box.store(Make.message([Make.set("a"), Make.set("b", n: 2)], seq: 1))
    try box.settle(id: "a", answer: Make.answer("a", .saved))
    try box.clearAll()
    let again = try Inbox(storage: LinkFolder(folder: folder))
    XCTAssertEqual(again.waiting(), [])
    XCTAssertEqual(again.pendingAnswers(), [])
    // The app's rules may still finish a set they were working on: nothing comes back.
    try box.settle(id: "b", answer: Make.answer("b", .saved))
    XCTAssertEqual(box.pendingAnswers(), [])
  }
}
