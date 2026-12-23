import Foundation

/// The phone's side of the custody: every set that arrived, until its answer has reached the watch.
///
/// - A set WAITS until the app's rules settle it, also over restarts.
/// - A settled set keeps its answer until a newer message of the SAME watch no longer lists the id. A second watch that
///   does not know the set says nothing about it.
/// - A settled set that a newer message lists again is offered to the rules again. They know the id and give the first
///   answer again, so this never saves a set two times, and it heals a lost answer.
///
/// A plain value with no lock of its own: `PhoneEngine` owns the only copy.
struct Inbox: Sendable {
  private struct Entry: Codable {
    let set: WatchSet
    let watch: String
    /// The counter of the newest message that listed this set.
    var seq: Int64
    var waiting: Bool
    var answer: SetAnswer?
  }

  private struct Saved: Codable {
    var watch: String
    var seq: Int64
    var entries: [Entry]
  }

  private static let file = "inbox.json"
  private let storage: any LinkStorage
  private let maxAnswers: Int
  private var saved: Saved

  /// `maxAnswers` keeps a message small when a watch is gone for ever and never confirms its answers. An answer that
  /// falls out is not lost: a watch that still has the set lists it again, and it is offered again.
  init(storage: any LinkStorage, maxAnswers: Int = 100) throws {
    self.storage = storage
    self.maxAnswers = maxAnswers
    saved = try storage.load(Saved.self, from: Self.file) ?? Saved(watch: "", seq: 0, entries: [])
  }

  /// The sender and the counter of the newest message that was stored.
  var lastWatch: String { saved.watch }
  var lastSeq: Int64 { saved.seq }

  /// Stores all sets of a message. True only after the file is written; false = nothing changed, and the message may
  /// come again by the other road.
  mutating func store(_ message: WatchState) -> Bool {
    var next = saved
    next.watch = message.watch
    next.seq = message.seq
    let listed = Set(message.sets.map { $0.id })
    next.entries.removeAll {
      $0.answer != nil && $0.watch == message.watch && message.seq > $0.seq && !listed.contains($0.set.id)
    }
    for set in message.sets {
      if let index = next.entries.firstIndex(where: { $0.set.id == set.id }) {
        // The first copy stays: a set never changes after Done.
        next.entries[index].seq = message.seq
        next.entries[index].waiting = true
      } else {
        next.entries.append(Entry(set: set, watch: message.watch, seq: message.seq, waiting: true, answer: nil))
      }
    }
    do {
      try storage.save(next, to: Self.file)
    } catch {
      return false
    }
    saved = next
    return true
  }

  /// The sets the app's rules must still look at, in the order they were logged on each watch.
  func waiting() -> [WatchSet] {
    saved.entries
      .filter { $0.waiting }
      .sorted { ($0.watch, $0.set.n) < ($1.watch, $1.set.n) }
      .map { $0.set }
  }

  /// Writes the answer. Call it only after the workout was read back and the id was written to the handled sets.
  /// An id that is not here (erased, or the watch already has its answer) is ignored.
  mutating func settle(id: String, answer: SetAnswer) throws {
    guard let index = saved.entries.firstIndex(where: { $0.set.id == id }) else { return }
    var next = saved
    var entry = next.entries.remove(at: index)
    entry.waiting = false
    entry.answer = answer
    entry.answer?.id = id
    next.entries.append(entry)
    let settled = next.entries.filter { !$0.waiting }
    if settled.count > maxAnswers {
      let tooOld = Set(settled.prefix(settled.count - maxAnswers).map { $0.set.id })
      next.entries.removeAll { tooOld.contains($0.set.id) }
    }
    try storage.save(next, to: Self.file)
    saved = next
  }

  /// The answers every message to the watch repeats.
  func pendingAnswers() -> [SetAnswer] {
    saved.entries.compactMap { $0.answer }
  }

  /// "Erase or start over": no set and no answer of the old member stays. The counter stays, it says nothing about them.
  mutating func clearAll() throws {
    var next = saved
    next.entries = []
    try storage.save(next, to: Self.file)
    saved = next
  }
}
