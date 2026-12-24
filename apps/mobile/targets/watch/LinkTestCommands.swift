import Foundation

/// The cloud test drives the watch app with launch arguments, because nothing can tap a watch simulator:
/// `-linkTest logNext` logs the next set, `-linkTest logThree` the next three.
enum LinkTestCommands {
  static let name: String? = {
    let arguments = ProcessInfo.processInfo.arguments
    guard let index = arguments.firstIndex(of: "-linkTest"), index + 1 < arguments.count else { return nil }
    return arguments[index + 1]
  }()

  static func runFromLaunch() {
    guard let name else { return }
    let count: Int
    switch name {
    case "logNext": count = 1
    case "logThree": count = 3
    default: return LinkTestLog.write("unknown command \(name)")
    }
    Task { @MainActor in await log(count) }
  }

  @MainActor
  private static func log(_ count: Int) async {
    let session = WatchSession.shared
    LinkTestLog.write("start \(count)")
    // The phone's newest message may still be on its way when the app opens.
    for _ in 0..<60 where !session.isActive { await pause(500) }
    await pause(2000)
    for _ in 0..<count {
      for _ in 0..<120 where session.shown == nil { await pause(500) }
      guard let shown = session.shown else { return LinkTestLog.write("no next set") }
      let row = shown.row
      do {
        // A row with no numbers yet gets some: a member would dial them in.
        let set = try session.done(
          shown, w: row.w ?? (row.wOn ? 20 : nil), r: row.r ?? (row.rOn ? 8 : nil)
        )
        LinkTestLog.write("logged \(set.setKey) \(set.label)")
      } catch {
        LinkTestLog.write("not saved: \(error)")
      }
      LinkTestLog.write("waiting \(session.waitingCount ?? -1)")
    }
  }

  private static func pause(_ ms: Int) async {
    try? await Task.sleep(for: .milliseconds(ms))
  }
}

/// Lines for the cloud test, only when the app was opened with `-linkTest`. They go to the system log and to
/// Documents/link-test.log: the simulator's system log sometimes drops a line.
enum LinkTestLog {
  private static let lock = NSLock()

  static func write(_ text: String) {
    guard LinkTestCommands.name != nil else { return }
    let line = "LINKTEST " + text
    NSLog("%@", line)
    lock.lock()
    defer { lock.unlock() }
    guard let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
    let file = folder.appendingPathComponent("link-test.log")
    let data = Data((line + "\n").utf8)
    if let handle = try? FileHandle(forWritingTo: file) {
      defer { try? handle.close() }
      _ = try? handle.seekToEnd()
      try? handle.write(contentsOf: data)
    } else {
      try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
      try? data.write(to: file)
    }
  }
}
