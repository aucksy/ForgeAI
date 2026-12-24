import Foundation

// The faces of design.md section 9 (plan apple-watch-screens). The names are the names of the pictures. Only sample
// numbers: nothing here comes from a member.

enum Samples {
  /// nil = there is no picture with this name.
  static func face(_ name: String) -> WatchFace? {
    switch name {
    // MARK: Next set
    case "W01-next-set", "D01-next-set":
      return .set(benchPress())
    case "W02-weight-picked":
      return .set(benchPress(w: 22.5, picked: .weight))
    case "W03-no-numbers":
      return set(row("Bench Press", "Set 1 of 3", open: true))
    case "W04-warm-up":
      return set(row("Squat", "Warm-up 2 of 2", last: "40 kg × 10", w: 40, r: 10, warm: true))
    case "W05-new-exercise":
      return set(row("Incline Dumbbell Press", "Set 1 of 3", last: "20 kg × 12", w: 22.5, r: 11), isNew: true)
    case "W06-new-exercise-warm-up":
      return set(row("Squat", "Warm-up 1 of 2", last: "20 kg × 10", w: 20, r: 10, warm: true), isNew: true)
    case "W07-drop-set":
      return set(row("Bench Press", "Set 3 of 3 · drop", last: "15 kg × 10", w: 15, r: 12))
    case "W08-timed-set":
      return set(row("Plank", "Set 2 of 3", last: "40 s", goal: "45 s", boxes: .none))
    case "W09-weight-only":
      return set(row("Farmer's Walk", "Set 2 of 3", last: "24 kg", w: 24, boxes: .weight), picked: .weight)
    case "W10-reps-only":
      return set(row("Pull Up", "Set 2 of 3", last: "9 reps", r: 10, boxes: .reps), picked: .reps)
    case "W11-long-name-pounds":
      return set(row(longName, "Set 2 of 4", last: "137.5 lb × 10", w: 137.5, r: 10), unit: "lb")
    case "W32-hold-no-time":
      return set(row("Plank", "Set 1 of 3", open: true, boxes: .none))
    case "W33-long-name-new-warm-up":
      return set(
        row(longName, "Warm-up 1 of 2", last: "137.5 lb × 10", w: 137.5, r: 10, warm: true), unit: "lb", isNew: true)
    case "W56-drop-set-b":
      return set(row("Bench Press", "Set 3 of 3 · drop", last: "15 kg × 10", w: 15, r: 12), moved: true)
    case "W47-new-exercise-b", "D47-new-exercise-b":
      return set(
        row("Squat", "Warm-up 1 of 2", last: "20 kg × 10", w: 20, r: 10, warm: true), isNew: true, moved: true)
    case "W48-long-name-b":
      return set(
        row(longName, "Warm-up 1 of 2", last: "137.5 lb × 10", w: 137.5, r: 10, warm: true), unit: "lb", isNew: true,
        moved: true)

    // MARK: How hard was it?
    case "W12-effort", "D12-effort":
      return .effort(EffortFace(line: "20 kg × 15", left: 0.75, heart: heart))
    case "W49-effort-b":
      return .effort(EffortFace(line: "20 kg × 15", left: 0.75, heart: heart, moved: true))
    case "W59-effort-b-wide-numbers":
      return .effort(EffortFace(line: "137.5 lb × 12", left: 0.75, heart: heart, moved: true))

    // MARK: Rest
    case "W13-rest-a":
      return .rest(rest())
    case "D13-rest":
      // Apple's text stands still, but it shows the time that is gone (0:37 of 2:00), not the time that is left. In the
      // middle of the rest both are 1:00, so the countdown and the edge line show the same moment. A text that runs
      // would never give two equal pictures.
      return .rest(rest(seconds: 60))
    case "W14-rest-b":
      return .rest(rest(look: .big))
    case "W46-rest-b-second-page":
      return .rest(rest(look: .more))
    case "W50-rest-long-name-a":
      return .rest(rest(name: longName, previous: WatchWords.previous("137.5 lb × 10"), next: heavySet))
    case "W51-rest-long-name-b":
      return .rest(
        rest(name: longName, previous: WatchWords.previous("137.5 lb × 10"), next: heavySet, look: .big))
    case "D14-rest-b":
      return .rest(rest(seconds: 60, look: .big))
    case "W52-rest-b-new-exercise":
      return .rest(
        rest(
          name: otherExercise.title, previous: WatchWords.previous(otherExercise.last), next: otherExercise, look: .big,
          isNew: true))
    case "W53-rest-b-warm-up-next":
      return .rest(rest(name: longName, previous: WatchWords.previous("137.5 lb × 10"), next: warmUp, look: .big))
    case "W54-rest-b-check-strap":
      return .rest(rest(heart: .checkStrap, look: .big))
    case "W55-rest-b-all-sets-done":
      return .rest(
        rest(
          name: WatchWords.allSetsDoneShort, previous: "", status: WatchWords.tapFinish, next: nil, look: .big))
    case "W58-rest-b-all-sets-done-more":
      return .rest(
        rest(
          name: WatchWords.allSetsDoneShort, previous: "", status: WatchWords.tapFinish, next: nil, look: .more))
    case "W15-rest-check-strap":
      return .rest(rest(heart: .checkStrap))
    case "W16-rest-no-heart-no-steps":
      return .rest(rest(seconds: 600, of: 720, heart: nil, steps: nil))
    case "W17-rest-saved":
      return .rest(rest(pill: .saved))
    case "W18-rest-set-waits":
      return .rest(rest(pill: .savedOnWatch))
    case "W19-rest-next-no-numbers":
      return .rest(
        rest(name: "Incline Dumbbell Press", previous: "", next: row("Incline Dumbbell Press", "Set 1 of 3", open: true)))
    case "W20-rest-all-sets-done":
      return .rest(
        rest(name: WatchWords.allSetsDoneShort, previous: "", status: WatchWords.tapFinish, next: nil))
    case "W21-rest-over", "D21-rest-over":
      return .restOver(
        RestOverFace(
          kind: WatchWords.kindOfSet(nextSet), previous: WatchWords.previous(nextSet.last), goal: nextSet.goal,
          status: "", left: 0.8))
    case "W45-rest-over-new-exercise":
      return .restOver(
        RestOverFace(
          name: otherExercise.title, kind: WatchWords.kindOfSet(otherExercise),
          previous: WatchWords.previous(otherExercise.last), goal: otherExercise.goal, status: "", left: 0.8))

    case "W57-rest-over-long-name":
      return .restOver(
        RestOverFace(
          name: heavySet.title, kind: "", previous: WatchWords.previous(heavySet.last), goal: heavySet.goal, status: "",
          left: 0.8))

    // MARK: Messages
    case "W22-not-saved":
      return message(
        .phoneOff, WatchWords.notSaved, [WatchWords.logThisSet("62.5 kg × 8")], ok: true, heart: heart)
    case "W23-workout-gone":
      return message(
        .phoneOff, WatchWords.notSaved, [WatchWords.workoutGone("62.5 kg × 8")], ok: true, heart: heart)
    case "W24-phone-has-other-numbers":
      return message(.check, WatchWords.alreadyLogged, [WatchWords.loggedOnPhone("60 kg × 8")], ok: true)
    case "W25-phone-kept-it":
      return message(.phone, WatchWords.setWaiting, [WatchWords.finishedOne("Bench Press, set 3")], ok: true)
    case "W26-all-sets-done":
      return message(.check, workoutName, [WatchWords.allSetsDone])
    case "W27-nothing-open":
      return message(.phone, WatchWords.startAWorkout, [WatchWords.nothingOpen])
    case "W28-phone-not-connected":
      return message(.phoneOff, WatchWords.phoneNotConnected, [WatchWords.keepPhoneNear])
    case "W29-phone-app-too-old":
      return message(.phone, WatchWords.updateTitle, [WatchWords.updatePhoneApp], ok: true, heart: heart)
    case "W30-workout-saved":
      return message(.check, WatchWords.workoutSaved, [WatchWords.workoutSavedReason])
    case "W31-locked":
      return message(.lock, WatchWords.lockTitle, WatchWords.lockBlocks(lockText))

    // MARK: The question, the tip and the news (R-1168)
    case "W41-question":
      return .question(
        QuestionFace(
          title: WatchWords.vitalsTitle, text: WatchWords.vitalsText, small: WatchWords.vitalsSmall,
          yes: WatchWords.vitalsGoOn))
    case "W42-tip":
      return .set(benchPress(tip: true))
    case "W43-news":
      return .news(NewsFace(title: WatchWords.newsTitle, lines: newsLines, ok: WatchWords.gotIt))
    case "W44-nothing-open-with-link":
      return message(
        .phone, WatchWords.startAWorkout, [WatchWords.nothingOpen], link: WatchWords.showVitals)

    default:
      return nil
    }
  }

  // MARK: - Parts

  private static let heart = Heart.bpm(132)
  private static let longName = "Single Arm Cable Lateral Raise With Rope"
  private static let workoutName = "Push Day"
  private static let lockText =
    "The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone."
  private static let newsLines = [
    "Your watch can show heart rate and steps while you rest.",
    "Phone away? The watch keeps your sets and sends them later.",
  ]

  /// 23 Dec 2025, one fixed moment.
  private static let fixedNow: Int64 = 1_766_500_000_000

  private enum Boxes { case both, weight, reps, none }

  private static func row(
    _ title: String, _ set: String, last: String = "", goal: String = "", w: Double? = nil, r: Int? = nil,
    open: Bool = false, warm: Bool = false, boxes: Boxes = .both
  ) -> LinkRow {
    LinkRow(
      exKey: "ex-1", setKey: "set-1", label: title, title: title, set: set, last: last, goal: goal, values: nil,
      open: open, wOn: boxes == .both || boxes == .weight, rOn: boxes == .both || boxes == .reps, w: w, r: r,
      step: 2.5, warm: warm, wNeed: true, askEffort: true, rest: 120)
  }

  private static func set(
    _ row: LinkRow, unit: String = "kg", picked: Box = .none, isNew: Bool = false, moved: Bool = false
  ) -> WatchFace {
    .set(
      SetFace(
        workout: 1, row: row, unit: unit, w: row.w, r: row.r, picked: picked, isNew: isNew, heart: heart, moved: moved))
  }

  private static func benchPress(w: Double = 20, picked: Box = .none, tip: Bool = false) -> SetFace {
    SetFace(
      workout: 1, row: row("Bench Press", "Set 2 of 4", last: "20 kg × 15", w: 20, r: 15), unit: "kg", w: w, r: 15,
      picked: picked, isNew: false, heart: heart, tip: tip)
  }

  private static let nextSet = row("Bench Press", "Set 3 of 4", last: "60 kg × 8", goal: "62.5 kg × 8", w: 62.5, r: 8)
  /// The widest numbers of a rest page.
  private static let heavySet = row(
    longName, "Set 3 of 4", last: "137.5 lb × 10", goal: "142.5 lb × 12", w: 142.5, r: 12)
  /// A warm-up comes next: the orange line stays one line, and Done of the set page says "Warm-up".
  private static let warmUp = row(
    longName, "Warm-up 2 of 2", last: "137.5 lb × 10", goal: "137.5 lb × 10", w: 137.5, r: 10, warm: true)
  private static let otherExercise = row(
    "Incline Dumbbell Press", "Set 1 of 3", last: "20 kg × 12", goal: "22.5 kg × 11", w: 22.5, r: 11)

  private static func rest(
    name: String = "Bench Press", now: Int64 = fixedNow, seconds: Int64 = 83, of total: Int64 = 120,
    pill: Pill = .none, previous: String = WatchWords.previous("60 kg × 8"), status: String = "",
    next: LinkRow? = nextSet, heart: Heart? = .bpm(132), steps: Int? = 6420, look: RestLook = .all,
    isNew: Bool = false
  ) -> RestFace {
    let end = now + seconds * 1000
    return RestFace(
      name: name, startedAt: end - total * 1000, endsAt: end, now: now, frozen: true, pill: pill, previous: previous,
      status: status, line: WatchWords.restLine(next: next, goal: next?.goal ?? ""), lineWorks: true, heart: heart,
      steps: steps, look: look, isNew: isNew)
  }

  private static func message(
    _ symbol: Symbol, _ title: String, _ blocks: [String], ok: Bool = false, heart: Heart? = nil,
    link: String = ""
  ) -> WatchFace {
    .message(MessageFace(symbol: symbol, title: title, blocks: blocks, list: [], ok: ok, heart: heart, link: link))
  }
}
