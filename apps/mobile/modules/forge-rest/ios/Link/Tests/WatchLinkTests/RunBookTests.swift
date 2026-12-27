import Foundation
import XCTest

@testable import WatchLink

/// `run.json` (design.md section 2 of apple-watch-health-and-testflight).
final class RunBookTests: XCTestCase {
  private let id: Int64 = 1_766_500_000_000

  func testAUseIsWrittenAtMostOneTimeAMinute() {
    var book = RunBook()
    XCTAssertTrue(book.used(id, now: id), "the first one")
    XCTAssertEqual(book.run(id)?.state, .fresh)
    XCTAssertFalse(book.used(id, now: id + 59_999))
    XCTAssertEqual(book.run(id)?.lastUse, id + 59_999, "it still counts in memory")
    XCTAssertTrue(book.used(id, now: id + 60_000))
    XCTAssertFalse(book.used(id, now: id + 119_999))
    XCTAssertTrue(book.used(id, now: id + 120_000))
  }

  func testWhole() {
    func whole(_ late: Int64) -> Bool? {
      var book = RunBook()
      _ = book.used(id, now: id)
      book.started(id, now: id + late)
      return book.run(id)?.whole
    }
    XCTAssertEqual(whole(0), true)
    XCTAssertEqual(whole(59_999), true)
    XCTAssertEqual(whole(60_000), false)
    XCTAssertEqual(whole(-1500), true, "the watch's clock is a little behind")
  }

  func testASecondSessionIsNeverWhole() {
    var book = RunBook()
    _ = book.used(id, now: id)
    book.started(id, now: id)
    book.stopped(id)
    XCTAssertEqual(book.run(id)?.state, .waiting)
    XCTAssertEqual(book.run(id)?.whole, false)
    book.started(id, now: id + 5000)
    XCTAssertEqual(book.run(id)?.state, .running)
    XCTAssertEqual(book.run(id)?.whole, false)
  }

  func testLostInARow() {
    var book = RunBook()
    for n in 0..<2 { _ = book.used(id + Int64(n), now: id) }
    book.started(id, now: id)
    book.lost(id, now: id)
    book.lost(id, now: id)
    XCTAssertEqual(book.lostInARow, 1, "one workout counts one time")
    book.started(id + 1, now: id)
    book.written(id + 1, inSession: false)
    XCTAssertEqual(book.lostInARow, 1, "that session did not run to the end")
    book.dropped(id + 1, inSession: true)
    XCTAssertEqual(book.lostInARow, 0)
    book.lost(id, now: id)
    XCTAssertEqual(book.run(id)?.state, .lost)
  }

  /// He lifted for a while and then started another workout app: his lifting is still a workout of MettleUp.
  func testAnotherAppLateInTheWorkoutTakesOnlyTheRest() {
    func lost(after ms: Int64) -> RunBook {
      var book = RunBook()
      _ = book.used(id, now: id)
      book.started(id, now: id)
      book.lost(id, now: id + ms)
      return book
    }
    let early = lost(after: RunRules.ownPartMs - 1)
    XCTAssertEqual(early.run(id)?.state, .lost)
    XCTAssertEqual(early.lostInARow, 1)
    XCTAssertEqual(early.asks(open: nil), [])

    let late = lost(after: RunRules.ownPartMs)
    XCTAssertEqual(late.run(id)?.state, .waiting)
    XCTAssertEqual(late.run(id)?.whole, false)
    XCTAssertEqual(late.run(id)?.takenAt, id + RunRules.ownPartMs)
    XCTAssertEqual(late.lostInARow, 0, "it is no sign that he likes the other app more")
    XCTAssertEqual(late.asks(open: nil), [id], "the phone says how it ended")
  }

  func testAWorkoutWithNoSessionYetIsLostAtAnyTime() {
    var book = RunBook()
    _ = book.used(id, now: id)
    book.lost(id, now: id + 3 * RunRules.ownPartMs)
    XCTAssertEqual(book.run(id)?.state, .lost)
    XCTAssertEqual(book.lostInARow, 1)
  }

  func testAFinishedWorkoutStaysFinished() {
    var book = RunBook()
    _ = book.used(id, now: id)
    book.started(id, now: id)
    book.written(id, inSession: true)
    book.stopped(id)
    book.failed(id)
    book.lost(id, now: id + RunRules.ownPartMs)
    book.restarted(recovered: nil)
    XCTAssertEqual(book.run(id)?.state, .written)
    XCTAssertEqual(book.asks(open: nil), [])
  }

  func testItAsksForTheWorkoutsThatWait() {
    var book = RunBook()
    for n in 0..<7 {
      let one = id + Int64(n)
      _ = book.used(one, now: one)
      book.started(one, now: one)
      if n != 3 { book.stopped(one) }
    }
    XCTAssertEqual(book.asks(open: nil), [1, 2, 4, 5, 6].map { id + $0 }, "the 5 newest that wait, not the running one")
    XCTAssertEqual(book.asks(open: id + 6), [0, 1, 2, 4, 5].map { id + $0 }, "not the open one")
    XCTAssertEqual(RunBook().asks(open: nil), [])
  }

  func testAWorkoutWithNoSessionIsNeverAsked() {
    var book = RunBook()
    _ = book.used(id, now: id)
    XCTAssertEqual(book.asks(open: nil), [])
  }

  func testItRemembersTen() {
    var book = RunBook()
    for n in 0..<12 { _ = book.used(id + Int64(n), now: id) }
    XCTAssertEqual(book.runs.map { $0.id }, (2..<12).map { id + $0 })
  }

  func testAnotherPhoneAppEmptiesIt() {
    var book = RunBook()
    XCTAssertFalse(book.follow(link: "phone-1"), "the first phone app takes nothing away")
    _ = book.used(id, now: id)
    book.started(id, now: id)
    XCTAssertFalse(book.follow(link: "phone-1"))
    XCTAssertFalse(book.follow(link: ""), "no sender is no other sender")
    XCTAssertNotNil(book.run(id))
    XCTAssertTrue(book.follow(link: "phone-2"))
    XCTAssertEqual(book.runs, [])
    XCTAssertEqual(book.link, "phone-2")
  }

  func testAFailureWaitsAndCounts() {
    var book = RunBook()
    _ = book.used(id, now: id)
    book.failed(id)
    XCTAssertEqual(book.run(id)?.state, .fresh, "no session ever ran, so nothing is owed")
    XCTAssertEqual(book.run(id)?.tries, 1)
    book.started(id, now: id)
    book.failed(id)
    XCTAssertEqual(book.run(id)?.state, .waiting)
    XCTAssertEqual(book.run(id)?.tries, 2)
  }

  func testItIsReadBackFromTheDisk() throws {
    let storage = MemoryStorage()
    var book = RunBook()
    _ = book.follow(link: "phone-1")
    _ = book.used(id, now: id)
    book.started(id, now: id)
    XCTAssertEqual(book.run(id)?.state, .running)
    try storage.save(book, to: RunBook.file)
    XCTAssertEqual(try storage.load(RunBook.self, from: RunBook.file), book)
    let text = String(decoding: try XCTUnwrap(storage.files[RunBook.file]), as: UTF8.self)
    XCTAssertFalse(text.contains("bpm") || text.contains("steps"), "no heart rate and no steps in a file")
  }
}
