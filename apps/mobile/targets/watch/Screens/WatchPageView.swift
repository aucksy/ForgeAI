import SwiftUI

/// What the buttons of the pages do. Empty in the pictures.
struct WatchActions {
  var weight: () -> Void = {}
  var reps: () -> Void = {}
  var done: () -> Void = {}
  /// Steps of the crown on the set page; true = a number changed. nil = the page does not listen to the crown.
  var crown: ((Int) -> Bool)? = nil
  var effort: (Double) -> Void = { _ in }
  var skipEffort: () -> Void = {}
  var restMinus: () -> Void = {}
  var restPlus: () -> Void = {}
  var restEnd: () -> Void = {}
  var messageOK: () -> Void = {}
  var link: () -> Void = {}
  var questionYes: () -> Void = {}
  var newsOK: () -> Void = {}
}

/// Shows the page of a `WatchFace`.
struct WatchPageView: View {
  let face: WatchFace
  var actions = WatchActions()

  var body: some View {
    switch face {
    case .set(let face):
      SetPage(
        face: face, onWeight: actions.weight, onReps: actions.reps, onDone: actions.done, onCrown: actions.crown)
    case .effort(let face):
      EffortPage(face: face, onEffort: actions.effort, onSkip: actions.skipEffort)
    case .rest(let face):
      RestPage(face: face, onMinus: actions.restMinus, onPlus: actions.restPlus, onEnd: actions.restEnd)
    case .restOver(let face):
      RestOverPage(face: face)
    case .message(let face):
      MessagePage(face: face, onOK: actions.messageOK, onLink: actions.link)
    case .question(let face):
      QuestionPage(face: face, onYes: actions.questionYes)
    case .news(let face):
      NewsPage(face: face, onOK: actions.newsOK)
    }
  }
}
