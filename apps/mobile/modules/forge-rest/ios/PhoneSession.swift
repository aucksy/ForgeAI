import Foundation
import UIKit
import WatchConnectivity

/// Why a call from the app could not be done. The set then still waits, and the app tries again.
enum LinkProblem: LocalizedError {
  /// The phone was not unlocked since it started, so its files and its device id cannot be read yet.
  case notReady

  var errorDescription: String? {
    switch self {
    case .notReady: return "The Apple Watch link is not ready: the iPhone has not been unlocked yet"
    }
  }
}

/// The iPhone's end of the link: Apple's session on one side, `PhoneEngine` on the other.
///
/// Apple calls the delegate on its own background queue and the app calls from the JavaScript thread. `@unchecked
/// Sendable` is right because every stored `var` is only touched inside `locked`. The engine calls the `LinkTransport`
/// part while it holds its own lock, so that part never takes ours and never calls the engine.
final class PhoneSession: NSObject, WCSessionDelegate, LinkTransport, @unchecked Sendable {
  static let shared = PhoneSession()

  /// This build carries the link. The key is written only by plugins/apple-watch when METTLEUP_WATCH is 1; without it
  /// nothing in this module touches WatchConnectivity. Also off where Apple has no link with a watch (an iPad).
  static let linkOn: Bool =
    Bundle.main.object(forInfoDictionaryKey: "MettleUpWatchLink") as? Bool == true && WCSession.isSupported()

  private let lock = NSLock()
  private var engine: PhoneEngine?
  /// Apple's id of this device for this app. nil until the phone was unlocked once after a restart.
  private var device: String?
  private var activated = false
  /// The id of the rest button in the newest message.
  private var lastAsk: String?
  private var listener: (owner: ObjectIdentifier, onSets: () -> Void)?

  // MARK: - The app's calls

  /// At launch, and each time the app comes to the front: what was not readable before the first unlock is now.
  func start(device: String?) {
    guard Self.linkOn else { return }
    let isFirst = locked {
      if let device { self.device = device }
      defer { activated = true }
      return !activated
    }
    if isFirst {
      WCSession.default.delegate = self
      WCSession.default.activate()
    } else if WCSession.default.activationState == .activated {
      readStoredMessage()
    }
  }

  func publish(_ json: String) throws {
    let state = try LinkWire.read(PhoneState.self, text: json)
    try readyEngine().publish(state)
  }

  func waitingSets() throws -> String {
    try LinkWire.text(try readyEngine().waitingSets)
  }

  func settle(_ json: String) throws {
    let answer = try LinkWire.read(SetAnswer.self, text: json)
    let engine = try readyEngine()
    try engine.settle(id: answer.id, answer: answer)
    if engine.waitingSets.isEmpty { AwakeTime.end() }
  }

  /// The newest rest button of the watch. The app's rules know which ids they have used.
  func restAsk() throws -> String? {
    guard let ask = try readyEngine().restAsk else { return nil }
    return try LinkWire.text(ask)
  }

  func clearAll() throws {
    let engine = try readyEngine()
    guard let device = locked({ self.device }) else { throw LinkProblem.notReady }
    let folder = try LinkFolder(folder: Self.folder())
    // The id first. When the next step fails, nothing is erased, and the new id only counts from the next start.
    let link = try InstallId.renew(storage: folder, device: device)
    try engine.clearAll(newLink: link)
    // Files that could not be understood may still hold sets of the old member.
    let names = try FileManager.default.contentsOfDirectory(atPath: folder.folder.path)
    for name in names where name.contains(".broken-") {
      try FileManager.default.removeItem(at: folder.folder.appendingPathComponent(name))
    }
    AwakeTime.end()
  }

  func info() -> [String: Bool] {
    guard WCSession.isSupported() else { return [:] }
    let session = WCSession.default
    guard session.activationState == .activated else { return ["active": false] }
    return [
      "active": true,
      "paired": session.isPaired,
      "installed": session.isWatchAppInstalled,
      "reachable": session.isReachable,
    ]
  }

  /// `owner` is the Expo module. After a reload of the JavaScript the new one listens before the old one stops.
  func listen(_ owner: AnyObject, onSets: @escaping () -> Void) {
    locked { listener = (ObjectIdentifier(owner), onSets) }
  }

  func stopListening(_ owner: AnyObject) {
    locked {
      if listener?.owner == ObjectIdentifier(owner) { listener = nil }
    }
  }

  // MARK: - LinkTransport

  var isReachable: Bool {
    WCSession.default.isReachable
  }

  func sendNow(_ message: [String: Any]) {
    WCSession.default.sendMessage(message, replyHandler: nil) { error in
      // Nothing is lost: the same message goes by the sure road too.
      NSLog("[WatchLink] the fast road failed: %d", (error as NSError).code)
    }
  }

  func putContext(_ message: [String: Any]) throws {
    try WCSession.default.updateApplicationContext(message)
  }

  // MARK: - WCSessionDelegate

  func session(
    _ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?
  ) {
    guard activationState == .activated else {
      NSLog("[WatchLink] the session did not start: %d", (error as NSError?)?.code ?? 0)
      return
    }
    readStoredMessage()
    try? readyEngine().connected()
    tellApp()
  }

  // The member changes to another watch. Without these two Apple ends the app.
  func sessionDidBecomeInactive(_ session: WCSession) {}

  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }

  /// The watch app was installed or removed, or another watch was paired. The app sends nothing while there is no watch
  /// app, so it must hear this: it asks `info` again and sends the newest state.
  func sessionWatchStateDidChange(_ session: WCSession) {
    if session.activationState == .activated, session.isWatchAppInstalled { try? readyEngine().connected() }
    tellApp()
  }

  func sessionReachabilityDidChange(_ session: WCSession) {
    if session.isReachable { try? readyEngine().connected() }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    _ = received(message, fresh: true)
  }

  func session(
    _ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void
  ) {
    // "Got it" goes out only after the sets are on the disk. It is not an answer: the watch keeps them.
    let got = received(message, fresh: true)
    replyHandler(["v": linkVersion, "got": got])
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    _ = received(applicationContext, fresh: true)
  }

  // MARK: - Inside

  /// The app looks at the waiting sets and at the state of the watch app. Never called while `locked`.
  private func tellApp() {
    let onSets = locked { listener?.onSets }
    onSets?()
  }

  private func received(_ message: [String: Any], fresh: Bool) -> Bool {
    do {
      let engine = try readyEngine()
      let got = engine.receive(message, fresh: fresh)
      let setsWait = !engine.waitingSets.isEmpty
      // The watch repeats its newest rest button. The app hears it each time, but only a new one asks for time.
      let ask: String? = engine.restAsk?.id
      let newAsk: Bool = locked {
        defer { lastAsk = ask }
        return ask != nil && ask != lastAsk
      }
      if setsWait || newAsk { AwakeTime.begin(forRest: newAsk) }
      if setsWait || ask != nil { tellApp() }
      return got
    } catch {
      // The watch keeps its sets and sends them again.
      NSLog("[WatchLink] a message could not be stored: %@", String(describing: type(of: error)))
      return false
    }
  }

  /// The newest message, kept by Apple. It helps when it arrived while our files could not be read.
  private func readStoredMessage() {
    let stored = WCSession.default.receivedApplicationContext
    if !stored.isEmpty { _ = received(stored, fresh: false) }
  }

  private func readyEngine() throws -> PhoneEngine {
    try locked {
      if let engine { return engine }
      guard let device else { throw LinkProblem.notReady }
      let storage = try LinkFolder(folder: Self.folder())
      let link = try InstallId.current(storage: storage, device: device)
      let made = try PhoneEngine(link: link, storage: storage, transport: self)
      engine = made
      return made
    }
  }

  private static func folder() throws -> URL {
    try FileManager.default
      .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
      .appendingPathComponent("apple-watch-link", isDirectory: true)
  }

  private func locked<T>(_ work: () throws -> T) rethrows -> T {
    lock.lock()
    defer { lock.unlock() }
    return try work()
  }
}

/// Asks iOS for time to work when a set arrives while the app is closed: until every set has its answer, and at most
/// 20 seconds. A set that is not done by then waits in the inbox for the next start.
/// With a rest button it is always the 20 seconds: the app uses it after the last answer, and then moves the rest alert.
@MainActor
private final class AwakeTime {
  private static let shared = AwakeTime()
  private static let atMost: Duration = .seconds(20)

  private var task: UIBackgroundTaskIdentifier = .invalid
  private var limit: Task<Void, Never>?
  private var forRest = false

  nonisolated static func begin(forRest: Bool) {
    Task { @MainActor in shared.open(forRest: forRest) }
  }

  /// Every set has its answer.
  nonisolated static func end() {
    Task { @MainActor in
      if !shared.forRest { shared.close() }
    }
  }

  private func open(forRest: Bool) {
    if forRest { self.forRest = true }
    // Not made longer by a second message: the watch may repeat a set that must wait.
    guard task == .invalid else { return }
    task = UIApplication.shared.beginBackgroundTask(withName: "Apple Watch sets") {
      // iOS calls this on the main thread and ends the app when the task is still open afterwards.
      MainActor.assumeIsolated { AwakeTime.shared.close() }
    }
    limit = Task { @MainActor in
      try? await Task.sleep(for: AwakeTime.atMost)
      if !Task.isCancelled { AwakeTime.shared.close() }
    }
  }

  private func close() {
    limit?.cancel()
    limit = nil
    forRest = false
    guard task != .invalid else { return }
    let ending = task
    task = .invalid
    UIApplication.shared.endBackgroundTask(ending)
  }
}
