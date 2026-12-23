import Foundation

/// The id of this install of the app (design.md 2.3 number 3). The file is left out of backups, and it also holds
/// Apple's id of the device for this app: that one is another on another device and after a reinstall. So a copied file
/// can never pass as the old device.
///
/// Used by the iPhone app and by the watch app. The id never leaves these two devices.
enum InstallId {
  private struct Saved: Codable {
    var id: String
    var device: String
  }

  private static let file = "install-id.json"

  /// The saved id, or a new one when there is none or when the file was made on another device. Throws when the file
  /// cannot be read now: a new id there would make the other app think that this is a new install.
  static func current(storage: any LinkStorage, device: String) throws -> String {
    if let saved = try storage.load(Saved.self, from: file), !saved.id.isEmpty, saved.device == device {
      return saved.id
    }
    return try renew(storage: storage, device: device)
  }

  /// A new id, also when there is one. Returns after the file is written.
  static func renew(storage: any LinkStorage, device: String) throws -> String {
    let id = UUID().uuidString
    try storage.save(Saved(id: id, device: device), to: file)
    return id
  }
}
