import ExpoModulesCore
import Foundation
import MetricKit

/**
 * R-1139 (design D4): the crashes that our screen code cannot see, on iPhone. Apple writes the crash report and gives
 * it to the app at a later start (MetricKit). The twin of android/.../ForgeCrashModule.kt, with the same names:
 *  - collect() -> JSON lines, one for each crash that JS has not saved yet; [] when there is none.
 *  - done() -> forget the lines that collect gave. JS calls it after it saved them.
 *  - testCrash(kind) -> does nothing on iPhone.
 *  - event "onCrash" (no content): Apple gave a report after the start; JS collects again.
 */
public class ForgeCrashModule: Module {
  /** Held for the whole life of the module: Apple's manager does not promise to keep it. */
  private let subscriber = CrashSubscriber()

  public func definition() -> ModuleDefinition {
    Name("ForgeCrash")
    Events("onCrash")

    OnCreate {
      self.subscriber.onCrash = { [weak self] in
        self?.sendEvent("onCrash", [:])
      }
      MXMetricManager.shared.add(self.subscriber)
    }

    OnDestroy {
      MXMetricManager.shared.remove(self.subscriber)
      self.subscriber.onCrash = nil
    }

    // Not on Expo's own queue: that one is shared by all parts of the app.
    AsyncFunction("collect") { () -> [String] in
      return CrashFiles.collect()
    }.runOnQueue(DispatchQueue.global(qos: .utility))

    AsyncFunction("done") { () -> Void in
      CrashFiles.done()
    }.runOnQueue(DispatchQueue.global(qos: .utility))

    Function("testCrash") { (_: String) -> Void in
    }
  }
}

/**
 * Apple's reports arrive here, on Apple's own thread. An own class, because Apple wants an NSObject. Only named
 * fields are kept; the memory map, the system version and the phone model in the same report are never read (D3).
 */
final class CrashSubscriber: NSObject, MXMetricManagerSubscriber {
  var onCrash: (() -> Void)?

  func didReceive(_ payloads: [MXDiagnosticPayload]) {
    var lines: [String] = []
    for payload in payloads {
      for crash in payload.crashDiagnostics ?? [] {
        if let line = Self.line(crash, at: payload.timeStampEnd) { lines.append(line) }
      }
    }
    if lines.isEmpty { return }
    // Apple does not promise a second delivery: the file first, then the event.
    CrashFiles.addWaiting(lines)
    onCrash?()
  }

  private static func line(_ crash: MXCrashDiagnostic, at: Date) -> String? {
    var name = ""
    if #available(iOS 17.0, *) {
      name = nameOnly(crash.exceptionReason?.exceptionName ?? "")
    }
    var out: [String: Any] = [
      "kind": "apple",
      "name": name,
      "stop": String((crash.terminationReason ?? "").prefix(200)),
      "app": crash.applicationVersion,
      "build": crash.metaData.applicationBuildVersion,
      "at": Int64(at.timeIntervalSince1970 * 1000),
    ]
    if let signal = crash.signal { out["signal"] = signal.intValue }
    let plain = text(out)
    guard let tree = try? JSONSerialization.jsonObject(with: crash.callStackTree.jsonRepresentation(), options: []) else {
      return plain
    }
    out["tree"] = crashedOnly(tree)
    // A very deep tree (an endless call of itself) can be too deep to write: then the crash is told without places.
    return text(out) ?? plain
  }

  /**
   * Apple gives the places of every thread; JS reads only the thread that crashed, else the first one (the same rule
   * as in crashNative.ts). The others are left out here, so the start of the app has less to read. An unknown form
   * stays as it is.
   */
  private static func crashedOnly(_ tree: Any) -> Any {
    guard let top = tree as? [String: Any] else { return tree }
    let inner = top["callStackTree"] as? [String: Any]
    var stacksHolder = inner ?? top
    guard let stacks = stacksHolder["callStacks"] as? [[String: Any]] else { return tree }
    let crashed = stacks.first(where: { ($0["threadAttributed"] as? Bool) == true })
    guard let kept = crashed ?? stacks.first else { return tree }
    stacksHolder["callStacks"] = [kept]
    if inner == nil { return stacksHolder }
    var result = top
    result["callStackTree"] = stacksHolder
    return result
  }

  private static func text(_ out: [String: Any]) -> String? {
    // Asked first: JSONSerialization stops the app on a value it cannot write.
    guard JSONSerialization.isValidJSONObject(out),
          let data = try? JSONSerialization.data(withJSONObject: out, options: []) else { return nil }
    return String(data: data, encoding: .utf8)
  }

  /** React Native puts the error text behind the name ("RCTFatalException: ..."): the text is cut off here (D3). */
  private static func nameOnly(_ name: String) -> String {
    let allowed = Set("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_.")
    return String(name.prefix(while: { allowed.contains($0) }).prefix(120))
  }
}

/**
 * Two files in the cache folder, as on Android: new reports wait in the first, `collect` moves them into the second,
 * `done` deletes only the second. One lock for all, so a report is never lost; at worst JS gets it twice.
 */
private enum CrashFiles {
  private static let lock = NSLock()

  private static var folder: URL? { FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first }
  private static var waiting: URL? { folder?.appendingPathComponent("mettleup-crash-iphone.txt") }
  private static var reading: URL? { folder?.appendingPathComponent("mettleup-crash-reading.txt") }

  static func addWaiting(_ lines: [String]) {
    lock.withLock {
      _ = save(waiting, Array((read(waiting) + lines).suffix(5)))
    }
  }

  static func collect() -> [String] {
    return lock.withLock {
      let fresh = read(waiting)
      let all = Array((read(reading) + fresh).suffix(10))
      if !fresh.isEmpty, save(reading, all), let file = waiting {
        try? FileManager.default.removeItem(at: file)
      }
      return all
    }
  }

  static func done() {
    lock.withLock {
      if let file = reading { try? FileManager.default.removeItem(at: file) }
    }
  }

  private static func read(_ file: URL?) -> [String] {
    guard let file = file, let text = try? String(contentsOf: file, encoding: .utf8) else { return [] }
    return text.components(separatedBy: "\n").filter { !$0.isEmpty }
  }

  /** Atomic: an app that dies here keeps the old lines. False (full phone): the reports stay waiting. */
  private static func save(_ file: URL?, _ lines: [String]) -> Bool {
    guard let file = file else { return false }
    do {
      try lines.joined(separator: "\n").write(to: file, atomically: true, encoding: .utf8)
      return true
    } catch {
      NSLog("[ForgeCrash] reports not saved: \(error)")
      return false
    }
  }
}
