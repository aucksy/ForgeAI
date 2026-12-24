import Foundation

// What a page of the watch draws (plan apple-watch-screens). A page gets one of these values and nothing else: the
// picture job fills it from samples, the watch app from the link. So the pictures show the code that members get.
//
// Times are ms in Int64, as in LinkTypes.swift.

enum Heart: Equatable, Sendable { case bpm(Int), reading, checkStrap }

enum Box: Equatable, Sendable { case none, weight, reps }

enum Pill: Equatable, Sendable { case none, saved, savedOnWatch }

/// The raw value is the name of Apple's symbol.
enum Symbol: String, Sendable {
  case none = ""
  case phoneOff = "iphone.slash"
  case phone = "iphone"
  case lock = "lock.fill"
  case check = "checkmark"
}

struct SetFace: Equatable, Sendable {
  var workout: Int64
  var row: LinkRow
  /// "kg" or "lb".
  var unit: String
  /// The numbers in the boxes now; nil = "—".
  var w: Double?
  var r: Int?
  /// The box that he tapped, or turned with the crown; `.none` = nothing yet.
  var picked: Box
  /// The line says "New exercise".
  var isNew: Bool
  /// nil = nothing is drawn.
  var heart: Heart?
  /// "Tap a number, turn the crown" stands in the place of the previous numbers.
  var tip: Bool = false
  /// Look B (design.md section 4a): "New exercise" stands on the line of the clock in place of the heart rate, and
  /// "Warm-up" or "Drop set" stands in Done.
  var moved: Bool = false
}

struct EffortFace: Equatable, Sendable {
  /// "62.5 kg × 8"
  var line: String
  /// The share of the 4 seconds that is left, 1 down to 0.
  var left: Double
  var heart: Heart?
  /// Look B: the set stands on the line of the clock in place of the heart rate, and "6 easy · 10 max" under the question.
  var moved: Bool = false
}

struct RestFace: Equatable, Sendable {
  var name: String
  var startedAt: Int64
  var endsAt: Int64
  /// The page draws only from this moment.
  var now: Int64
  /// True in the samples: the dim countdown stands still.
  var frozen: Bool
  var pill: Pill
  /// "" = none.
  var previous: String
  /// "" = none; else it stands in place of `previous`.
  var status: String
  /// The orange line without its arrow.
  var line: String
  /// False in the first second of the line.
  var lineWorks: Bool
  var heart: Heart?
  var steps: Int?
  var look: RestLook = .all
  /// The next set opens another exercise: look B then writes its name in the accent, because they must go there.
  var isNew: Bool = false
}

/// The two looks of the rest that he picks from (design.md section 4a).
enum RestLook: Equatable, Sendable {
  /// A: everything on one page.
  case all
  /// B: the countdown is much larger; the previous numbers and the steps stand on a second page, one turn down.
  case big
  /// The second page of B.
  case more
}

struct RestOverFace: Equatable, Sendable {
  /// The name of the next exercise when it is another one; "" = the same exercise goes on.
  var name: String = ""
  /// "Warm-up" or "Drop set", from `WatchWords.kindOfSet`; "" = a normal set.
  var kind: String
  var previous: String
  /// The numbers of the next set.
  var goal: String
  /// "" = none; else it stands in place of the name, the set line, the numbers and the previous numbers.
  var status: String
  /// The share of the 5 seconds that is left, 1 down to 0.
  var left: Double
}

struct MessageFace: Equatable, Sendable {
  var symbol: Symbol
  var title: String
  /// The text, one block for each part that starts on its own line.
  var blocks: [String]
  /// One line for each set, when one page speaks of more sets.
  var list: [String]
  /// The page has an "OK" button.
  var ok: Bool
  var heart: Heart?
  /// The words of a dark button under the text; "" = none.
  var link: String = ""
}

struct QuestionFace: Equatable, Sendable {
  var title: String
  var text: String
  /// The second text, under `text`, in the same size.
  var small: String
  /// The words on the one button.
  var yes: String
}

struct NewsFace: Equatable, Sendable {
  var title: String
  /// One or two; the page shows no more.
  var lines: [String]
  /// The words on the button.
  var ok: String
}

enum WatchFace: Equatable, Sendable {
  case set(SetFace)
  case effort(EffortFace)
  case rest(RestFace)
  case restOver(RestOverFace)
  case message(MessageFace)
  case question(QuestionFace)
  case news(NewsFace)
}
