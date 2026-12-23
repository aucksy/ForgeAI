import Foundation
import SwiftUI
import WatchConnectivity

// R-1165 probe, never merged. The watch half: sends its items to the iPhone and logs what comes back. Opened with
// "-probe wake" it sends only one message, to see if a closed iPhone app starts (P4).

/// NSLog, and a copy in Documents/probe.log: the workflow reads the file when the system log hides or drops a line.
enum ProbeLog {
  private static let lock = NSLock()

  static func write(_ text: String) {
    let line = "PROBE " + text
    NSLog("%@", line)
    lock.lock()
    defer { lock.unlock() }
    guard let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
    let url = dir.appendingPathComponent("probe.log")
    let data = Data((line + "\n").utf8)
    if let handle = try? FileHandle(forWritingTo: url) {
      defer { try? handle.close() }
      _ = try? handle.seekToEnd()
      try? handle.write(contentsOf: data)
    } else {
      try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      try? data.write(to: url)
    }
  }
}

/// One thing to send: a road (sendMessage or context) and a size. small answers P3, every other size answers P6.
struct ProbeItem {
  let road: String
  let label: String
  /// Bytes of the whole message; for 64KB-text, bytes of the text alone, so that message is a little over 65,536.
  let bytes: Int

  var probe: String { bytes == 0 ? "P3" : "P6" }

  static let all: [ProbeItem] = [
    ProbeItem(road: "sendMessage", label: "small", bytes: 0),
    ProbeItem(road: "context", label: "small", bytes: 0),
    ProbeItem(road: "sendMessage", label: "16KB", bytes: 16 * 1024),
    ProbeItem(road: "sendMessage", label: "60KB", bytes: 60 * 1024),
    ProbeItem(road: "sendMessage", label: "64KB-whole", bytes: 64 * 1024),
    ProbeItem(road: "sendMessage", label: "64KB-text", bytes: 64 * 1024),
    ProbeItem(road: "context", label: "16KB", bytes: 16 * 1024),
    ProbeItem(road: "context", label: "60KB", bytes: 60 * 1024),
    ProbeItem(road: "context", label: "64KB-whole", bytes: 64 * 1024),
    ProbeItem(road: "context", label: "64KB-text", bytes: 64 * 1024),
  ]

  /// The planned shape, ["v": 1, "json": "<text>"], plus the names the log needs. The size is that of the message
  /// written as a binary property list. The try number makes each context new: an equal one is not sent again.
  func message(tryNumber: Int) -> [String: Any] {
    var message: [String: Any] = ["v": 1, "road": road, "label": label, "try": tryNumber, "json": "{}"]
    guard bytes > 0 else { return message }
    var length = bytes
    if label != "64KB-text" {
      for _ in 0..<2 {
        message["json"] = ProbeItem.filler(length)
        length -= ProbeItem.size(message) - bytes
      }
    }
    message["json"] = ProbeItem.filler(length)
    return message
  }

  static func size(_ message: [String: Any]) -> Int {
    let data = try? PropertyListSerialization.data(fromPropertyList: message, format: .binary, options: 0)
    return data?.count ?? -1
  }

  /// Letters that do not repeat, so a packed message is not smaller than it looks.
  private static func filler(_ count: Int) -> String {
    let letters = Array("abcdefghijklmnopqrstuvwxyz012345".utf8)
    var seed: UInt32 = 1165
    var out = [UInt8]()
    out.reserveCapacity(max(0, count))
    for _ in 0..<max(0, count) {
      seed = seed &* 1_664_525 &+ 1_013_904_223
      out.append(letters[Int(seed >> 27)])
    }
    return String(decoding: out, as: UTF8.self)
  }
}

/// Sends the items one after another, on the main queue. A failed item gets one more try.
final class ProbeSender {
  private static let tooLargeCode = WCError.Code.payloadTooLarge.rawValue

  private let way: String
  private var index = 0
  private var tryNumber = 1
  private var ticket = 0
  private var started = false

  init(way: String) { self.way = way }

  func start() {
    guard !started else { return }
    started = true
    ProbeLog.write("P3 \(way) sending starts reachable=\(WCSession.default.isReachable)")
    sendNext()
  }

  private func sendNext() {
    guard index < ProbeItem.all.count else {
      ProbeLog.write("P3 \(way) all sent")
      return
    }
    let item = ProbeItem.all[index]
    let message = item.message(tryNumber: tryNumber)
    let name = "\(item.probe) \(way) \(item.road) \(item.label)"
    let detail = "try=\(tryNumber) bytes=\(ProbeItem.size(message))"
    ticket += 1
    let mine = ticket

    if item.road == "context" {
      do {
        try WCSession.default.updateApplicationContext(message)
        ProbeLog.write("\(name) accepted \(detail)")
        // A newer context replaces one that is still waiting, so each gets time to arrive.
        finish(mine, failed: false, tooLarge: false, wait: 6)
      } catch {
        let code = (error as NSError).code
        ProbeLog.write("\(name) error=\(code) \(detail) \((error as NSError).domain)")
        finish(mine, failed: true, tooLarge: code == ProbeSender.tooLargeCode, wait: 2)
      }
      return
    }

    WCSession.default.sendMessage(message, replyHandler: { _ in
      ProbeLog.write("\(name) replied \(detail)")
      DispatchQueue.main.async { self.finish(mine, failed: false, tooLarge: false, wait: 1) }
    }, errorHandler: { error in
      let code = (error as NSError).code
      ProbeLog.write("\(name) error=\(code) \(detail) \((error as NSError).domain)")
      DispatchQueue.main.async {
        self.finish(mine, failed: true, tooLarge: code == ProbeSender.tooLargeCode, wait: 2)
      }
    })
    DispatchQueue.main.asyncAfter(deadline: .now() + 10) {
      guard self.ticket == mine else { return }
      ProbeLog.write("\(name) error=no-answer-in-10s \(detail)")
      self.finish(mine, failed: true, tooLarge: false, wait: 0)
    }
  }

  private func finish(_ mine: Int, failed: Bool, tooLarge: Bool, wait: Double) {
    guard ticket == mine else { return }
    ticket += 1
    if failed && !tooLarge && tryNumber < 2 {
      tryNumber += 1
    } else {
      index += 1
      tryNumber = 1
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + wait) { self.sendNext() }
  }
}

final class ProbeLink: NSObject, WCSessionDelegate {
  static let shared = ProbeLink()
  private let sender = ProbeSender(way: "watch->phone")
  private let wake = ProcessInfo.processInfo.arguments.contains("wake")
  private var begun = false

  func activate() {
    guard WCSession.isSupported() else {
      ProbeLog.write("P3 watch WCSession is not supported")
      return
    }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  /// Waits up to 30 seconds for the iPhone app to be reachable, then sends in any case.
  private func begin(secondsLeft: Int) {
    if WCSession.default.isReachable || secondsLeft <= 0 {
      sender.start()
    } else {
      DispatchQueue.main.asyncAfter(deadline: .now() + 1) { self.begin(secondsLeft: secondsLeft - 1) }
    }
  }

  private func sendWake(triesLeft: Int) {
    guard triesLeft > 0 else { return }
    let message: [String: Any] = ["v": 1, "label": "wake", "json": "{}"]
    WCSession.default.sendMessage(message, replyHandler: { _ in
      ProbeLog.write("P4 wake message replied")
    }, errorHandler: { error in
      ProbeLog.write("P4 wake message error=\((error as NSError).code) triesLeft=\(triesLeft - 1)")
      DispatchQueue.main.asyncAfter(deadline: .now() + 5) { self.sendWake(triesLeft: triesLeft - 1) }
    })
  }

  private func received(_ message: [String: Any], by road: String) {
    let label = message["label"] as? String ?? "unknown"
    let probe = label == "small" ? "P3" : "P6"
    ProbeLog.write("\(probe) phone->watch \(road) \(label) received bytes=\(ProbeItem.size(message))")
  }

  func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
    let problem = error?.localizedDescription ?? "none"
    ProbeLog.write("P3 watch session state=\(activationState.rawValue) iPhoneApp=\(session.isCompanionAppInstalled)")
    ProbeLog.write("P3 watch session reachable=\(session.isReachable) wake=\(wake) error=\(problem)")
    DispatchQueue.main.async {
      guard !self.begun else { return }
      self.begun = true
      if self.wake { self.sendWake(triesLeft: 5) } else { self.begin(secondsLeft: 30) }
    }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    received(message, by: "sendMessage")
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any],
               replyHandler: @escaping ([String: Any]) -> Void) {
    replyHandler(["v": 1, "json": "{\"ok\":true}"])
    received(message, by: "sendMessage")
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    received(applicationContext, by: "context")
  }
}

@main
struct ProbeApp: App {
  init() {
    ProbeLink.shared.activate()
  }

  var body: some Scene {
    WindowGroup {
      Text("Probe")
    }
  }
}
