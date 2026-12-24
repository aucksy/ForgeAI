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
      if let heart = face.heart {
        TopHeart(heart: heart, screen: screen, paint: paint)
      }
    }
  }

  /// Three groups: the question with the set it is about, the eight answers, Skip.
  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideWithLine)
    return VStack(spacing: 0) {
      Words(
        "question", WatchWords.howHard, size: screen.c(20), weight: paint.weight(.extrabold), color: paint.ink,
        room: room)
      Words(
        "setNumbers", face.line, size: screen.c(14), weight: paint.weight(.medium), color: paint.grey, room: room)
      Spacer(minLength: 0)
      VStack(spacing: screen.c(4)) {
        buttons(LogRules.efforts.prefix(4), screen, paint)
        buttons(LogRules.efforts.dropFirst(4), screen, paint)
      }
      Spacer(minLength: 0)
      Tap(WatchWords.skip, action: onSkip) {
        Words(
          "skip", WatchWords.skip, size: screen.c(16), weight: paint.weight(.bold), color: paint.buttonGrey,
          room: screen.c(72)
        )
        .frame(width: screen.c(120), height: screen.c(26))
      }
      Gap(screen.c(12))
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)
  }

  private func buttons(_ efforts: ArraySlice<Double>, _ screen: Screen, _ paint: Paint) -> some View {
    let gap = screen.c(4)
    let width = (screen.width - screen.c(2 * Look.block) - 3 * gap) / 4
    return HStack(spacing: gap) {
      ForEach(Array(efforts), id: \.self) { effort in
        button(effort, width: width, height: screen.c(46), screen, paint)
      }
    }
  }

  /// The number in the middle; the first and the last one have "easy" or "max" small under it.
  private func button(
    _ effort: Double, width: CGFloat, height: CGFloat, _ screen: Screen, _ paint: Paint
  ) -> some View {
    let text = WatchWords.num(effort)
    let tag = "effort\(text)"
    let word = Self.word(effort)
    return Tap(word.isEmpty ? text : "\(text), \(word)", action: { onEffort(effort) }) {
      ZStack {
        Plate(
          tag: tag + "Box", width: width, height: height, corner: screen.c(14),
          fill: paint.dim ? .clear : Self.fill(effort))
        VStack(spacing: 0) {
          Words(
            tag, text, size: screen.c(20), weight: paint.weight(.bold), color: paint.ink, room: width - screen.c(4),
            line: Look.tight, inside: tag + "Box")
          if !word.isEmpty {
            Words(
              tag + "Word", word, size: Look.smallest, weight: paint.weight(.semibold), color: paint.wordOnEffort,
              room: width - screen.c(4), line: Look.tight, inside: tag + "Box")
          }
        }
      }
    }
  }

  private static func word(_ effort: Double) -> String {
    if effort == LogRules.efforts.first { return WatchWords.effortEasy }
    return effort == LogRules.efforts.last ? WatchWords.effortMax : ""
  }

  /// The harder, the warmer: from the dark grey of all buttons to a deep orange.
  private static func fill(_ effort: Double) -> Color {
    let share = min(1, max(0, (effort - 6) / 4))
    func mix(_ from: Double, _ to: Double) -> Double { (from + (to - from) * share) / 255 }
    return Color(.sRGB, red: mix(0x20, 0x96), green: mix(0x20, 0x40), blue: mix(0x20, 0x18), opacity: 1)
  }
}
