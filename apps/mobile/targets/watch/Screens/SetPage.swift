import SwiftUI

/// The next set: its name, its place, its weight and reps boxes, and Done.
struct SetPage: View {
  let face: SetFace
  var onWeight: () -> Void = {}
  var onReps: () -> Void = {}
  var onDone: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    Stage { screen in
      SetPageBody(
        face: face, screen: screen, paint: Paint(dim: dim), onWeight: onWeight, onReps: onReps, onDone: onDone)
    }
  }
}

private struct SetPageBody: View {
  let face: SetFace
  let screen: Screen
  let paint: Paint
  let onWeight: () -> Void
  let onReps: () -> Void
  let onDone: () -> Void

  private var row: LinkRow { face.row }
  private var room: CGFloat { screen.width - screen.c(2 * Look.side) }

  var body: some View {
    VStack(spacing: 0) {
      Gap(screen.c(2))
      Words(
        "name", row.title, size: screen.c(19), weight: paint.nameWeight(.extrabold), color: paint.ink, room: room,
        lines: 2, leastOfOne: screen.c(15), sizeOfMany: screen.c(16))
      Gap(screen.c(2))
      setLine
      Gap(screen.c(2))
      thirdLine
      Gap(screen.c(4))
      numbers.frame(height: screen.c(Look.boxHeight))
      Spacer(minLength: screen.c(Look.gapOverDone))
      done
      Gap(screen.c(Look.bottom))
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)

    if let heart = face.heart {
      TopHeart(heart: heart, screen: screen, paint: paint)
    }
    crownLine
  }

  // MARK: The set line

  private var label: String { WatchWords.trimmed(row.set) }
  private var isWarmUp: Bool { LogRules.isWarmUp(label) }

  /// The set line starts at this size, in real points.
  private var lineSize: CGFloat { max(screen.c(14), Look.smallest) }

  @ViewBuilder private var setLine: some View {
    if !face.isNew {
      place(size: lineSize)
    } else if let size = oneRowSize {
      HStack(spacing: isWarmUp ? screen.c(6) : space(size)) {
        newExercise(size: size)
        if !isWarmUp {
          Words(
            "dot", WatchWords.dot, size: size, weight: paint.weight(.bold), color: paint.grey, room: room)
        }
        place(size: size)
      }
    } else {
      VStack(spacing: screen.c(2)) {
        newExercise(size: lineSize)
        place(size: lineSize)
      }
    }
  }

  private func newExercise(size: CGFloat) -> Words {
    Words(
      "newExercise", WatchWords.newExercise, size: size, weight: paint.weight(.bold), color: paint.accent, room: room)
  }

  /// "Set 2 of 4", or the pill "Warm-up 1 of 2".
  @ViewBuilder private func place(size: CGFloat) -> some View {
    if isWarmUp {
      let words = Words(
        "set", label, size: size, weight: paint.weight(.bold), color: paint.ink, room: room - pillSides,
        inside: "setPill")
      let height = words.height + screen.c(4)
      ZStack {
        Plate(
          tag: "setPill", width: words.fit.width + pillSides, height: height, corner: height / 2, fill: .clear,
          line: paint.grey, lineWidth: screen.c(1))
        words
      }
    } else {
      Words("set", label, size: size, weight: paint.weight(.semibold), color: paint.grey, room: room)
    }
  }

  private var pillSides: CGFloat { screen.c(14) }

  private func space(_ size: CGFloat) -> CGFloat { Fonts.width(" ", paint.weight(.bold), size: size) }

  /// The size at which "New exercise" and the set line fit in one row; nil = they need two rows.
  private var oneRowSize: CGFloat? {
    var size = lineSize
    while true {
      if oneRowWidth(size) <= room { return size }
      if size <= Look.smallest { return nil }
      size = max(Look.smallest, size - 0.5)
    }
  }

  private func oneRowWidth(_ size: CGFloat) -> CGFloat {
    let bold = paint.weight(.bold)
    let first = Fonts.width(WatchWords.newExercise, bold, size: size)
    if isWarmUp {
      return first + screen.c(6) + Fonts.width(label, bold, size: size) + pillSides
    }
    let dot = Fonts.width(WatchWords.dot, bold, size: size) + 2 * space(size)
    return first + dot + Fonts.width(label, paint.weight(.semibold), size: size)
  }

  // MARK: The third line

  @ViewBuilder private var thirdLine: some View {
    let line = LogRules.thirdLine(shownFace)
    if line.text.isEmpty {
      Gap(lineSize * Look.loose)
    } else if line.text == WatchWords.tapThenTurn {
      // One line only at the full size, so it has two lines on every watch.
      Words(
        "third", line.text, size: screen.c(13), weight: paint.weight(.semibold), color: paint.accent, room: room,
        lines: 2, leastOfOne: screen.c(13), breakAfter: ", ")
    } else if line.loud {
      Words(
        "third", line.text, size: screen.c(14), weight: paint.weight(.semibold), color: paint.accent, room: room)
    } else {
      Words(
        "third", line.text, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey, room: room,
        least: Look.smallestPrevious)
    }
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

  @ViewBuilder private var numbers: some View {
    if row.wOn || row.rOn {
      let sizes = numberSizes
      HStack(spacing: screen.c(5)) {
        if row.wOn {
          box(.weight, text: WatchWords.num(face.w), unit: face.unit, size: sizes.weight)
        }
        if row.wOn && row.rOn {
          Words(
            "times", WatchWords.times, size: screen.c(19), weight: paint.weight(.semibold), color: paint.grey,
            room: screen.c(24))
        }
        if row.rOn {
          box(.reps, text: WatchWords.reps(face.r), unit: "", size: sizes.reps)
        }
      }
    } else {
      let goal = WatchWords.trimmed(row.goal)
      Words(
        "goal", goal.isEmpty ? WatchWords.empty : goal, size: screen.c(26), weight: paint.weight(.extrabold),
        color: paint.ink, room: room)
    }
  }

  /// In c: 32, or 28 for a number longer than 4 characters. Both get smaller together until both boxes fit.
  private var numberSizes: (weight: CGFloat, reps: CGFloat) {
    let weightText = WatchWords.num(face.w)
    let repsText = WatchWords.reps(face.r)
    func start(_ text: String) -> CGFloat { text.count > 4 ? 28 : 32 }
    var sizes = (weight: start(weightText), reps: start(repsText))
    guard row.wOn && row.rOn else { return sizes }
    let between =
      Fonts.width(WatchWords.times, paint.weight(.semibold), size: max(screen.c(19), Look.smallest)) + screen.c(10)
    while sizes.weight > 22 || sizes.reps > 22 {
      let both = boxWidth(weightText, face.unit, sizes.weight) + boxWidth(repsText, "", sizes.reps)
      if both + between <= room { break }
      sizes = (weight: max(22, sizes.weight - 1), reps: max(22, sizes.reps - 1))
    }
    return sizes
  }

  private var unitSize: CGFloat { max(screen.c(14), Look.smallest) }

  private func numberWidth(_ text: String, _ size: CGFloat) -> CGFloat {
    Fonts.width(text, paint.weight(.extrabold), size: screen.c(size), equalWidth: true)
  }

  private func unitWidth(_ unit: String) -> CGFloat {
    unit.isEmpty ? 0 : screen.c(2) + Fonts.width(unit, paint.weight(.bold), size: unitSize)
  }

  private func boxWidth(_ text: String, _ unit: String, _ size: CGFloat) -> CGFloat {
    max(screen.c(52), numberWidth(text, size) + unitWidth(unit) + screen.c(18))
  }

  private func box(_ box: Box, text: String, unit: String, size: CGFloat) -> some View {
    let tag = box == .weight ? "weight" : "reps"
    let name = box == .weight ? WatchWords.weightLabel : WatchWords.repsLabel
    let value = box == .weight ? "\(text) \(unit)" : "\(text) \(name)"
    let isEmpty = text == WatchWords.empty
    let width = boxWidth(text, unit, size)
    return Tap(isEmpty ? "\(name), empty" : value, action: box == .weight ? onWeight : onReps) {
      ZStack {
        plate(box, tag: tag + "Box", width: width)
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

  private func plate(_ box: Box, tag: String, width: CGFloat) -> Plate {
    let height = screen.c(Look.boxHeight)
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

  private var done: some View {
    let works = LogRules.canLog(row, w: face.w, r: face.r)
    let height = screen.c(Look.doneHeight)
    return Tap(WatchWords.done, action: onDone) {
      ZStack {
        Plate(
          tag: "doneBox", width: screen.c(176), height: height, corner: height / 2,
          fill: works ? paint.doneFill : paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
        Mark(
          tag: "doneMark", name: Symbol.check.rawValue, size: screen.c(20),
          color: works ? paint.doneMark : paint.greyMark, weight: .bold, inside: "doneBox")
      }
    }
    .disabled(!works)
  }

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
