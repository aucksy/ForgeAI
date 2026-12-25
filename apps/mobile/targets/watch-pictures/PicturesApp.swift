import SwiftUI

// Shows one page with sample numbers, for one picture. Start:
//   simctl launch --terminate-running-process <udid> com.mettleup.watchpictures -picture W13-rest-a
// After the first layout it adds one line to Documents/pictures.log:
//   READY W13-rest-a {"T":...,"facts":[...],"height":...,"width":...}      or      UNKNOWN <name>

@main
struct PicturesApp: App {
  var body: some Scene {
    WindowGroup {
      PictureView(picture: Picture.asked)
    }
  }
}

struct Picture {
  static let broken = "X01-broken"

  let name: String
  let face: WatchFace?

  /// Made one time, so its moment never changes while the app runs.
  static let asked: Picture = {
    let name = UserDefaults.standard.string(forKey: "picture") ?? ""
    return Picture(name: name, face: Samples.face(name))
  }()

  var isDim: Bool { name.hasPrefix("D") }
}

struct PictureView: View {
  let picture: Picture

  var body: some View {
    let name = picture.name
    page
      .environment(\.isLuminanceReduced, picture.isDim)
      .environment(\.gymColour, Samples.gym(name))
      .onPreferenceChange(ScreenKey.self) { screen in
        PictureLog.shared.take(screen: screen, for: name)
      }
      .onPreferenceChange(FactsKey.self) { facts in
        PictureLog.shared.take(facts: facts, for: name)
      }
  }

  @ViewBuilder private var page: some View {
    if let face = picture.face {
      WatchPageView(face: face)
    } else if picture.name == Picture.broken {
      BrokenPage()
    } else {
      Color.black.onAppear { PictureLog.shared.write("UNKNOWN \(picture.name)") }
    }
  }
}

/// Two planted faults: the picture check must find a text that is too long, and two texts that overlap.
private struct BrokenPage: View {
  var body: some View {
    Stage { screen in
      ZStack {
        Words(
          "tooLong", "This line is much too long for one line on any watch", size: screen.c(19), weight: .bold,
          color: .white, room: screen.c(150)
        )
        .offset(y: screen.c(-40))
        Words(
          "one", "First text", size: screen.c(19), weight: .bold, color: .white, room: screen.c(190))
        Words(
          "two", "Second text", size: screen.c(19), weight: .bold, color: .white, room: screen.c(190)
        )
        .offset(y: screen.c(8))
      }
      .frame(width: screen.width, height: screen.room)
    }
  }
}

// MARK: - The log

/// Waits until the layout is quiet, then writes one line.
final class PictureLog: @unchecked Sendable {
  static let shared = PictureLog()

  private struct Report: Encodable {
    let T: Double
    let width: Double
    let height: Double
    let facts: [Fact]
  }

  private let lock = NSLock()
  private var facts: [Fact] = []
  private var screen = Screen(width: 0, height: 0, top: 0)
  private var changes = 0
  private var isWritten = false

  func take(screen: Screen, for name: String) {
    lock.withLock {
      self.screen = screen
      changes += 1
    }
    writeWhenQuiet(name)
  }

  func take(facts: [Fact], for name: String) {
    lock.withLock {
      self.facts = facts
      changes += 1
    }
    writeWhenQuiet(name)
  }

  private func writeWhenQuiet(_ name: String) {
    let seen = lock.withLock { changes }
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [self] in
      let line: String? = lock.withLock {
        guard seen == changes, !isWritten, screen.width > 0, !facts.isEmpty else { return nil }
        guard let text = json() else { return nil }
        isWritten = true
        return "READY \(name) \(text)"
      }
      if let line { write(line) }
    }
  }

  private func json() -> String? {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    let report = Report(
      T: Double(screen.top), width: Double(screen.width), height: Double(screen.height), facts: facts)
    guard let data = try? encoder.encode(report) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  /// Adds one line to the end of Documents/pictures.log and makes the file when it is not there.
  func write(_ line: String) {
    let files = FileManager.default
    guard let folder = files.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
    try? files.createDirectory(at: folder, withIntermediateDirectories: true)
    let place = folder.appendingPathComponent("pictures.log")
    let data = Data((line + "\n").utf8)
    if let file = try? FileHandle(forWritingTo: place) {
      _ = try? file.seekToEnd()
      try? file.write(contentsOf: data)
      try? file.close()
    } else {
      try? data.write(to: place)
    }
  }
}
