import Foundation
import XCTest

@testable import WatchLink

/// The same cases as WatchLogTest.kt and RestTextTest.kt of the Wear OS app, and the rules that only this watch has.
final class LogRulesTests: XCTestCase {
  private let bench = Make.row("s2", w: 20, r: 15)

  private func timed(_ row: LinkRow = Make.row("s1", w: nil, r: nil)) -> LinkRow {
    row.with {
      $0.wOn = false
      $0.rOn = false
      $0.open = false
    }
  }

  private func place(_ row: LinkRow, unit: String = "kg", taken: Bool = false) -> SetPlace {
    SetPlace(
      workout: Make.workout, exKey: row.exKey, setKey: row.setKey, unit: unit, w: row.w, r: row.r, taken: taken,
      typedW: row.typedW, typedR: row.typedR)
  }

  private func turn(_ edit: SetEdit?, _ row: LinkRow, _ steps: Int) -> SetEdit? {
    LogRules.crown(edit, row: row, place: place(row), steps: steps)
  }

  private func tap(_ edit: SetEdit?, _ row: LinkRow, _ box: Box) -> SetEdit? {
    LogRules.tap(edit, box: box, row: row, place: place(row))
  }

  // MARK: The steps

  // Red when: a step from 21 goes to 23.5, or the limits are not held.
  func testTheWeightGoesOnItsGrid() {
    XCTAssertEqual(LogRules.stepWeight(20, step: 2.5, up: true), 22.5)
    XCTAssertEqual(LogRules.stepWeight(20, step: 2.5, up: false), 17.5)
    XCTAssertEqual(LogRules.stepWeight(21, step: 2.5, up: true), 22.5)
    XCTAssertEqual(LogRules.stepWeight(21, step: 2.5, up: false), 20)
    XCTAssertEqual(LogRules.stepWeight(0, step: 2.5, up: false), 0)
    XCTAssertEqual(LogRules.stepWeight(nil, step: 2.5, up: true), 2.5)
    XCTAssertEqual(LogRules.stepWeight(2000, step: 2.5, up: true), 2000)
    XCTAssertEqual(LogRules.stepWeight(20, step: 0, up: true), 20)
  }

  func testTheRepsStayFrom1To999() {
    XCTAssertEqual(LogRules.stepReps(15, up: true), 16)
    XCTAssertEqual(LogRules.stepReps(15, up: false), 14)
    XCTAssertEqual(LogRules.stepReps(1, up: false), 1)
    XCTAssertEqual(LogRules.stepReps(nil, up: true), 1)
    XCTAssertEqual(LogRules.stepReps(999, up: true), 999)
  }

  // MARK: The crown and the tap

  // Scenario: nothing tapped. Red when: the weight changes, or nothing does.
  func testWithNothingTappedTheRepsChange() {
    let edit = turn(nil, bench, 3)
    XCTAssertEqual(edit?.picked, .reps)
    XCTAssertEqual(edit?.r, 18)
    XCTAssertEqual(edit?.w, 20)
    XCTAssertEqual(turn(edit, bench, -2)?.r, 16)
    XCTAssertEqual(turn(nil, bench, -50)?.r, 1)
  }

  func testOnASetWithWeightOnlyTheWeightChanges() {
    let walk = Make.row("s1", w: 20, r: nil).with { $0.rOn = false }
    let edit = turn(nil, walk, 1)
    XCTAssertEqual(edit?.picked, .weight)
    XCTAssertEqual(edit?.w, 22.5)
  }

  func testOnATimedSetNothingChanges() {
    XCTAssertNil(turn(nil, timed(), 3))
    XCTAssertEqual(LogRules.crownPick(timed()), .none)
  }

  // Scenario: a box is tapped. Red when: the pick ends by itself, by a second tap or by a turn.
  func testATappedBoxStaysPicked() {
    var edit = tap(nil, bench, .weight)
    XCTAssertEqual(edit?.picked, .weight)
    edit = turn(edit, bench, 1)
    XCTAssertEqual(edit?.w, 22.5)
    XCTAssertEqual(edit?.r, 15)
    edit = tap(edit, bench, .weight)
    XCTAssertEqual(edit?.picked, .weight)
    XCTAssertEqual(edit?.w, 22.5)
    XCTAssertEqual(tap(edit, bench, .reps)?.picked, .reps)
  }

  // Red when: his numbers of one set go on to the next one, or kg numbers are kept for lb.
  func testAnotherSetOrAnotherUnitStartsAgain() {
    let edit = turn(nil, bench, 3)
    let next = LogRules.own(edit, place: place(Make.row("s3", w: 60, r: 8)))
    XCTAssertEqual(next.r, 8)
    XCTAssertEqual(next.picked, .none)
    XCTAssertEqual(LogRules.own(edit, place: place(bench, unit: "lb")).r, 15)
    XCTAssertEqual(LogRules.own(edit, place: place(bench)).r, 18)
  }

  // Red when: a turn just after waking changes a number, or a later one does not.
  func testTheTurnThatWakesTheScreenChangesNothing() {
    XCTAssertFalse(LogRules.wakeTurn(nil, now: 5000))
    XCTAssertTrue(LogRules.wakeTurn(5000, now: 5000))
    XCTAssertTrue(LogRules.wakeTurn(5000, now: 5699))
    XCTAssertFalse(LogRules.wakeTurn(5000, now: 5700))
    XCTAssertFalse(LogRules.wakeTurn(5000, now: 4000))
  }

  // Scenario: the phone changes a number. Red when: both boxes take the phone's numbers, or none does.
  func testThePhoneChangesOneBox() throws {
    let edit = try XCTUnwrap(turn(nil, bench, 1))
    let same = LogRules.fromPhone(edit, place: place(bench))
    XCTAssertEqual(same, edit)
    let new = LogRules.fromPhone(edit, place: place(bench.with { $0.w = 30 }))
    XCTAssertEqual(new.w, 30)
    XCTAssertEqual(new.r, 16)
    // It is remembered: the same message again changes nothing that he does after it.
    let turned = try XCTUnwrap(turn(tap(new, bench, .weight), bench, 1))
    XCTAssertEqual(LogRules.fromPhone(turned, place: place(bench.with { $0.w = 30 })).w, 32.5)
  }

  // Scenario: his number stays when the phone comes back. Red when: the taken numbers are not kept as the phone's.
  func testNumbersTakenFromAboveCountAsThePhonesNumbers() throws {
    let empty = Make.row("s2", w: nil, r: nil)
    var taken = place(empty, taken: true)
    taken.w = 60
    taken.r = 8
    var edit = try XCTUnwrap(LogRules.tap(nil, box: .weight, row: empty, place: taken))
    edit = try XCTUnwrap(LogRules.crown(edit, row: empty, place: taken, steps: 1))
    XCTAssertEqual(edit.w, 62.5)
    // The set above has left the watch, and the phone's row is still empty.
    edit = LogRules.fromPhone(edit, place: place(empty))
    XCTAssertEqual(edit.w, 62.5)
    XCTAssertEqual(edit.r, 8)
    edit = LogRules.fromPhone(edit, place: place(Make.row("s2", w: 60, r: 8)))
    XCTAssertEqual(edit.w, 62.5)
    XCTAssertEqual(LogRules.fromPhone(edit, place: place(Make.row("s2", w: 70, r: 8).with { $0.typed = "w" })).w, 70)
  }

  // Scenario: his own number for the next set stays. Red when: the phone's rule replaces the reps that he turned, the
  // weight that he left alone stays the watch's, or a later change on the phone does not count.
  func testHisOwnNumberStaysWhenThePhonesRuleSaysAnother() throws {
    let next = Make.row("s2", w: 60, r: 8)
    var taken = place(next, taken: true)
    taken.w = 57.5
    var edit = try XCTUnwrap(LogRules.crown(nil, row: next, place: taken, steps: 2))
    XCTAssertEqual(edit.r, 10)
    edit = LogRules.fromPhone(edit, place: place(next.with { $0.w = 55; $0.r = 9 }))
    XCTAssertEqual(edit.w, 55)
    XCTAssertEqual(edit.r, 10)
    edit = LogRules.fromPhone(edit, place: place(next.with { $0.w = 55; $0.r = 6; $0.typed = "r" }))
    XCTAssertEqual(edit.r, 6)
  }

  /// What the phone sends for the set `bench` (20 kg × 15); `typed` = the boxes with a number that was typed there.
  private func phone(_ edit: SetEdit, w: Double = 20, r: Int = 15, typed: String? = nil) -> SetEdit {
    LogRules.fromPhone(
      edit,
      place: place(
        bench.with {
          $0.w = w
          $0.r = r
          $0.typed = typed
        }))
  }

  // Red when: MettleUp opens on the phone and its numbers take the place of the one that he turned (R-1273).
  func testATurnedNumberStaysWhenThePhoneSendsAnother() throws {
    let reps = try XCTUnwrap(turn(nil, bench, 2))
    XCTAssertEqual(reps.r, 17)
    XCTAssertEqual(phone(reps, r: 12).r, 17)
    XCTAssertEqual(phone(phone(reps, r: 12), r: 14).r, 17)
    // One of the phone's numbers is his own by chance.
    XCTAssertEqual(phone(phone(reps, r: 17), r: 14).r, 17)
    XCTAssertEqual(phone(reps, w: 25, r: 12).w, 25)

    let weight = try XCTUnwrap(turn(tap(nil, bench, .weight), bench, 1))
    XCTAssertEqual(weight.w, 22.5)
    XCTAssertEqual(phone(weight, w: 25, r: 12).w, 22.5)
    XCTAssertEqual(phone(weight, w: 25, r: 12).r, 12)
  }

  func testANumberTypedOnThePhoneWins() throws {
    let reps = try XCTUnwrap(turn(nil, bench, 2))
    let both = try XCTUnwrap(turn(tap(reps, bench, .weight), bench, 1))
    let typed = phone(both, w: 25, r: 9, typed: "r")
    XCTAssertEqual(typed.w, 22.5)
    XCTAssertEqual(typed.r, 9)
    // The typed number is the one of the grey hint.
    let same = phone(reps, typed: "r")
    XCTAssertEqual(same.r, 15)
    let again = try XCTUnwrap(turn(same, bench, 1))
    XCTAssertEqual(phone(again, typed: "r").r, 16)
    XCTAssertEqual(phone(same, r: 14).r, 14)

    // The same for the weight: he typed the number of the grey hint.
    let weight = phone(both, typed: "w")
    XCTAssertEqual(weight.w, 20)
    XCTAssertEqual(weight.r, 17)
    let turned = try XCTUnwrap(turn(weight, bench, 1))
    XCTAssertEqual(phone(turned, typed: "w").w, 22.5)
  }

  // A guard: green before the code too.
  func testNumbersThatWereNotTurnedFollowThePhone() throws {
    let tapped = phone(try XCTUnwrap(tap(nil, bench, .weight)), w: 25, r: 12)
    XCTAssertEqual(tapped.w, 25)
    XCTAssertEqual(tapped.r, 12)
    let single = Make.row("s2", w: 20, r: 1)
    let limit = try XCTUnwrap(turn(nil, single, -1))
    XCTAssertEqual(limit.r, 1)
    XCTAssertEqual(LogRules.fromPhone(limit, place: place(single.with { $0.r = 3 })).r, 3)
  }

  // MARK: The numbers of the set above

  private let kilos = LinkFrom(setKey: "s1", w: "{w} kg × {r}", bare: nil)

  private func empty(_ from: LinkFrom?) -> LinkRow {
    Make.row("s2", w: nil, r: nil).with { $0.from = from }
  }

  private func take(_ row: LinkRow, unit: String = "kg", _ sets: [WatchSet]? = nil) -> (w: Double?, r: Int?, goal: String)? {
    LogRules.takeAbove(row: row, waiting: sets ?? [Make.set("a", key: "s1")], workout: Make.workout, unit: unit)
  }

  // Scenario: an empty set takes the numbers of the set above. Red when: another set, exercise or workout is taken.
  func testAnEmptySetTakesTheSetAbove() {
    let taken = take(empty(kilos))
    XCTAssertEqual(taken?.w, 60)
    XCTAssertEqual(taken?.r, 8)
    XCTAssertEqual(taken?.goal, "60 kg × 8")
    XCTAssertEqual(WatchWords.restLine(next: empty(kilos), goal: taken?.goal ?? ""), "Next: 60 kg × 8")

    XCTAssertNil(take(empty(kilos), [Make.set("a", key: "s0")]))
    XCTAssertNil(take(empty(kilos).with { $0.exKey = "ex-2" }))
    var old = Make.set("a", key: "s1")
    old.workout = 5
    XCTAssertNil(take(empty(kilos), [old]))
    // A row with a number of its own keeps it.
    XCTAssertNil(take(empty(kilos).with { $0.r = 10 }))
  }

  func testNothingIsTakenWhenTheUnitChanged() {
    XCTAssertNil(take(empty(kilos), unit: "lb"))
  }

  // The phone names a set above for a drop set only when that is a drop set right above it (`aboveOf` in livePlan.ts).
  func testAWarmUpTakesNothingAndADropSetTakesWhatThePhoneNames() {
    XCTAssertNil(take(empty(kilos).with { $0.warm = true }))
    XCTAssertNil(take(empty(nil).with { $0.set = "Set 3 of 3 · drop" }))
    XCTAssertEqual(take(empty(kilos).with { $0.set = "Set 3 of 3 · drop" })?.goal, "60 kg × 8")
  }

  func testAnOldPhoneAppSendsNoFrom() throws {
    let text = #"{"exKey":"ex-1","setKey":"s2","open":true,"wOn":true,"rOn":true}"#
    let row = try LinkWire.read(LinkRow.self, text: text)
    XCTAssertNil(row.from)
    XCTAssertNil(take(row))
    XCTAssertFalse(try LinkWire.text(row).contains("from"))
    let new = try LinkWire.read(LinkRow.self, text: LinkWire.text(empty(kilos)))
    XCTAssertEqual(new.from, kilos)
  }

  func testTheWordsOfEachKindOfSet() {
    func goal(_ w: String?, _ bare: String?, weight: Double?, reps: Int? = 8, unit: String = "kg") -> String? {
      var set = Make.set("a", key: "s1", w: weight)
      set.r = reps
      set.unit = unit
      return take(empty(LinkFrom(setKey: "s1", w: w, bare: bare)), unit: unit, [set])?.goal
    }
    XCTAssertEqual(goal("{w} kg each × {r}", nil, weight: 22.5), "22.5 kg each × 8")
    XCTAssertEqual(goal("{w} kg × {r}", nil, weight: 0), "0 kg × 8")
    XCTAssertNil(goal("{w} kg × {r}", nil, weight: nil))
    XCTAssertEqual(goal("+{w} kg × {r}", "{reps}", weight: 20), "+20 kg × 8")
    XCTAssertEqual(goal("+{w} kg × {r}", "{reps}", weight: 0), "8 reps")
    XCTAssertEqual(goal("{reps} with {w} kg assistance", "{reps}", weight: 20), "8 reps with 20 kg assistance")
    XCTAssertEqual(goal(nil, "{reps}", weight: nil, reps: 1), "1 rep")
    XCTAssertEqual(goal("{w} lb × {r}", nil, weight: 137.46, unit: "lb"), "137.5 lb × 8")
    XCTAssertNil(goal(nil, nil, weight: 60))
    XCTAssertNil(goal("{w} kg × {r}", nil, weight: 60, reps: nil))
  }

  // MARK: What is missing

  func testDoneNeedsTheNumbersOfItsBoxes() {
    XCTAssertTrue(LogRules.canLog(bench, w: 20, r: 15))
    XCTAssertFalse(LogRules.canLog(bench, w: 20, r: nil))
    XCTAssertFalse(LogRules.canLog(bench, w: 20, r: 0))
    XCTAssertTrue(LogRules.canLog(bench, w: nil, r: 15), "added weight may be empty")
    let needs = bench.with { $0.wNeed = true }
    XCTAssertEqual(LogRules.missing(needs, w: nil, r: nil), "Set weight and reps first")
    XCTAssertEqual(LogRules.missing(needs, w: nil, r: 8), "Set weight first")
    XCTAssertEqual(LogRules.missing(needs, w: 20, r: nil), "Set reps first")
    XCTAssertNil(LogRules.missing(needs, w: 0, r: 8))
  }

  // Red when: the plank with no time can be logged with nothing in it.
  func testAHoldWithNoTimeCannotBeLogged() {
    let hold = timed().with { $0.open = true }
    XCTAssertTrue(LogRules.onPhone(hold))
    XCTAssertFalse(LogRules.canLog(hold, w: nil, r: nil))
  }

  func testATimedSetWithATimeCanBeLogged() {
    let hold = timed().with { $0.goal = "45 s" }
    XCTAssertFalse(LogRules.onPhone(hold))
    XCTAssertTrue(LogRules.canLog(hold, w: nil, r: nil))
  }

  func testTheRepsBoxIsOutlinedBeforeAnyTap() {
    XCTAssertEqual(LogRules.outlined(bench, picked: .none), .reps)
    XCTAssertEqual(LogRules.outlined(bench, picked: .weight), .weight)
    XCTAssertEqual(LogRules.outlined(timed(), picked: .none), .none)
  }

  // Red when: "Turn the crown" hides what is missing, or the previous numbers hide the tip.
  func testTheOrderOfTheThirdLine() {
    let row = bench.with { $0.last = "20 kg × 15" }
    var face = SetFace(
      workout: 1, row: row, unit: "kg", w: 20, r: nil, picked: .weight, isNew: false, heart: nil, tip: true)
    XCTAssertEqual(LogRules.thirdLine(face).text, "Set reps first")
    face.r = 15
    XCTAssertEqual(LogRules.thirdLine(face).text, "Turn the crown")
    face.picked = .none
    XCTAssertEqual(LogRules.thirdLine(face).text, "Tap a box, turn the crown")
    face.tip = false
    XCTAssertEqual(LogRules.thirdLine(face).text, "Previous workout 20 kg × 15")
    XCTAssertFalse(LogRules.thirdLine(face).loud)
    face.row = timed().with { $0.open = true }
    XCTAssertEqual(LogRules.thirdLine(face).text, "Log this set on your phone")
  }

  // Red when: a number of the phone is missing, or a button shows it in another way.
  func testTheEffortQuestionHasTheNineNumbersOfThePhone() {
    XCTAssertEqual(
      LogRules.efforts.map { WatchWords.num($0) }, ["6", "6.5", "7", "7.5", "8", "8.5", "9", "9.5", "10"])
  }

  func testTheEffortIsAskedOnlyWhereItCanTravel() {
    let asks = bench.with { $0.askEffort = true }
    XCTAssertTrue(LogRules.asksEffort(asks))
    XCTAssertFalse(LogRules.asksEffort(bench))
    XCTAssertFalse(LogRules.asksEffort(asks.with { $0.warm = true }))
    XCTAssertFalse(LogRules.asksEffort(timed(asks)))
    XCTAssertTrue(LogRules.asksEffort(asks.with { $0.wOn = false }))
  }

  // MARK: "New exercise"

  private func item(_ title: String, _ set: String) -> LinkRow {
    Make.row(set, ex: title)
  }

  /// Does the page say "New exercise" at each of these rows, one after the other?
  private func newAt(_ rows: [LinkRow?], workout: Int64 = 100, from start: ExerciseNow = ExerciseNow()) -> [Bool] {
    var now = start
    return rows.map { row in
      now = LogRules.named(now, workout: workout, row: row)
      guard let row else { return false }
      return LogRules.newExercise(now, row: row)
    }
  }

  // Scenario: the next exercise after the final set. Red when: every set of it says so, or a superset says it again.
  func testNewExerciseIsSaidOnItsFirstSetOnly() {
    let b1 = item("Bench Press", "Set 1 of 2")
    let b2 = item("Bench Press", "Set 2 of 2")
    let i1 = item("Incline Press", "Set 1 of 2")
    let i2 = item("Incline Press", "Set 2 of 2")
    XCTAssertEqual(newAt([b1, b2, i1, i2]), [false, false, true, false])
    XCTAssertEqual(newAt([b2, i1, i1]), [false, true, true])
    XCTAssertEqual(newAt([b1, i1, b2, i2]), [false, true, false, false])
    XCTAssertEqual(newAt([b2, i1, item("Incline Press", "Set 1 of 3")]), [false, true, true])
    XCTAssertEqual(newAt([b2, nil, i1]), [false, false, true])
  }

  func testAWarmUpIsTheFirstSetOfANewExercise() {
    let rows = [
      item("Bench Press", "Set 3 of 3"), item("Squat", "Warm-up 1 of 2"), item("Squat", "Warm-up 2 of 2"),
      item("Squat", "Set 1 of 3"),
    ]
    XCTAssertEqual(newAt(rows), [false, true, false, false])
  }

  func testTheFirstExerciseOfAWorkoutIsNotNew() {
    let old = LogRules.named(ExerciseNow(), workout: 100, row: item("Bench Press", "Set 3 of 3"))
    let squat = item("Squat", "Set 1 of 3")
    XCTAssertEqual(newAt([squat], workout: 900, from: old), [false])
    XCTAssertEqual(LogRules.named(old, workout: nil, row: nil), ExerciseNow())
    XCTAssertEqual(newAt([squat]), [false], "the app opened in the middle of a workout")
  }

  func testOnlySet1IsTheFirstSet() {
    XCTAssertTrue(LogRules.firstSet("Set 1 of 4"))
    XCTAssertTrue(LogRules.firstSet("Warm-up 1 of 2"))
    XCTAssertFalse(LogRules.firstSet("Set 2 of 4"))
    XCTAssertFalse(LogRules.firstSet("Set 11 of 12"))
    XCTAssertFalse(LogRules.firstSet(""))
  }

  // MARK: The countdown

  func testTheSecondsLeftAreRoundedUp() {
    XCTAssertEqual(LogRules.secondsLeft(now: 0, endsAt: 90_000), 90)
    XCTAssertEqual(LogRules.secondsLeft(now: 0, endsAt: 200), 1)
    XCTAssertEqual(LogRules.secondsLeft(now: 0, endsAt: 4001), 5)
    XCTAssertEqual(LogRules.secondsLeft(now: 9000, endsAt: 5000), 0)
  }

  func testTheShareLeft() {
    XCTAssertEqual(LogRules.shareLeft(now: 0, startedAt: 0, endsAt: 60_000), 1)
    XCTAssertEqual(LogRules.shareLeft(now: 30_000, startedAt: 0, endsAt: 60_000), 0.5)
    XCTAssertEqual(LogRules.shareLeft(now: 70_000, startedAt: 0, endsAt: 60_000), 0)
    XCTAssertEqual(LogRules.shareLeft(now: -5000, startedAt: 0, endsAt: 60_000), 1)
    XCTAssertEqual(LogRules.shareLeft(now: 0, startedAt: 10, endsAt: 10), 0)
  }
}
