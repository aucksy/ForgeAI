import Foundation
import XCTest

@testable import WatchLink

/// The words of the watch, as WatchLayoutTest.kt and WatchLogTest.kt hold the words of the Wear OS app. Red when one
/// word changes. Where the two watches differ on purpose (design.md 4b and 4c), the text here is the approved one.
final class WatchWordsTests: XCTestCase {
  private let row = Make.row("Set 3 of 4", w: 62.5, r: 8)

  // Scenario: the words are the words of the Android watch.
  func testTheWordsOfThePages() {
    XCTAssertEqual(WatchWords.newExercise, "New exercise")
    XCTAssertEqual(WatchWords.turnTheCrown, "Turn the crown")
    XCTAssertEqual(WatchWords.logOnPhone, "Log this set on your phone")
    XCTAssertEqual(WatchWords.howHard, "How hard was it?")
    XCTAssertEqual(WatchWords.effortScale, "6 easy · 10 max")
    XCTAssertEqual(WatchWords.skip, "Skip")
    XCTAssertEqual(WatchWords.minus15, "\u{2212}15s")
    XCTAssertEqual(WatchWords.plus15, "+15s")
    XCTAssertEqual(WatchWords.saved, "Saved")
    XCTAssertEqual(WatchWords.savedOnWatch, "Saved on your watch")
    XCTAssertEqual(WatchWords.endRest, "End rest")
    XCTAssertEqual(WatchWords.endRestSpoken, "End the rest and open the next set")
    XCTAssertEqual(WatchWords.restOver, "Rest over")
    XCTAssertEqual(WatchWords.notSaved, "Not saved")
    XCTAssertEqual(WatchWords.startAWorkout, "Start a workout on your phone")
    XCTAssertEqual(WatchWords.nothingOpen, "Open MettleUp on your phone. Your rest timer shows up here.")
    XCTAssertEqual(WatchWords.phoneNotConnected, "Phone not connected")
    XCTAssertEqual(WatchWords.keepPhoneNear, "Keep your phone near you with Bluetooth on.")
    XCTAssertEqual(WatchWords.workoutSaved, "Workout saved")
    XCTAssertEqual(WatchWords.workoutSavedReason, "Well done. See the details on your phone.")
    XCTAssertEqual(WatchWords.addAnExercise, "Add an exercise on your phone.")
    // The rest after the final set says the same two parts as the page without a rest.
    XCTAssertEqual(WatchWords.allSetsDone, "\(WatchWords.allSetsDoneShort). \(WatchWords.tapFinish).")
  }

  func testTheSentencesWithNumbers() {
    XCTAssertEqual(WatchWords.logThisSet("62.5 kg × 8"), "Log this set on your phone: 62.5 kg × 8")
    XCTAssertEqual(WatchWords.logThisSet(""), "Log this set on your phone.")
    XCTAssertEqual(
      WatchWords.workoutGone("62.5 kg × 8"), "This workout is no longer on your phone. Your set was 62.5 kg × 8.")
    XCTAssertEqual(
      WatchWords.loggedOnPhone("60 kg × 8"), "You logged this set on your phone. It stays at 60 kg × 8.")
    XCTAssertEqual(
      WatchWords.finishedOne("Bench Press, set 3"),
      "You finished this workout. Open your phone to add Bench Press, set 3.")
    XCTAssertEqual(WatchWords.setsNotSaved(3), "3 sets not saved")
    XCTAssertEqual(WatchWords.listLine(label: "Bench Press, set 2", numbers: ""), "Bench Press, set 2")
  }

  // MARK: Numbers

  func testNumbersHaveNoZerosAtTheirEnd() {
    XCTAssertEqual(WatchWords.num(20), "20")
    XCTAssertEqual(WatchWords.num(22.5), "22.5")
    XCTAssertEqual(WatchWords.num(1.25), "1.25")
    XCTAssertEqual(WatchWords.num(1.05), "1.05")
    XCTAssertEqual(WatchWords.num(137.75), "137.75")
    XCTAssertEqual(WatchWords.num(nil), "—")
    XCTAssertEqual(WatchWords.num(Double.nan), "—")
    XCTAssertEqual(WatchWords.reps(nil), "—")
    XCTAssertEqual(WatchWords.reps(8), "8")
  }

  func testAMissingHalfIsLeftOut() {
    XCTAssertEqual(WatchWords.numbers(w: 62.5, r: 8, row: row, unit: "kg"), "62.5 kg × 8")
    XCTAssertEqual(WatchWords.numbers(w: nil, r: 8, row: row, unit: "kg"), "8")
    XCTAssertEqual(WatchWords.numbers(w: 24, r: 8, row: row.with { $0.rOn = false }, unit: "lb"), "24 lb")
    XCTAssertEqual(WatchWords.numbers(w: 24, r: 8, row: row.with { $0.wOn = false }, unit: "kg"), "8")
  }

  // Red when: "24 kg" loses its unit, which stands nowhere else.
  func testTheUnitGoesOnlyBeforeReps() {
    XCTAssertEqual(WatchWords.withoutUnit("Previous workout 20 kg × 15"), "Previous workout 20 × 15")
    XCTAssertEqual(WatchWords.withoutUnit("Previous workout 137.5 lb × 10"), "Previous workout 137.5 × 10")
    XCTAssertEqual(WatchWords.withoutUnit("Previous workout 24 kg"), "Previous workout 24 kg")
    XCTAssertEqual(WatchWords.withoutUnit("Previous workout 40 s"), "Previous workout 40 s")
  }

  func testThePreviousLine() {
    XCTAssertEqual(WatchWords.previous("20 kg × 15"), "Previous workout 20 kg × 15")
    XCTAssertEqual(WatchWords.previous("  "), "")
  }

  func testTheClock() {
    XCTAssertEqual(WatchWords.clock(9), "0:09")
    XCTAssertEqual(WatchWords.clock(83), "1:23")
    XCTAssertEqual(WatchWords.clock(720), "12:00")
    XCTAssertEqual(WatchWords.clock(3723), "1:02:03")
    XCTAssertEqual(WatchWords.clock(-4), "0:00")
  }

  func testTheSteps() {
    XCTAssertEqual(WatchWords.count(0), "0")
    XCTAssertEqual(WatchWords.count(999), "999")
    XCTAssertEqual(WatchWords.count(6420), "6,420")
    XCTAssertEqual(WatchWords.count(1_234_567), "1,234,567")
  }

  // MARK: The orange line

  // Red when: "set 3 of 4" comes back, or a rest gets no line that ends it.
  func testTheOrangeLine() {
    let warm = Make.row("Warm-up 1 of 2").with { $0.warm = true }
    XCTAssertEqual(WatchWords.restLine(next: row, goal: "62.5 kg × 8"), "Next: 62.5 kg × 8")
    XCTAssertEqual(WatchWords.restLine(next: warm, goal: "20 kg × 10"), "Warm-up: 20 kg × 10")
    XCTAssertEqual(WatchWords.restLine(next: row, goal: ""), "Next set")
    XCTAssertEqual(WatchWords.restLine(next: warm, goal: " "), "Next: warm-up")
    XCTAssertEqual(WatchWords.restLine(next: nil, goal: "62.5 kg × 8"), "End rest")
  }

  func testTheKindOfASet() {
    XCTAssertEqual(WatchWords.kindOfSet(row), "")
    XCTAssertEqual(WatchWords.kindOfSet(Make.row("Warm-up 1 of 2")), "Warm-up")
    XCTAssertEqual(WatchWords.kindOfSet(row.with { $0.warm = true }), "Warm-up")
    XCTAssertEqual(WatchWords.kindOfSet(Make.row("Set 3 of 3 · drop")), "Drop set")
  }

  func testTheLockedPageHasOneBlockForEachSentence() {
    XCTAssertEqual(WatchWords.lockBlocks("One. Two! Three"), ["One.", "Two!", "Three"])
    XCTAssertEqual(WatchWords.lockBlocks("A. B. C. D. E."), ["A.", "B.", "C.", "D. E."])
    XCTAssertEqual(WatchWords.lockBlocks(""), [])
  }

  // Red when: a word of the plan apple-watch-phone-silent changes (its design.md, section 3).
  func testTheWordsOfASilentPhone() {
    XCTAssertEqual(WatchWords.savedNextSet, "Saved · Next set")
    XCTAssertEqual(WatchWords.openOnPhoneShort, "Open MettleUp on phone")
    XCTAssertEqual(WatchWords.openOnPhone, "Open MettleUp on your phone")
    XCTAssertEqual(WatchWords.safeOnWatch(1), "Your set is safe on your watch.")
    XCTAssertEqual(WatchWords.safeOnWatch(3), "Your 3 sets are safe on your watch.")
    XCTAssertEqual(
      WatchWords.updatePhoneApp, "Your sets are safe on your watch. Update MettleUp on your phone to send them.")
  }

  func testTheRestLineSpoken() {
    XCTAssertEqual(
      WatchWords.restLineSpoken("Next: 62.5 kg × 8"), "Next: 62.5 kg × 8. End the rest and open the next set")
    XCTAssertEqual(WatchWords.restLineSpoken("End rest"), "End the rest and open the next set")
  }

  /// "phone" on every page, never the name of the maker's phone.
  func testThePhoneHasOneName() {
    for text in texts { XCTAssertFalse(text.contains("iPhone"), text) }
  }

  private var texts: [String] {
    [
      WatchWords.previousTitle, WatchWords.nextSet, WatchWords.allSetsDone, WatchWords.addAnExercise,
      WatchWords.nothingOpen, WatchWords.updatePhoneApp, WatchWords.workoutSavedReason, WatchWords.deletedOnPhone,
      WatchWords.addTheWeight, WatchWords.workoutGoneMany, WatchWords.logTheseSets, WatchWords.finishedMany,
      WatchWords.deletedMany, WatchWords.addTheWeights, WatchWords.alreadyLoggedMany, WatchWords.vitalsText,
      WatchWords.vitalsSmall, WatchWords.tapThenTurn, WatchWords.setNotAdded, WatchWords.workoutGoneList,
      WatchWords.timerShowsHere, WatchWords.savedNextSet, WatchWords.openOnPhoneShort, WatchWords.openOnPhone,
      WatchWords.safeOnWatch(1), WatchWords.safeOnWatch(3), WatchWords.restLineSpoken("Next: 62.5 kg × 8"),
    ]
  }

  /// Words that MettleUp never says to a member.
  func testNoForbiddenWord() {
    for text in texts {
      let found = text.range(of: "\\b(last|today|volume|pr|prs|session)\\b", options: [.regularExpression, .caseInsensitive])
      XCTAssertNil(found, text)
    }
  }
}
