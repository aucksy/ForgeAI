import Foundation
import SwiftUI
import WatchConnectivity

// Question P3 of the plan apple-watch-foundation, in the smallest form: do a simulated iPhone and a simulated Apple Watch
// pass messages at all? Two empty apps, one file. No member ever gets them (scripts/ci/watch_talk_probe.py).

#if os(watchOS)
private let me = "watch"
#else
private let me = "phone"
#endif

@main
struct TalkProbeApp: App {
  init() { Talk.shared.start() }

  var body: some Scene {
    WindowGroup { Text(me) }
  }
}

/// Every 3 seconds: writes what Apple says about the other side, and sends the newest number on both roads.
final class Talk: NSObject, WCSessionDelegate, @unchecked Sendable {
  static let shared = Talk()

  private let queue = DispatchQueue(label: "talk")
  private let lock = NSLock()
  /// Only used on `queue`.
  private var timer: DispatchSourceTimer?
  private var beat = 0

  func start() {
    write("start supported=\(WCSession.isSupported())")
    WCSession.default.delegate = self
    WCSession.default.activate()
    queue.async { [self] in
      let timer = DispatchSource.makeTimerSource(queue: queue)
      timer.schedule(deadline: .now() + 2, repeating: 3)
      timer.setEventHandler { [weak self] in self?.tick() }
      timer.resume()
      self.timer = timer
    }
  }

  private func tick() {
    beat += 1
    let number = beat
    let session = WCSession.default
    #if os(watchOS)
    let other = "companion=\(session.isCompanionAppInstalled)"
    #else
    let other = "paired=\(session.isPaired) installed=\(session.isWatchAppInstalled)"
    #endif
    write("state active=\(session.activationState == .activated) reachable=\(session.isReachable) \(other)")
    guard session.activationState == .activated else {
      if number % 5 == 0 { session.activate() }
      return
    }
    do {
      try session.updateApplicationContext(["from": me, "n": number])
      write("sent sure \(number)")
    } catch {
      write("error sure \((error as NSError).code)")
    }
    if number == 2 {
      session.transferUserInfo(["from": me, "n": number])
      write("sent list \(number)")
    }
    // Also when Apple says "not reachable": the error code tells why.
    session.sendMessage(
      ["from": me, "n": number],
      replyHandler: { [weak self] _ in self?.write("reply fast \(number)") },
      errorHandler: { [weak self] error in self?.write("error fast \((error as NSError).code)") })
  }

  private func heard(_ road: String, _ message: [String: Any]) {
    write("heard \(road) from=\(message["from"] as? String ?? "?") \(message["n"] as? Int ?? -1)")
  }

  // MARK: - What Apple calls

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    write("activated \(state.rawValue) error=\((error as NSError?)?.code ?? 0)")
    if !session.receivedApplicationContext.isEmpty { heard("stored", session.receivedApplicationContext) }
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    heard("sure", applicationContext)
  }

  func session(
    _ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void
  ) {
    heard("fast", message)
    replyHandler(["from": me])
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    heard("list", userInfo)
  }

  #if os(iOS)
  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) { session.activate() }
  #endif

  // MARK: - The log

  private func write(_ text: String) {
    lock.lock()
    defer { lock.unlock() }
    let file = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("talk.log")
    let data = Data((String(format: "%.1f ", Date().timeIntervalSince1970) + text + "\n").utf8)
    if let handle = try? FileHandle(forWritingTo: file) {
      defer { try? handle.close() }
      _ = try? handle.seekToEnd()
      try? handle.write(contentsOf: data)
    } else {
      try? data.write(to: file)
    }
  }
}
