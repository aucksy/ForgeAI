import SwiftUI
import WatchKit

// R-1166 (plan apple-watch-foundation): the empty Apple Watch app that proves the link. Its page is for tests only; the
// real screens come with the plan apple-watch-screens. The files in WatchLink/ are copied here by plugins/apple-watch.

@main
struct MettleUpWatchApp: App {
  init() {
    WatchSession.shared.start(device: WKInterfaceDevice.current().identifierForVendor?.uuidString)
    LinkTestCommands.runFromLaunch()
  }

  var body: some Scene {
    WindowGroup {
      LinkTestPage()
    }
  }
}
