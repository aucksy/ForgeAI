import Foundation

// What a page of the watch draws (plan apple-watch-screens). A page gets one of these values and nothing else: the
// picture job fills it from samples, the watch app from the link. So the pictures show the code that members get.
//
// Times are ms in Int64, as in LinkTypes.swift.

/// `held` = the newest number is 7 to 10 seconds old, so it is grey.
enum Heart: Equatable, Sendable { case bpm(Int), held(Int), reading, checkStrap }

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
  /// "Tap a box, turn the crown" stands in the place of the previous numbers.
  var tip: Bool = false
  /// The set before this one is safe, for 2 seconds after it left when no rest came; nil = nothing is said. It stands
  /// in the place of the previous numbers.
  var saved: SavedLine? = nil
}

/// `phone` = the phone has the set: "Saved · Next set". `watch` = the phone is not near, or gives no answer: "Saved on
/// your watch".
enum SavedLine: Equatable, Sendable { case phone, watch }

struct EffortFace: Equatable, Sendable {
  /// "62.5 kg × 8"
  var line: String
  /// The share of the 4 seconds that is left, 1 down to 0.
  var left: Double
  var heart: Heart?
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
  /// nil = the row is not there and the page stands in the middle without it. Decide it one time when the rest starts:
  /// else the page jumps while he looks at it.
  var steps: Int?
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
