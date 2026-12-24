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
  /// The folder of `engine`; both are made together.
  private var storage: (any LinkStorage)?
  private var device: String?
  private var answer: AnsweredSet?

  // MARK: - For the pages (WatchModel)

  /// The engine and its folder: `WatchPages` keeps its own file beside the engine's files.
  func own() throws -> (engine: WatchEngine, storage: any LinkStorage) {
    let engine = try readyEngine()
    guard let storage = locked({ self.storage }) else { throw WatchLinkProblem.notReady }
    return (engine: engine, storage: storage)
  }

  /// The id of this device, when the app start had none: just after a restart the watch does not give it yet.
  func take(device: String?) {
    locked { self.device = self.device ?? device }
  }

  /// The phone can take a message now.
  var isPhoneNear: Bool { isActive && isReachable }

  /// Tells the phone what waits here. Before the session is active nothing is sent: its start does the same.
  func connected() {
    if isActive { try? readyEngine().connected() }
  }

  /// The phone's newest message, once more. The engine refuses it when it was used already.
  func readStored() {
    guard isActive else { return }
    let stored = WCSession.default.receivedApplicationContext
    if !stored.isEmpty { received(stored, fresh: false) }
  }

  // MARK: - The calls of the test page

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
    pageChanged()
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
    let state = engine.state
    if let newest = answered.last { locked { answer = newest } }
    for item in answered { LinkTestLog.write("answer \(item.answer.a.rawValue) \(item.set.setKey)") }
    if !answered.isEmpty { LinkTestLog.write("waiting \(engine.waitingSets.count)") }
    pageChanged(answered, state: state)
  }

  /// `answered`: the sets that a message of the phone answered, also none of them; nil = no message came. `state`: what
  /// the engine held right after that message.
  private func pageChanged(_ answered: [AnsweredSet]? = nil, state: PhoneState? = nil) {
    Task { @MainActor in
      if !LinkTestCommands.hasOwnPage {
        WatchModel.shared.heard(answered, state: state)
      } else {
        LinkTestModel.shared.refresh()
      }
    }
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
      self.storage = storage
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
