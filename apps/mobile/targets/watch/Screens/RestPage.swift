import SwiftUI

/// The rest between two sets, all on one page. It draws only from `face.now` and holds no clock of its own; on the dim
/// screen Apple writes the countdown itself.
struct RestPage: View {
  let face: RestFace
  var onMinus: () -> Void = {}
  var onPlus: () -> Void = {}
  var onEnd: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    Stage { screen in
      RestPageBody(
        face: face, screen: screen, paint: Paint(dim: dim, gym: gym), onMinus: onMinus, onPlus: onPlus, onEnd: onEnd)
    }
  }
}

/// The name and the countdown with its two buttons; what comes next with the previous numbers; the steps. The heart rate
/// stands at the top left, as on the set page.
private struct RestPageBody: View {
  let face: RestFace
  let screen: Screen
  let paint: Paint
  let onMinus: () -> Void
  let onPlus: () -> Void
  let onEnd: () -> Void

  /// The edge line of the bright page, in c.
  private static let edgeThickness: CGFloat = 5

  /// The two round buttons stand this far from the edge of the glass, and the words are not nearer.
  private var side: CGFloat { screen.pick(14, 12) }
  private var room: CGFloat { screen.width - 2 * side }
  private var circle: CGFloat { screen.pick(38, 34) }

  var body: some View {
    EdgeLine(
      screen: screen, left: LogRules.shareLeft(now: face.now, startedAt: face.startedAt, endsAt: face.endsAt),
      thickness: paint.dim ? 1.5 : Self.edgeThickness, color: paint.accent, track: paint.track)

    InkColumn(screen, edgeLine: Self.edgeThickness, lift: screen.pick(1, 0.6)) {
      nameRow.inkRow(nameWords.ink(tail: false))
      countdownRow.inkRow(high: circle, gap: screen.pick(13, 9))
      nextLine
      quietLine
      if let steps = face.steps { stepsRow(steps) }
    }

    if let heart = face.heart { TopHeart(heart: heart, screen: screen, paint: paint) }
  }

  // MARK: The name, or the pill for 2 seconds

  /// A name that is too long for one line takes two smaller lines, so no name is cut.
  private var nameWords: Words {
    let ofTwo = screen.pick(15, 12)
    return Words(
      "name", face.name, size: screen.pick(17, 14), weight: .bold, color: paint.ink, room: room, lines: 2,
      leastOfOne: ofTwo, sizeOfMany: ofTwo
    )
    .inWeight(paint.nameWeight(.bold))
  }

  /// The pill takes the place of the name, so nothing else moves.
  private var nameRow: some View {
    ZStack {
      switch face.pill {
      case .none: nameWords
      case .saved: pill(WatchWords.saved)
      case .savedOnWatch: pill(WatchWords.savedOnWatch)
      }
    }
    .frame(height: nameWords.height)
  }

  /// The tick stands beside the words only when both fit: on the small watch "Saved on your watch" needs all the room,
  /// and a wider pill comes too near to the edge line.
  private func pill(_ text: String) -> some View {
    let size = screen.pick(14, 12)
    let height = screen.pick(22, 18)
    let mark = screen.c(16)
    let gap = screen.c(4)
    let sides = screen.c(18)
    let hasMark = Fonts.width(text, .bold, size: size) + mark + gap + sides <= room
    let around = sides + (hasMark ? mark + gap : 0)
    let words = Words(
      "pill", text, size: size, weight: paint.weight(.bold), color: paint.ink, room: room - around, inside: "pillBox")
    return ZStack {
      Plate(
        tag: "pillBox", width: words.fit.width + around, height: height, corner: height / 2,
        fill: paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
      HStack(spacing: gap) {
        if hasMark {
          Mark(
            tag: "pillMark", name: Symbol.check.rawValue, size: screen.c(13), color: paint.accent, weight: .bold,
            inside: "pillBox"
          )
          .frame(width: mark)
        }
        words
      }
    }
    // A little higher than the name: away from the two round buttons.
    .offset(y: -screen.pick(1, 1.5))
  }

  // MARK: The countdown with its two buttons

  private var clockText: String {
    WatchWords.clock(LogRules.secondsLeft(now: face.now, endsAt: face.endsAt))
  }

  /// "10:00" and longer is smaller, on the same middle line. The buttons do not move.
  private func countdownWords(color: Color) -> Words {
    Words(
      "countdown", clockText, size: clockText.count > 4 ? screen.pick(32, 22) : screen.pick(42, 28),
      weight: paint.weight(.extrabold), color: color, room: room - 2 * (circle + 3), line: Look.tight, equalWidth: true)
  }

  /// The digits stand a little under the middle of their line; this much up, and they are in the middle of the buttons.
  private var countdownUp: CGFloat {
    countdownWords(color: .clear).fit.size * (Ink.baseUnderMiddle - Ink.capital / 2)
  }

  private var countdownRow: some View {
    ZStack {
      Group {
        if paint.dim && face.startedAt < face.endsAt {
          dimCountdown(countdownWords(color: .clear))
        } else {
          countdownWords(color: paint.ink)
        }
      }
      .offset(y: -countdownUp)
      if !paint.dim {
        roundButton("minus", WatchWords.minus15, spoken: WatchWords.minus15Spoken, action: onMinus)
          .position(x: side + circle / 2, y: circle / 2)
        roundButton("plus", WatchWords.plus15, spoken: WatchWords.plus15Spoken, action: onPlus)
          .position(x: screen.width - side - circle / 2, y: circle / 2)
      }
    }
    .frame(width: screen.width, height: circle)
    .zIndex(1)
  }

  /// Apple writes this text, also while our app does not draw. In the samples it stands still at `now`.
  private func dimCountdown(_ words: Words) -> some View {
    let start = date(face.startedAt)
    let end = date(face.endsAt)
    let still: Date? = face.frozen ? min(end, max(start, date(face.now))) : nil
    return ZStack {
      // Only for its place and its size: the text itself is Apple's.
      words
      Text(timerInterval: start...end, pauseTime: still, countsDown: true, showsHours: false)
        .font(Font(Fonts.font(words.weight, size: words.fit.size, equalWidth: true)))
        .foregroundStyle(paint.ink)
        .multilineTextAlignment(.center)
        .lineLimit(1)
        .fixedSize(horizontal: false, vertical: true)
        .frame(width: room, height: words.height)
    }
  }

  private func date(_ ms: Int64) -> Date { Date(timeIntervalSince1970: Double(ms) / 1000) }

  /// White, and the same size of letters on each watch: one short look must be enough. The finger has more room than
  /// the circle shows: 46 × 56, on the small watch 42 × 46.
  private func roundButton(
    _ tag: String, _ text: String, spoken: String, action: @escaping () -> Void
  ) -> some View {
    Tap(spoken, action: action) {
      ZStack {
        Plate(tag: tag + "Box", width: circle, height: circle, corner: circle / 2, fill: paint.buttonFill)
        Words(
          tag, text, size: 13, weight: paint.weight(.semibold), color: paint.ink, room: circle - 4,
          inside: tag + "Box")
      }
      .frame(width: screen.pick(46, 42), height: screen.pick(56, 46))
    }
  }

  // MARK: What comes next

  @ViewBuilder private var nextLine: some View {
    if !face.line.isEmpty {
      let bright = nextWords(paint.accent)
      let ink = bright.ink(gap: screen.pick(24, 18))
      if !paint.dim {
        Button {
          if face.lineWorks { onEnd() }
        } label: {
          Color.clear
        }
        .buttonStyle(
          NextLook(
            words: { pressed in nextWords(pressed ? .white : paint.accent) },
            // The line of a black, white or grey gym is white already.
            pressedOpacity: paint.gym == nil ? 1 : 0.6, above: 8, below: 18)
        )
        .accessibilityLabel(Text(verbatim: WatchWords.restLineSpoken(face.line)))
        .inkRow(ink)
      } else if face.line != WatchWords.endRest {
        // Nothing can be tapped on the dim screen, so there is no arrow and no "End rest". The size of the bright page:
        // nothing jumps when the wrist goes down.
        Words(
          "next", withoutArrow(bright.text), size: bright.fit.size, weight: paint.weight(.bold), color: paint.accent,
          room: room
        )
        .inkRow(ink)
      } else {
        Gap(bright.height).inkRow(ink)
      }
    }
  }

  /// The words of the bright page, always in its weight and with the arrow.
  private func nextWords(_ color: Color) -> Words {
    Words.next(
      "next", face.line + WatchWords.arrow, size: screen.pick(16, 14), weight: .bold, color: color, room: room)
  }

  private func withoutArrow(_ text: String) -> String { text.replacingOccurrences(of: WatchWords.arrow, with: "") }

  // MARK: The quiet line: the previous numbers, or what to do when all sets are done

  /// It lets a tap through: the tap area of the line over it comes down to here.
  @ViewBuilder private var quietLine: some View {
    if let words = quietWords {
      let ink = words.ink(gap: screen.pick(10.5, 8.5))
      words.allowsHitTesting(false).inkRow(ink)
    }
  }

  private var quietWords: Words? {
    let size = screen.pick(14, 12)
    if !face.status.isEmpty {
      return Words(
        "status", face.status, size: size, weight: paint.weight(.semibold), color: paint.grey, room: room,
        least: Look.smallestPrevious)
    }
    if face.previous.isEmpty { return nil }
    return Words.previous(
      "previous", face.previous, size: size, weight: paint.weight(.medium), color: paint.grey, room: room)
  }

  // MARK: The steps

  private func stepsRow(_ steps: Int) -> some View {
    let size = screen.pick(14, 12)
    let number = Words(
      "steps", WatchWords.count(steps), size: size, weight: paint.weight(.bold), color: paint.ink, room: screen.c(80),
      equalWidth: true)
    let word = Words(
      "stepsWord", WatchWords.steps, size: size, weight: paint.weight(.medium), color: paint.grey, room: screen.c(60))
    return HStack(spacing: 0) {
      Mark(tag: "stepsMark", name: "shoeprints.fill", size: screen.pick(13, 11), color: paint.grey)
        .padding(.trailing, 4)
      number
        .padding(.trailing, Fonts.width(" ", .medium, size: size))
      word
    }
    .fixedSize()
    .frame(height: number.height)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: "\(WatchWords.count(steps)) \(WatchWords.steps)"))
    .inkRow(number.ink(gap: screen.pick(24, 18)))
  }
}

/// The line that ends the rest: white while a finger is on it, and with a gym's colour less bright too. Its tap area is
/// the full width and more above and below.
private struct NextLook: ButtonStyle {
  let words: (Bool) -> Words
  let pressedOpacity: Double
  let above: CGFloat
  let below: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    words(configuration.isPressed)
      .opacity(configuration.isPressed ? pressedOpacity : 1)
      .frame(maxWidth: .infinity)
      .contentShape(TapRoom(above: above, below: below))
  }
}

private struct TapRoom: Shape {
  let above: CGFloat
  let below: CGFloat

  func path(in rect: CGRect) -> Path {
    Path(CGRect(x: rect.minX, y: rect.minY - above, width: rect.width, height: rect.height + above + below))
  }
}
