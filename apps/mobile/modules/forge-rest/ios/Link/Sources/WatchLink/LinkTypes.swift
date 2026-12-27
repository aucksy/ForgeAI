import Foundation

// The link contract, version 1 (design.md section 2). One message per direction, each `["v": 1, "json": "<text>"]`.
//
// Times, counters and workout ids are Int64, never Int: on many Apple Watches Int has only 32 bits, and a time in
// milliseconds does not fit in it.
//
// Reading is forgiving on purpose (design.md 2.3 number 4): an unknown field is ignored, a missing or odd field gets
// its empty value, and one broken row, set or answer never spoils the rest of the message. The phone's rules decide
// what an empty value means ("unreadable", "kept"). Only what gives a thing its identity is required.

/// The version of the messages this code writes. An app that reads a higher one answers its sets with `update`.
let linkVersion = 1

// MARK: - Phone to watch

/// Everything the watch needs to know, in one message.
struct PhoneState: Codable, Equatable, Sendable {
  var v: Int
  /// The install id of the phone app.
  var link: String
  var seq: Int64
  /// When it was written, ms.
  var at: Int64
  var settings: LinkSettings
  /// Present = the member needs MettleUp Plus.
  var lock: LinkLock?
  /// Absent = no workout is open.
  var workout: LinkWorkout?
  /// The workout that closed, until the next one starts.
  var ended: LinkEnded?
  /// Absent = no rest.
  var rest: RestState?
  /// The id of the newest rest button that the phone has settled. Only with an open workout.
  var restHeard: String?
  /// No rest runs, and this is the start of the newest rest that the phone knows is over, ms. "No rest" without it is
  /// no proof: the iPhone app may have just started.
  var restOver: Int64?
  /// How the workout that closed newest and the ones in the watch's `asks` ended, at most 5; nil = nothing to say.
  var fates: [LinkFate]?
  var answers: [SetAnswer]

  enum CodingKeys: String, CodingKey {
    case v, link, seq, at, settings, lock, workout, ended, rest, restHeard, restOver, fates, answers
  }
}

extension PhoneState {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    v = box.value(.v, or: linkVersion)
    link = box.value(.link, or: "")
    seq = box.value(.seq, or: 0)
    at = box.value(.at, or: 0)
    settings = box.value(.settings, or: .empty)
    // These four use `try`: a broken workout must not read as "no workout is open".
    lock = try box.decodeIfPresent(LinkLock.self, forKey: .lock)
    workout = try box.decodeIfPresent(LinkWorkout.self, forKey: .workout)
    ended = try box.decodeIfPresent(LinkEnded.self, forKey: .ended)
    rest = try box.decodeIfPresent(RestState.self, forKey: .rest)
    restHeard = box.maybe(.restHeard)
    restOver = box.maybe(.restOver)
    fates = box.maybeList(.fates)
    answers = box.list(.answers)
  }

  /// No workout, no rest, empty settings: what a watch hears after "Erase or start over".
  static let nothingOpen = PhoneState(
    v: linkVersion, link: "", seq: 0, at: 0, settings: .empty,
    lock: nil, workout: nil, ended: nil, rest: nil, answers: []
  )

  /// The same state without the parts the engine fills in at each send. Two states with the same body say the same.
  var body: PhoneState {
    var copy = self
    copy.v = linkVersion
    copy.link = ""
    copy.seq = 0
    copy.at = 0
    copy.answers = []
    return copy
  }
}

struct LinkSettings: Codable, Equatable, Sendable {
  /// The Apple Watch does not read it. The iPhone app has no such switch, so it is false, or an old value of an Android
  /// backup. The watch buzzes in every Focus when Apple lets it: he started the rest himself and only he feels it.
  var ringThroughDnd: Bool
  var openOnWatch: Bool
  /// "#RRGGBB", or "" for the app's own colour.
  var accent: String
  /// "kg" or "lb".
  var unit: String
  var askEffort: Bool

  enum CodingKeys: String, CodingKey {
    case ringThroughDnd, openOnWatch, accent, unit, askEffort
  }

  static let empty = LinkSettings(ringThroughDnd: false, openOnWatch: false, accent: "", unit: "kg", askEffort: false)
}

extension LinkSettings {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    ringThroughDnd = box.value(.ringThroughDnd, or: false)
    openOnWatch = box.value(.openOnWatch, or: false)
    accent = box.value(.accent, or: "")
    unit = box.value(.unit, or: "kg")
    askEffort = box.value(.askEffort, or: false)
  }
}

struct LinkLock: Codable, Equatable, Sendable {
  var title: String
  var text: String

  enum CodingKeys: String, CodingKey {
    case title, text
  }
}

extension LinkLock {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    title = box.value(.title, or: "")
    text = box.value(.text, or: "")
  }
}

struct LinkWorkout: Codable, Equatable, Sendable {
  /// The start time of the workout, ms.
  var id: Int64
  var title: String
  var text: String
  var paused: Bool
  /// The next rows in the phone's order, at most 40.
  var rows: [LinkRow]
  /// True = there is no exercise in it yet; else absent. No rows alone may also mean that all sets are done.
  var empty: Bool?

  enum CodingKeys: String, CodingKey {
    case id, title, text, paused, rows, empty
  }
}

extension LinkWorkout {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    id = try box.decode(Int64.self, forKey: .id)
    title = box.value(.title, or: "")
    text = box.value(.text, or: "")
    paused = box.value(.paused, or: false)
    rows = box.list(.rows)
    empty = box.maybe(.empty)
  }
}

/// One set still to do. The fields mean the same as on the Wear OS watch (WearWire.kt).
struct LinkRow: Codable, Equatable, Sendable {
  var exKey: String
  var setKey: String
  var label: String
  var title: String
  /// "Set 3 of 5".
  var set: String
  /// The numbers of the previous time.
  var last: String
  var goal: String
  /// What a plain tick on the phone would save, as the phone wrote it; nil when the row is empty.
  var values: String?
  /// The row has nothing to save yet.
  var open: Bool
  /// The row has a weight box / a reps box.
  var wOn: Bool
  var rOn: Bool
  /// Weight in the member's unit and reps; nil = the box is empty.
  var w: Double?
  var r: Int?
  /// One crown step of weight, in the member's unit.
  var step: Double
  var warm: Bool
  /// The phone refuses this row without a weight.
  var wNeed: Bool
  var askEffort: Bool
  /// Seconds of rest after this set; 0 = none.
  var rest: Int
  /// The set above that gives this row its numbers (an empty row) or changes them (`from.carry`). An older phone app
  /// sends it only for an empty row, or never.
  var from: LinkFrom?
  /// The boxes whose number was typed on the phone for this set: "w", "r" or "wr". nil = none, or an older phone app.
  var typed: String?

  enum CodingKeys: String, CodingKey {
    case exKey, setKey, label, title, set, last, goal, values, open, wOn, rOn, w, r, step, warm, wNeed, askEffort, rest
    case from, typed
  }
}

extension LinkRow {
  var typedW: Bool { typed?.contains("w") == true }
  var typedR: Bool { typed?.contains("r") == true }
}

/// `PlanFrom` of livePlan.ts: the set above, and the two forms of its numbers in words.
struct LinkFrom: Codable, Equatable, Sendable {
  var setKey: String
  /// "{w} kg × {r}": for a weight above 0, and for a set that always names its weight (`bare` is nil).
  var w: String?
  /// "{reps}": without a weight.
  var bare: String?
  /// Only for a row with numbers: when and how the set above changes them. nil = an empty row, which copies them.
  var carry: LinkCarry?
}

/// `PlanCarry` of livePlan.ts (R-1172): what the app's own rule answered for this row. `LogRules.carried` does the sum.
struct LinkCarry: Codable, Equatable, Sendable {
  /// The planned numbers of the set above, as its boxes show them; nil = no box, or an empty one.
  var w: Double?
  var r: Int?
  /// The reps this row asks for at the Target's weight; nil = the reps of the set above.
  var goal: Int?
  /// The Target's weight: a lighter weight asks for more reps. nil = no such sum.
  var target: Double?
  /// At the weight of this row's own previous set; nil = no previous set.
  var own: LinkOwn?
  /// So many reps the row may ask for above what was just done, up to its plan.
  var extra: Int
}

struct LinkOwn: Codable, Equatable, Sendable {
  var w: Double?
  var goal: Int
  /// Never fewer reps than this.
  var least: Int
}

extension LinkRow {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    self.exKey = try box.decode(String.self, forKey: .exKey)
    self.setKey = try box.decode(String.self, forKey: .setKey)
    self.label = box.value(.label, or: "")
    self.title = box.value(.title, or: "")
    self.set = box.value(.set, or: "")
    self.last = box.value(.last, or: "")
    self.goal = box.value(.goal, or: "")
    self.values = box.maybe(.values)
    self.open = box.value(.open, or: false)
    self.wOn = box.value(.wOn, or: false)
    self.rOn = box.value(.rOn, or: false)
    self.w = box.maybe(.w)
    self.r = box.maybe(.r)
    self.step = box.value(.step, or: 2.5)
    self.warm = box.value(.warm, or: false)
    self.wNeed = box.value(.wNeed, or: false)
    self.askEffort = box.value(.askEffort, or: false)
    self.rest = box.value(.rest, or: 0)
    self.from = box.maybe(.from)
    self.typed = box.maybe(.typed)
  }
}

struct LinkEnded: Codable, Equatable, Sendable {
  var id: Int64
  /// "saved" or "discarded".
  var how: String

  enum CodingKeys: String, CodingKey {
    case id, how
  }
}

extension LinkEnded {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    id = try box.decode(Int64.self, forKey: .id)
    how = box.value(.how, or: "")
  }
}

/// How a workout ended, as the phone's database says it (plan apple-watch-health-and-testflight, design.md 2.5). Apple
/// Health gets a workout only after "saved".
struct LinkFate: Codable, Equatable, Sendable {
  var id: Int64
  /// "saved" or "discarded".
  var how: String
  /// Only with "saved": the start and the time trained, together, ms.
  var endedAt: Int64?

  enum CodingKeys: String, CodingKey {
    case id, how, endedAt
  }
}

extension LinkFate {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    id = try box.decode(Int64.self, forKey: .id)
    how = box.value(.how, or: "")
    endedAt = box.maybe(.endedAt)
  }
}

struct RestState: Codable, Equatable, Sendable {
  var startedAt: Int64
  var endsAt: Int64
  /// The name of what comes after the rest.
  var next: String
  /// When the iPhone's alert "Rest is over" will show; nil = it will not, or an older phone app.
  var alertAt: Int64?

  enum CodingKeys: String, CodingKey {
    case startedAt, endsAt, next, alertAt
  }
}

extension RestState {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    startedAt = try box.decode(Int64.self, forKey: .startedAt)
    endsAt = try box.decode(Int64.self, forKey: .endsAt)
    next = box.value(.next, or: "")
    alertAt = box.maybe(.alertAt)
  }
}

/// The phone's answer kinds (design.md section 3). A struct and not an enum: a newer phone may send a kind this watch
/// does not know, and that must not break the message.
struct AnswerKind: RawRepresentable, Codable, Hashable, Sendable {
  let rawValue: String

  init(rawValue: String) {
    self.rawValue = rawValue
  }

  static let saved = AnswerKind(rawValue: "saved")
  static let already = AnswerKind(rawValue: "already")
  static let differs = AnswerKind(rawValue: "differs")
  static let kept = AnswerKind(rawValue: "kept")
  static let noWorkout = AnswerKind(rawValue: "noWorkout")
  static let unreadable = AnswerKind(rawValue: "unreadable")
  /// Not final: the set stays on the watch until the phone app is updated.
  static let update = AnswerKind(rawValue: "update")

  /// The set may leave the watch. False for `update` and for every kind this version does not know: keeping a set one
  /// time too many is harmless, dropping it is not.
  var isFinal: Bool {
    switch self {
    case .saved, .already, .differs, .kept, .noWorkout, .unreadable: return true
    default: return false
    }
  }
}

struct SetAnswer: Codable, Equatable, Sendable {
  var id: String
  var a: AnswerKind
  var label: String
  /// The phone's numbers, when they differ from the watch's.
  var w: Double?
  var r: Int?
  var unit: String?

  enum CodingKeys: String, CodingKey {
    case id, a, label, w, r, unit
  }
}

extension SetAnswer {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    id = try box.decode(String.self, forKey: .id)
    a = try box.decode(AnswerKind.self, forKey: .a)
    label = box.value(.label, or: "")
    w = box.maybe(.w)
    r = box.maybe(.r)
    unit = box.maybe(.unit)
  }
}

// MARK: - Watch to phone

/// Every set the phone has not answered yet.
struct WatchState: Codable, Equatable, Sendable {
  var v: Int
  /// The install id of the watch app.
  var watch: String
  var seq: Int64
  /// Version and build number of the watch app.
  var app: String
  /// The outbox, oldest first, at most 100.
  var sets: [WatchSet]
  /// How many sets wait behind them.
  var more: Int
  /// The newest −15s, +15s or end of a rest that the phone has not heard yet. An older phone app ignores it.
  var restAsk: RestAsk?
  /// The workouts whose end the watch must still hear, at most 5; nil = none.
  var asks: [Int64]?

  enum CodingKeys: String, CodingKey {
    case v, watch, seq, app, sets, more, restAsk, asks
  }
}

extension WatchState {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    v = box.value(.v, or: linkVersion)
    watch = box.value(.watch, or: "")
    seq = box.value(.seq, or: 0)
    app = box.value(.app, or: "")
    sets = box.list(.sets)
    more = box.value(.more, or: 0)
    restAsk = box.maybe(.restAsk)
    asks = box.maybeList(.asks)
  }
}

/// "This rest shall end then." Never "15 more", so a repeat changes nothing.
struct RestAsk: Codable, Equatable, Sendable {
  /// Made at the tap. The phone uses one id one time.
  var id: String
  /// The first start of the rest that he changed, ms.
  var startedAt: Int64
  /// The wanted end, ms; the moment of the tap when he ended the rest.
  var endsAt: Int64
  /// The time of the tap, ms.
  var at: Int64

  enum CodingKeys: String, CodingKey {
    case id, startedAt, endsAt, at
  }
}

/// One set, frozen at Done.
struct WatchSet: Codable, Equatable, Sendable {
  /// Made at Done. The phone saves one id one time.
  var id: String
  /// The outbox counter: the order in which the sets were logged.
  var n: Int64
  /// The start time of the workout, ms.
  var workout: Int64
  var exKey: String
  var setKey: String
  var label: String
  var values: String?
  /// Weight in `unit`; nil = the member gave none.
  var w: Double?
  var r: Int?
  var rpe: Double?
  var unit: String
  /// The Done time, ms.
  var at: Int64

  enum CodingKeys: String, CodingKey {
    case id, n, workout, exKey, setKey, label, values, w, r, rpe, unit, at
  }
}

extension WatchSet {
  init(from decoder: any Decoder) throws {
    let box = try decoder.container(keyedBy: CodingKeys.self)
    // Only the id is required. A set without a row still reaches the phone's rules, which answer "unreadable".
    id = try box.decode(String.self, forKey: .id)
    if id.isEmpty {
      throw DecodingError.dataCorruptedError(forKey: .id, in: box, debugDescription: "a set without an id")
    }
    n = box.value(.n, or: 0)
    workout = box.value(.workout, or: 0)
    exKey = box.value(.exKey, or: "")
    setKey = box.value(.setKey, or: "")
    label = box.value(.label, or: "")
    values = box.maybe(.values)
    w = box.maybe(.w)
    r = box.maybe(.r)
    rpe = box.maybe(.rpe)
    unit = box.value(.unit, or: "kg")
    at = box.value(.at, or: 0)
  }
}

// MARK: - The envelope

/// Turns a message into the dictionary Apple's WatchConnectivity carries, and back.
enum LinkWire {
  struct NotALinkMessage: Error {}

  static func text<T: Encodable>(_ value: T) throws -> String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys]
    return String(decoding: try encoder.encode(value), as: UTF8.self)
  }

  static func read<T: Decodable>(_ type: T.Type, text: String) throws -> T {
    try JSONDecoder().decode(type, from: Data(text.utf8))
  }

  static func pack<T: Encodable>(_ value: T) throws -> [String: Any] {
    let json = try text(value)
    return ["v": linkVersion, "json": json]
  }

  static func unpack<T: Decodable>(_ type: T.Type, from message: [String: Any]) throws -> T {
    guard let json = message["json"] as? String else { throw NotALinkMessage() }
    return try read(type, text: json)
  }
}

// MARK: - Forgiving reads

extension KeyedDecodingContainer {
  /// The value, or `fallback` when it is missing, null or of another type.
  fileprivate func value<T: Decodable>(_ key: Key, or fallback: T) -> T {
    maybe(key) ?? fallback
  }

  /// The value, or nil when it is missing, null or of another type.
  fileprivate func maybe<T: Decodable>(_ key: Key) -> T? {
    do {
      return try decodeIfPresent(T.self, forKey: key)
    } catch {
      return nil
    }
  }

  /// The list without the items that cannot be read.
  fileprivate func list<T: Decodable>(_ key: Key) -> [T] {
    maybeList(key) ?? []
  }

  /// The same, but nil when there is no list.
  fileprivate func maybeList<T: Decodable>(_ key: Key) -> [T]? {
    let items: [OneOrNothing<T>]? = maybe(key)
    return items?.compactMap { $0.item }
  }
}

private struct OneOrNothing<T: Decodable>: Decodable {
  let item: T?

  init(from decoder: any Decoder) throws {
    do {
      item = try T(from: decoder)
    } catch {
      item = nil
    }
  }
}
