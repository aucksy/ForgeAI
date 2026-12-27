import Foundation
import XCTest

@testable import WatchLink

/// "How did this workout end?" between the two apps (R-1168; plan apple-watch-health-and-testflight, design.md 2.5).
final class FateLinkTests: XCTestCase {
  private let clock = TestClock()
  private let fromWatch = Wire()
  private let fromPhone = Wire()
  private let id = Make.workout

  private func makeWatch() throws -> WatchEngine {
    try WatchEngine(watch: "watch-1", app: "1", storage: MemoryStorage(), transport: fromWatch, clock: clock)
  }

  private func makePhone(_ disk: MemoryStorage = MemoryStorage()) throws -> PhoneEngine {
    try PhoneEngine(link: "phone-1", storage: disk, transport: fromPhone, clock: clock)
  }

  // MARK: The fields

  // Guards: green as soon as the fields exist.
  func testTheNewFieldsAreOptional() throws {
    var state = Make.state([Make.row("s1")])
    state.rest = RestState(startedAt: 1, endsAt: 2, next: "")
    let old = try LinkWire.text(state)
    XCTAssertFalse(old.contains("fates") || old.contains("alertAt"))
    XCTAssertFalse(try LinkWire.text(Make.message([], seq: 1)).contains("asks"))

    state.fates = [
      LinkFate(id: id, how: "saved", endedAt: id + 3_600_000), LinkFate(id: id - 1, how: "discarded", endedAt: nil),
    ]
    state.rest?.alertAt = 1_766_500_090_000
    XCTAssertEqual(try LinkWire.read(PhoneState.self, text: LinkWire.text(state)), state)
    var message = Make.message([Make.set("a")], seq: 1)
    message.asks = [id, id + 1]
    XCTAssertEqual(try LinkWire.read(WatchState.self, text: LinkWire.text(message)), message)
  }

  func testABrokenFateOrAskSpoilsNothing() throws {
    let phone = """
      {"v":1,"link":"p","seq":5,"workout":{"id":7,"rows":[]},"rest":{"startedAt":1,"endsAt":2,"alertAt":"x"},
       "fates":[{"how":"saved"},{"id":8,"how":"saved","endedAt":"x"},{"id":9}]}
      """
    let state = try LinkWire.read(PhoneState.self, text: phone)
    XCTAssertEqual(state.workout?.id, 7)
    XCTAssertEqual(state.rest?.endsAt, 2)
    XCTAssertNil(state.rest?.alertAt)
    XCTAssertEqual(
      state.fates, [LinkFate(id: 8, how: "saved", endedAt: nil), LinkFate(id: 9, how: "", endedAt: nil)])
    let odd = try LinkWire.read(PhoneState.self, text: #"{"v":1,"link":"p","seq":5,"fates":"none"}"#)
    XCTAssertNil(odd.fates)

    let watch = #"{"v":1,"watch":"w","seq":5,"sets":[{"id":"a"}],"asks":"all"}"#
    let said = try LinkWire.read(WatchState.self, text: watch)
    XCTAssertEqual(said.sets.map { $0.id }, ["a"])
    XCTAssertNil(said.asks)
  }

  // MARK: The watch asks

  func testANewListIsSentAtOnce() throws {
    let watch = try makeWatch()
    watch.setAsks([id])
    XCTAssertEqual(try watchState(fromWatch.context).asks, [id])
    XCTAssertEqual(fromWatch.contextCount, 1)
    watch.setAsks([id])
    XCTAssertEqual(fromWatch.contextCount, 1, "the same list says nothing new")
    watch.setAsks([id, id + 1])
    XCTAssertEqual(try watchState(fromWatch.context).asks, [id, id + 1])
    watch.setAsks([])
    XCTAssertEqual(fromWatch.contextCount, 3, "the phone hears that nothing is asked any more")
    XCTAssertNil(try watchState(fromWatch.context).asks)
  }

  func testTheListGoesWithEachMessage() throws {
    let watch = try makeWatch()
    watch.setAsks([id])
    watch.connected()
    XCTAssertEqual(try watchState(fromWatch.context).asks, [id])
    _ = watch.askRest(startedAt: 1, endsAt: 2)
    XCTAssertEqual(try watchState(fromWatch.context).asks, [id])
  }

  // MARK: The phone hears it

  private func say(_ phone: PhoneEngine, _ asks: [Int64]?, seq: Int64) throws -> Bool {
    var message = Make.message([], seq: seq)
    message.asks = asks
    return phone.receive(try LinkWire.pack(message), fresh: true)
  }

  func testTheNewestListCounts() throws {
    let phone = try makePhone()
    XCTAssertEqual(phone.asks, [])
    XCTAssertTrue(try say(phone, [id], seq: 5))
    XCTAssertEqual(phone.asks, [id])
    XCTAssertTrue(try say(phone, [id + 1], seq: 7))
    XCTAssertTrue(try say(phone, [id], seq: 6))
    XCTAssertEqual(phone.asks, [id + 1], "an older message changes nothing")
    XCTAssertTrue(try say(phone, nil, seq: 8))
    XCTAssertEqual(phone.asks, [], "the watch has its answer")
  }

  /// The phone app ended before it had an answer. After its new start it reads the same message once more.
  func testTheQuestionIsStillThereAfterANewStartOfThePhoneApp() throws {
    let disk = MemoryStorage()
    XCTAssertTrue(try say(try makePhone(disk), [id], seq: 5))
    let phone = try makePhone(disk)
    XCTAssertEqual(phone.asks, [])
    XCTAssertTrue(try say(phone, [id + 1], seq: 4))
    XCTAssertEqual(phone.asks, [], "an older message is no question")
    XCTAssertTrue(try say(phone, [id], seq: 5))
    XCTAssertEqual(phone.asks, [id])
  }

  func testEraseEmptiesTheList() throws {
    let phone = try makePhone()
    XCTAssertTrue(try say(phone, [id], seq: 5))
    XCTAssertEqual(phone.asks, [id])
    var state = Make.state([])
    state.fates = [LinkFate(id: id, how: "saved", endedAt: id + 1)]
    phone.publish(state)
    XCTAssertEqual(try phoneState(fromPhone.context).fates?.count, 1)
    try phone.clearAll(newLink: "phone-2")
    XCTAssertEqual(phone.asks, [])
    XCTAssertNil(try phoneState(fromPhone.context).fates, "nothing of the old member goes out")
  }

  func testAnAnswerDoesNotWait() throws {
    let phone = try makePhone()
    var state = Make.state([Make.row("s1")])
    phone.publish(state)
    XCTAssertEqual(fromPhone.contextCount, 1)
    clock.pass(10)
    state.fates = [LinkFate(id: id - 1, how: "discarded", endedAt: nil)]
    phone.publish(state)
    XCTAssertEqual(fromPhone.contextCount, 2)
    XCTAssertEqual(try phoneState(fromPhone.context).fates, state.fates)
  }
}
