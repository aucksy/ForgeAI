import SwiftUI

/// "How hard was it?", open for 4 seconds after Done. The edge line shows how much of them is left.
struct EffortPage: View {
  let face: EffortFace
  var onEffort: (Double) -> Void = { _ in }
  var onSkip: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    let paint = Paint(dim: dim)
    Stage { screen in
      EdgeLine(
        screen: screen, left: face.left, thickness: dim ? 1.5 : 2, color: paint.effortLine, track: paint.track)
      page(screen, paint)
      if let heart = face.heart { TopHeart(heart: heart, screen: screen, paint: paint) }
    }
  }

  /// Real points between two buttons: a wet finger must not hit the next number.
  private static let gap: CGFloat = 5.6

  /// The set it is about with the question, the eight answers with their scale, and Skip.
  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - 2 * screen.pick(14, 12)
    let height = screen.pick(36, 29)
    return InkColumn(screen, edgeLine: 2, lift: screen.pick(1.7, 1)) {
      Words.previous(
        "setNumbers", face.line, size: screen.pick(14, 12), weight: paint.weight(.semibold), color: paint.grey,
        room: room
      )
      .inkRow()
      Words(
        "question", WatchWords.howHard, size: screen.pick(18, 14.5), weight: paint.weight(.extrabold), color: paint.ink,
        room: room
      )
      .inkRow(gap: screen.pick(7, 5), tail: false)
      VStack(spacing: Self.gap) {
        buttons(LogRules.efforts.prefix(4), height, screen, paint)
        buttons(LogRules.efforts.dropFirst(4), height, screen, paint)
      }
      .inkRow(high: 2 * height + Self.gap, gap: screen.pick(12, 9.5))
      Words(
        "scale", WatchWords.effortScale, size: screen.pick(13, 12), weight: paint.weight(.semibold), color: paint.grey,
        room: room
      )
      .inkRow(gap: screen.pick(6, 4.5))
      skip(screen, paint)
        .inkRow(high: screen.pick(32, 28), gap: screen.pick(12, 10.5))
    }
  }

  private func buttons(
    _ efforts: ArraySlice<Double>, _ height: CGFloat, _ screen: Screen, _ paint: Paint
  ) -> some View {
    let width = (screen.width - 2 * screen.pick(13.2, 11.8) - 3 * Self.gap) / 4
    return HStack(spacing: Self.gap) {
      ForEach(Array(efforts), id: \.self) { effort in
        button(effort, width: width, height: height, screen, paint)
      }
    }
  }

  /// One grey for all: a coloured button would look already chosen. What the first and the last number mean stands in
  /// the line under the buttons.
  private func button(
    _ effort: Double, width: CGFloat, height: CGFloat, _ screen: Screen, _ paint: Paint
  ) -> some View {
    let text = WatchWords.num(effort)
    let tag = "effort\(text)"
    let word = Self.word(effort)
    // The gap belongs to the two buttons beside it, so no tap is lost.
    return Tap(
      word.isEmpty ? text : "\(text), \(word)", reach: Self.gap / 2, action: { onEffort(effort) }
    ) {
      ZStack {
        Plate(tag: tag + "Box", width: width, height: height, corner: screen.pick(14, 11), fill: paint.buttonFill)
        Words(
          tag, text, size: screen.pick(17, 14), weight: paint.weight(.bold), color: paint.ink, room: width - 4,
          line: Look.tight, inside: tag + "Box")
      }
    }
  }

  private static func word(_ effort: Double) -> String {
    if effort == LogRules.efforts.first { return WatchWords.effortEasy }
    return effort == LogRules.efforts.last ? WatchWords.effortMax : ""
  }

  private func skip(_ screen: Screen, _ paint: Paint) -> some View {
    let width = screen.pick(84, 66)
    let height = screen.pick(32, 28)
    return Tap(WatchWords.skip, reach: 6, action: onSkip) {
      ZStack {
        Plate(tag: "skipBox", width: width, height: height, corner: height / 2, fill: paint.buttonFill)
        Words(
          "skip", WatchWords.skip, size: screen.pick(14, 12.5), weight: paint.weight(.bold), color: paint.ink,
          room: width - 16, inside: "skipBox")
      }
    }
  }
}
