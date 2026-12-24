import Foundation
import XCTest

@testable import WatchLink

/// A watch and a phone with their disks and the air between them. Nothing is delivered by itself.
private final class Pair {
  let clock = TestClock()
  let watchDisk = MemoryStorage()
  let phoneDisk = MemoryStorage()
  let fromWatch = Wire()
  let fromPhone = Wire()
  let watch: WatchEngine
  let phone: PhoneEngine

  init(maxSets: Int = 100) throws {
    watch = try WatchEngine(
      watch: "watch-1", app: "1.0 (1)", storage: watchDisk, transport: fromWatch, clock: clock, maxSets: maxSets
    )
    phone = try PhoneEngine(link: "phone-1", storage: phoneDisk, transport: fromPhone, clock: clock)
  }

  /// The watch app after a restart, on the same disk.
  func watchAgain() throws -> WatchEngine {
    try WatchEngine(watch: "watch-1", app: "1.0 (1)", storage: watchDisk, transport: fromWatch, clock: clock)
  }

  /// Publishes, and lets the watch have it.
  func open(_ rows: [LinkRow]) {
    phone.publish(Make.state(rows))
    exchange()
  }

  /// Logs the row on the screen with its own numbers.
  @discardableResult
  func done() throws -> WatchSet {
    let shown = try XCTUnwrap(watch.shown)
    return try watch.done(shown, w: shown.row.w, r: shown.row.r)
  }

  /// Delivers everything on both roads until nobody writes any more. Returns how many messages that took.
  @discardableResult
  func exchange() -> Int {
    var count = 0
    while count < 100 {
      if let message = take(fromWatch) {
        _ = phone.receive(message, fresh: true)
      } else if let message = take(fromPhone) {
        watch.receive(message, fresh: true)
      } else {
        break
      }
      count += 1
    }
    return count
  }

  func take(_ wire: Wire) -> [String: Any]? {
    if !wire.mail.isEmpty { return wire.mail.removeFirst() }
    defer { wire.context = nil }
    return wire.context
  }

  /// The app's rules, in short: every waiting set gets this answer.
  func settleAll(_ kind: AnswerKind) throws {
    for set in phone.waitingSets { try phone.settle(id: set.id, answer: Make.answer(set.id, kind)) }
  }
}

final class LinkEngineTests: XCTestCase {
  private let threeRows = [Make.row("s1", w: 60), Make.row("s2", w: 62.5), Make.row("s3", w: 65)]

  // Scenario: a repeated and a mixed-up delivery. Red when: the phone keeps two copies of one set, or gives a set the
  // numbers of another.
  func testARepeatedAndAMixedUpDelivery() throws {
    let pair = try Pair()
    pair.open(threeRows)
    for _ in 1...3 { try pair.done() }
    let mail = pair.fromWatch.mail
    let context = try XCTUnwrap(pair.fromWatch.context)
    for message in [mail[2], mail[0], context, mail[1], mail[2]] {
      XCTAssertTrue(pair.phone.receive(message, fresh: true))
    }
    XCTAssertEqual(pair.phone.waitingSets.map { $0.setKey }, ["s1", "s2", "s3"])
    XCTAssertEqual(pair.phone.waitingSets.map { $0.w }, [60, 62.5, 65])
  }

  // Red when: a change goes out by one road only, or the fast road is used with the phone out of reach.
  func testBothRoadsAreUsed() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    XCTAssertEqual(pair.fromWatch.mail.count, 1)
    XCTAssertEqual(try watchState(pair.fromWatch.context), try watchState(pair.fromWatch.mail.first))
    pair.fromWatch.isReachable = false
    try pair.done()
    XCTAssertEqual(pair.fromWatch.mail.count, 1)
    XCTAssertEqual(try watchState(pair.fromWatch.context).sets.count, 2)
  }

  // Scenario: phone away, three sets wait. Red when: the watch stays on a logged row, or loses the rows, the sets or
  // their order at a restart.
  func testPhoneAwayThreeSetsWait() throws {
    let pair = try Pair()
    pair.open(threeRows + [Make.row("s4")])
    pair.fromWatch.isReachable = false
    XCTAssertEqual(try pair.done().setKey, "s1")
    XCTAssertEqual(try pair.done().setKey, "s2")
    XCTAssertEqual(try pair.done().setKey, "s3")

    let again = try pair.watchAgain()
    XCTAssertEqual(again.shown?.row.setKey, "s4")
    XCTAssertEqual(again.waitingSets.map { $0.setKey }, ["s1", "s2", "s3"])
    pair.fromWatch.context = nil
    again.connected()
    XCTAssertTrue(pair.phone.receive(try XCTUnwrap(pair.fromWatch.context), fresh: true))
    XCTAssertEqual(pair.phone.waitingSets.map { $0.setKey }, ["s1", "s2", "s3"])
  }

  // Got it does not remove a set. Red when: the watch lets go of a set before the phone's rules answered.
  func testGotItIsNotAnAnswer() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.exchange()
    XCTAssertEqual(pair.phone.waitingSets.count, 1)
    XCTAssertEqual(pair.watch.waitingSets.count, 1)
    try pair.settleAll(.saved)
    pair.exchange()
    XCTAssertEqual(pair.watch.waitingSets.count, 0)
    // The watch told the phone, so the answer is not repeated for ever.
    pair.phone.connected()
    XCTAssertEqual(try phoneState(pair.fromPhone.context).answers, [])
  }

  // Scenario: a lost message is sent again. Red when: a lost answer is not given again.
  func testALostAnswerIsGivenAgain() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.exchange()
    try pair.settleAll(.saved)
    pair.fromPhone.mail = []
    pair.fromPhone.context = nil
    pair.watch.connected()
    pair.exchange()
    XCTAssertEqual(pair.phone.waitingSets.count, 1, "offered to the rules again; they know the id")
    try pair.settleAll(.saved)
    pair.exchange()
    XCTAssertEqual(pair.watch.waitingSets.count, 0)
  }

  // Scenario: the watch app ends between its two writes at an answer. Red when: the set leaves the outbox before the new
  // state is on the disk; the old state would then show the row of the saved set as the next one again.
  func testTheWatchAppEndsBetweenTheStateAndTheAnswer() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.exchange()
    pair.phone.publish(Make.state([Make.row("s2", w: 62.5), Make.row("s3", w: 65)]))
    try pair.settleAll(.saved)
    pair.watchDisk.writesLeft = 1
    pair.watch.receive(try XCTUnwrap(pair.fromPhone.context), fresh: true)

    pair.watchDisk.writesLeft = Int.max
    let again = try pair.watchAgain()
    XCTAssertEqual(again.waitingSets.map { $0.setKey }, ["s1"])
    XCTAssertEqual(again.state?.workout?.rows.map { $0.setKey }, ["s2", "s3"])
    XCTAssertEqual(again.shown?.row.setKey, "s2")
  }

  // Scenario: a watch is gone for ever and never confirms its answers. Red when: the other watch answers every message
  // of the phone because of them.
  func testAnAnswerForAnotherWatchIsConfirmedOneTime() throws {
    let pair = try Pair()
    pair.open(threeRows)
    let foreign = [Make.answer("a set of another watch", .saved)]
    let seq = pair.clock.now() + 1000
    pair.watch.receive(try LinkWire.pack(Make.state(threeRows, seq: seq, answers: foreign)), fresh: true)
    XCTAssertEqual(pair.fromWatch.mail.count, 1)
    for later in 1...3 {
      let again = Make.state(threeRows, seq: seq + Int64(later), answers: foreign)
      pair.watch.receive(try LinkWire.pack(again), fresh: true)
    }
    XCTAssertEqual(pair.fromWatch.mail.count, 1)
  }

  // Red when: a set that could not be written is called "got it", or its message cannot come by the other road.
  func testAFullPhoneDiskDoesNotLoseASet() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    let mail = try XCTUnwrap(pair.fromWatch.mail.first)
    pair.phoneDisk.isFull = true
    XCTAssertFalse(pair.phone.receive(mail, fresh: true))
    pair.phoneDisk.isFull = false
    XCTAssertTrue(pair.phone.receive(try XCTUnwrap(pair.fromWatch.context), fresh: true))
    XCTAssertEqual(pair.phone.waitingSets.count, 1)
  }

  // Scenario: Done is saved before it is sent. Red when: Done hides a failed write or sends such a set.
  func testAFullWatchDiskIsNotCalledSaved() throws {
    let pair = try Pair()
    pair.open(threeRows)
    pair.watchDisk.isFull = true
    XCTAssertThrowsError(try pair.done())
    pair.watchDisk.isFull = false
    pair.watch.connected()
    XCTAssertEqual(try watchState(pair.fromWatch.context).sets, [])
    XCTAssertEqual(pair.watch.shown?.row.setKey, "s1")
  }

  // Scenario: more than 100 sets wait (here with 3 for one message). Red when: the rest does not follow the answers.
  func testTheOthersFollowAfterTheAnswers() throws {
    let pair = try Pair(maxSets: 3)
    pair.open((1...8).map { Make.row("s\($0)") })
    pair.fromWatch.isReachable = false
    for _ in 1...8 { try pair.done() }
    let first = try watchState(pair.fromWatch.context)
    XCTAssertEqual(first.sets.map { $0.setKey }, ["s1", "s2", "s3"])
    XCTAssertEqual(first.more, 5)
    for _ in 1...3 {
      pair.exchange()
      try pair.settleAll(.saved)
    }
    pair.exchange()
    XCTAssertEqual(pair.watch.waitingSets.count, 0)
  }

  // Scenario: a phone tick during the effort question does not move the set. Red when: Done freezes the row that is
  // next at that moment instead of the row on the page.
  func testAPhoneTickDuringTheEffortQuestionDoesNotMoveTheSet() throws {
    let pair = try Pair()
    pair.open([Make.row("s2", askEffort: true), Make.row("s3")])
    let frozen = try pair.done()
    pair.open([Make.row("s3")])
    XCTAssertEqual(pair.phone.waitingSets.count, 0, "the set waits for the effort")
    XCTAssertTrue(pair.watch.setEffort(id: frozen.id, rpe: 9.5))
    pair.exchange()
    XCTAssertEqual(pair.phone.waitingSets.map { $0.id }, [frozen.id])
    XCTAssertEqual(pair.phone.waitingSets.first?.setKey, "s2")
    XCTAssertEqual(pair.phone.waitingSets.first?.rpe, 9.5)
  }

  // Red when: the page's row is looked up again at Done.
  func testAPhoneTickJustBeforeDoneDoesNotMoveTheSet() throws {
    let pair = try Pair()
    pair.open([Make.row("s2"), Make.row("s3")])
    let shown = try XCTUnwrap(pair.watch.shown)
    pair.open([Make.row("s3")])
    XCTAssertEqual(try pair.watch.done(shown, w: 60, r: 8).setKey, "s2")
  }

  // Red when: a set without an effort waits longer than 4 seconds, or leaves before them.
  func testNoEffortAfterFourSeconds() throws {
    let pair = try Pair()
    pair.open([Make.row("s1", askEffort: true)])
    let frozen = try pair.done()
    pair.clock.pass(3999)
    XCTAssertEqual(pair.exchange(), 0)
    pair.clock.pass(1)
    pair.exchange()
    XCTAssertEqual(pair.phone.waitingSets.map { $0.id }, [frozen.id])
    XCTAssertFalse(pair.watch.setEffort(id: frozen.id, rpe: 9))
  }

  // Scenario: no effort question after a warm-up. Red when: the set waits 4 seconds for a question that nobody sees.
  func testNoEffortQuestionAfterAWarmUp() throws {
    let pair = try Pair()
    pair.open([Make.row("s1", askEffort: true).with { $0.warm = true }])
    let set = try pair.done()
    XCTAssertEqual(try watchState(pair.fromWatch.context).sets, [set])
    XCTAssertFalse(pair.watch.setEffort(id: set.id, rpe: 8))
  }

  // Scenario: no effort question after a timed or distance set. Red when: an effort is asked that the phone loses.
  func testNoEffortQuestionAfterAPlank() throws {
    let pair = try Pair()
    let plank = Make.row("s1", w: nil, r: nil, askEffort: true).with {
      $0.wOn = false
      $0.rOn = false
      $0.open = false
    }
    pair.open([plank])
    let set = try pair.done()
    XCTAssertEqual(try watchState(pair.fromWatch.context).sets, [set])
    XCTAssertFalse(pair.watch.setEffort(id: set.id, rpe: 8))
  }

  // Scenario: the app ends during the effort question. Red when: the set does not go out at the next start.
  func testTheAppEndsDuringTheEffortQuestion() throws {
    let pair = try Pair()
    pair.open([Make.row("s1", askEffort: true)])
    let frozen = try pair.done()
    let again = try pair.watchAgain()
    again.connected()
    pair.exchange()
    XCTAssertEqual(pair.phone.waitingSets.map { $0.id }, [frozen.id])
    XCTAssertNil(pair.phone.waitingSets.first?.rpe)
  }

  // Scenario: watch app newer than the phone app. Red when: such a set is stored or let go, or the two apps go on
  // writing to each other about it.
  func testWatchAppNewerThanThePhoneApp() throws {
    let pair = try Pair()
    pair.open(threeRows)
    let set = try pair.done()
    pair.fromWatch.mail = []
    pair.fromWatch.context = nil
    var newer = Make.message([set], seq: pair.clock.now() + 1000, v: 2)
    XCTAssertFalse(pair.phone.receive(try LinkWire.pack(newer), fresh: true))
    XCTAssertEqual(pair.phone.waitingSets, [])
    XCTAssertEqual(try phoneState(pair.fromPhone.context).answers.map { $0.a }, [.update])
    let answered = pair.watch.receive(try XCTUnwrap(pair.fromPhone.context), fresh: true)
    XCTAssertEqual(answered.map { $0.answer.a }, [.update])
    XCTAssertEqual(pair.watch.waitingSets, [set])
    XCTAssertTrue(pair.fromWatch.mail.isEmpty, "nothing new to say")

    let sent = pair.fromPhone.contextCount
    newer.seq += 1
    XCTAssertFalse(pair.phone.receive(try LinkWire.pack(newer), fresh: true))
    XCTAssertEqual(pair.fromPhone.contextCount, sent, "the same answer is not sent again")

    // The phone app is updated: the same message, read again from storage, now counts.
    newer.v = 1
    XCTAssertTrue(pair.phone.receive(try LinkWire.pack(newer), fresh: false))
    XCTAssertEqual(pair.phone.waitingSets.map { $0.id }, [set.id])
  }

  // Scenario: unknown field (an answer kind). Red when: the set is dropped, or the two apps write without an end.
  func testAnUnknownAnswerKindKeepsTheSetAndEnds() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.exchange()
    try pair.settleAll(AnswerKind(rawValue: "moved"))
    XCTAssertLessThan(pair.exchange(), 5)
    XCTAssertEqual(pair.phone.waitingSets, [])
    XCTAssertEqual(pair.watch.waitingSets.count, 1)
  }

  // Scenario: reinstall or a new phone. Red when: a lower counter of a new sender is refused, or the old phone's
  // message, read again after a restart, wins because its counter is higher.
  func testReinstallOrANewPhone() throws {
    let pair = try Pair()
    let old = try LinkWire.pack(Make.state([Make.row("old")], link: "phone-old", seq: 9000))
    pair.watch.receive(old, fresh: true)
    let new = try LinkWire.pack(Make.state([Make.row("new")], link: "phone-new", seq: 20))
    pair.watch.receive(new, fresh: true)
    XCTAssertEqual(pair.watch.shown?.row.setKey, "new")
    let again = try pair.watchAgain()
    again.receive(old, fresh: false)
    XCTAssertEqual(again.shown?.row.setKey, "new")
  }

  // Scenarios: older message arrives after a newer one; clock moved back. Red when: the counter follows the clock back,
  // or the watch uses an older message.
  func testClockMovedBackAndAnOlderMessage() throws {
    let pair = try Pair()
    pair.phone.publish(Make.state([Make.row("s1")]))
    let older = try XCTUnwrap(pair.fromPhone.context)
    pair.clock.set(back: 7_200_000)
    pair.phone.publish(Make.state([Make.row("s2")]))
    pair.watch.receive(try XCTUnwrap(pair.fromPhone.context), fresh: true)
    XCTAssertEqual(pair.watch.shown?.row.setKey, "s2")
    pair.watch.receive(older, fresh: true)
    XCTAssertEqual(pair.watch.shown?.row.setKey, "s2")
  }

  // The 400 ms rule. Red when: small changes go out each time, the last one is forgotten, or a tick waits.
  func testSmallChangesWaitAndTicksDoNot() throws {
    let pair = try Pair()
    var state = Make.state(threeRows)
    pair.phone.publish(state)
    XCTAssertEqual(pair.fromPhone.contextCount, 1)
    pair.phone.publish(state)
    XCTAssertEqual(pair.fromPhone.contextCount, 1, "nothing changed")

    pair.clock.pass(100)
    for text in ["a", "b", "c"] {
      state.workout?.text = text
      pair.phone.publish(state)
    }
    XCTAssertEqual(pair.fromPhone.contextCount, 1)
    pair.clock.pass(300)
    XCTAssertEqual(pair.fromPhone.contextCount, 2)
    XCTAssertEqual(try phoneState(pair.fromPhone.context).workout?.text, "c")

    state.workout?.rows.removeFirst()
    pair.phone.publish(state)
    XCTAssertEqual(pair.fromPhone.contextCount, 3, "a tick")
    state.rest = RestState(startedAt: 1, endsAt: 2, next: "")
    pair.phone.publish(state)
    XCTAssertEqual(pair.fromPhone.contextCount, 4, "a rest starts")
    state.rest = nil
    pair.phone.publish(state)
    XCTAssertEqual(pair.fromPhone.contextCount, 5, "a rest ends")
  }

  // Scenario: a setting changes with no rest running. Red when: a setting travels only with a rest, or is lost at its end.
  func testASettingChangesWithNoRestRunning() throws {
    let pair = try Pair()
    var state = Make.state(threeRows)
    pair.phone.publish(state)
    pair.clock.pass(1000)
    state.settings.ringThroughDnd = true
    pair.phone.publish(state)
    XCTAssertEqual(try phoneState(pair.fromPhone.context).settings.ringThroughDnd, true)
    state.rest = RestState(startedAt: 1, endsAt: 2, next: "")
    pair.phone.publish(state)
    state.rest = nil
    pair.phone.publish(state)
    pair.exchange()
    XCTAssertEqual(pair.watch.state?.settings.ringThroughDnd, true)
    XCTAssertNil(pair.watch.state?.rest)
  }

  // Scenario: member without MettleUp Plus. Red when: a lock stops sets that were logged before it.
  func testSetsLoggedBeforeTheLockStillGo() throws {
    let pair = try Pair()
    pair.open(threeRows)
    pair.fromWatch.isReachable = false
    try pair.done()
    var locked = PhoneState.nothingOpen
    locked.lock = LinkLock(title: "MettleUp Plus", text: "")
    pair.phone.publish(locked)
    pair.exchange()
    XCTAssertNil(pair.watch.shown)
    XCTAssertEqual(pair.watch.state?.lock?.title, "MettleUp Plus")
    try pair.settleAll(.saved)
    pair.exchange()
    XCTAssertEqual(pair.watch.waitingSets.count, 0)
  }

  // Scenario: erase, then a late set of the old member. Red when: the erase leaves a set in the phone's inbox, keeps
  // the old install id, or does not tell the watch that no workout is open.
  func testEraseThenALateSetOfTheOldMember() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.exchange()
    try pair.phone.clearAll(newLink: "phone-2")
    XCTAssertEqual(pair.phone.waitingSets, [])
    let sent = try phoneState(pair.fromPhone.context)
    XCTAssertEqual(sent.link, "phone-2")
    XCTAssertNil(sent.workout)
    pair.exchange()
    XCTAssertNil(pair.watch.shown)
    // The watch still has the set and offers it; the rules find no workout.
    XCTAssertEqual(pair.phone.waitingSets.count, 1)
    try pair.settleAll(.noWorkout)
    pair.exchange()
    XCTAssertEqual(pair.watch.waitingSets.count, 0)
  }

  // Red when: the phone tells the watch "no workout" before the app has read its own workout.
  func testThePhoneSaysNothingBeforeTheAppPublished() throws {
    let pair = try Pair()
    pair.phone.connected()
    XCTAssertNil(pair.fromPhone.context)
    XCTAssertTrue(pair.fromPhone.mail.isEmpty)
  }

  // Red when: a state that Apple's session refused is counted as sent.
  func testARefusedStateIsSentWithTheNextPublish() throws {
    let pair = try Pair()
    let state = Make.state(threeRows)
    pair.fromPhone.refusesContext = true
    pair.phone.publish(state)
    XCTAssertNil(pair.fromPhone.context)
    pair.fromPhone.refusesContext = false
    pair.clock.pass(1000)
    pair.phone.publish(state)
    XCTAssertNotNil(pair.fromPhone.context)
  }

  // Scenario: -15s and +15s reach the phone. Red when: an older message that comes late brings the older button back.
  func testTheNewestRestAskWins() throws {
    let pair = try Pair()
    pair.open(threeRows)
    let first = pair.watch.askRest(startedAt: 1000, endsAt: 91_000)
    let older = try XCTUnwrap(pair.fromWatch.context)
    let second = pair.watch.askRest(startedAt: 1000, endsAt: 106_000)
    XCTAssertNotEqual(first.id, second.id)
    XCTAssertTrue(pair.phone.receive(try XCTUnwrap(pair.fromWatch.context), fresh: true))
    XCTAssertTrue(pair.phone.receive(older, fresh: true))
    XCTAssertEqual(pair.phone.restAsk, second)
  }

  // Red when: the ask is gone after it was read, or after a message without one: the phone may have to wait for the
  // rest that it names.
  func testAnAskStaysReadableUntilANewerOne() throws {
    let pair = try Pair()
    pair.open(threeRows)
    XCTAssertNil(pair.phone.restAsk)
    let ask = pair.watch.askRest(startedAt: 1000, endsAt: 91_000)
    pair.exchange()
    XCTAssertEqual(pair.phone.restAsk, ask)
    pair.watch.connected()
    XCTAssertEqual(try watchState(pair.fromWatch.context).restAsk, ask, "it goes with each message")
    pair.watch.dropRestAsk()
    pair.watch.connected()
    XCTAssertNil(try watchState(pair.fromWatch.context).restAsk)
    pair.exchange()
    XCTAssertEqual(pair.phone.restAsk, ask)
    let newer = pair.watch.askRest(startedAt: 200_000, endsAt: 290_000)
    pair.exchange()
    XCTAssertEqual(pair.phone.restAsk, newer)
    try pair.phone.clearAll(newLink: "phone-2")
    XCTAssertNil(pair.phone.restAsk, "nothing of the old member stays")
  }

  // Red when: a button is used although the sets of its message could not be stored.
  func testAnAskWaitsForTheSetsOfItsMessage() throws {
    let pair = try Pair()
    pair.open(threeRows)
    try pair.done()
    pair.watch.askRest(startedAt: 1000, endsAt: 91_000)
    let message = try XCTUnwrap(pair.fromWatch.context)
    pair.phoneDisk.isFull = true
    XCTAssertFalse(pair.phone.receive(message, fresh: true))
    XCTAssertNil(pair.phone.restAsk)
    pair.phoneDisk.isFull = false
    XCTAssertTrue(pair.phone.receive(message, fresh: true))
    XCTAssertNotNil(pair.phone.restAsk)
  }

  // Red when: more than 40 rows go into one message.
  func testAtMost40Rows() throws {
    let pair = try Pair()
    pair.phone.publish(Make.state((1...55).map { Make.row("s\($0)") }))
    XCTAssertEqual(try phoneState(pair.fromPhone.context).workout?.rows.count, 40)
  }
}
