import ExpoModulesCore
import UIKit

/// Starts the link with the app, also when a message of the watch starts the app in the background: Apple hands over
/// the message only when the session is started at launch.
public class ForgeAppleWatchDelegate: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // true is also what the app answers with no subscriber at all.
    guard PhoneSession.linkOn else { return true }
    PhoneSession.shared.start(device: UIDevice.current.identifierForVendor?.uuidString)
    // Before the first unlock after a restart, the device id and our files cannot be read. Look again at the front.
    _ = NotificationCenter.default.addObserver(
      forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main
    ) { _ in
      MainActor.assumeIsolated {
        PhoneSession.shared.start(device: UIDevice.current.identifierForVendor?.uuidString)
      }
    }
    return true
  }
}
