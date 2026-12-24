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
      if face.moved {
        // Wide numbers ("137.5 lb × 12") lose their unit on the small watch, before they come near the clock.
        TopWords(
          words: Words.previous(
            "setNumbers", face.line, size: screen.c(14), weight: paint.weight(.semibold), color: paint.grey,
            room: screen.roomBeforeClock(from: Self.side)),
          screen: screen, side: Self.side)
      } else if let heart = face.heart {
        TopHeart(heart: heart, screen: screen, paint: paint, side: Self.side)
      }
    }
  }

  /// The line around the glass goes round the corner here: the words on the line of the clock stand clear of it.
  private static let side: CGFloat = 34

  /// Three groups: the question with the set it is about, the eight answers, Skip.
  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideWithLine)
    return VStack(spacing: 0) {
      Words(
        "question", WatchWords.howHard, size: screen.c(20), weight: paint.weight(.extrabold), color: paint.ink,
        room: room)
      Words(
        face.moved ? "scale" : "setNumbers", face.moved ? WatchWords.effortScale : face.line, size: screen.c(14),
        weight: paint.weight(.medium), color: paint.grey, room: room)
      Spacer(minLength: 0)
      VStack(spacing: Self.gap(screen)) {
        buttons(LogRules.efforts.prefix(4), screen, paint)
        buttons(LogRules.efforts.dropFirst(4), screen, paint)
      }
      Spacer(minLength: 0)
      Tap(WatchWords.skip, action: onSkip) {
        Words(
          "skip", WatchWords.skip, size: screen.c(16), weight: paint.weight(.bold), color: paint.ink,
          room: screen.c(72)
        )
        .frame(width: screen.c(120), height: screen.c(24))
        // The tap area goes down to the bottom of the glass.
        .padding(.bottom, screen.c(12))
      }
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)
  }

  private func buttons(_ efforts: ArraySlice<Double>, _ screen: Screen, _ paint: Paint) -> some View {
    let gap = Self.gap(screen)
    let width = (screen.width - screen.c(2 * Look.block) - 3 * gap) / 4
    return HStack(spacing: gap) {
      ForEach(Array(efforts), id: \.self) { effort in
        button(effort, width: width, height: max(screen.c(46), 37), screen, paint)
      }
    }
  }

  /// At least 6 real points between two buttons: a wet finger must not hit the next number.
  private static func gap(_ screen: Screen) -> CGFloat { max(screen.c(Look.blockGap), 6) }

  /// The number in the middle; the first and the last one have "easy" or "max" small under it.
  private func button(
    _ effort: Double, width: CGFloat, height: CGFloat, _ screen: Screen, _ paint: Paint
  ) -> some View {
    let text = WatchWords.num(effort)
    let tag = "effort\(text)"
    let spoken = Self.word(effort)
    let word = face.moved ? "" : spoken
    // The gap belongs to the two buttons beside it: on the small watch a place is then 37 × 43 for the finger.
    return Tap(
      spoken.isEmpty ? text : "\(text), \(spoken)", reach: Self.gap(screen) / 2, action: { onEffort(effort) }
    ) {
      ZStack {
        // One grey for all: a coloured button would look already chosen.
        Plate(tag: tag + "Box", width: width, height: height, corner: screen.c(14), fill: paint.buttonFill)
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
}
