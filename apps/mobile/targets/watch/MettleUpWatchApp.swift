import SwiftUI
import WatchKit

// The Apple Watch app (plans apple-watch-foundation, R-1166, and apple-watch-screens, R-1167). With the launch argument
// `-linkTest` it shows the test page of the link, which the cloud test drives; else the pages for members. The files in
// WatchLink/ are copied here by plugins/apple-watch.

@main
struct MettleUpWatchApp: App {
  init() {
    WatchSession.shared.start(device: WKInterfaceDevice.current().identifierForVendor?.uuidString)
    if LinkTestCommands.name == nil { WatchModel.shared.start() }
    LinkTestCommands.runFromLaunch()
  }

  var body: some Scene {
    WindowGroup {
      if LinkTestCommands.name == nil {
        WatchRoot()
      } else {
        LinkTestPage()
      }
    }
  }
}
