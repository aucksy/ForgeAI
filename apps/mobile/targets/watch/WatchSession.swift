import Foundation
import WatchConnectivity

/// Why the watch cannot take a set now. The page must then not say that a set is saved.
enum WatchLinkProblem: Error {
  /// The watch gave no id of this device, so its files must not be used yet.
  case notReady
}

/// The watch's end of the link: Apple's session on one side, `WatchEngine` on the other.
///
/// Apple calls the delegate on its own background queue and the page calls from the main thread. `@unchecked Sendable`
/// is right because every stored `var` is only touched inside `locked`. The engine calls the `LinkTransport` part while
/// it holds its own lock, so that part never takes ours and never calls the engine.
final class WatchSession: NSObject, WCSessionDelegate, LinkTransport, @unchecked Sendable {
  static let shared = WatchSession()

  private let lock = NSLock()
  private var engine: WatchEngine?
  private var device: String?
  private var answer: AnsweredSet?

  // MARK: - The page's calls

  func start(device: String?) {
    locked { self.device = device }
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  var isActive: Bool {
    WCSession.default.activationState == .activated
  }

  /// The set the watch shows next; nil when there is none.
  var shown: ShownSet? {
    (try? readyEngine())?.shown
  }

  /// nil = the watch's own files cannot be read. That is not the same as "nothing waits".
  var waitingCount: Int? {
    (try? readyEngine())?.waitingSets.count
  }

  var newestAnswer: AnsweredSet? {
    locked { answer }
  }

  /// Done. Returns after the set is on the disk. This page has no effort question, so the set leaves at once.
  func done(_ shown: ShownSet, w: Double?, r: Int?) throws -> WatchSet {
    let engine = try readyEngine()
    let set = try engine.done(shown, w: w, r: r)
    if shown.row.askEffort { engine.setEffort(id: set.id, rpe: nil) }
    pageChanged()
    return set
  }

  // MARK: - LinkTransport

  var isReachable: Bool {
    WCSession.default.isReachable
  }

  func sendNow(_ message: [String: Any]) {
    // The phone's "got it" changes nothing here: only a final answer takes a set out of the outbox.
    WCSession.default.sendMessage(message, replyHandler: { _ in
      LinkTestLog.write("fast reply")
    }, errorHandler: { error in
      NSLog("[WatchLink] the fast road failed: %d", (error as NSError).code)
      LinkTestLog.write("fast error \((error as NSError).code)")
    })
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
    let stored = session.receivedApplicationContext
    if !stored.isEmpty {
      heard("stored", stored)
      received(stored, fresh: false)
    }
    try? readyEngine().connected()
    pageChanged()
  }

  func sessionReachabilityDidChange(_ session: WCSession) {
    if session.isReachable { try? readyEngine().connected() }
  }

  func session(_ session: WCSession, didReceiveMessage message: [String: Any]) {
    heard("fast", message)
    received(message, fresh: true)
  }

  func session(
    _ session: WCSession, didReceiveMessage message: [String: Any], replyHandler: @escaping ([String: Any]) -> Void
  ) {
    received(message, fresh: true)
    replyHandler(["v": linkVersion])
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    heard("sure", applicationContext)
    received(applicationContext, fresh: true)
  }

  // MARK: - Inside

  /// For the cloud test only: which road brought a message, and how many bytes its text has.
  private func heard(_ road: String, _ message: [String: Any]) {
    LinkTestLog.write("heard \(road) \((message["json"] as? String)?.utf8.count ?? 0)")
  }

  private func received(_ message: [String: Any], fresh: Bool) {
    guard let engine = try? readyEngine() else { return }
    let answered = engine.receive(message, fresh: fresh)
    if let newest = answered.last { locked { answer = newest } }
    for item in answered { LinkTestLog.write("answer \(item.answer.a.rawValue) \(item.set.setKey)") }
    if !answered.isEmpty { LinkTestLog.write("waiting \(engine.waitingSets.count)") }
    pageChanged()
  }

  private func pageChanged() {
    Task { @MainActor in LinkTestModel.shared.refresh() }
  }

  private func readyEngine() throws -> WatchEngine {
    try locked {
      if let engine { return engine }
      guard let device else { throw WatchLinkProblem.notReady }
      let folder = try FileManager.default
        .url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true)
        .appendingPathComponent("apple-watch-link", isDirectory: true)
      let storage = try LinkFolder(folder: folder)
      let made = try WatchEngine(
        watch: try InstallId.current(storage: storage, device: device), app: Self.appVersion, storage: storage,
        transport: self
      )
      engine = made
      return made
    }
  }

  /// "0.86.0 (1)".
  private static var appVersion: String {
    let info = Bundle.main.infoDictionary ?? [:]
    let version = info["CFBundleShortVersionString"] as? String ?? ""
    let build = info["CFBundleVersion"] as? String ?? ""
    return "\(version) (\(build))"
  }

  private func locked<T>(_ work: () throws -> T) rethrows -> T {
    lock.lock()
    defer { lock.unlock() }
    return try work()
  }
}
