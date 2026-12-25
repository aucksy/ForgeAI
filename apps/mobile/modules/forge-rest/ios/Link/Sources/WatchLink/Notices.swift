import Foundation

// A set that was not saved, or saved in another way, is never forgotten (plan apple-watch-screens, design.md section 8).

/// A set that left the watch and that he must hear about. It stays until he tapped OK, also after the app ended.
struct Notice: Codable, Equatable, Sendable {
  /// Why the phone keeps a set with a question.
  enum Why: String, Codable, Sendable {
    /// That workout is not open any more.
    case finished
    /// The set has no weight, and the phone still has its row.
    case weight
    case removed
  }

  let set: WatchSet
  let answer: SetAnswer
  /// Only for the answer `kept`.
  let why: Why?

  // `self.`: a body that starts with the bare word "set" reads as a setter, and does not compile.
  var id: String { self.set.id }

  /// The notices of one message of the phone, for the sets that still wait here.
  static func made(by state: PhoneState, waiting: [WatchSet]) -> [Notice] {
    var made: [Notice] = []
    for set in waiting {
      guard let answer = state.answers.first(where: { $0.id == set.id }) else { continue }
      switch answer.a {
      case .noWorkout, .unreadable, .differs:
        made.append(Notice(set: set, answer: answer, why: nil))
      case .kept:
        made.append(Notice(set: set, answer: answer, why: reason(set, state)))
      default:
        break
      }
    }
    return made
  }

  private static func reason(_ set: WatchSet, _ state: PhoneState) -> Why {
    guard let workout = state.workout, workout.id == set.workout else { return .finished }
    let isThere = workout.rows.contains { $0.exKey == set.exKey && $0.setKey == set.setKey }
    return set.w == nil && isThere ? .weight : .removed
  }
}

/// The file with all notices, oldest first. A plain value with no lock: `WatchEngine` owns the only copy.
struct Notices: Sendable {
  private static let file = "notices.json"
  private let storage: any LinkStorage
  private(set) var all: [Notice]

  init(storage: any LinkStorage) throws {
    self.storage = storage
    all = try storage.load([Notice].self, from: Self.file) ?? []
  }

  /// Returns after the file is written. The same set again makes no second notice.
  mutating func add(_ new: [Notice]) throws {
    let known = Set(all.map { $0.id })
    let more = new.filter { !known.contains($0.id) }
    if more.isEmpty { return }
    let next = all + more
    try storage.save(next, to: Self.file)
    all = next
  }

  /// OK. The page goes also when the disk refuses it; then it comes back after the next start, which is no harm.
  mutating func seen(id: String) {
    guard all.contains(where: { $0.id == id }) else { return }
    all.removeAll { $0.id == id }
    try? storage.save(all, to: Self.file)
  }
}

/// "Not saved": the watch could not write this set at Done. No file can hold this, so it lives in memory until OK.
struct NotSaved: Equatable, Sendable {
  let shown: ShownSet
  let w: Double?
  let r: Int?

  /// He logged the set on the phone: that workout is open there and the row is not among the rows to do. When the
  /// workout closed first, nobody knows that, and the page stays.
  func isLogged(in state: PhoneState?) -> Bool {
    guard let workout = state?.workout, workout.id == shown.workout else { return false }
    return !workout.rows.contains { $0.exKey == shown.row.exKey && $0.setKey == shown.row.setKey }
  }

  var page: MessageFace {
    let numbers = WatchWords.numbers(w: w, r: r, row: shown.row, unit: shown.unit)
    return MessageFace(
      symbol: .phoneOff, title: WatchWords.notSaved, blocks: [WatchWords.logThisSet(numbers)], list: [], ok: true)
  }
}

// MARK: - The page

/// One page for all notices of one workout that say the same.
struct NoticePage: Equatable, Sendable {
  /// What OK closes.
  let ids: [String]
  let face: MessageFace

  /// The page of the oldest notice; nil = none waits.
  static func first(of notices: [Notice]) -> NoticePage? {
    guard let oldest = notices.first else { return nil }
    let group = notices.filter {
      $0.set.workout == oldest.set.workout && $0.answer.a == oldest.answer.a && $0.why == oldest.why
    }
    let face = group.count == 1 ? one(oldest) : many(group)
    return NoticePage(ids: group.map { $0.id }, face: face)
  }

  private static func one(_ notice: Notice) -> MessageFace {
    let words: (title: String, text: String)
    switch notice.answer.a {
    case .differs:
      words = (WatchWords.alreadyLogged, WatchWords.loggedOnPhone(numbers(notice)))
    case .kept:
      switch notice.why {
      case .finished: words = (WatchWords.setWaiting, WatchWords.finishedOne(notice.set.label))
      case .weight: words = (WatchWords.weightNeeded, WatchWords.addTheWeight)
      case .removed, nil: words = (WatchWords.setNotAdded, WatchWords.deletedOnPhone)
      }
    case .noWorkout:
      words = (WatchWords.notSaved, WatchWords.workoutGone(numbers(notice)))
    default:
      words = (WatchWords.notSaved, WatchWords.logThisSet(numbers(notice)))
    }
    return MessageFace(symbol: symbol(notice), title: words.title, blocks: [words.text], list: [], ok: true)
  }

  private static func many(_ group: [Notice]) -> MessageFace {
    let count = group.count
    let words: (title: String, text: String)
    switch group[0].answer.a {
    case .differs:
      words = (WatchWords.setsAlreadyLogged(count), WatchWords.alreadyLoggedMany)
    case .kept:
      switch group[0].why {
      case .finished: words = (WatchWords.setsWaiting(count), WatchWords.finishedMany)
      case .weight: words = (WatchWords.weightNeeded, WatchWords.addTheWeights)
      case .removed, nil: words = (WatchWords.setsNotAdded(count), WatchWords.deletedMany)
      }
    case .noWorkout:
      words = (WatchWords.setsNotSaved(count), WatchWords.workoutGoneList)
    default:
      words = (WatchWords.setsNotSaved(count), WatchWords.logTheseSets)
    }
    let list = group.map { WatchWords.listLine(label: $0.set.label, numbers: numbers($0)) }
    return MessageFace(symbol: symbol(group[0]), title: words.title, blocks: [words.text], list: list, ok: true)
  }

  /// He must open the phone for a set that waits there; the others say how it ended.
  private static func symbol(_ notice: Notice) -> Symbol {
    switch notice.answer.a {
    case .differs: return .check
    case .kept: return .phone
    default: return .phoneOff
    }
  }

  /// "62.5 kg × 8": his numbers, and for `differs` the phone's.
  private static func numbers(_ notice: Notice) -> String {
    let isPhones = notice.answer.a == .differs
    let weight = isPhones ? notice.answer.w : notice.set.w
    let reps = isPhones ? notice.answer.r : notice.set.r
    let unit = isPhones ? notice.answer.unit ?? notice.set.unit : notice.set.unit
    var parts: [String] = []
    if let weight { parts.append("\(WatchWords.num(weight)) \(unit)") }
    if let reps { parts.append(WatchWords.reps(reps)) }
    return parts.joined(separator: " \(WatchWords.times) ")
  }
}
