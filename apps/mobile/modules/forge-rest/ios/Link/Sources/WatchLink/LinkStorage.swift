import Foundation

/// Where the outbox, the inbox and the counters are kept. The apps use `LinkFolder`; the bad-connection test uses a
/// double in memory that can also refuse a write.
protocol LinkStorage: Sendable {
  /// The bytes, or nil when this name was never written. Throws when they exist but cannot be read now.
  func read(_ name: String) throws -> Data?
  /// Returns only when the bytes are stored, all of them or none.
  func write(_ data: Data, to name: String) throws
  /// Moves a file that cannot be understood out of the way, without deleting it.
  func setAside(_ name: String) throws
}

extension LinkStorage {
  /// nil = nothing stored. A file that cannot be READ (the phone is still locked after a restart) throws: starting
  /// empty there would write over the sets that wait. A file with broken CONTENTS is set aside and counts as empty,
  /// because the app could never start again otherwise.
  func load<T: Decodable>(_ type: T.Type, from name: String) throws -> T? {
    guard let data = try read(name) else { return nil }
    do {
      return try JSONDecoder().decode(type, from: data)
    } catch {
      try setAside(name)
      return nil
    }
  }

  func save<T: Encodable>(_ value: T, to name: String) throws {
    let data = try JSONEncoder().encode(value)
    try write(data, to: name)
  }
}

/// One folder on the device, left out of backups: a copy of these files on another phone would send old sets.
struct LinkFolder: LinkStorage {
  let folder: URL

  init(folder: URL) throws {
    self.folder = folder
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    leaveOutOfBackup(folder)
  }

  func read(_ name: String) throws -> Data? {
    do {
      return try Data(contentsOf: folder.appendingPathComponent(name))
    } catch let error as CocoaError where error.code == .fileReadNoSuchFile || error.code == .fileNoSuchFile {
      return nil
    }
  }

  func write(_ data: Data, to name: String) throws {
    let file = folder.appendingPathComponent(name)
    try data.write(to: file, options: .atomic)
    // An atomic write makes a new file, so the mark is set again each time.
    leaveOutOfBackup(file)
  }

  func setAside(_ name: String) throws {
    let from = folder.appendingPathComponent(name)
    let to = folder.appendingPathComponent("\(name).broken-\(UUID().uuidString)")
    try FileManager.default.moveItem(at: from, to: to)
  }

  /// A failure is ignored: the bytes are already stored, and saying "not saved" would make the member log a set again.
  private func leaveOutOfBackup(_ url: URL) {
    #if canImport(Darwin)
    var target = url
    var values = URLResourceValues()
    values.isExcludedFromBackup = true
    try? target.setResourceValues(values)
    #endif
  }
}
