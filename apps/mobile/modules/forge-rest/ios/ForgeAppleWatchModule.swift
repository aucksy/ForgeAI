import ExpoModulesCore

/// The door for the JavaScript side (src/tracker/services/appleWatch/appleWatchNative.ts). In a build without the link
/// `linkOn` is false and every other call returns at once with nothing done.
///
/// `settle` and `clearAll` throw when they could not write: the app must know that the set still waits.
public class ForgeAppleWatchModule: Module {
  public func definition() -> ModuleDefinition {
    Name("ForgeAppleWatch")

    Events("onWatchSets")

    OnCreate {
      guard PhoneSession.linkOn else { return }
      PhoneSession.shared.listen(self) { [weak self] in
        self?.sendEvent("onWatchSets", [:])
      }
    }

    OnDestroy {
      guard PhoneSession.linkOn else { return }
      PhoneSession.shared.stopListening(self)
    }

    Function("linkOn") { () -> Bool in
      PhoneSession.linkOn
    }

    Function("publish") { (json: String) throws -> Void in
      guard PhoneSession.linkOn else { return }
      try PhoneSession.shared.publish(json)
    }

    Function("waitingSets") { () throws -> String in
      guard PhoneSession.linkOn else { return "[]" }
      return try PhoneSession.shared.waitingSets()
    }

    Function("settle") { (json: String) throws -> Void in
      guard PhoneSession.linkOn else { return }
      try PhoneSession.shared.settle(json)
    }

    // The newest rest button of the watch, as JSON with `id`, `startedAt` and `endsAt`; nil = none.
    Function("restAsk") { () throws -> String? in
      guard PhoneSession.linkOn else { return nil }
      return try PhoneSession.shared.restAsk()
    }

    Function("clearAll") { () throws -> Void in
      guard PhoneSession.linkOn else { return }
      try PhoneSession.shared.clearAll()
    }

    Function("watchInfo") { () -> [String: Bool] in
      guard PhoneSession.linkOn else { return [:] }
      return PhoneSession.shared.info()
    }
  }
}
