import SwiftUI

/// The rest between two sets. It draws only from `face.now` and holds no clock of its own; on the dim screen Apple
/// writes the countdown itself. Look A has everything on one page; look B has a larger countdown, the heart rate at its
/// place of the set page, two wide buttons, and a second page.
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
  /// The previous numbers are the longest line; they stand in the middle of the height, where the edge line is straight.
  private var roomOfPrevious: CGFloat { screen.width - screen.c(22) }

  /// The edge line of the bright page, in c.
  private static let edgeThickness: CGFloat = 5

  var body: some View {
    EdgeLine(
      screen: screen, left: LogRules.shareLeft(now: face.now, startedAt: face.startedAt, endsAt: face.endsAt),
      thickness: paint.dim ? 1.5 : Self.edgeThickness, color: paint.accent, track: paint.track)

    Group {
      switch face.look {
      case .all: pageA
      case .big: pageB
      case .more:
        // The dim screen does not draw each second, so it shows the page where Apple writes the countdown.
        if paint.dim { pageB } else { secondPageOfB }
      }
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)
  }

  // MARK: The three pages

  /// Three groups: the time; what comes next, with the previous numbers under it; heart rate and steps.
  private var pageA: some View {
    VStack(spacing: 0) {
      nameRow
      if nameWords.fit.lines.count > 1 { Gap(screen.c(6)) }
      countdownRow(size: 45) {
        if !paint.dim {
          circle("minus", WatchWords.minus15, spoken: WatchWords.minus15Spoken, action: onMinus)
            .position(x: screen.c(31), y: screen.c(22.5))
          circle("plus", WatchWords.plus15, spoken: WatchWords.plus15Spoken, action: onPlus)
            .position(x: screen.c(177), y: screen.c(22.5))
        }
      }
      Spacer(minLength: 0)
      orangeLine
      quietLine
      Spacer(minLength: 0)
      vitals
      Gap(screen.c(Look.bottomWithLine))
    }
  }

  /// The countdown from side to side, what comes next, and two wide buttons. The heart rate stands on the line of
  /// Apple's clock: between the two buttons "−15s 132 +15s" would look like a number that they change.
  private var pageB: some View {
    let button = buttonOfB
    let countdown = countdownOfB(above: button)
    return ZStack(alignment: .topLeading) {
      VStack(spacing: 0) {
        nameRow
        countdownRow(size: countdown) {
          if !paint.dim { pageDots.position(x: screen.c(194), y: screen.c(countdown / 2)) }
        }
        // The countdown has air of its own under its numbers: so one part over the orange line, and two parts under it.
        Spacer(minLength: 0)
        orangeLine
        Spacer(minLength: 0)
        Spacer(minLength: 0)
        HStack(spacing: gapOfB) {
          if !paint.dim {
            wide("minus", WatchWords.minus15, spoken: WatchWords.minus15Spoken, height: button, action: onMinus)
            wide("plus", WatchWords.plus15, spoken: WatchWords.plus15Spoken, height: button, action: onPlus)
          }
        }
        .frame(width: screen.width, height: button)
        Gap(screen.c(Self.bottomOfB))
      }
      .frame(width: screen.width, height: screen.room)
      if let heart = face.heart { TopHeart(heart: heart, screen: screen, paint: paint, side: Self.sideOfTop) }
    }
  }

  /// In c: under the two buttons, and left of the words on the line of Apple's clock, where the edge line goes round
  /// the corner.
  private static let bottomOfB: CGFloat = 18
  private static let sideOfTop: CGFloat = 38

  /// In points: the height of the two buttons, and the gap between them.
  private var buttonOfB: CGFloat { max(screen.c(44), Look.lowestButton) }
  private var gapOfB: CGFloat { max(screen.c(8), 8) }

  /// The first of these sizes (c) that leaves 15 free for the gaps over and under the orange line. Only a long name makes
  /// the countdown smaller, never the gaps: all other words of this page stand on one line. A dim page takes the size of
  /// the bright one, so nothing jumps.
  private func countdownOfB(above button: CGFloat) -> CGFloat {
    var words = nameHeight
    if !face.line.isEmpty { words += orangeWords(paint.accent).height }
    let free = screen.room - words - button - screen.c(Self.bottomOfB)
    let sizes: [CGFloat] = [66, 60, 56, 50, 44, 38]
    return sizes.first { screen.c($0 + 15) <= free + 0.01 } ?? 38
  }

  /// One turn of the crown down: the previous numbers and the steps, large. The countdown stays, small, at the top. When
  /// all sets are done there are no previous numbers: "Tap Finish on your phone" stands in their place.
  private var secondPageOfB: some View {
    ZStack(alignment: .topLeading) {
      VStack(spacing: 0) {
        Spacer(minLength: 0)
        if !face.status.isEmpty {
          Words(
            "status", face.status, size: screen.c(20), weight: paint.weight(.bold), color: paint.ink, room: room,
            lines: 2)
          Spacer(minLength: 0)
        } else if !face.previous.isEmpty {
          large("previous", previousNumbers, under: WatchWords.previousTitle)
          Spacer(minLength: 0)
        }
        if let steps = face.steps {
          large("steps", WatchWords.count(steps), under: WatchWords.stepsTitle)
          Spacer(minLength: 0)
        }
        Gap(screen.c(Look.bottomWithLine))
      }
      .frame(width: screen.width, height: screen.room)
      TopWords(
        words: Words(
          "countdown", "\(WatchWords.restTitle) \(clockText)", size: max(screen.c(16), Look.smallest),
          weight: paint.weight(.bold), color: paint.ink, room: screen.c(92), line: Look.tight, equalWidth: true),
        screen: screen, side: Self.sideOfTop)
      pageDots.position(x: screen.c(194), y: screen.room / 2)
    }
  }

  /// "60 kg × 8" out of "Previous workout 60 kg × 8".
  private var previousNumbers: String {
    let title = WatchWords.previousTitle
    guard face.previous.hasPrefix(title) else { return face.previous }
    return WatchWords.trimmed(String(face.previous.dropFirst(title.count)))
  }

  private func large(_ tag: String, _ text: String, under title: String) -> some View {
    VStack(spacing: screen.c(Look.near)) {
      Words(
        tag + "Title", title, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey, room: room)
      Words(
        tag, text, size: screen.c(30), weight: paint.weight(.extrabold), color: paint.ink, room: room,
        line: Look.tight, equalWidth: true)
    }
  }

  /// Two pages, one under the other: beside the crown, as Apple shows it.
  private var pageDots: some View {
    let first = face.look == .big
    return VStack(spacing: screen.c(4)) {
      Circle().fill(first ? paint.ink : paint.greyMark).frame(width: screen.c(5), height: screen.c(5))
      Circle().fill(first ? paint.greyMark : paint.ink).frame(width: screen.c(5), height: screen.c(5))
    }
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }

  // MARK: The name, or the pill for 2 seconds

  /// A name that is too long for one line takes two smaller lines, so no name is cut. Look B writes the name of another
  /// exercise in the accent: the thing to do in this rest is to go there. The heart rate keeps its place.
  private var nameWords: Words {
    Words(
      "name", face.name, size: screen.c(17), weight: paint.nameWeight(goesOn ? .bold : .extrabold),
      color: goesOn ? paint.ink : paint.accent, room: room, lines: 2, sizeOfMany: screen.c(14))
  }

  private var goesOn: Bool { !face.isNew || face.look == .all }

  private var nameHeight: CGFloat { max(screen.c(26), nameWords.height) }

  private var nameRow: some View {
    ZStack {
      switch face.pill {
      case .none:
        // The colour alone says nothing to a screen reader.
        nameWords.accessibilityLabel(
          Text(verbatim: goesOn ? face.name : "\(WatchWords.newExercise): \(face.name)"))
      case .saved: pill(WatchWords.saved)
      case .savedOnWatch: pill(WatchWords.savedOnWatch)
      }
    }
    .frame(height: nameHeight)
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

  /// "10:00" and longer is smaller, in the same height. On page A the two buttons stand beside it.
  private func countdownWords(_ size: CGFloat, color: Color) -> Words {
    let besideButtons = face.look == .all && !paint.dim
    return Words(
      "countdown", clockText, size: screen.c(size), weight: paint.weight(.extrabold), color: color,
      room: besideButtons ? screen.c(98) : room - screen.c(12), line: Look.tight, equalWidth: true)
  }

  private func countdownRow<Buttons: View>(size: CGFloat, @ViewBuilder buttons: () -> Buttons) -> some View {
    ZStack {
      if paint.dim && face.startedAt < face.endsAt {
        dimCountdown(countdownWords(size, color: .clear))
      } else {
        countdownWords(size, color: paint.ink)
      }
      buttons()
    }
    .frame(width: screen.width, height: screen.c(size))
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

  /// The round button beside the countdown of page A.
  private func circle(
    _ tag: String, _ text: String, spoken: String, action: @escaping () -> Void
  ) -> some View {
    let size = screen.c(40)
    return Tap(spoken, action: action) {
      ZStack {
        Plate(tag: tag + "Box", width: size, height: size, corner: size / 2, fill: paint.buttonFill)
        Words(
          tag, text, size: screen.c(13), weight: paint.weight(.semibold), color: paint.buttonGrey, room: screen.c(38),
          inside: tag + "Box")
      }
      .frame(width: screen.c(50), height: screen.c(60))
    }
  }

  /// One of the two buttons at the bottom of page B. Their outer ends follow the round corner of the edge line.
  private func wide(
    _ tag: String, _ text: String, spoken: String, height: CGFloat, action: @escaping () -> Void
  ) -> some View {
    let side = screen.c(42) - height / 2
    let width = (screen.width - 2 * side - gapOfB) / 2
    return Tap(spoken, action: action) {
      ZStack {
        Plate(tag: tag + "Box", width: width, height: height, corner: height / 2, fill: paint.buttonFill)
        Words(
          tag, text, size: screen.c(17), weight: paint.weight(.bold), color: paint.ink, room: width - screen.c(16),
          inside: tag + "Box")
      }
    }
  }

  // MARK: The quiet line: the previous numbers, or what to do when all sets are done

  @ViewBuilder private var quietLine: some View {
    if !face.status.isEmpty {
      Gap(screen.c(Look.near))
      statusWords
    } else if !face.previous.isEmpty {
      Gap(screen.c(Look.near))
      Words.previous(
        "previous", face.previous, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey,
        room: roomOfPrevious)
    }
  }

  private var statusWords: Words {
    Words(
      "status", face.status, size: screen.c(14), weight: paint.weight(.semibold), color: paint.grey, room: room,
      lines: 2)
  }

  // MARK: The orange line

  @ViewBuilder private var orangeLine: some View {
    if paint.dim {
      // Nothing can be tapped on the dim screen, so there is no arrow and no "End rest".
      if !face.line.isEmpty && face.line != WatchWords.endRest { dimOrangeWords }
    } else if !face.line.isEmpty {
      Button {
        if face.lineWorks { onEnd() }
      } label: {
        Color.clear
      }
      // On page B the two buttons stand under it: there the tap area grows up, over the countdown, and ends 6 points
      // or more above them.
      .buttonStyle(
        OrangeLook(
          words: { pressed in orangeWords(pressed ? .white : paint.accent) },
          above: screen.c(face.look == .all ? 8 : 22), below: screen.c(face.look == .all ? 14 : 3)))
      .accessibilityLabel(Text(verbatim: WatchWords.endRestSpoken))
    }
  }

  /// The words of the bright page, always in its weight and with the arrow.
  private func orangeWords(_ color: Color) -> Words {
    Words(
      "next", face.line + WatchWords.arrow, size: screen.c(20), weight: .bold, color: color, room: room, lines: 2,
      leastOfOne: screen.c(17), sizeOfMany: screen.c(17), breakAfter: ", ")
  }

  /// The dim page has no arrow and thinner letters, but the size and the break of the bright page: nothing jumps when
  /// the wrist goes down.
  private var dimOrangeWords: Words {
    let bright = orangeWords(paint.accent).fit
    return Words(
      "next", face.line, size: bright.size, weight: paint.weight(.bold), color: paint.accent, room: room, lines: 2,
      breakAfter: ", ", neverOne: bright.lines.count > 1)
  }

  // MARK: Heart rate and steps, in one row: a symbol and a number each

  @ViewBuilder private var vitals: some View {
    if face.heart != nil || face.steps != nil {
      HStack(spacing: screen.c(22)) {
        if let heart = face.heart { heartRow(heart) }
        if let steps = face.steps {
          vital(
            "steps", number("steps", WatchWords.count(steps)), mark: "shoeprints.fill", markColor: paint.grey,
            spoken: "\(WatchWords.count(steps)) \(WatchWords.steps)")
        }
      }
      .frame(height: screen.c(24))
    }
  }

  private func heartRow(_ heart: Heart) -> some View {
    let words: Words
    var spoken = ""
    switch heart {
    case .bpm(let beats):
      words = number("heart", "\(beats)")
      spoken = "\(beats) \(WatchWords.bpm)"
    case .reading: words = heartState(WatchWords.reading)
    case .checkStrap: words = heartState(WatchWords.checkStrap)
    }
    return vital(
      "heart", words, mark: paint.dim ? "heart" : "heart.fill", markColor: paint.accent,
      spoken: spoken.isEmpty ? words.text : spoken)
  }

  private func vital(_ tag: String, _ words: Words, mark: String, markColor: Color, spoken: String) -> some View {
    HStack(spacing: screen.c(5)) {
      Mark(tag: tag + "Mark", name: mark, size: screen.c(14), color: markColor)
      words
    }
    .fixedSize()
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(Text(verbatim: spoken))
  }

  private func number(_ tag: String, _ text: String) -> Words {
    Words(
      tag, text, size: screen.c(20), weight: paint.weight(.bold), color: paint.ink, room: screen.c(80),
      line: Look.tight, equalWidth: true)
  }

  /// "Check strap" and "Reading…" stand in place of the number; "Check strap" in two lines.
  private func heartState(_ text: String) -> Words {
    Words(
      "heart", text, size: Look.smallest, weight: paint.weight(.semibold), color: paint.grey, room: screen.c(66),
      lines: 2, line: Look.tight)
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
