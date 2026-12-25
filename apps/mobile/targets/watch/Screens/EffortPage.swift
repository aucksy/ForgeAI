import SwiftUI

/// "How hard was it?", open for 4 seconds after Done. The edge line shows how much of them is left.
struct EffortPage: View {
  let face: EffortFace
  var onEffort: (Double) -> Void = { _ in }
  var onSkip: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    let paint = Paint(dim: dim, gym: gym)
    Stage { screen in
      EdgeLine(
        screen: screen, left: face.left, thickness: dim ? 1.5 : 2, color: paint.effortLine, track: paint.track)
      page(screen, paint)
      if let heart = face.heart { TopHeart(heart: heart, screen: screen, paint: paint) }
    }
  }

  /// Real points between two buttons: a wet finger must not hit the next number.
  private static let gap: CGFloat = 5.6
  /// Five buttons in a line are narrow, so both lines are high; on a small watch a little less, for air over the page.
  private static func height(_ screen: Screen) -> CGFloat { screen.pick(38, 34) }
  /// 6 to 8 stand on top; 8.5 to 10, which he taps most, get the line with the four wide buttons.
  private static let onTop = 5

  /// The set it is about with the question, the nine answers with their scale, and Skip.
  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - 2 * screen.pick(14, 12)
    return InkColumn(screen, edgeLine: 2, lift: screen.pick(1.7, 1.4)) {
      Words.previous(
        "setNumbers", face.line, size: screen.pick(14, 12), weight: paint.weight(.semibold), color: paint.grey,
        room: room
      )
      .inkRow()
      Words(
        "question", WatchWords.howHard, size: screen.pick(18, 14.5), weight: paint.weight(.extrabold), color: paint.ink,
        room: room
      )
      .inkRow(gap: screen.pick(7, 4), tail: false)
      VStack(spacing: Self.gap) {
        buttons(LogRules.efforts.prefix(Self.onTop), screen, paint)
        buttons(LogRules.efforts.dropFirst(Self.onTop), screen, paint)
      }
      .inkRow(high: 2 * Self.height(screen) + Self.gap, gap: screen.pick(12, 7))
      Words(
        "scale", WatchWords.effortScale, size: screen.pick(13, 12), weight: paint.weight(.semibold), color: paint.grey,
        room: room
      )
      .inkRow(gap: screen.pick(6, 4))
      skip(screen, paint)
        .inkRow(high: Self.skipHeight(screen), gap: screen.pick(12, 7))
    }
  }

  /// One line of buttons. Both lines are equally wide: they end 6 points before the edge line on each watch.
  private func buttons(_ efforts: ArraySlice<Double>, _ screen: Screen, _ paint: Paint) -> some View {
    let side = screen.c(EdgeShape.inset + 2.5) + 6.2
    let count = CGFloat(efforts.count)
    let width = (screen.width - 2 * side - (count - 1) * Self.gap) / count
    return HStack(spacing: Self.gap) {
      ForEach(Array(efforts), id: \.self) { effort in
        button(effort, width: width, screen, paint)
      }
    }
  }

  /// One grey for all: a coloured button would look already chosen. What the first and the last number mean stands in
  /// the line under the buttons.
  private func button(_ effort: Double, width: CGFloat, _ screen: Screen, _ paint: Paint) -> some View {
    // One size for all nine: "9.5" fits with it in the narrowest button, so no number gets smaller than the others.
    let size = screen.pick(17, 12.5)
    let text = WatchWords.num(effort)
    let tag = "effort\(text)"
    let word = Self.word(effort)
    // The gap belongs to the two buttons beside it, so no tap is lost.
    return Tap(
      word.isEmpty ? text : "\(text), \(word)", reach: Self.gap / 2, action: { onEffort(effort) }
    ) {
      ZStack {
        Plate(
          tag: tag + "Box", width: width, height: Self.height(screen), corner: screen.pick(12, 9),
          fill: paint.buttonFill)
        Words(
          tag, text, size: size, weight: paint.weight(.bold), color: paint.ink, room: width - 4, least: size,
          line: Look.tight, inside: tag + "Box")
      }
    }
  }

  private static func word(_ effort: Double) -> String {
    if effort == LogRules.efforts.first { return WatchWords.effortEasy }
    return effort == LogRules.efforts.last ? WatchWords.effortMax : ""
  }

  private static func skipHeight(_ screen: Screen) -> CGFloat { screen.pick(32, 28) }

  private func skip(_ screen: Screen, _ paint: Paint) -> some View {
    let width = screen.pick(84, 66)
    let height = Self.skipHeight(screen)
    // For the finger it is at least 38 high.
    return Tap(WatchWords.skip, reach: screen.pick(6, 5), action: onSkip) {
      ZStack {
        Plate(tag: "skipBox", width: width, height: height, corner: height / 2, fill: paint.buttonFill)
        Words(
          "skip", WatchWords.skip, size: screen.pick(14, 12.5), weight: paint.weight(.bold), color: paint.ink,
          room: width - 16, inside: "skipBox")
      }
    }
  }
}
