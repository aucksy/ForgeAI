import Foundation
import XCTest

@testable import WatchLink

/// The contract file is also read by the phone's TypeScript test (task 4.4), so both sides are held to one text.
final class LinkTypesTests: XCTestCase {
  private struct Contract: Decodable {
    let phone: PhoneState
    let phoneLocked: PhoneState
    let watch: WatchState
    /// The second example: the fields of R-1168. The first one stays as an app without them sends it.
    let phoneFates: PhoneState
    let watchAsks: WatchState
  }

  private func contractText() throws -> String {
    let url = try XCTUnwrap(
      Bundle.module.url(forResource: "contract-v1", withExtension: "json", subdirectory: "Fixtures")
    )
    return try String(contentsOf: url, encoding: .utf8)
  }

  // Red when: a field of design.md 2.1 or 2.2 is renamed or removed, on the reading side or on the writing side.
  func testEveryFieldOfTheContractIsReadAndWrittenBack() throws {
    let text = try contractText()
    let contract = try LinkWire.read(Contract.self, text: text)
    let raw = try LinkWire.read([String: JSONValue].self, text: text)
    XCTAssertEqual(try LinkWire.read(JSONValue.self, text: LinkWire.text(contract.phone)), raw["phone"])
    XCTAssertEqual(try LinkWire.read(JSONValue.self, text: LinkWire.text(contract.phoneLocked)), raw["phoneLocked"])
    XCTAssertEqual(try LinkWire.read(JSONValue.self, text: LinkWire.text(contract.watch)), raw["watch"])
    XCTAssertEqual(try LinkWire.read(JSONValue.self, text: LinkWire.text(contract.phoneFates)), raw["phoneFates"])
    XCTAssertEqual(try LinkWire.read(JSONValue.self, text: LinkWire.text(contract.watchAsks)), raw["watchAsks"])
  }

  // Red when: a field of R-1168 is read into the wrong place, or the first example (an older app) gets one.
  func testTheFieldsOfTheSecondExample() throws {
    let contract = try LinkWire.read(Contract.self, text: contractText())
    XCTAssertEqual(contract.phoneFates.rest?.alertAt, 1_766_500_090_000)
    XCTAssertEqual(
      contract.phoneFates.fates,
      [
        LinkFate(id: 1_766_490_000_000, how: "saved", endedAt: 1_766_493_600_000),
        LinkFate(id: 1_766_400_000_000, how: "discarded", endedAt: nil),
      ])
    XCTAssertEqual(contract.watchAsks.asks, [1_766_490_000_000, 1_766_400_000_000])
    XCTAssertNil(contract.phone.fates)
    XCTAssertNil(contract.phone.rest?.alertAt)
    XCTAssertNil(contract.watch.asks)
  }

  /// The types as they were before R-1168, the parts that carry a set, an answer and a rest.
  private struct OldContract: Decodable {
    struct Phone: Decodable {
      struct Rest: Decodable {
        let startedAt: Int64
        let endsAt: Int64
        let next: String
      }
      let seq: Int64
      let rest: Rest?
      let answers: [SetAnswer]
    }
    struct Watch: Decodable {
      let seq: Int64
      let sets: [WatchSet]
      let more: Int
    }
    let phoneFates: Phone
    let watchAsks: Watch
  }

  // Red when: a new field changes the kind of an old one, so that an app without R-1168 loses a set, an answer or a rest.
  func testAnAppWithoutTheNewFieldsLosesNothing() throws {
    let old = try LinkWire.read(OldContract.self, text: contractText())
    XCTAssertEqual(old.phoneFates.seq, 1_766_500_000_125)
    XCTAssertEqual(old.phoneFates.rest?.endsAt, 1_766_500_090_000)
    XCTAssertEqual(old.phoneFates.rest?.next, "Bench Press")
    XCTAssertEqual(old.phoneFates.answers.map { $0.id }, ["id-1"])
    XCTAssertEqual(old.watchAsks.sets.map { $0.id }, ["id-3"])
    XCTAssertEqual(old.watchAsks.sets.first?.w, 62.5)
    XCTAssertEqual(old.watchAsks.more, 0)
  }

  // Red when: a field is read into the wrong place, or a time is cut to 32 bits.
  func testTheContractIsReadIntoTheRightFields() throws {
    let contract = try LinkWire.read(Contract.self, text: contractText())
    let row = try XCTUnwrap(contract.phone.workout?.rows.first)
    XCTAssertEqual(contract.phone.seq, 1_766_500_000_123)
    XCTAssertEqual(row.set, "Set 3 of 3")
    XCTAssertEqual(row.last, "60 kg × 8")
    XCTAssertEqual(row.goal, "62.5 kg × 8")
    XCTAssertEqual(row.w, 62.5)
    XCTAssertEqual(row.r, 8)
    XCTAssertEqual(row.rest, 90)
    XCTAssertEqual(contract.phone.workout?.rows.last?.open, true)
    XCTAssertNil(contract.phone.workout?.rows.last?.w)
    XCTAssertEqual(contract.phone.rest?.endsAt, 1_766_500_090_000)
    XCTAssertEqual(contract.phone.answers.map { $0.a }, [.saved, .differs])
    XCTAssertEqual(contract.phoneLocked.ended?.how, "saved")
    XCTAssertEqual(contract.watch.sets.first?.rpe, 8.5)
    XCTAssertEqual(contract.watch.sets.first?.at, 1_766_500_000_190)
    XCTAssertEqual(contract.watch.more, 2)
  }

  // Red when: the mark of a typed number is not read, or a row of an older phone app does not work without it (R-1273).
  func testTheTypedMarkIsOptional() throws {
    let contract = try LinkWire.read(Contract.self, text: contractText())
    let first = try XCTUnwrap(contract.phone.workout?.rows.first)
    XCTAssertEqual(first.typed, "wr")
    XCTAssertTrue(first.typedW)
    XCTAssertTrue(first.typedR)

    func row(_ more: String) throws -> LinkRow {
      try LinkWire.read(LinkRow.self, text: "{\"exKey\":\"e\",\"setKey\":\"s\",\"w\":60,\"r\":8\(more)}")
    }
    let old = try row("")
    XCTAssertNil(old.typed)
    XCTAssertFalse(old.typedW || old.typedR)
    XCTAssertFalse(try LinkWire.text(old).contains("typed"))
    let odd = try row(",\"typed\":5")
    XCTAssertNil(odd.typed)
    XCTAssertEqual(odd.w, 60)
    XCTAssertEqual(odd.r, 8)
    let other = try row(",\"typed\":\"x\"")
    XCTAssertFalse(other.typedW || other.typedR)
  }

  // Scenario: unknown field. Red when: reading becomes strict about fields or answer kinds it does not know.
  func testUnknownFieldAndUnknownAnswerKind() throws {
    let text = """
      {"v":2,"link":"p","seq":5,"mood":{"x":1},"workout":{"id":7,"title":"Push","color":3,
       "rows":[{"exKey":"e","setKey":"s","tempo":"3-1-1"}]},
       "answers":[{"id":"a","a":"moved","label":"x","why":"new"},{"id":"b","a":"saved"}]}
      """
    let state = try LinkWire.read(PhoneState.self, text: text)
    XCTAssertEqual(state.workout?.title, "Push")
    XCTAssertEqual(state.workout?.rows.map { $0.setKey }, ["s"])
    XCTAssertEqual(state.answers.map { $0.id }, ["a", "b"])
    XCTAssertEqual(state.answers.map { $0.a.isFinal }, [false, true])
  }

  // Red when: one broken item spoils the message, or an empty box from the phone (null) breaks its row.
  func testABrokenItemDoesNotSpoilTheRest() throws {
    let phone = """
      {"v":1,"link":"p","seq":5,"workout":{"id":7,"rows":[{"exKey":"e"},{"exKey":"e","setKey":"s","w":null,"r":null}]},
       "answers":[{"a":"saved"},{"id":"b","a":"kept"}]}
      """
    let state = try LinkWire.read(PhoneState.self, text: phone)
    XCTAssertEqual(state.workout?.rows.count, 1)
    XCTAssertNil(state.workout?.rows.first?.w)
    XCTAssertEqual(state.answers.map { $0.id }, ["b"])

    let watch = """
      {"v":1,"watch":"w","seq":5,"sets":[{"id":"no-row","w":5000},{"n":2},{"id":"good","setKey":"s"}]}
      """
    let sets = try LinkWire.read(WatchState.self, text: watch).sets
    // The set without a row still arrives: the phone's rules must be able to answer "unreadable".
    XCTAssertEqual(sets.map { $0.id }, ["no-row", "good"])
    XCTAssertEqual(sets.first?.setKey, "")
    XCTAssertEqual(sets.first?.w, 5000)
  }

  // Scenario: still works: an older app on one side. Red when: `carry` is required, is written when there is none, gets
  // lost, or a broken one spoils its row.
  func testTheCarryIsOptional() throws {
    func row(_ from: String) throws -> LinkRow {
      let text = #"{"exKey":"e","setKey":"s2","open":false,"wOn":true,"rOn":true,"w":60,"r":8,"from":\#(from)}"#
      return try LinkWire.read(LinkRow.self, text: text)
    }
    let old = try row(#"{"setKey":"s1","w":"{w} kg × {r}"}"#)
    XCTAssertEqual(old.from?.setKey, "s1")
    XCTAssertFalse(try LinkWire.text(old).contains("carry"))
    // The least that it can hold: nothing planned above, no Target, no previous set.
    let least = try LinkWire.text(row(#"{"setKey":"s1","carry":{"extra":0}}"#))
    XCTAssertTrue(least.contains(#""carry":{"extra":0}"#), least)
    let broken = try row(#"{"setKey":"s1","carry":{"w":"heavy"}}"#)
    XCTAssertEqual(broken.w, 60)
    XCTAssertEqual(broken.r, 8)
  }

  // Scenario: still works: an older iPhone app (and an older watch app). Red when: the field is required, is written
  // when there is none, or a broken one spoils the sets of its message.
  func testTheRestAskIsOptional() throws {
    var message = Make.message([Make.set("a")], seq: 5)
    XCTAssertFalse(try LinkWire.text(message).contains("restAsk"))
    XCTAssertNil(try LinkWire.read(Contract.self, text: contractText()).watch.restAsk)
    message.restAsk = RestAsk(id: "ask", startedAt: 1_766_500_000_000, endsAt: 1_766_500_090_000, at: 1_766_500_060_000)
    XCTAssertEqual(try LinkWire.read(WatchState.self, text: LinkWire.text(message)), message)

    let broken = #"{"v":1,"watch":"w","seq":5,"sets":[{"id":"a"}],"restAsk":{"id":"ask"}}"#
    let state = try LinkWire.read(WatchState.self, text: broken)
    XCTAssertNil(state.restAsk)
    XCTAssertEqual(state.sets.map { $0.id }, ["a"])
  }

  // Red when: `restHeard` or `restOver` is read into another place or cut to 32 bits, is required, or a broken one spoils
  // the message.
  func testWhatThePhoneHeardIsOptional() throws {
    let contract = try LinkWire.read(Contract.self, text: contractText())
    XCTAssertEqual(contract.phone.restHeard, "ask-1")
    XCTAssertEqual(contract.phone.restOver, 1_766_499_900_000)
    XCTAssertEqual(contract.phone.workout?.empty, true)
    XCTAssertNil(contract.phoneLocked.restHeard)
    XCTAssertNil(contract.phoneLocked.restOver)
    let without = try LinkWire.text(Make.state([Make.row("s1")]))
    XCTAssertFalse(without.contains("restHeard"))
    XCTAssertFalse(without.contains("restOver"))
    XCTAssertFalse(without.contains("empty"))

    let broken = #"{"v":1,"link":"p","seq":5,"workout":{"id":7,"rows":[]},"restHeard":4,"restOver":"x"}"#
    let state = try LinkWire.read(PhoneState.self, text: broken)
    XCTAssertEqual(state.workout?.id, 7)
    XCTAssertNil(state.restHeard)
    XCTAssertNil(state.restOver)
  }

  // Red when: a workout that cannot be read turns into "no workout is open".
  func testABrokenWorkoutIsNotNoWorkout() {
    XCTAssertThrowsError(
      try LinkWire.read(PhoneState.self, text: #"{"v":1,"link":"p","seq":5,"workout":{"title":"Push"}}"#)
    )
  }

  // Red when: the envelope changes its keys or its version.
  func testPackAndUnpack() throws {
    let state = Make.state([Make.row("s1")])
    let message = try LinkWire.pack(state)
    XCTAssertEqual(Set(message.keys), ["v", "json"])
    XCTAssertEqual(message["v"] as? Int, 1)
    XCTAssertEqual(try LinkWire.unpack(PhoneState.self, from: message), state)
    XCTAssertThrowsError(try LinkWire.unpack(PhoneState.self, from: ["v": 1]))
  }
}

/// Any JSON, to compare two texts without their order of keys.
enum JSONValue: Decodable, Equatable {
  case null
  case bool(Bool)
  case number(Double)
  case text(String)
  case list([JSONValue])
  case object([String: JSONValue])

  init(from decoder: any Decoder) throws {
    let box = try decoder.singleValueContainer()
    if box.decodeNil() {
      self = .null
    } else if let value = try? box.decode(Bool.self) {
      self = .bool(value)
    } else if let value = try? box.decode(Double.self) {
      self = .number(value)
    } else if let value = try? box.decode(String.self) {
      self = .text(value)
    } else if let value = try? box.decode([JSONValue].self) {
      self = .list(value)
    } else {
      self = .object(try box.decode([String: JSONValue].self))
    }
  }
}
