import Foundation

/// A set that got an answer from the phone.
struct AnsweredSet: Equatable, Sendable {
  let set: WatchSet
  let answer: SetAnswer
}

/// The watch's sets that the phone has not answered yet. The file is written first, the memory after it: when a write
/// fails, both stay as they were and the caller hears it.
///
/// A plain value with no lock of its own: `WatchEngine` owns the only copy.
struct Outbox: Sendable {
  private struct Saved: Codable {
    var lastN: Int64
    var sets: [WatchSet]
  }

  private static let file = "outbox.json"
  private let storage: any LinkStorage
  private var saved: Saved
  /// Sets whose effort question is open. Only in memory: after a restart nobody can answer the question any more, so
  /// the set goes out without an effort.
  private var asking: Set<String> = []

  init(storage: any LinkStorage) throws {
    self.storage = storage
    saved = try storage.load(Saved.self, from: Self.file) ?? Saved(lastN: 0, sets: [])
  }

  /// All sets, oldest first, also the one whose effort question is open.
  var sets: [WatchSet] { saved.sets }

  func holds(workout: Int64, row: LinkRow) -> Bool {
    heldSet(workout: workout, row: row) != nil
  }

  /// Freezes one row with its numbers. Returns only after the file is written; throws when it could not be written,
  /// and then the watch must not say that the set is saved.
  ///
  /// The same row again (a double tap on Done) gives back the set that already waits, unchanged.
  mutating func freeze(
    row: LinkRow, workout: Int64, w: Double?, r: Int?, unit: String, at: Int64, askingEffort: Bool = false
  ) throws -> WatchSet {
    if let waiting = heldSet(workout: workout, row: row) { return waiting }
    var next = saved
    next.lastN += 1
    let new = WatchSet(
      id: UUID().uuidString, n: next.lastN, workout: workout, exKey: row.exKey, setKey: row.setKey, label: row.label,
      values: row.values, w: w, r: r, rpe: nil, unit: unit, at: at
    )
    next.sets.append(new)
    try storage.save(next, to: Self.file)
    saved = next
    // Only one question is on the screen at a time: a new Done closes the older one.
    asking = askingEffort ? [new.id] : []
    return new
  }

  /// Ends the effort question of one set. nil = no effort was given. False = the question was already closed; the set
  /// may be on its way by then, so it does not change any more.
  mutating func setEffort(id: String, rpe: Double?) throws -> Bool {
    guard asking.contains(id) else { return false }
    // The question ends also when the write fails: the set itself is safe and must go out.
    defer { asking.remove(id) }
    guard let rpe, let index = saved.sets.firstIndex(where: { $0.id == id }) else { return true }
    var next = saved
    next.sets[index].rpe = rpe
    try storage.save(next, to: Self.file)
    saved = next
    return true
  }

  /// The oldest sets that may go out now, and how many wait behind them.
  func waiting(max: Int = 100) -> (sets: [WatchSet], more: Int) {
    let ready = saved.sets.filter { !asking.contains($0.id) }
    let part = Array(ready.prefix(max))
    return (part, ready.count - part.count)
  }

  /// Takes the phone's answers. Only a final answer removes a set; `update` and unknown kinds keep it. Returns every
  /// set of this outbox that the message answers, also the ones that stay.
  mutating func answer(_ answers: [SetAnswer]) throws -> [AnsweredSet] {
    var byId: [String: SetAnswer] = [:]
    for answer in answers where byId[answer.id] == nil {
      byId[answer.id] = answer
    }
    var answered: [AnsweredSet] = []
    for waiting in saved.sets {
      if let answer = byId[waiting.id] {
        answered.append(AnsweredSet(set: waiting, answer: answer))
      }
    }
    let leaving = Set(answered.filter { $0.answer.a.isFinal }.map { $0.set.id })
    if !leaving.isEmpty {
      var next = saved
      next.sets.removeAll { leaving.contains($0.id) }
      try storage.save(next, to: Self.file)
      saved = next
      asking.subtract(leaving)
    }
    return answered
  }

  private func heldSet(workout: Int64, row: LinkRow) -> WatchSet? {
    saved.sets.first { $0.workout == workout && $0.exKey == row.exKey && $0.setKey == row.setKey }
  }
}
