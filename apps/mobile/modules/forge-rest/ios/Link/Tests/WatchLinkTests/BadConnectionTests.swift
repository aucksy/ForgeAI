import Foundation
import XCTest

@testable import WatchLink

/// Scenario: bad connection test. 1,000 workouts, each with its own seed. In every one the air loses, repeats and mixes
/// up messages, both apps restart at bad moments, and both disks refuse some writes. Afterwards the connection is good
/// again, and every set must be in the phone's workout one time, with its own numbers.
///
/// Red when: the watch lets a set go at "got it"; the inbox forgets a set before it is settled; an older message is used;
/// an id or a number changes on the way.
///
/// To run one workout again: WATCH_LINK_SEED=<the seed of the failure>.
final class BadConnectionTests: XCTestCase {
  func testAThousandWorkoutsWithABadConnection() throws {
    var seeds = Array(UInt64(1)...1000)
    if let text = ProcessInfo.processInfo.environment["WATCH_LINK_SEED"], let one = UInt64(text) { seeds = [one] }
    let started = Date()
    var sets = 0
    var restarts = 0
    var lost = 0
    for seed in seeds {
      let run = try BadConnection(seed: seed)
      do {
        try run.play()
      } catch {
        XCTFail("seed \(seed): \(error)")
        return
      }
      sets += run.logged.count
      restarts += run.restarts
      lost += run.lost
    }
    let seconds = Int(Date().timeIntervalSince(started))
    print("bad connection: \(seeds.count) workouts, \(sets) sets, \(restarts) restarts, \(lost) lost, \(seconds) s")
    // Without these the test could pass while nothing bad ever happened. The seeds are fixed, so the counts are too.
    if seeds.count == 1000 {
      XCTAssertGreaterThan(sets, 1000)
      XCTAssertGreaterThan(restarts, 1000)
      XCTAssertGreaterThan(lost, 500)
    }
  }
}

/// SplitMix64: small, and the same numbers on every machine.
private struct Dice {
  private var state: UInt64

  init(seed: UInt64) {
    state = seed
  }

  mutating func next() -> UInt64 {
    state &+= 0x9E37_79B9_7F4A_7C15
    var z = state
    z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9
    z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB
    return z ^ (z >> 31)
  }

  /// 0 to `limit` - 1.
  mutating func roll(_ limit: Int) -> Int {
    Int(next() % UInt64(limit))
  }

  mutating func chance(_ percent: Int) -> Bool {
    roll(100) < percent
  }
}

private struct Broken: Error, CustomStringConvertible {
  let description: String
}

/// One workout, one watch, one phone.
private final class BadConnection {
  /// A ticked row in the phone's saved workout.
  private struct Tick {
    let w: Double?
    let r: Int?
  }

  private var dice: Dice
  private let clock = TestClock()
  private let watchDisk = MemoryStorage()
  private let phoneDisk = MemoryStorage()
  private var fromWatch = Wire()
  private var fromPhone = Wire()
  private var watch: WatchEngine
  private var phone: PhoneEngine
  /// The last sure message each side was given; Apple keeps it and an app reads it again at its start.
  private var keptByPhone: [String: Any]?
  private var keptByWatch: [String: Any]?

  // The phone's database: it stays over a restart.
  private let rows: [LinkRow]
  private var ticks: [String: Tick] = [:]
  private var handled: [String: AnswerKind] = [:]

  /// Every set for which Done said "saved on the watch".
  private(set) var logged: [WatchSet] = []
  /// Every set for which the phone said "got it".
  private var arrived: Set<String> = []
  private(set) var restarts = 0
  private(set) var lost = 0

  init(seed: UInt64) throws {
    var dice = Dice(seed: seed)
    let count = 3 + dice.roll(4)
    // Every second set asks for its effort, so restarts and lost messages also hit an open question.
    rows = (0..<count).map { number in
      Make.row(
        "s\(number)", ex: "ex-\(number % 2)", w: 40 + Double(number) * 2.5, r: 5 + number, askEffort: number % 2 == 1
      )
    }
    self.dice = dice
    watch = try WatchEngine(watch: "watch-1", app: "1", storage: watchDisk, transport: fromWatch, clock: clock)
    phone = try PhoneEngine(link: "phone-1", storage: phoneDisk, transport: fromPhone, clock: clock)
  }

  func play() throws {
    publish()
    for _ in 0..<(rows.count * 6) {
      try step()
      try nothingIsLost()
    }
    try goodConnection()
    try check()
  }

  // MARK: One bad moment

  private func step() throws {
    clock.pass(Int64(dice.roll(900)))
    fromWatch.isReachable = dice.chance(60)
    fromPhone.isReachable = dice.chance(60)
    fromWatch.refusesContext = dice.chance(5)
    fromPhone.refusesContext = dice.chance(5)
    watchDisk.isFull = dice.chance(5)
    phoneDisk.isFull = dice.chance(5)
    switch dice.roll(12) {
    case 0, 1: logOnTheWatch()
    case 2: tickOnThePhone()
    case 3, 4, 5: deliverMail()
    case 6, 7: deliverContext()
    case 8, 9: try runTheRules(mayDie: true)
    case 10: try restartWatch()
    default: try restartPhone()
    }
  }

  private func logOnTheWatch() {
    guard let shown = watch.shown else { return }
    // The member often changes the number, so a set can differ from what the phone ticked itself.
    let w = (shown.row.w ?? 0) + (dice.chance(30) ? 2.5 : 0)
    // A refused write means that the page does not say "saved": the member taps again later.
    if let set = try? watch.done(shown, w: w, r: shown.row.r) { logged.append(set) }
  }

  private func tickOnThePhone() {
    guard let row = rows.first(where: { ticks[$0.setKey] == nil }) else { return }
    ticks[row.setKey] = Tick(w: row.w, r: row.r)
    publish()
  }

  private func deliverMail() {
    let toPhone = dice.chance(50)
    let wire = toPhone ? fromWatch : fromPhone
    guard !wire.mail.isEmpty else { return }
    let index = dice.roll(wire.mail.count)
    let message = wire.mail[index]
    // 25 in 100 stay in the air and come again later.
    if !dice.chance(25) { wire.mail.remove(at: index) }
    if dice.chance(35) {
      lost += 1
      return
    }
    deliver(message, toPhone: toPhone)
  }

  private func deliverContext() {
    let toPhone = dice.chance(50)
    let wire = toPhone ? fromWatch : fromPhone
    guard let message = wire.context else { return }
    if toPhone { keptByPhone = message } else { keptByWatch = message }
    if dice.chance(20) {
      lost += 1  // The app ended before it could read it; it is still kept for the next start.
      return
    }
    deliver(message, toPhone: toPhone)
  }

  private func deliver(_ message: [String: Any], toPhone: Bool) {
    if toPhone {
      if phone.receive(message, fresh: true), let state = try? watchState(message) {
        arrived.formUnion(state.sets.map { $0.id })
      }
    } else {
      watch.receive(message, fresh: true)
    }
  }

  private func restartWatch() throws {
    restarts += 1
    // Fast messages die with the app; the sure one stays.
    let old = fromWatch
    fromWatch = Wire()
    fromWatch.isReachable = old.isReachable
    fromWatch.context = old.context
    watch = try WatchEngine(watch: "watch-1", app: "1", storage: watchDisk, transport: fromWatch, clock: clock)
    if let message = keptByWatch { watch.receive(message, fresh: false) }
    if dice.chance(70) { watch.connected() }
  }

  private func restartPhone() throws {
    restarts += 1
    let old = fromPhone
    fromPhone = Wire()
    fromPhone.isReachable = old.isReachable
    fromPhone.context = old.context
    phone = try PhoneEngine(link: "phone-1", storage: phoneDisk, transport: fromPhone, clock: clock)
    if let message = keptByPhone { _ = phone.receive(message, fresh: false) }
    // The app's JavaScript does not always run.
    if dice.chance(70) { publish() }
  }

  // MARK: The phone's rules, in short (tasks 4.2 and 4.5)

  private func publish() {
    phone.publish(Make.state(rows.filter { ticks[$0.setKey] == nil }))
  }

  private func runTheRules(mayDie: Bool) throws {
    for set in phone.waitingSets {
      let kind: AnswerKind
      if let first = handled[set.id] {
        kind = first
      } else if let tick = ticks[set.setKey] {
        kind = tick.w == set.w && tick.r == set.r ? .already : .differs
      } else {
        guard rows.contains(where: { $0.setKey == set.setKey && $0.exKey == set.exKey }) else {
          throw Broken(description: "a set for a row that does not exist: \(set.setKey)")
        }
        ticks[set.setKey] = Tick(w: set.w, r: set.r)
        publish()
        kind = .saved
      }
      // The app dies after the tick and before the id is written: the next answer is "already".
      if mayDie && dice.chance(10) { return try restartPhone() }
      handled[set.id] = kind
      // It dies after the id is written and before the answer goes out: the first answer again.
      if mayDie && dice.chance(10) { return try restartPhone() }
      // A refused write leaves the set waiting for the next time.
      try? phone.settle(id: set.id, answer: Make.answer(set.id, kind))
    }
  }

  // MARK: The rules of the test

  /// At every moment, a set that Done called saved is still on the watch, or the phone has written its id. The same for
  /// a set that the phone called "got it" and the phone's inbox.
  private func nothingIsLost() throws {
    let onTheWatch = Set(watch.waitingSets.map { $0.id })
    for set in logged where !onTheWatch.contains(set.id) && handled[set.id] == nil {
      throw Broken(description: "\(set.setKey) left the watch before the phone had handled it")
    }
    let inTheInbox = Set(phone.waitingSets.map { $0.id })
    for id in arrived where !inTheInbox.contains(id) && handled[id] == nil {
      throw Broken(description: "\(id) left the inbox before it was handled")
    }
  }

  private func goodConnection() throws {
    for wire in [fromWatch, fromPhone] {
      wire.isReachable = true
      wire.refusesContext = false
    }
    watchDisk.isFull = false
    phoneDisk.isFull = false
    publish()
    phone.connected()
    watch.connected()
    // Two rounds are enough: the sets go over, the answers come back.
    for _ in 0..<2 {
      try deliverAll()
      try runTheRules(mayDie: false)
      try deliverAll()
      clock.pass(5000)
    }
    try deliverAll()
  }

  private func deliverAll() throws {
    var count = 0
    while !fromWatch.mail.isEmpty || !fromPhone.mail.isEmpty {
      count += 1
      if count > 2000 { throw Broken(description: "the two apps write to each other without an end") }
      if !fromWatch.mail.isEmpty { deliver(fromWatch.mail.removeFirst(), toPhone: true) }
      if !fromPhone.mail.isEmpty { deliver(fromPhone.mail.removeFirst(), toPhone: false) }
    }
  }

  private func check() throws {
    if !watch.waitingSets.isEmpty { throw Broken(description: "\(watch.waitingSets.count) sets never left the watch") }
    if !phone.waitingSets.isEmpty { throw Broken(description: "\(phone.waitingSets.count) sets were never settled") }
    if Set(logged.map { $0.id }).count != logged.count { throw Broken(description: "one id for two sets") }
    if Set(logged.map { $0.setKey }).count != logged.count { throw Broken(description: "one row was logged two times") }
    for set in logged {
      guard let kind = handled[set.id] else { throw Broken(description: "\(set.setKey) was lost") }
      guard let tick = ticks[set.setKey] else { throw Broken(description: "\(set.setKey) is not in the workout") }
      let same = tick.w == set.w && tick.r == set.r
      if same != (kind == .saved || kind == .already) {
        throw Broken(description: "\(set.setKey) has the answer \(kind.rawValue) and other numbers in the workout")
      }
    }
    if handled.count != logged.count { throw Broken(description: "\(handled.count) handled, \(logged.count) logged") }
    let state = watch.state?.workout?.rows.map { $0.setKey }
    let open = rows.filter { ticks[$0.setKey] == nil }.map { $0.setKey }
    if state != open { throw Broken(description: "the watch shows other rows than the phone has open") }
  }
}
