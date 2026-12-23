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

  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideWithLine)
    return VStack(spacing: 0) {
      Gap(screen.c(2))
      Words(
        "setNumbers", face.line, size: screen.c(14), weight: paint.weight(.semibold), color: paint.grey, room: room)
      Gap(screen.c(1))
      Words(
        "question", WatchWords.howHard, size: screen.c(18), weight: paint.weight(.extrabold), color: paint.ink,
        room: room)
      Gap(screen.c(4))
      VStack(spacing: screen.c(3)) {
        buttons(LogRules.efforts.prefix(4), screen, paint)
        buttons(LogRules.efforts.dropFirst(4), screen, paint)
      }
      Gap(screen.c(3))
      Words(
        "scale", WatchWords.effortScale, size: screen.c(13), weight: paint.weight(.semibold), color: paint.grey,
        room: room)
      Spacer(minLength: screen.c(4))
      Tap(WatchWords.skip, action: onSkip) {
        ZStack {
          Plate(
            tag: "skipBox", width: screen.c(84), height: screen.c(34), corner: screen.c(17), fill: paint.buttonFill,
            line: paint.buttonLine, lineWidth: screen.c(1))
          Words(
            "skip", WatchWords.skip, size: screen.c(14), weight: paint.weight(.bold), color: paint.ink,
            room: screen.c(72), inside: "skipBox")
        }
      }
      Gap(screen.c(Look.bottomWithLine))
    }
    .frame(width: screen.width, height: screen.room, alignment: .top)
  }

  private func buttons(_ efforts: ArraySlice<Double>, _ screen: Screen, _ paint: Paint) -> some View {
    HStack(spacing: screen.c(3)) {
      ForEach(Array(efforts), id: \.self) { effort in
        let text = WatchWords.num(effort)
        Tap(text, action: { onEffort(effort) }) {
          ZStack {
            Plate(
              tag: "effort\(text)Box", width: screen.c(44), height: screen.c(38), corner: screen.c(15),
              fill: paint.buttonFill)
            Words(
              "effort\(text)", text, size: screen.c(17), weight: paint.weight(.bold), color: paint.ink,
              room: screen.c(38), inside: "effort\(text)Box")
          }
        }
      }
    }
  }
}
