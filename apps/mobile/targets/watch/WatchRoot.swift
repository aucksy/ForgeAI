import SwiftUI

/// Stands around the page and says when it is drawn (plan apple-watch-screens, design.md section 7, "Who draws when").
/// A page has no clock of its own: it draws only from its face.
///
/// It is always the same kind of timeline, only with other moments. So the page under it stays the same view, and the
/// crown keeps its place.
struct WatchRoot: View {
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.scenePhase) private var phase

  private var model: WatchModel { WatchModel.shared }
  /// He can see it bright, and a tap would count.
  private var isAwake: Bool { phase == .active && !dim }

  var body: some View {
    TimelineView(.explicit(model.moments(dim: dim))) { timeline in
      let face = model.face(at: timeline.date, dim: dim)
      WatchPageView(face: face, actions: actions(on: face))
        .environment(\.gymColour, model.gym())
        .onChange(of: timeline.date) { _, date in model.drew(at: date) }
    }
    .onChange(of: isAwake) { _, awake in
      if awake { model.woke() } else { model.left() }
    }
  }

  /// What each button of this page does. Done gives back the page itself: the set that he saw is saved. The pages stop
  /// every tap on the dim screen, and `WatchPages` those of the first 700 ms after it woke.
  private func actions(on face: WatchFace) -> WatchActions {
    let model = self.model
    var actions = WatchActions()
    actions.weight = { model.tapWeight() }
    actions.reps = { model.tapReps() }
    if case .set(let set) = face { actions.done = { model.done(set) } }
    actions.crown = { steps in model.turn(steps) }
    actions.effort = { rpe in model.effort(rpe) }
    actions.skipEffort = { model.effort(nil) }
    actions.restMinus = { model.minus15() }
    actions.restPlus = { model.plus15() }
    actions.restEnd = { model.endRest() }
    actions.messageOK = { model.ok() }
    return actions
  }
}
