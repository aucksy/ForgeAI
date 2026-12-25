import SwiftUI
import WatchKit

/// The next set: its name, its weight and reps boxes, and Done.
struct SetPage: View {
  let face: SetFace
  var onWeight: () -> Void = {}
  var onReps: () -> Void = {}
  var onDone: () -> Void = {}
  /// So many steps of the crown, up or down; true = a number on the page changed. nil = the page does not listen to
  /// the crown, as in the pictures.
  var onCrown: ((Int) -> Bool)? = nil
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    Stage { screen in
      SetPageBody(
        face: face, screen: screen, paint: Paint(dim: dim, gym: gym), onWeight: onWeight, onReps: onReps,
        onDone: onDone)
    }
    .modifier(CrownIfAsked(picked: face.picked, onCrown: onCrown))
  }
}

/// The crown on the whole page (design.md section 5), only when somebody listens.
private struct CrownIfAsked: ViewModifier {
  let picked: Box
  let onCrown: ((Int) -> Bool)?

  func body(content: Content) -> some View {
    if let onCrown {
      content.modifier(Crown(picked: picked, onCrown: onCrown))
    } else {
      content
    }
  }
}

private struct Crown: ViewModifier {
  let picked: Box
  let onCrown: (Int) -> Bool
  /// Only its changes count. It is never set back, so a new set does not look like a turn.
  @State private var turn: Double = 0
  @FocusState private var hasCrown: Bool
  @Environment(\.isLuminanceReduced) private var dim

  func body(content: Content) -> some View {
    content
      .focusable()
      .focused($hasCrown)
      .focusEffectDisabled()
      // Apple's own click is off: it would also click at a limit.
      .digitalCrownRotation(
        detent: $turn, from: -100_000, through: 100_000, by: 1, sensitivity: .low, isContinuous: false,
        isHapticFeedbackEnabled: false
      )
      .onChange(of: turn) { old, new in
        let steps = Int(new.rounded()) - Int(old.rounded())
        guard steps != 0, !dim, onCrown(steps) else { return }
        WKInterfaceDevice.current().play(.click)
      }
      .onAppear { hasCrown = true }
      // After a dim screen and after a tap on a box the crown must be here again.
      .onChange(of: dim) { _, isDim in
        if !isDim { hasCrown = true }
      }
      .onChange(of: picked) { hasCrown = true }
  }
}

/// Three groups: what to lift, the two numbers, Done.
private struct SetPageBody: View {
  let face: SetFace
  let screen: Screen
  let paint: Paint
  let onWeight: () -> Void
  let onReps: () -> Void
  let onDone: () -> Void

  private var row: LinkRow { face.row }
  private var room: CGFloat { screen.width - 2 * screen.pick(10, 7) }

  var body: some View {
    let name = nameWords
    let sizes = Sizes(screen, lines: name.fit.lines.count + (hasLabel ? 1 : 0) + 1)
    let third = thirdLine
    InkColumn(screen) {
      name.inkRow(tail: false)
      if hasLabel {
        label.inkRow(labelInk(gap: sizes.underName))
      }
      if let saved = face.saved {
        // It counts for the place of the line that it covers, so nothing moves when it comes or goes.
        savedLine(saved, height: third.like.height)
          .inkRow(third.like.ink(gap: hasLabel ? sizes.underLabel : sizes.underName))
      } else if let words = third.words {
        words.inkRow(gap: hasLabel ? sizes.underLabel : sizes.underName)
      } else {
        // No previous numbers: the place stays empty, so the boxes stand where they always stand.
        Gap(third.like.height).inkRow(third.like.ink(gap: hasLabel ? sizes.underLabel : sizes.underName))
      }
      numbers(sizes).inkRow(high: sizes.box, gap: sizes.apart)
      done(height: sizes.done).inkRow(high: sizes.done, gap: sizes.apart)
    }
    if let heart = face.heart { TopHeart(heart: heart, screen: screen, paint: paint) }
    crownLine
  }

  // MARK: The sizes, in real points

  /// More lines over the boxes: the gaps get smaller first, and only with four lines the boxes and Done too.
  private struct Sizes {
    let underName: CGFloat
    let underLabel: CGFloat
    /// Over the boxes and over Done.
    let apart: CGFloat
    let box: CGFloat
    let done: CGFloat
    /// The largest number in the boxes, in c.
    let number: CGFloat

    init(_ screen: Screen, lines: Int) {
      underName = lines < 3 ? screen.pick(11, 9) : (lines == 3 ? screen.pick(9.5, 7.5) : screen.pick(9.5, 7))
      underLabel = lines < 4 ? screen.pick(8, 6) : screen.pick(7, 5)
      apart = lines < 3 ? screen.pick(24, 20) : (lines == 3 ? screen.pick(18, 15) : screen.pick(16, 13))
      box = lines < 4 ? screen.pick(50, 39) : screen.pick(44, 33)
      done = lines < 4 ? screen.pick(44, 35) : screen.pick(42, 34)
      number = lines < 4 ? 32 : 28
    }
  }

  // MARK: The name, and "New exercise · Warm-up"

  /// A name that is too long for one line of 16 (12.5 on the small watch) takes two lines of that size.
  private var nameWords: Words {
    let ofTwo = screen.pick(16, 12.5)
    return Words(
      "name", row.title, size: screen.pick(19, 15), weight: .extrabold, color: paint.ink, room: room, lines: 2,
      leastOfOne: ofTwo, sizeOfMany: ofTwo
    )
    .inWeight(paint.nameWeight(.extrabold))
  }

  private var kind: String { WatchWords.kindOfSet(row) }
  private var hasLabel: Bool { face.isNew || !kind.isEmpty }
  private var labelSize: CGFloat { screen.pick(14, 12) }

  private var label: some View {
    let bold = paint.weight(.bold)
    return HStack(spacing: Fonts.width(" ", bold, size: labelSize)) {
      if face.isNew { labelWords("newExercise", WatchWords.newExercise, paint.accent) }
      if face.isNew && !kind.isEmpty { labelWords("dot", WatchWords.dot, paint.grey) }
      if !kind.isEmpty { labelWords("kind", kind, paint.ink) }
    }
  }

  private func labelWords(_ tag: String, _ text: String, _ color: Color) -> Words {
    Words(tag, text, size: labelSize, weight: paint.weight(.bold), color: color, room: room)
  }

  private func labelInk(gap: CGFloat) -> Ink {
    labelWords("kind", WatchWords.warmUp, paint.ink).ink(gap: gap)
  }

  // MARK: The quiet line

  /// No words = the line stays empty; `like` then has its height.
  private var thirdLine: (words: Words?, like: Words) {
    let line = LogRules.thirdLine(shownFace)
    if line.text.isEmpty { return (words: nil, like: quiet(WatchWords.previousTitle)) }
    if !line.loud {
      let words = quiet(line.text)
      return (words: words, like: words)
    }
    // The tip and the loud words stand in the place of the previous numbers: nothing else moves.
    let isTip = line.text == WatchWords.tapThenTurn
    let words = Words(
      "third", line.text, size: screen.pick(14, 12), weight: paint.weight(.semibold),
      color: isTip ? paint.ink : paint.accent, room: room, least: Look.smallestPrevious)
    return (words: words, like: words)
  }

  /// "Saved · Next set" or "Saved on your watch", for 2 seconds after Done when no rest came. As on the pill of the rest
  /// page, the tick stands beside the words only when both fit.
  private func savedLine(_ saved: SavedLine, height: CGFloat) -> some View {
    let text = saved == .phone ? WatchWords.savedNextSet : WatchWords.savedOnWatch
    let size = screen.pick(14, 12)
    let bold = paint.weight(.bold)
    let mark = screen.c(16)
    let gap = screen.c(4)
    let hasMark = Fonts.width(text, bold, size: size) + mark + gap <= room
    return HStack(spacing: gap) {
      if hasMark {
        Mark(
          tag: "savedMark", name: Symbol.check.rawValue, size: screen.c(12), color: paint.accent, weight: .bold
        )
        .frame(width: mark)
      }
      Words("third", text, size: size, weight: bold, color: paint.ink, room: hasMark ? room - mark - gap : room)
    }
    .frame(height: height)
  }

  private func quiet(_ text: String) -> Words {
    Words.previous(
      "third", text, size: screen.pick(14, 12), weight: paint.weight(.medium), color: paint.grey, room: room)
  }

  /// The dim screen does not say "Turn the crown" and has no tip: nothing can be tapped or turned there.
  private var shownFace: SetFace {
    var shown = face
    if paint.dim {
      shown.picked = .none
      shown.tip = false
    }
    return shown
  }

  // MARK: The boxes

  @ViewBuilder private func numbers(_ sizes: Sizes) -> some View {
    if row.wOn || row.rOn {
      let size = numberSize(most: sizes.number)
      HStack(spacing: screen.c(5)) {
        if row.wOn {
          box(.weight, text: WatchWords.num(face.w), unit: face.unit, size: size, height: sizes.box)
        }
        if row.wOn && row.rOn { timesSign }
        if row.rOn {
          box(.reps, text: WatchWords.reps(face.r), unit: "", size: size, height: sizes.box)
        }
      }
    } else {
      goal(height: sizes.box)
    }
  }

  private var timesSign: Words {
    Words(
      "times", WatchWords.times, size: screen.c(19), weight: paint.weight(.semibold), color: paint.grey,
      room: screen.c(24))
  }

  /// A timed or distance set: "Goal" and "45 s", both in the height of the boxes; only "—" when there is no goal yet.
  @ViewBuilder private func goal(height: CGFloat) -> some View {
    let text = WatchWords.trimmed(row.goal)
    if text.isEmpty {
      Words(
        "goal", WatchWords.empty, size: screen.c(32), weight: paint.weight(.extrabold), color: paint.ink, room: room,
        line: Look.tight
      )
      .frame(height: height)
    } else {
      let word = Words(
        "goalWord", WatchWords.goal, size: screen.pick(14, 12), weight: paint.weight(.medium), color: paint.grey,
        room: room)
      VStack(spacing: 0) {
        word
        Words(
          "goal", text, size: min(screen.c(32), height - word.height), weight: paint.weight(.extrabold),
          color: paint.ink, room: room, line: Look.tight)
      }
      .frame(height: height)
    }
  }

  /// The width of Done, in c. The boxes are never wider, so the page has one left and one right side.
  private static let doneWidth: CGFloat = 176

  /// In c, one size for both numbers: `most`, or 28 for a weight longer than 4 characters. They get smaller together
  /// until the boxes are not wider than Done. The height of the boxes stays.
  private func numberSize(most: CGFloat) -> CGFloat {
    let weightText = WatchWords.num(face.w)
    let repsText = WatchWords.reps(face.r)
    var size = row.wOn && weightText.count > 4 ? min(most, 28) : most
    guard row.wOn && row.rOn else { return size }
    let between = timesSign.fit.width + screen.c(10)
    while size > 22 {
      let both = boxWidth(weightText, face.unit, size) + boxWidth(repsText, "", size)
      if both + between <= screen.c(Self.doneWidth) { break }
      size -= 1
    }
    return size
  }

  private var unitSize: CGFloat { screen.pick(14, 12) }

  // Always the weights of the bright page: on the dim one the boxes keep their size and their place.

  private func unitWidth(_ unit: String) -> CGFloat {
    unit.isEmpty ? 0 : screen.c(2) + Fonts.width(unit, .bold, size: unitSize)
  }

  private func boxWidth(_ text: String, _ unit: String, _ size: CGFloat) -> CGFloat {
    let number = Fonts.width(text, .extrabold, size: screen.c(size), equalWidth: true)
    return max(screen.c(52), number + unitWidth(unit) + screen.c(18))
  }

  /// The number and beside it, on the same line, its unit.
  private func box(_ box: Box, text: String, unit: String, size: CGFloat, height: CGFloat) -> some View {
    let isWeight = box == .weight
    let tag = isWeight ? "weight" : "reps"
    let name = isWeight ? WatchWords.weightLabel : WatchWords.repsLabel
    let number = isWeight ? "\(text) \(unit)" : "\(text) \(name)"
    let spoken = text == WatchWords.empty ? "\(name), \(WatchWords.emptySpoken)" : number
    let width = boxWidth(text, unit, size)
    return Tap(spoken, reach: 5, action: isWeight ? onWeight : onReps) {
      ZStack {
        plate(box, tag: tag + "Box", width: width, height: height)
        HStack(alignment: .firstTextBaseline, spacing: screen.c(2)) {
          Words(
            tag, text, size: screen.c(size), weight: paint.weight(.extrabold), color: paint.ink,
            room: width - screen.c(18) - unitWidth(unit), line: Look.tight, equalWidth: true, inside: tag + "Box")
          if !unit.isEmpty {
            Words(
              "unit", unit, size: unitSize, weight: paint.weight(.bold), color: paint.grey, room: screen.c(40),
              inside: tag + "Box")
          }
        }
      }
    }
  }

  private func plate(_ box: Box, tag: String, width: CGFloat, height: CGFloat) -> Plate {
    let corner = screen.c(17)
    if paint.dim {
      // Only the box that he tapped keeps a line.
      return Plate(
        tag: tag, width: width, height: height, corner: corner, fill: .clear,
        line: face.picked == box ? paint.accent : .clear, lineWidth: screen.c(1))
    }
    if LogRules.outlined(row, picked: face.picked) == box {
      return Plate(
        tag: tag, width: width, height: height, corner: corner, fill: paint.pickedFill, line: paint.accent,
        lineWidth: screen.c(2))
    }
    return Plate(
      tag: tag, width: width, height: height, corner: corner, fill: paint.boxFill, line: paint.boxLine,
      lineWidth: screen.c(1))
  }

  // MARK: Done and the crown line

  private func done(height: CGFloat) -> some View {
    let works = LogRules.canLog(row, w: face.w, r: face.r)
    return Tap(WatchWords.done, reach: 5, action: onDone) {
      ZStack {
        Plate(
          tag: "doneBox", width: screen.c(Self.doneWidth), height: height, corner: height / 2,
          fill: works ? paint.doneFill : paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
        Mark(
          tag: "doneMark", name: Symbol.check.rawValue, size: screen.c(20),
          color: works ? paint.doneMark : paint.greyMark, weight: .bold, inside: "doneBox")
      }
    }
    .disabled(!works)
  }

  /// Beside the crown: quiet, and bright while a tapped box waits for a turn.
  @ViewBuilder private var crownLine: some View {
    if !paint.dim && LogRules.crownPick(row) != .none {
      Capsule()
        .fill(paint.accent.opacity(face.picked == .none ? 0.4 : 1))
        .frame(width: screen.c(3), height: screen.c(40))
        .offset(x: screen.width - screen.c(4.5), y: screen.height * 0.36 - screen.top - screen.c(20))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }
}
