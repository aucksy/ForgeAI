import SwiftUI

/// The rest between two sets. It draws only from `face.now` and holds no clock of its own; on the dim screen Apple
/// writes the countdown itself.
struct RestPage: View {
  let face: RestFace
  var onMinus: () -> Void = {}
  var onPlus: () -> Void = {}
  var onEnd: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    Stage { screen in
      RestPageBody(
        face: face, screen: screen, paint: Paint(dim: dim), onMinus: onMinus, onPlus: onPlus, onEnd: onEnd)
    }
  }
}

private struct RestPageBody: View {
  let face: RestFace
  let screen: Screen
  let paint: Paint
  let onMinus: () -> Void
  let onPlus: () -> Void
  let onEnd: () -> Void

  private var room: CGFloat { screen.width - screen.c(2 * Look.sideWithLine) }

  var body: some View {
    EdgeLine(
      screen: screen, left: LogRules.shareLeft(now: face.now, startedAt: face.startedAt, endsAt: face.endsAt),
      thickness: paint.dim ? 1.5 : 5, color: paint.accent, track: paint.track)

    VStack(spacing: 0) {
      nameRow
      Gap(screen.c(1))
      countdownRow
      middleText
      orangeLine
      Spacer(minLength: screen.c(4))
      vitals
      Gap(screen.c(Look.bottomWithLine))
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)

    if face.ownClock { ownClock }
  }

  // MARK: The name, or the pill for 2 seconds

  @ViewBuilder private var nameRow: some View {
    // A name that is too long for one line takes two lines of 12 points, so no name is cut.
    let name = Words(
      "name", face.name, size: screen.c(17), weight: paint.nameWeight(.bold), color: paint.ink, room: room, lines: 2,
      sizeOfMany: Look.smallest)
    ZStack {
      switch face.pill {
      case .none: name
      case .saved: pill(WatchWords.saved)
      case .savedOnWatch: pill(WatchWords.savedOnWatch)
      }
    }
    .frame(height: max(screen.c(26), name.height))
  }

  private func pill(_ text: String) -> some View {
    let mark = screen.c(16)
    let gap = screen.c(4)
    let sides = screen.c(18)
    let words = Words(
      "pill", text, size: screen.c(14), weight: paint.weight(.bold), color: paint.ink, room: room - mark - gap - sides,
      inside: "pillBox")
    return ZStack {
      Plate(
        tag: "pillBox", width: words.fit.width + mark + gap + sides, height: screen.c(26), corner: screen.c(13),
        fill: paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
      HStack(spacing: gap) {
        Mark(
          tag: "pillMark", name: Symbol.check.rawValue, size: screen.c(13), color: paint.accent, weight: .bold,
          inside: "pillBox"
        )
        .frame(width: mark)
        words
      }
    }
  }

  // MARK: The countdown with its two buttons

  private var clockText: String {
    WatchWords.clock(LogRules.secondsLeft(now: face.now, endsAt: face.endsAt))
  }

  /// "10:00" and longer is smaller, in the same height.
  private var countdownSize: CGFloat { screen.c(clockText.count > 4 ? 35 : 46) }

  private var countdownRow: some View {
    ZStack {
      if paint.dim && face.startedAt < face.endsAt {
        dimCountdown
      } else {
        Words(
          "countdown", clockText, size: countdownSize, weight: paint.weight(.extrabold), color: paint.ink,
          room: screen.c(106), line: Look.tight, equalWidth: true)
      }
      if !paint.dim {
        circle("minus", WatchWords.minus15, spoken: WatchWords.minus15Spoken, middle: 31, action: onMinus)
        circle("plus", WatchWords.plus15, spoken: WatchWords.plus15Spoken, middle: 177, action: onPlus)
      }
    }
    .frame(width: screen.width, height: screen.c(46))
    .zIndex(1)
  }

  /// Apple writes this text, also while our app does not draw. In the samples it stands still at `now`.
  private var dimCountdown: some View {
    let start = date(face.startedAt)
    let end = date(face.endsAt)
    let still: Date? = face.frozen ? min(end, max(start, date(face.now))) : nil
    let words = Words(
      "countdown", clockText, size: countdownSize, weight: paint.weight(.extrabold), color: .clear,
      room: screen.c(192), line: Look.tight, equalWidth: true)
    return ZStack {
      // Only for its place and its size: the text itself is Apple's.
      words
      Text(timerInterval: start...end, pauseTime: still, countsDown: true, showsHours: false)
        .font(Font(Fonts.font(words.weight, size: words.fit.size, equalWidth: true)))
        .foregroundStyle(paint.ink)
        .multilineTextAlignment(.center)
        .lineLimit(1)
        .fixedSize(horizontal: false, vertical: true)
        .frame(width: screen.c(192), height: words.height)
    }
  }

  private func date(_ ms: Int64) -> Date { Date(timeIntervalSince1970: Double(ms) / 1000) }

  private func circle(
    _ tag: String, _ text: String, spoken: String, middle: CGFloat, action: @escaping () -> Void
  ) -> some View {
    Tap(spoken, action: action) {
      ZStack {
        Plate(
          tag: tag + "Box", width: screen.c(40), height: screen.c(40), corner: screen.c(20), fill: paint.buttonFill)
        Words(
          tag, text, size: screen.c(13), weight: paint.weight(.semibold), color: paint.grey, room: screen.c(38),
          inside: tag + "Box")
      }
      .frame(width: screen.c(46), height: screen.c(62))
    }
    .position(x: screen.c(middle), y: screen.c(23))
  }

  // MARK: The previous numbers, or what to do when all sets are done

  private var hasMiddleText: Bool { !face.status.isEmpty || !face.previous.isEmpty }

  @ViewBuilder private var middleText: some View {
    if !face.status.isEmpty {
      Gap(screen.c(3))
      Words(
        "status", face.status, size: screen.c(14), weight: paint.weight(.semibold), color: paint.grey, room: room,
        lines: 2)
    } else if !face.previous.isEmpty {
      Gap(screen.c(3))
      Words(
        "previous", face.previous, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey, room: room,
        least: Look.smallestPrevious)
    }
  }

  // MARK: The orange line

  @ViewBuilder private var orangeLine: some View {
    if paint.dim {
      // Nothing can be tapped on the dim screen, so there is no arrow and no "End rest".
      if !face.line.isEmpty && face.line != WatchWords.endRest {
        Gap(screen.c(3))
        orangeWords(face.line, paint.accent)
      }
    } else if !face.line.isEmpty {
      Gap(screen.c(3))
      Button {
        if face.lineWorks { onEnd() }
      } label: {
        Color.clear
      }
      .buttonStyle(
        OrangeLook(
          words: { pressed in orangeWords(face.line + WatchWords.arrow, pressed ? .white : paint.accent) },
          above: screen.c(hasMiddleText ? 8 : 3), below: screen.c(8)))
      .accessibilityLabel(Text(verbatim: WatchWords.endRestSpoken))
    }
  }

  private func orangeWords(_ text: String, _ color: Color) -> Words {
    Words(
      "next", text, size: screen.c(15), weight: paint.weight(.bold), color: color, room: room, lines: 2,
      breakAfter: ", ")
  }

  // MARK: Heart rate and steps

  @ViewBuilder private var vitals: some View {
    if face.heart != nil || face.steps != nil {
      let height = screen.c(24) + max(screen.c(13), Look.smallest) * Look.loose
      ZStack {
        if let heart = face.heart {
          vital(
            "heart", heartWords(heart), mark: paint.dim ? "heart" : "heart.fill", markColor: paint.accent,
            label: WatchWords.bpm
          )
          .position(x: screen.c(face.steps == nil ? 104 : 62), y: height / 2)
        }
        if let steps = face.steps {
          vital(
            "steps", number("steps", WatchWords.count(steps)), mark: "shoeprints.fill", markColor: paint.grey,
            label: WatchWords.steps
          )
          .position(x: screen.c(face.heart == nil ? 104 : 146), y: height / 2)
        }
      }
      .frame(width: screen.width, height: height)
    }
  }

  private func vital(_ tag: String, _ words: Words, mark: String, markColor: Color, label: String) -> some View {
    VStack(spacing: screen.c(1)) {
      words.frame(height: screen.c(23))
      HStack(spacing: screen.c(4)) {
        Mark(tag: tag + "Mark", name: mark, size: screen.c(11), color: markColor)
          .frame(height: screen.c(13))
        Words(
          tag + "Label", label, size: screen.c(13), weight: paint.weight(.medium), color: paint.grey,
          room: screen.c(60))
      }
    }
    .fixedSize()
  }

  private func number(_ tag: String, _ text: String) -> Words {
    Words(
      tag, text, size: screen.c(23), weight: paint.weight(.bold), color: paint.ink, room: screen.c(84),
      line: Look.tight, equalWidth: true)
  }

  private func heartWords(_ heart: Heart) -> Words {
    switch heart {
    case .bpm(let beats): return number("heart", "\(beats)")
    case .reading: return heartState(WatchWords.reading)
    case .checkStrap: return heartState(WatchWords.checkStrap)
    }
  }

  /// "Check strap" at 12 points needs 69 points; on the 40 mm watch 84c are 65. 96c still keep clear of the edge line
  /// and of the steps.
  private func heartState(_ text: String) -> Words {
    Words(
      "heart", text, size: screen.c(14), weight: paint.weight(.semibold), color: paint.grey, room: screen.c(96))
  }

  // MARK: Option B: our own clock

  private var ownClock: some View {
    Words(
      "ownClock", clockOfDay, size: screen.c(24), weight: paint.weight(.semibold), color: paint.ownClock,
      room: screen.c(80)
    )
    .position(x: screen.width / 2, y: screen.clockMiddle)
  }

  /// The time as the watch writes it, without AM or PM, like Apple's clock beside it.
  private var clockOfDay: String {
    let format = DateFormatter()
    format.setLocalizedDateFormatFromTemplate("jmm")
    var text = format.string(from: date(face.now))
    for half in [format.amSymbol, format.pmSymbol] {
      if let half, !half.isEmpty { text = text.replacingOccurrences(of: half, with: "") }
    }
    return WatchWords.trimmed(text)
  }
}

/// The orange line: white while a finger is on it. Its tap area is the full width and a little more above and below.
private struct OrangeLook: ButtonStyle {
  let words: (Bool) -> Words
  let above: CGFloat
  let below: CGFloat

  func makeBody(configuration: Configuration) -> some View {
    words(configuration.isPressed)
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
