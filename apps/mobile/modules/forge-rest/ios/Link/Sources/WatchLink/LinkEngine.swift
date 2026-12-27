import Foundation

/// The way out of this device: `WCSession` in the apps, a double in the tests.
///
/// The engines call it while they hold their lock, so that messages leave in the order of their counter. It must
/// therefore never call an engine back before it returns.
protocol LinkTransport: AnyObject, Sendable {
  /// The other app can take a message at once.
  var isReachable: Bool { get }
  /// The fast road; the message may be lost.
  func sendNow(_ message: [String: Any])
  /// The sure road: replaces the waiting message with this newer one and delivers it when it can.
  func putContext(_ message: [String: Any]) throws
}

/// The time, and a call later. A double in the tests, so no test waits.
protocol LinkClock: Sendable {
  /// Now, in ms since 1970.
  func now() -> Int64
  /// Runs `work` after `ms`. Never before `after` has returned.
  func after(_ ms: Int64, _ work: @escaping @Sendable () -> Void)
}

struct SystemLinkClock: LinkClock {
  func now() -> Int64 {
    Int64(Date().timeIntervalSince1970 * 1000)
  }

  func after(_ ms: Int64, _ work: @escaping @Sendable () -> Void) {
    Task {
      try? await Task.sleep(nanoseconds: UInt64(max(ms, 0)) * 1_000_000)
      work()
    }
  }
}

/// The row on the watch's screen, with everything Done needs. The page gives this same value back at Done, so a
/// message that arrives in between cannot move the set to another row, workout or unit.
struct ShownSet: Equatable, Sendable {
  let workout: Int64
  let row: LinkRow
  let unit: String
}

// Both engines are a final class with one lock, not an actor. Apple calls the session's delegate on its own background
// queue and expects the reply inside that call, and Done must know at once whether the set is on the disk; an actor
// would make both wait for a later moment. `@unchecked Sendable` is right because every stored `var` is private and is
// only touched inside `locked`.

// MARK: - The watch

final class WatchEngine: @unchecked Sendable {
  /// How long the effort question stays open.
  static let effortMs: Int64 = 4000
  private static let file = "phone-state.json"

  private let lock = NSLock()
  private let watch: String
  private let app: String
  private let storage: any LinkStorage
  private let transport: any LinkTransport
  private let clock: any LinkClock
  private let maxSets: Int
  private var counter: SentCounter
  private var outbox: Outbox
  private var kept: Notices
  /// The newest message of the phone, kept on the disk: after a restart the watch goes on with no phone near.
  private var phone: PhoneState?
  /// Answers in the phone's previous message for sets that are not here. The phone has heard that once.
  private var confirmed: Set<String> = []
  /// Goes with each message until `dropRestAsk`. Only in memory: `WatchPages` keeps it over a restart.
  private var restAsk: RestAsk?
  /// Only in memory: `run.json` keeps them over a restart.
  private var asks: [Int64] = []

  /// `watch` is the watch's install id. After making the engine, call `connected()` as soon as the session is active.
  init(
    watch: String, app: String, storage: any LinkStorage, transport: any LinkTransport,
    clock: any LinkClock = SystemLinkClock(), maxSets: Int = 100
  ) throws {
    self.watch = watch
    self.app = app
    self.storage = storage
    self.transport = transport
    self.clock = clock
    self.maxSets = maxSets
    counter = try SentCounter(storage: storage)
    outbox = try Outbox(storage: storage)
    kept = try Notices(storage: storage)
    phone = try storage.load(PhoneState.self, from: Self.file)
  }

  var state: PhoneState? {
    locked { phone }
  }

  /// Every set without a final answer, oldest first.
  var waitingSets: [WatchSet] {
    locked { outbox.sets }
  }

  /// The sets that were not saved, or saved in another way, and that he has not seen yet, oldest first.
  var notices: [Notice] {
    locked { kept.all }
  }

  /// OK on the page of this notice.
  func noticeSeen(id: String) {
    locked { kept.seen(id: id) }
  }

  var shown: ShownSet? { nextSet(phoneNear: true) }

  /// The set that the watch shows; with the phone away not one that only the phone can log (`nextRow`).
  func nextSet(phoneNear: Bool) -> ShownSet? {
    locked {
      guard let phone, let workout = phone.workout,
        let row = nextRow(state: phone, outbox: outbox, phoneNear: phoneNear)
      else { return nil }
      return ShownSet(workout: workout.id, row: row, unit: phone.settings.unit)
    }
  }

  /// Done. Returns after the set is on the disk; throws when it is not, and then the page must not say "Saved".
  /// When the row asks for the effort, the set leaves after `setEffort`, or by itself after 4 seconds.
  func done(_ shown: ShownSet, w: Double?, r: Int?) throws -> WatchSet {
    let asks = LogRules.asksEffort(shown.row)
    return try locked {
      let frozen = try outbox.freeze(
        row: shown.row, workout: shown.workout, w: w, r: r, unit: shown.unit, at: clock.now(), askingEffort: asks
      )
      if asks {
        let id = frozen.id
        clock.after(Self.effortMs) { [weak self] in
          _ = self?.setEffort(id: id, rpe: nil)
        }
      }
      if !outbox.waiting(max: 1).sets.isEmpty { send() }
      return frozen
    }
  }

  /// The answer to the effort question; nil = no effort. False = the effort is not on the set: the question was
  /// closed already, or the disk refused it. The set goes out in every case.
  @discardableResult
  func setEffort(id: String, rpe: Double?) -> Bool {
    locked {
      do {
        guard try outbox.setEffort(id: id, rpe: rpe) else { return false }
        send()
        return true
      } catch {
        send()
        return false
      }
    }
  }

  /// A message of the phone. `fresh` = delivered just now; false = read again from the session's own storage.
  /// Returns the sets it answers, for the words on the page.
  @discardableResult
  func receive(_ message: [String: Any], fresh: Bool) -> [AnsweredSet] {
    locked {
      guard let new = try? LinkWire.unpack(PhoneState.self, from: message) else { return [] }
      let lastLink = phone?.link ?? ""
      // Stricter than the counter alone: after a reinstall the new phone app may count lower than the old one did,
      // so an old message read again could win with its higher counter. From another sender only a fresh one counts.
      guard fresh || lastLink.isEmpty || new.link == lastLink else { return [] }
      guard LinkSeq.accept(seq: new.seq, link: new.link, lastSeq: phone?.seq ?? 0, lastLink: lastLink, fresh: fresh)
      else { return [] }
      // The state first, then the outbox. The app may end in between: the set then still waits and is answered again.
      // The other way round, the old state would show the row of a saved set once more.
      do {
        try storage.save(new, to: Self.file)
      } catch {
        return []  // Not used: the other road or the next message brings it again.
      }
      phone = new
      // The notices before the sets go: when the app ends in between, the set is here two times and never zero times.
      // A failed write of either leaves the sets in the outbox; the phone repeats its answers in the next message.
      let isNoted = (try? kept.add(Notice.made(by: new, waiting: outbox.sets))) != nil
      let answered = isNoted ? (try? outbox.answer(new.answers)) ?? [] : []
      if phoneMustHear(after: new.answers) { send() }
      return answered
    }
  }

  /// Asks the phone to end the rest that began at `startedAt` at `endsAt`. It takes the place of the ask before it.
  /// After a restart give the old `id` and `at` again: the phone then knows that it is no new tap.
  @discardableResult
  func askRest(startedAt: Int64, endsAt: Int64, id: String = UUID().uuidString, at: Int64? = nil) -> RestAsk {
    locked {
      let ask = RestAsk(id: id, startedAt: startedAt, endsAt: endsAt, at: at ?? clock.now())
      restAsk = ask
      send()
      return ask
    }
  }

  /// The phone has heard the ask, or a newer rest runs: the next message goes without it.
  func dropRestAsk() {
    locked { restAsk = nil }
  }

  /// The workouts whose end the phone must tell (`RunBook.asks`). They go with each message until the list changes.
  func setAsks(_ ids: [Int64]) {
    locked {
      if ids == asks { return }
      asks = ids
      send()
    }
  }

  /// At start, when the session is active, and when the phone becomes reachable.
  func connected() {
    locked { send() }
  }

  /// A set the phone said nothing about, or an answer the phone still repeats for a set that has left. Answers for sets
  /// that stay (`update`, unknown kinds) are no reason: the two apps would write to each other without an end. Each such
  /// answer is confirmed one time: only its own watch can end it, and that watch may be gone for ever.
  private func phoneMustHear(after answers: [SetAnswer]) -> Bool {
    let answered = Set(answers.map { $0.id })
    let gone = answered.subtracting(outbox.sets.map { $0.id })
    defer { confirmed = gone }
    return outbox.waiting(max: maxSets).sets.contains { !answered.contains($0.id) } || !gone.isSubset(of: confirmed)
  }

  /// Only inside `locked`. A failure loses nothing: the sets stay in the outbox for the next call.
  private func send() {
    let part = outbox.waiting(max: maxSets)
    guard let seq = try? counter.next(now: clock.now()) else { return }
    let state = WatchState(
      v: linkVersion, watch: watch, seq: seq, app: app, sets: part.sets, more: part.more, restAsk: restAsk,
      asks: asks.isEmpty ? nil : asks
    )
    guard let message = try? LinkWire.pack(state) else { return }
    try? transport.putContext(message)
    if transport.isReachable { transport.sendNow(message) }
  }

  private func locked<T>(_ work: () throws -> T) rethrows -> T {
    lock.lock()
    defer { lock.unlock() }
    return try work()
  }
}

// MARK: - The phone

final class PhoneEngine: @unchecked Sendable {
  /// Changes go out at most this often, as on the Android card. Ticks, rests and answers do not wait.
  static let everyMs: Int64 = 400

  private let lock = NSLock()
  private let transport: any LinkTransport
  private let clock: any LinkClock
  private let maxRows: Int
  private var link: String
  private var counter: SentCounter
  private var inbox: Inbox
  /// What the app published, without the parts filled in at each send. nil until the first `publish` of this run:
  /// before that nobody knows whether a workout is open, so nothing is sent.
  private var latest: PhoneState?
  /// `latest` has not left by the sure road yet.
  private var unsent = false
  private var sendPlanned = false
  private var lastSentAt: Int64?
  /// Sets of a watch app newer than this phone app. Not stored: they stay on the watch, and after the phone app is
  /// updated the same message must count as new.
  private var tooNew: [String: [SetAnswer]] = [:]
  private var newestAsk: RestAsk?
  private var newestAsks: [Int64] = []

  /// `link` is the phone's install id.
  init(
    link: String, storage: any LinkStorage, transport: any LinkTransport, clock: any LinkClock = SystemLinkClock(),
    maxRows: Int = 40, maxAnswers: Int = 100
  ) throws {
    self.link = link
    self.transport = transport
    self.clock = clock
    self.maxRows = maxRows
    counter = try SentCounter(storage: storage)
    inbox = try Inbox(storage: storage, maxAnswers: maxAnswers)
  }

  /// The app's newest state. The counter, the link, the time and the answers are filled in here.
  func publish(_ state: PhoneState) {
    locked {
      var new = state.body
      if let rows = new.workout?.rows, rows.count > maxRows {
        new.workout?.rows = Array(rows.prefix(maxRows))
      }
      let before = latest
      if new == before && !unsent { return }
      latest = new
      unsent = true
      guard let old = before, let lastSentAt, !Self.isUrgent(from: old, to: new) else { return send() }
      let passed = clock.now() - lastSentAt
      // A negative time means that the clock was set back: send now.
      guard passed >= 0 && passed < Self.everyMs else { return send() }
      if sendPlanned { return }
      sendPlanned = true
      clock.after(Self.everyMs - passed) { [weak self] in self?.sendWhatWaits() }
    }
  }

  /// A message of the watch. True = "got it": every set in it is on the phone's disk. That is not an answer.
  func receive(_ message: [String: Any], fresh: Bool) -> Bool {
    locked {
      guard let new = try? LinkWire.unpack(WatchState.self, from: message) else { return false }
      if max(new.v, message["v"] as? Int ?? 0) > linkVersion {
        let answers = new.sets.map {
          SetAnswer(id: $0.id, a: .update, label: $0.label, w: nil, r: nil, unit: nil)
        }
        if (tooNew[new.watch] ?? []) != answers {
          tooNew[new.watch] = answers
          send()
        }
        return false
      }
      tooNew[new.watch] = nil
      let accepted = LinkSeq.accept(
        seq: new.seq, link: new.watch, lastSeq: inbox.lastSeq, lastLink: inbox.lastWatch, fresh: fresh
      )
      // Not accepted = the second copy of a message, or an older one: its sets were stored then.
      guard accepted else {
        // The phone app started again and reads the newest message once more: it still has to answer the question in it.
        if new.watch == inbox.lastWatch && new.seq == inbox.lastSeq { newestAsks = new.asks ?? [] }
        return true
      }
      // Not stored = the message comes again, and its rest button must not run before its sets.
      guard inbox.store(new) else { return false }
      if let ask = new.restAsk { newestAsk = ask }
      newestAsks = new.asks ?? []
      return true
    }
  }

  /// The newest rest button of the watch. It stays readable, also after a message without one: whoever uses it
  /// remembers which ids are used. Read it after the sets of the same message are settled.
  var restAsk: RestAsk? {
    locked { newestAsk }
  }

  /// The workouts whose end the watch still asks for, from its newest message. The app answers in `fates`.
  var asks: [Int64] {
    locked { newestAsks }
  }

  /// The sets the app's rules must still settle.
  var waitingSets: [WatchSet] {
    locked { inbox.waiting() }
  }

  /// The answer for one set, only after the read-back of design.md section 3. When it throws, the set still waits.
  /// Publish the state without the set's row first: this sends at once, and with the older state the watch would show
  /// the row of a saved set as the next one again.
  func settle(id: String, answer: SetAnswer) throws {
    try locked {
      try inbox.settle(id: id, answer: answer)
      send()
    }
  }

  /// "Erase or start over": nothing of the old member stays, and the watch hears from a new sender that no workout is
  /// open. When it throws, nothing was erased.
  func clearAll(newLink: String) throws {
    try locked {
      try inbox.clearAll()
      link = newLink
      tooNew = [:]
      newestAsk = nil
      newestAsks = []
      latest = .nothingOpen
      unsent = true
      send()
    }
  }

  /// When the session is active, and when the watch becomes reachable.
  func connected() {
    locked { send() }
  }

  private func sendWhatWaits() {
    locked {
      sendPlanned = false
      if unsent { send() }
    }
  }

  /// A tick, a rest that starts or ends, another workout, its end, an answer to `asks`, or the lock.
  private static func isUrgent(from old: PhoneState, to new: PhoneState) -> Bool {
    if old.rest != new.rest || old.ended != new.ended || old.lock != new.lock || old.fates != new.fates { return true }
    if old.workout?.id != new.workout?.id { return true }
    return rowKeys(old) != rowKeys(new)
  }

  private static func rowKeys(_ state: PhoneState) -> [[String]] {
    let rows: [LinkRow] = state.workout?.rows ?? []
    return rows.map { [$0.exKey, $0.setKey] }
  }

  /// Only inside `locked`. A failure loses nothing: the state and the answers stay for the next call.
  private func send() {
    guard var state = latest else { return }
    unsent = true
    let now = clock.now()
    guard let seq = try? counter.next(now: now) else { return }
    state.link = link
    state.seq = seq
    state.at = now
    let answers = inbox.pendingAnswers()
    let known = Set(answers.map { $0.id })
    let needUpdate: [SetAnswer] = tooNew.values.flatMap { $0 }
    state.answers = answers + needUpdate.filter { !known.contains($0.id) }
    guard let message = try? LinkWire.pack(state) else { return }
    lastSentAt = now
    if (try? transport.putContext(message)) != nil { unsent = false }
    if transport.isReachable { transport.sendNow(message) }
  }

  private func locked<T>(_ work: () throws -> T) rethrows -> T {
    lock.lock()
    defer { lock.unlock() }
    return try work()
  }
}
