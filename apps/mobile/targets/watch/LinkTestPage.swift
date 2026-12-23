import SwiftUI

/// What the test page shows, read again from the engine after each change.
@MainActor
final class LinkTestModel: ObservableObject {
  static let shared = LinkTestModel()

  @Published private(set) var next = "none"
  @Published private(set) var waiting = "0"
  @Published private(set) var answer = "none"

  func refresh() {
    let session = WatchSession.shared
    next = session.shown?.row.label ?? "none"
    waiting = session.waitingCount.map { String($0) } ?? "not ready"
    answer = session.newestAnswer?.answer.a.rawValue ?? "none"
  }
}

/// Plain text for the tests of the link. No member sees this page: the switch is off in every build that is released.
struct LinkTestPage: View {
  @ObservedObject private var model = LinkTestModel.shared

  var body: some View {
    VStack(alignment: .leading) {
      Text("Next: \(model.next)")
      Text("Waiting: \(model.waiting)")
      Text("Answer: \(model.answer)")
    }
    .onAppear { model.refresh() }
  }
}
