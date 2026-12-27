import Foundation

// Every word of the Apple Watch app (plan apple-watch-screens, design.md sections 4 and 8). The words and the
// functions give the same results as WatchCopy, LogMath and RestText of the Wear OS app.
//
// Minus sign U+2212, "×" U+00D7, "›" U+203A, "—" U+2014.

enum WatchWords {
  // MARK: Next set

  static let newExercise = "New exercise"
  static let warmUp = "Warm-up"
  static let dropSet = "Drop set"
  static let turnTheCrown = "Turn the crown"
  static let logOnPhone = "Log this set on your phone"
  static let setWeightAndReps = "Set weight and reps first"
  static let setReps = "Set reps first"
  static let setWeight = "Set weight first"
  static let empty = "—"
  /// What a screen reader says for it.
  static let emptySpoken = "empty"
  static let times = "×"
  static let dot = "·"
  static let done = "Done"
  static let repsLabel = "reps"
  static let weightLabel = "weight"
  /// Over the time or distance of a set with no boxes.
  static let goal = "Goal"

  // MARK: How hard was it?

  static let howHard = "How hard was it?"
  /// What a screen reader adds to the 6 and to the 10.
  static let effortEasy = "easy"
  static let effortMax = "max"
  /// Under the eight buttons.
  static let effortScale = "6 easy · 10 max"
  static let skip = "Skip"

  // MARK: Rest

  static let minus15 = "−15s"
  static let plus15 = "+15s"
  static let minus15Spoken = "15 seconds less"
  static let plus15Spoken = "15 seconds more"
  static let saved = "Saved"
  /// On the set page, when no rest came after the set before it.
  static let savedNextSet = "Saved · Next set"
  static let savedOnWatch = "Saved on your watch"
  /// The phone is in reach and gives no answer: the quiet line of the rest.
  static let openOnPhoneShort = "Open MettleUp on phone"
  static let endRest = "End rest"
  static let endRestSpoken = "End the rest and open the next set"
  static let arrow = " ›"
  /// Only spoken: on the page the heart says it.
  static let bpm = "bpm"
  /// Only spoken, for a grey number: it is not live. The words of the Wear OS watch.
  static func lastReading(_ bpm: Int) -> String { "last reading \(bpm) beats per minute" }
  static let steps = "steps"
  static let previousTitle = "Previous workout"
  static let nextSet = "Next set"
  static let checkStrap = "Check strap"
  static let reading = "Reading…"

  // MARK: Rest over

  static let restOver = "Rest over"
  static let next = "Next"

  // MARK: Messages

  static let ok = "OK"
  static let notSaved = "Not saved"
  static let allSetsDone = "All sets done. Tap Finish on your phone."
  static let addAnExercise = "Add an exercise on your phone."
  static let startAWorkout = "Start a workout on your phone"
  static let nothingOpen = "Open MettleUp on your phone. Your rest timer shows up here."
  static let phoneNotConnected = "Phone not connected"
  static let keepPhoneNear = "Keep your phone near you with Bluetooth on."
  static let updateTitle = "Update your phone app"
  static let updatePhoneApp = "Your sets are safe on your watch. Update MettleUp on your phone to send them."
  /// The same as `openOnPhoneShort`, as the title of a page: no set is left, or no workout is open.
  static let openOnPhone = "Open MettleUp on your phone"
  static let workoutSaved = "Workout saved"
  static let workoutSavedReason = "Well done. See the details on your phone."
  static let lockTitle = "MettleUp Plus"

  static let alreadyLogged = "Already logged"
  static let setWaiting = "Set waiting on phone"
  /// He deleted the row on the phone: "waiting" and "deleted" on one page cannot both be read as true.
  static let setNotAdded = "Set not added"
  static let deletedOnPhone = "You deleted this set on your phone. Open your phone to add it back."
  static let weightNeeded = "Weight needed"
  static let addTheWeight = "This set needs a weight. Add it on your phone."

  // More sets on one page (section 8).
  static let workoutGoneMany = "This workout is no longer on your phone."
  /// Over the list of his sets.
  static let workoutGoneList = "This workout is no longer on your phone. These were your sets:"
  static let logTheseSets = "Log these sets on your phone."
  static let finishedMany = "You finished this workout. Open your phone to add these sets."
  static let deletedMany = "You deleted these sets on your phone. Open your phone to add them back."
  static let addTheWeights = "These sets need a weight. Add it on your phone."
  static let alreadyLoggedMany = "You logged these sets on your phone. Their numbers stay the same."

  // The rest after the final set: the place of the exercise name, and the line under the countdown.
  static let allSetsDoneShort = "All sets done"
  static let tapFinish = "Tap Finish on your phone"

  // MARK: The question, the tip and the news

  static let vitalsTitle = "Heart rate and steps"
  static let vitalsText = "See both while you rest. Apple will ask you next."
  static let vitalsSmall = "While you train, MettleUp stops other workout apps."
  static let vitalsGoOn = "Continue"
  static let showVitals = "Turn on heart rate and steps"
  /// Under "Start a workout on your phone" when that button stands there: the title says already to open the phone.
  static let timerShowsHere = "Your rest timer shows up here."
  static let tapThenTurn = "Tap a box, turn the crown"
  static let newsTitle = "New on your watch"
  static let gotIt = "Got it"
}

// MARK: - Sentences with a number or a name in them

extension WatchWords {
  /// "Log this set on your phone: 62.5 kg × 8"
  static func logThisSet(_ numbers: String) -> String {
    numbers.isEmpty ? "\(logOnPhone)." : "\(logOnPhone): \(numbers)"
  }

  /// "This workout is no longer on your phone. Your set was 62.5 kg × 8."
  static func workoutGone(_ numbers: String) -> String {
    numbers.isEmpty ? workoutGoneMany : "\(workoutGoneMany) Your set was \(numbers)."
  }

  /// "You logged this set on your phone. It stays at 60 kg × 8."
  static func loggedOnPhone(_ numbers: String) -> String {
    let text = "You logged this set on your phone."
    return numbers.isEmpty ? text : "\(text) It stays at \(numbers)."
  }

  /// "You finished this workout. Open your phone to add Bench Press, set 3."
  static func finishedOne(_ label: String) -> String { "You finished this workout. Open your phone to add \(label)." }

  /// "Your set is safe on your watch.", "Your 3 sets are safe on your watch."
  static func safeOnWatch(_ count: Int) -> String {
    count == 1 ? "Your set is safe on your watch." : "Your \(count) sets are safe on your watch."
  }

  /// "3 sets not saved"
  static func setsNotSaved(_ count: Int) -> String { "\(count) sets not saved" }

  /// "3 sets waiting on phone"
  static func setsWaiting(_ count: Int) -> String { "\(count) sets waiting on phone" }

  /// "3 sets not added"
  static func setsNotAdded(_ count: Int) -> String { "\(count) sets not added" }

  /// "3 sets already logged"
  static func setsAlreadyLogged(_ count: Int) -> String { "\(count) sets already logged" }

  /// "Bench Press, set 2: 62.5 kg × 8"
  static func listLine(label: String, numbers: String) -> String {
    numbers.isEmpty ? label : "\(label): \(numbers)"
  }
}

// MARK: - Numbers

extension WatchWords {
  /// "20", "22.5", "137.75"; "—" for an empty box.
  static func num(_ v: Double?) -> String {
    guard let v, v.isFinite, abs(v) < 1e12 else { return empty }
    let hundredths = Int64((abs(v) * 100).rounded(.toNearestOrAwayFromZero))
    let whole = hundredths / 100
    let part = hundredths % 100
    let sign = v < 0 && hundredths > 0 ? "-" : ""
    if part == 0 { return "\(sign)\(whole)" }
    if part % 10 == 0 { return "\(sign)\(whole).\(part / 10)" }
    return "\(sign)\(whole).\(part < 10 ? "0" : "")\(part)"
  }

  /// "8"; "—" for an empty box.
  static func reps(_ r: Int?) -> String {
    guard let r else { return empty }
    return "\(r)"
  }

  /// "62.5 kg × 8", the line of the effort page. A missing half is left out.
  static func numbers(w: Double?, r: Int?, row: LinkRow, unit: String) -> String {
    var parts: [String] = []
    if row.wOn, let w { parts.append("\(num(w)) \(unit)") }
    if row.rOn, let r { parts.append("\(r)") }
    return parts.joined(separator: " \(times) ")
  }

  /// "Previous workout 20 kg × 15"; "" for "".
  static func previous(_ last: String) -> String {
    let text = trimmed(last)
    return text.isEmpty ? "" : "Previous workout \(text)"
  }

  /// "Previous workout 20 kg × 15" as "Previous workout 20 × 15", for a small watch: the unit stands beside the numbers
  /// of this set. "24 kg" with no reps keeps its unit.
  static func withoutUnit(_ line: String) -> String {
    line.replacingOccurrences(of: " kg \(times) ", with: " \(times) ")
      .replacingOccurrences(of: " lb \(times) ", with: " \(times) ")
  }

  /// "1:23", "0:05", "10:00"; an hour or more reads "1:02:03".
  static func clock(_ totalSeconds: Int64) -> String {
    let all = max(0, totalSeconds)
    let hours = all / 3600
    let minutes = (all % 3600) / 60
    let seconds = twoDigits(all % 60)
    return hours > 0 ? "\(hours):\(twoDigits(minutes)):\(seconds)" : "\(minutes):\(seconds)"
  }

  /// "6,420"
  static func count(_ n: Int) -> String {
    let digits = Array("\(max(0, n))")
    var text = ""
    for (index, digit) in digits.enumerated() {
      if index > 0, (digits.count - index) % 3 == 0 { text.append(",") }
      text.append(digit)
    }
    return text
  }

  private static func twoDigits(_ n: Int64) -> String { n < 10 ? "0\(n)" : "\(n)" }
}

// MARK: - The orange line of the rest screen

extension WatchWords {
  /// "Next: 62.5 kg × 8", before a warm-up "Warm-up: 20 kg × 10"; without numbers "Next set" or "Next: warm-up"; "End
  /// rest" when no set is left (`next` is nil). The number of the set is not said (24 Dec 2026). The page adds the arrow.
  static func restLine(next: LinkRow?, goal: String) -> String {
    guard let next else { return endRest }
    let numbers = trimmed(goal)
    let kind = kindOfSet(next)
    if !numbers.isEmpty { return "\(kind == warmUp ? warmUp : Self.next): \(numbers)" }
    return kind.isEmpty ? nextSet : "\(Self.next): \(kind.lowercased())"
  }

  /// What a screen reader says for the orange line: first the numbers, then what the tap does.
  static func restLineSpoken(_ line: String) -> String {
    line == endRest ? endRestSpoken : "\(line). \(endRestSpoken)"
  }

  /// "Warm-up", "Drop set"; "" for a normal set. Never which set it is: the phone shows that.
  static func kindOfSet(_ row: LinkRow) -> String {
    if row.warm || LogRules.isWarmUp(row.set) { return warmUp }
    return row.set.lowercased().contains("drop") ? dropSet : ""
  }
}

// MARK: - The locked page

extension WatchWords {
  /// One block for each sentence, most 4; the 4th takes what is left.
  static func lockBlocks(_ text: String) -> [String] {
    var all: [String] = []
    var words: [Substring] = []
    for word in text.split(whereSeparator: { $0.isWhitespace }) {
      words.append(word)
      if let end = word.last, ".!?".contains(end) {
        all.append(words.joined(separator: " "))
        words = []
      }
    }
    if !words.isEmpty { all.append(words.joined(separator: " ")) }
    if all.count <= 4 { return all }
    return Array(all.prefix(3)) + [all.dropFirst(3).joined(separator: " ")]
  }

  static func trimmed(_ text: String) -> String { text.trimmingCharacters(in: .whitespacesAndNewlines) }
}
