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
    case "W06-new-exercise-warm-up", "D06-new-exercise-warm-up":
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
    case "W60-pounds-check-strap":
      return set(
        row("Bench Press", "Set 2 of 4", last: "137.5 lb × 10", w: 137.5, r: 10), unit: "lb", heart: .checkStrap)
    case "W61-first-time":
      return set(row("Squat", "Set 1 of 3", w: 20, r: 10), isNew: true, heart: nil)

    case "W37-set-saved":
      return .set(benchPress(saved: .phone))
    case "W38-set-saved-on-watch":
      return .set(benchPress(saved: .watch))

    // MARK: How hard was it?
    case "W12-effort", "D12-effort":
      return .effort(EffortFace(line: "20 kg × 15", left: 0.75, heart: heart))
    case "W59-effort-wide-numbers":
      return .effort(EffortFace(line: "137.5 lb × 12", left: 0.25, heart: .checkStrap))

    // MARK: Rest
    case "W13-rest":
      return .rest(rest())
    case "D13-rest":
      // Apple's text stands still, but it shows the time that is gone (0:37 of 2:00), not the time that is left. In the
      // middle of the rest both are 1:00, so the countdown and the edge line show the same moment. A text that runs
      // would never give two equal pictures.
      return .rest(rest(seconds: 60))
    case "W15-rest-check-strap":
      return .rest(rest(heart: .checkStrap))
    case "W16-rest-no-heart-no-steps":
      return .rest(rest(heart: nil, steps: nil))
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
    case "W50-rest-long-name-ten-minutes":
      return .rest(
        rest(
          name: longName, seconds: 600, of: 720, previous: WatchWords.previous(heavySet.last), next: heavySet,
          heart: .reading))
    case "W53-rest-warm-up-next":
      return .rest(rest(name: "Squat", previous: WatchWords.previous(warmUp.last), next: warmUp))
    case "W63-rest-no-heart":
      return .rest(rest(heart: nil))
    case "W64-rest-half-time":
      return .rest(rest(seconds: 60))

    // MARK: Rest over
    case "W21-rest-over", "D21-rest-over":
      return restOver(nextSet, left: 0.8)
    case "W65-rest-over-half-time":
      return restOver(nextSet, left: 0.4)
    case "W45-rest-over-new-exercise":
      return restOver(otherExercise, isAnother: true, left: 0.8)
    case "W57-rest-over-long-name":
      return restOver(heavySet, isAnother: true, left: 0.8)
    case "W66-rest-over-warm-up":
      return restOver(warmUp, left: 0.8)
    case "W67-rest-over-new-exercise-warm-up":
      return restOver(warmUp, isAnother: true, left: 0.8)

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
    // The words and symbols of `NoticePage` in Notices.swift, which this small app does not hold.
    case "W34-three-sets-not-saved":
      return message(
        .phoneOff, WatchWords.setsNotSaved(3), [WatchWords.workoutGoneList],
        list: [
          WatchWords.listLine(label: "Bench Press, set 2", numbers: "62.5 kg × 8"),
          WatchWords.listLine(label: "Bench Press, set 3", numbers: "62.5 kg × 7"),
          WatchWords.listLine(label: "Incline Dumbbell Press, set 1", numbers: "22.5 kg × 11"),
        ], ok: true)
    case "W35-removed-on-phone":
      return message(.phone, WatchWords.setNotAdded, [WatchWords.deletedOnPhone], ok: true)
    case "W36-weight-missing":
      return message(.phone, WatchWords.weightNeeded, [WatchWords.addTheWeight], ok: true)

    // MARK: The phone gives no answer, and the gym's colour (R-1273)
    case "W70-rest-open-phone":
      // As the live app is before R-1168, and the line nearest to the ring.
      return .rest(rest(previous: "", status: WatchWords.openOnPhoneShort, heart: nil, steps: nil))
    case "W71-open-mettleup-on-phone":
      return message(.phone, WatchWords.openOnPhone, [WatchWords.safeOnWatch(2)])
    case "W72-gym-dark-blue-set", "W76-gym-black-set":
      return .set(benchPress())
    case "W73-gym-dark-blue-rest", "W75-gym-green-rest":
      return .rest(rest())
    case "D73-gym-dark-blue-rest":
      return .rest(rest(seconds: 60))
    case "W74-gym-dark-blue-rest-over":
      return restOver(nextSet, left: 0.8)
    case "W78-set-saved-long-new-exercise":
      return .set(
        SetFace(
          workout: 1, row: row(longName, "Warm-up 1 of 2", last: "20 kg × 10", w: 20, r: 10, warm: true), unit: "kg",
          w: 20, r: 10, picked: .none, isNew: true, heart: heart, saved: .phone))

    // MARK: The question, the tip and the news (R-1168)
    case "W41-question", "W77-gym-dark-blue-question":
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
        .phone, WatchWords.startAWorkout, [WatchWords.timerShowsHere], link: WatchWords.showVitals)

    default:
      return nil
    }
  }

  /// The colour of the member's gym in this picture; nil = our orange.
  static func gym(_ name: String) -> GymColour? {
    if name.contains("gym-dark-blue") { return GymColour(hex: "#0A1F44") }
    if name.contains("gym-green") { return GymColour(hex: "#1DB954") }
    if name.contains("gym-black") { return GymColour(hex: "#000000") }
    return nil
  }

  // MARK: - Parts

  private static let heart = Heart.bpm(132)
  private static let longName = "Single Arm Cable Lateral Raise With Rope"
  private static let workoutName = "Push Day"
  private static let lockText =
    "The watch app is part of Plus. It is free if your gym uses MettleUp. Keep logging on your phone."
  private static let newsLines = [
    "See your heart rate and steps while you rest.",
    "Phone away? Your sets are sent later.",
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
    _ row: LinkRow, unit: String = "kg", picked: Box = .none, isNew: Bool = false, heart: Heart? = .bpm(132)
  ) -> WatchFace {
    .set(
      SetFace(
        workout: 1, row: row, unit: unit, w: row.w, r: row.r, picked: picked, isNew: isNew, heart: heart))
  }

  private static func benchPress(
    w: Double = 20, picked: Box = .none, tip: Bool = false, saved: SavedLine? = nil
  ) -> SetFace {
    SetFace(
      workout: 1, row: row("Bench Press", "Set 2 of 4", last: "20 kg × 15", w: 20, r: 15), unit: "kg", w: w, r: 15,
      picked: picked, isNew: false, heart: heart, tip: tip, saved: saved)
  }

  private static let nextSet = row("Bench Press", "Set 3 of 4", last: "60 kg × 8", goal: "62.5 kg × 8", w: 62.5, r: 8)
  /// The widest numbers and the longest name of a rest page.
  private static let heavySet = row(
    longName, "Set 3 of 4", last: "137.5 lb × 10", goal: "137.5 lb × 10", w: 137.5, r: 10)
  private static let warmUp = row(
    "Squat", "Warm-up 1 of 2", last: "20 kg × 10", goal: "20 kg × 10", w: 20, r: 10, warm: true)
  private static let otherExercise = row(
    "Incline Dumbbell Press", "Set 1 of 3", last: "20 kg × 12", goal: "22.5 kg × 11", w: 22.5, r: 11)

  private static func rest(
    name: String = "Bench Press", now: Int64 = fixedNow, seconds: Int64 = 83, of total: Int64 = 120,
    pill: Pill = .none, previous: String = WatchWords.previous("60 kg × 8"), status: String = "",
    next: LinkRow? = nextSet, heart: Heart? = .bpm(132), steps: Int? = 6420
  ) -> RestFace {
    let end = now + seconds * 1000
    return RestFace(
      name: name, startedAt: end - total * 1000, endsAt: end, now: now, frozen: true, pill: pill, previous: previous,
      status: status, line: WatchWords.restLine(next: next, goal: next?.goal ?? ""), lineWorks: true, heart: heart,
      steps: steps)
  }

  private static func restOver(_ next: LinkRow, isAnother: Bool = false, left: Double) -> WatchFace {
    .restOver(
      RestOverFace(
        name: isAnother ? next.title : "", kind: WatchWords.kindOfSet(next), previous: WatchWords.previous(next.last),
        goal: next.goal, status: "", left: left))
  }

  private static func message(
    _ symbol: Symbol, _ title: String, _ blocks: [String], list: [String] = [], ok: Bool = false,
    heart: Heart? = nil, link: String = ""
  ) -> WatchFace {
    .message(MessageFace(symbol: symbol, title: title, blocks: blocks, list: list, ok: ok, heart: heart, link: link))
  }
}
