import SwiftUI

// One part draws every text of the watch (design.md section 3). It measures the text itself, so the system never
// writes "…". Each text and each box also tells where it stands (`Fact`); the picture job checks these facts.

// MARK: - Facts

struct Fact: Equatable, Sendable, Encodable {
  var tag: String
  /// "" = a box, a button or a symbol.
  var text: String
  /// The words of each line, as they are drawn.
  var lines: [String]
  var size: Double
  var room: Double
  var width: Double
  /// The text did not fit in its room at its smallest size.
  var cut: Bool
  /// x, y, width, height on the whole glass, in points.
  var frame: [Double]
  /// The tag of the box that holds this one; "" = none.
  var inside: String
}

struct FactsKey: PreferenceKey {
  static let defaultValue: [Fact] = []

  static func reduce(value: inout [Fact], nextValue: () -> [Fact]) { value.append(contentsOf: nextValue()) }
}

private struct FactProbe: View {
  let fact: Fact

  var body: some View {
    GeometryReader { geo in
      Color.clear.preference(key: FactsKey.self, value: [placed(geo.frame(in: .global))])
    }
  }

  private func placed(_ rect: CGRect) -> Fact {
    var placed = fact
    placed.frame = [Double(rect.minX), Double(rect.minY), Double(rect.width), Double(rect.height)]
    return placed
  }
}

extension View {
  /// For a shape or a symbol with no text of its own inside.
  func boxFact(_ tag: String, inside: String = "") -> some View {
    background(
      FactProbe(
        fact: Fact(
          tag: tag, text: "", lines: [], size: 0, room: 0, width: 0, cut: false, frame: [], inside: inside)))
  }
}

// MARK: - Fitting a text into its room

struct Fit: Equatable {
  var lines: [String]
  var size: CGFloat
  var width: CGFloat
  var cut: Bool
}

struct Fitter {
  var text: String
  var weight: Weight
  /// Real points: where one line starts, and where more lines start.
  var size: CGFloat
  var sizeOfMany: CGFloat
  /// Real points: the smallest size, and the smallest size for one line.
  var least: CGFloat
  var leastOfOne: CGFloat
  var room: CGFloat
  /// The room for a text of one line.
  var roomOfOne: CGFloat
  /// True: the text is never tried on one line.
  var neverOne: Bool
  var mostLines: Int
  /// The text after which two lines break; nil = at spaces.
  var breakAfter: String?
  var equalWidth: Bool

  func fit() -> Fit {
    if !neverOne {
      for size in sizes(from: self.size, to: leastOfOne) where width(text, size) <= roomOfOne + 0.01 {
        return result([text], size, cut: false)
      }
    }
    if mostLines > 1 {
      for count in 2...mostLines {
        for size in sizes(from: sizeOfMany, to: least) {
          let lines = broken(at: size, most: count)
          if lines.count <= count && fits(lines, size) {
            let isGiven = count == 2 && givenBreak != nil
            return result(isGiven ? lines : balanced(lines, at: size), size, cut: false)
          }
        }
      }
    }
    return result(shortened(broken(at: least, most: mostLines)), least, cut: true)
  }

  private var givenBreak: Range<String.Index>? {
    guard let breakAfter else { return nil }
    return text.range(of: breakAfter)
  }

  /// The same number of lines, broken at better places: the last line has two words or more when that is possible,
  /// and of all such breaks the longest line is the shortest one.
  private func balanced(_ lines: [String], at size: CGFloat) -> [String] {
    if lines.count < 2 { return lines }
    let parts = self.parts()
    return bestBreak(parts, into: lines.count, at: size, lastMayBeOneWord: false)
      ?? bestBreak(parts, into: lines.count, at: size, lastMayBeOneWord: true) ?? lines
  }

  /// nil = no break with this number of lines fits.
  private func bestBreak(_ parts: [String], into count: Int, at size: CGFloat, lastMayBeOneWord: Bool) -> [String]? {
    let end = parts.count
    if count < 1 || end < count { return nil }
    func line(_ from: Int, _ to: Int) -> String { parts[from..<to].joined(separator: " ") }
    let none = CGFloat.infinity

    // wide[from][to] = the width of the parts from `from` up to `to`, `none` when they do not fit in one line.
    var wide = [[CGFloat]](repeating: [CGFloat](repeating: none, count: end + 1), count: end)
    for from in 0..<end {
      for to in (from + 1)...end {
        let needed = width(line(from, to), size)
        if needed > room + 0.01 { break }
        wide[from][to] = needed
      }
    }

    // longest[to] = the longest line of the best break of the first `to` parts; one more line in each round.
    var longest = [CGFloat](repeating: none, count: end + 1)
    longest[0] = 0
    var starts: [[Int]] = []
    for round in 1...count {
      var next = [CGFloat](repeating: none, count: end + 1)
      var start = [Int](repeating: 0, count: end + 1)
      for to in round...end {
        for from in (round - 1)..<to {
          if round == count && to == end && !lastMayBeOneWord && line(from, to).split(separator: " ").count < 2 {
            continue
          }
          let value = max(longest[from], wide[from][to])
          if value < next[to] {
            next[to] = value
            start[to] = from
          }
        }
      }
      longest = next
      starts.append(start)
    }
    if longest[end] == none { return nil }

    var found: [String] = []
    var to = end
    for start in starts.reversed() {
      found.insert(line(start[to], to), at: 0)
      to = start[to]
    }
    return found
  }

  private func result(_ lines: [String], _ size: CGFloat, cut: Bool) -> Fit {
    Fit(lines: lines, size: size, width: lines.map { width($0, size) }.max() ?? 0, cut: cut)
  }

  /// Down in steps of 0.5 points; the smallest size is always tried.
  private func sizes(from start: CGFloat, to end: CGFloat) -> [CGFloat] {
    var all: [CGFloat] = []
    var size = start
    while size > end {
      all.append(size)
      size -= 0.5
    }
    all.append(min(start, end) == start ? start : end)
    return all
  }

  private func width(_ line: String, _ size: CGFloat) -> CGFloat {
    Fonts.width(line, weight, size: size, equalWidth: equalWidth)
  }

  private func fits(_ lines: [String], _ size: CGFloat) -> Bool {
    lines.allSatisfy { width($0, size) <= room + 0.01 }
  }

  private func broken(at size: CGFloat, most: Int) -> [String] {
    if most == 2, let place = givenBreak {
      return [WatchWords.trimmed(String(text[..<place.upperBound])), String(text[place.upperBound...])]
    }
    var lines: [String] = []
    for part in parts() {
      if let last = lines.last, width("\(last) \(part)", size) <= room + 0.01 {
        lines[lines.count - 1] = "\(last) \(part)"
      } else {
        lines.append(part)
      }
    }
    return lines
  }

  /// The parts between the spaces. "62.5 kg × 8" and "4 ›" stay whole: a number never stands without its unit.
  private func parts() -> [String] {
    var parts: [String] = []
    var joinNext = false
    for word in text.split(separator: " ").map(String.init) {
      let joins = ["kg", "lb", "×", "›"].contains(word)
      if let last = parts.last, joins || joinNext {
        parts[parts.count - 1] = "\(last) \(word)"
      } else {
        parts.append(word)
      }
      joinNext = word == "×"
    }
    return parts
  }

  /// Too many lines: the last one takes the rest and is marked as cut.
  private func shortened(_ lines: [String]) -> [String] {
    if mostLines <= 1 { return [text] }
    if lines.count <= mostLines { return lines }
    return Array(lines.prefix(mostLines - 1)) + [lines.dropFirst(mostLines - 1).joined(separator: " ")]
  }
}

// MARK: - The view

/// A text in its room. All sizes are real points: the pages turn "c" into points. No line starts under its smallest size.
struct Words: View {
  let tag: String
  let text: String
  let weight: Weight
  let color: Color
  let room: CGFloat
  let line: CGFloat
  let equalWidth: Bool
  let inside: String
  let fit: Fit

  init(
    _ tag: String, _ text: String, size: CGFloat, weight: Weight, color: Color, room: CGFloat, lines: Int = 1,
    least: CGFloat = Look.smallest, leastOfOne: CGFloat? = nil, sizeOfMany: CGFloat? = nil,
    breakAfter: String? = nil, roomOfOne: CGFloat? = nil, neverOne: Bool = false, line: CGFloat = Look.loose,
    equalWidth: Bool = false, inside: String = ""
  ) {
    self.tag = tag
    self.text = text
    self.weight = weight
    self.color = color
    self.room = room
    self.line = line
    self.equalWidth = equalWidth
    self.inside = inside
    self.fit = Fitter(
      text: text, weight: weight, size: max(size, least), sizeOfMany: max(sizeOfMany ?? size, least), least: least,
      leastOfOne: max(leastOfOne ?? least, least), room: room, roomOfOne: roomOfOne ?? room, neverOne: neverOne,
      mostLines: lines, breakAfter: breakAfter, equalWidth: equalWidth
    ).fit()
  }

  private init(like words: Words, weight: Weight) {
    tag = words.tag
    text = words.text
    self.weight = weight
    color = words.color
    room = words.room
    line = words.line
    equalWidth = words.equalWidth
    inside = words.inside
    let size = words.fit.size
    let same = words.equalWidth
    let width = words.fit.lines.map { Fonts.width($0, weight, size: size, equalWidth: same) }.max() ?? 0
    fit = Fit(lines: words.fit.lines, size: size, width: width, cut: words.fit.cut)
  }

  /// The same lines in the same size, in another weight. The dim page has thinner letters: when it fits them again, a
  /// name of two lines can fit in one, and then the page jumps when the wrist goes down.
  func inWeight(_ weight: Weight) -> Words { Words(like: self, weight: weight) }

  /// The height of all its lines.
  var height: CGFloat { fit.size * line * CGFloat(fit.lines.count) }

  var body: some View {
    VStack(spacing: 0) {
      ForEach(Array(fit.lines.enumerated()), id: \.offset) { _, words in
        Text(verbatim: words)
          .font(Font(Fonts.font(weight, size: fit.size, equalWidth: equalWidth)))
          .foregroundStyle(color)
          .fixedSize()
          .frame(height: fit.size * line)
      }
    }
    .background(
      FactProbe(
        fact: Fact(
          tag: tag, text: text, lines: fit.lines, size: Double(fit.size), room: Double(room),
          width: Double(fit.width), cut: fit.cut || !Fonts.complete, frame: [], inside: inside)))
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: text))
  }
}

extension Words {
  /// "Previous workout 20 kg × 15" in one line. When that is too wide, the unit goes first: it stands beside the numbers
  /// of this set. Only then the letters get smaller.
  static func previous(
    _ tag: String, _ text: String, size: CGFloat, weight: Weight, color: Color, room: CGFloat
  ) -> Words {
    let whole = Words(tag, text, size: size, weight: weight, color: color, room: room, least: size)
    if !whole.fit.cut { return whole }
    return Words(
      tag, WatchWords.withoutUnit(text), size: size, weight: weight, color: color, room: room,
      least: Look.smallestPrevious)
  }

  /// "Warm-up: 20 kg × 10 ›" in one line of at least 12 points. Here the numbers say what to lift, so the letters get
  /// smaller first; the unit goes only when that is not enough.
  static func next(
    _ tag: String, _ text: String, size: CGFloat, weight: Weight, color: Color, room: CGFloat
  ) -> Words {
    let whole = Words(tag, text, size: size, weight: weight, color: color, room: room)
    if !whole.fit.cut { return whole }
    return Words(tag, WatchWords.withoutUnit(text), size: size, weight: weight, color: color, room: room)
  }
}

// MARK: - Small parts that more pages use

/// One of Apple's symbols.
struct Mark: View {
  let tag: String
  let name: String
  let size: CGFloat
  let color: Color
  var weight: Font.Weight = .semibold
  var inside = ""

  var body: some View {
    Image(systemName: name)
      .font(.system(size: size, weight: weight))
      .foregroundStyle(color)
      .fixedSize()
      .boxFact(tag, inside: inside)
      .accessibilityHidden(true)
  }
}

/// The shape of a box, a pill or a button. The words stand over it.
struct Plate: View {
  let tag: String
  let width: CGFloat
  let height: CGFloat
  let corner: CGFloat
  let fill: Color
  var line: Color = .clear
  var lineWidth: CGFloat = 1

  var body: some View {
    // A corner of half the height = a pill or a circle, with truly round ends.
    let style: RoundedCornerStyle = corner * 2 >= min(width, height) - 0.01 ? .circular : .continuous
    let shape = RoundedRectangle(cornerRadius: corner, style: style)
    shape
      .fill(fill)
      .overlay(shape.strokeBorder(line, lineWidth: lineWidth))
      .frame(width: width, height: height)
      .boxFact(tag)
  }
}

/// A button. On the dim screen a tap only wakes the watch, so nothing happens.
struct Tap<Label: View>: View {
  let spoken: String
  /// How far the tap area goes out of the drawn part, in points: half of the gap to the next button, so no tap is lost.
  let reach: CGFloat
  let action: () -> Void
  let label: Label
  @Environment(\.isLuminanceReduced) private var dim

  init(_ spoken: String, reach: CGFloat = 0, action: @escaping () -> Void, @ViewBuilder label: () -> Label) {
    self.spoken = spoken
    self.reach = reach
    self.action = action
    self.label = label()
  }

  var body: some View {
    Button {
      if !dim { action() }
    } label: {
      label
    }
    .buttonStyle(PressLook(reach: reach))
    .accessibilityLabel(Text(verbatim: spoken))
  }
}

struct PressLook: ButtonStyle {
  var reach: CGFloat = 0

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .contentShape(Rectangle().inset(by: -reach))
      .opacity(configuration.isPressed ? 0.6 : 1)
  }
}

/// The heart rate on the line of Apple's clock, on each page at the same place: set, effort, rest and "Not saved".
struct TopHeart: View {
  let heart: Heart
  let screen: Screen
  let paint: Paint
  /// The free space at its left, in c.
  private static let side: CGFloat = 22
  /// The letters of our font stand this much lower in their box than Apple's, in c: with it both stand on one line.
  private static let up: CGFloat = 1

  var body: some View {
    let row = screen.c(24)
    let words = self.words
    HStack(spacing: screen.c(4)) {
      if hasRoom(words) {
        // A full accent heart = the watch reads a pulse. With "Reading…" or "Check strap" it is an empty grey one.
        Mark(
          tag: "heartMark", name: reads && !paint.dim ? "heart.fill" : "heart", size: screen.c(11),
          color: reads ? paint.accent : paint.grey)
      }
      words.offset(y: -screen.c(Self.up))
    }
    .fixedSize()
    .frame(height: row)
    .offset(x: screen.c(Self.side), y: screen.clockMiddle - row / 2)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: spoken))
  }

  private var spoken: String {
    switch heart {
    case .bpm(let beats): return "\(beats) \(WatchWords.bpm)"
    case .held(let beats): return WatchWords.lastReading(beats)
    case .reading, .checkStrap: return words.text
    }
  }

  private var reads: Bool {
    if case .bpm = heart { return true }
    return false
  }

  /// Words that are too long lose the heart before they come near Apple's clock.
  private func hasRoom(_ words: Words) -> Bool {
    reads || screen.c(11 * 1.2 + 4) + words.fit.width <= screen.roomBeforeClock(from: Self.side)
  }

  private var words: Words {
    switch heart {
    case .bpm(let beats): return number(beats, color: paint.ink)
    case .held(let beats): return number(beats, color: paint.grey)
    case .reading: return state(WatchWords.reading)
    case .checkStrap: return state(WatchWords.checkStrap)
    }
  }

  private func number(_ beats: Int, color: Color) -> Words {
    Words(
      "heart", "\(beats)", size: screen.c(15), weight: paint.weight(.bold), color: color, room: screen.c(60),
      line: Look.tight, equalWidth: true)
  }

  private func state(_ text: String) -> Words {
    Words(
      "heart", text, size: Look.smallest, weight: paint.weight(.semibold), color: paint.grey, room: screen.c(90))
  }
}
