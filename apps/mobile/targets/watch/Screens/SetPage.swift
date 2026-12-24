import SwiftUI

/// The next set: its name, its weight and reps boxes, and Done.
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

/// Three groups: what to lift, the two numbers, Done. The free height goes in equal parts between them.
private struct SetPageBody: View {
  let face: SetFace
  let screen: Screen
  let paint: Paint
  let onWeight: () -> Void
  let onReps: () -> Void
  let onDone: () -> Void

  private var row: LinkRow { face.row }
  private var room: CGFloat { screen.width - screen.c(2 * Look.sideText) }
  private var blocks: CGFloat { screen.width - screen.c(2 * Look.block) }

  var body: some View {
    let name = nameWords
    let third = thirdLine
    let tagHeight = hasTag ? screen.c(Look.near) + tagSize * Look.loose : 0
    let step = stepThatFits(under: name.height + tagHeight + screen.c(Look.near) + third.height)
    VStack(spacing: 0) {
      name
      if hasTag {
        Gap(screen.c(Look.near))
        tagLine
      }
      Gap(screen.c(Look.near))
      if let words = third.words {
        words.frame(height: third.height)
      } else {
        Gap(third.height)
      }
      Spacer(minLength: 0)
      numbers(step).frame(height: screen.c(step.box))
      Spacer(minLength: 0)
      done(height: doneHeight(step))
      Gap(screen.c(Look.block))
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)

    if face.moved && face.isNew {
      TopWords(
        words: Words(
          "newExercise", WatchWords.newExercise, size: max(screen.c(15), Look.smallest), weight: paint.weight(.bold),
          color: paint.accent, room: screen.c(130), line: Look.tight),
        screen: screen)
    } else if let heart = face.heart {
      TopHeart(heart: heart, screen: screen, paint: paint)
    }
    crownLine
  }

  private var nameWords: Words {
    Words(
      "name", row.title, size: screen.c(20), weight: paint.nameWeight(.extrabold), color: paint.ink, room: room,
      lines: 2, leastOfOne: screen.c(16), sizeOfMany: screen.c(16))
  }

  // MARK: The height of the boxes and of Done

  private typealias Step = (box: CGFloat, number: CGFloat, done: CGFloat)

  /// The first step that leaves enough space between the three groups; `lines` = the real height of the first group.
  private func stepThatFits(under lines: CGFloat) -> Step {
    var step = Look.setSteps[0]
    for next in Look.setSteps {
      step = next
      let needed = lines + doneHeight(next) + screen.c(next.box + Look.block + 2 * Look.apart)
      if needed <= screen.room + 0.01 { break }
    }
    return step
  }

  private func doneHeight(_ step: Step) -> CGFloat { max(screen.c(step.done), Look.lowestButton) }

  // MARK: "New exercise", "Warm-up", "Drop set"

  private var kind: String { WatchWords.kindOfSet(row) }
  private var hasTag: Bool { !face.moved && (face.isNew || !kind.isEmpty) }
  private var tagSize: CGFloat { max(screen.c(15), Look.smallest) }

  private var tagLine: some View {
    let bold = paint.weight(.bold)
    return HStack(spacing: Fonts.width(" ", bold, size: tagSize)) {
      if face.isNew {
        Words("newExercise", WatchWords.newExercise, size: tagSize, weight: bold, color: paint.accent, room: room)
      }
      if face.isNew && !kind.isEmpty {
        Words("dot", WatchWords.dot, size: tagSize, weight: bold, color: paint.grey, room: room)
      }
      if !kind.isEmpty {
        Words("kind", kind, size: tagSize, weight: bold, color: paint.ink, room: room)
      }
    }
  }

  // MARK: The quiet line

  /// No words = the line stays empty, in its height.
  private var thirdLine: (words: Words?, height: CGFloat) {
    let line = LogRules.thirdLine(shownFace)
    let old = quiet(line.text.isEmpty || line.loud ? WatchWords.previous(row.last) : line.text)
    if line.text.isEmpty { return (words: nil, height: old.height) }
    if !line.loud { return (words: old, height: old.height) }
    // The tip and the loud words stand in the place and the height of the previous numbers: nothing else moves.
    let isTip = line.text == WatchWords.tapThenTurn
    let words = Words(
      "third", line.text, size: screen.c(14), weight: paint.weight(.semibold), color: isTip ? paint.ink : paint.accent,
      room: room, least: isTip ? Look.smallestPrevious : Look.smallest)
    return (words: words, height: max(old.height, isTip ? 0 : words.height))
  }

  /// As wide as the boxes under it; the widest numbers may stand out by 2 at both sides, so their letters stay larger.
  private func quiet(_ text: String) -> Words {
    Words.previous(
      "third", text, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey, room: blocks + screen.c(4))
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

  @ViewBuilder private func numbers(_ step: Step) -> some View {
    if row.wOn && row.rOn {
      // At least 6 real points: a finger must not hit the wrong box.
      let gap = max(screen.c(Look.blockGap), 6)
      let wide = (blocks - gap) / 2
      let size = min(numberSize(weightText, step, in: wide), numberSize(repsText, step, in: wide))
      HStack(spacing: gap) {
        box(.weight, size: size, width: wide, height: screen.c(step.box))
        box(.reps, size: size, width: wide, height: screen.c(step.box))
      }
    } else if row.wOn || row.rOn {
      let only: Box = row.wOn ? .weight : .reps
      let wide = screen.c(120)
      box(
        only, size: numberSize(row.wOn ? weightText : repsText, step, in: wide), width: wide,
        height: screen.c(step.box))
    } else {
      goal(height: screen.c(step.box), number: step.number)
    }
  }

  /// A timed or distance set: "Goal" and "45 s", both in the height of the boxes; only "—" when there is no goal yet.
  @ViewBuilder private func goal(height: CGFloat, number: CGFloat) -> some View {
    let text = WatchWords.trimmed(row.goal)
    if text.isEmpty {
      Words(
        "goal", WatchWords.empty, size: screen.c(number), weight: paint.weight(.extrabold), color: paint.ink,
        room: room)
    } else {
      let word = label("goalWord", WatchWords.goal, inside: "")
      VStack(spacing: 0) {
        word
        Words(
          "goal", text, size: min(screen.c(number), height - word.height), weight: paint.weight(.extrabold),
          color: paint.ink, room: room, line: Look.tight)
      }
    }
  }

  private var weightText: String { WatchWords.num(face.w) }
  private var repsText: String { WatchWords.reps(face.r) }

  /// In points: the size of the step, or smaller until the number has 6 free at both sides in its box.
  private func numberSize(_ text: String, _ step: Step, in width: CGFloat) -> CGFloat {
    var size = step.number
    while size > 20 {
      let needed = Fonts.width(text, paint.weight(.extrabold), size: screen.c(size), equalWidth: true)
      if needed <= width - screen.c(12) { break }
      size -= 1
    }
    return screen.c(size)
  }

  private func label(_ tag: String, _ text: String, inside: String) -> Words {
    Words(
      tag, text, size: screen.c(13), weight: paint.weight(.semibold), color: paint.grey, room: screen.c(80), line: 1.1,
      inside: inside)
  }

  /// The number large, and what it counts small under it.
  private func box(_ box: Box, size: CGFloat, width: CGFloat, height: CGFloat) -> some View {
    let isWeight = box == .weight
    let tag = isWeight ? "weight" : "reps"
    let name = isWeight ? WatchWords.weightLabel : WatchWords.repsLabel
    let unit = isWeight ? face.unit : WatchWords.repsLabel
    let text = isWeight ? weightText : repsText
    let spoken = text == WatchWords.empty ? "\(name), empty" : "\(text) \(unit)"
    return Tap(spoken, action: isWeight ? onWeight : onReps) {
      ZStack {
        plate(box, tag: tag + "Box", width: width, height: height)
        VStack(spacing: 0) {
          Words(
            tag, text, size: size, weight: paint.weight(.extrabold), color: paint.ink, room: width - screen.c(12),
            line: Look.tight, equalWidth: true, inside: tag + "Box")
          label(tag + "Unit", unit, inside: tag + "Box")
        }
        .offset(y: -screen.c(Look.unitUp))
      }
    }
  }

  /// Only the box that the crown changes has a line.
  private func plate(_ box: Box, tag: String, width: CGFloat, height: CGFloat) -> Plate {
    let corner = screen.c(18)
    if paint.dim {
      return Plate(
        tag: tag, width: width, height: height, corner: corner, fill: .clear,
        line: face.picked == box ? paint.accent : .clear, lineWidth: screen.c(1))
    }
    let isPicked = LogRules.outlined(row, picked: face.picked) == box
    return Plate(
      tag: tag, width: width, height: height, corner: corner, fill: paint.buttonFill,
      line: isPicked ? paint.accent : .clear, lineWidth: screen.c(2))
  }

  // MARK: Done and the crown line

  private func done(height: CGFloat) -> some View {
    let works = LogRules.canLog(row, w: face.w, r: face.r)
    let color = works ? paint.doneMark : paint.greyMark
    let named = face.moved && !kind.isEmpty
    return Tap(named ? "\(WatchWords.done), \(kind)" : WatchWords.done, action: onDone) {
      ZStack {
        Plate(
          tag: "doneBox", width: blocks, height: height, corner: height / 2,
          fill: works ? paint.doneFill : paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
        HStack(spacing: screen.c(8)) {
          Mark(
            tag: "doneMark", name: Symbol.check.rawValue, size: screen.c(named ? 19 : 22), color: color, weight: .bold,
            inside: "doneBox")
          if named {
            Words(
              "kind", kind, size: screen.c(20), weight: paint.weight(.extrabold), color: color, room: screen.c(120),
              inside: "doneBox")
          }
        }
      }
    }
    .disabled(!works)
  }

  /// Beside the crown, only while a tapped box waits for a turn.
  @ViewBuilder private var crownLine: some View {
    if !paint.dim && face.picked != .none && LogRules.crownPick(row) != .none {
      Capsule()
        .fill(paint.accent)
        .frame(width: screen.c(3), height: screen.c(40))
        .offset(x: screen.width - screen.c(4.5), y: screen.height * 0.36 - screen.top - screen.c(20))
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
  }
}
