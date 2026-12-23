import Foundation

/// The counter rule (design.md 2.3 number 2), the same as in the Wear OS link.
enum LinkSeq {
  /// Always higher than the last one, also when the clock was set back.
  static func nextSeq(saved: Int64, now: Int64) -> Int64 {
    max(saved + 1, now)
  }

  /// May this message be used? `fresh` = it was delivered just now, not read again from the device's own storage.
  /// A new sender (a reinstall, a new phone) may start with a lower counter, but only with a fresh message.
  static func accept(seq: Int64, link: String, lastSeq: Int64, lastLink: String, fresh: Bool) -> Bool {
    seq > lastSeq || (fresh && !link.isEmpty && link != lastLink)
  }
}

/// This side's own counter. Each number is stored before it is used, so no number is ever sent two times.
struct SentCounter: Sendable {
  private struct Saved: Codable {
    var seq: Int64
  }

  private static let file = "sent-counter.json"
  private let storage: any LinkStorage
  private var seq: Int64

  init(storage: any LinkStorage) throws {
    self.storage = storage
    seq = try storage.load(Saved.self, from: Self.file)?.seq ?? 0
  }

  mutating func next(now: Int64) throws -> Int64 {
    let next = LinkSeq.nextSeq(saved: seq, now: now)
    try storage.save(Saved(seq: next), to: Self.file)
    seq = next
    return next
  }
}
