import SwiftUI

/// One question with two answers: "Heart rate and steps", before Apple asks. It never scrolls.
struct QuestionPage: View {
  let face: QuestionFace
  var onNo: () -> Void = {}
  var onYes: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    let paint = Paint(dim: dim)
    Stage { screen in
      page(screen, paint).frame(width: screen.width, height: screen.room)
    }
  }

  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideMessage)
    let half = (room - screen.c(6)) / 2
    return VStack(spacing: 0) {
      Words(
        "title", face.title, size: screen.c(19), weight: paint.weight(.extrabold), color: paint.ink, room: room,
        leastOfOne: screen.c(15))
      Gap(screen.c(3))
      Words(
        "text", face.text, size: screen.c(15), weight: paint.weight(.medium), color: paint.grey, room: room, lines: 4,
        least: max(screen.c(13), Look.smallest))
      Gap(screen.c(4))
      // Two lines; the 40 mm watch needs a third one, because no text goes under Apple's 12 points.
      Words(
        "small", face.small, size: screen.c(12), weight: paint.weight(.medium), color: paint.grey, room: room, lines: 3)
      Gap(screen.c(8))
      HStack(spacing: screen.c(6)) {
        Tap(face.no, action: onNo) {
          label("no", face.no, width: half, fill: paint.buttonFill, ink: paint.ink, screen, paint)
        }
        Tap(face.yes, action: onYes) {
          label("yes", face.yes, width: half, fill: paint.doneFill, ink: paint.dim ? paint.ink : .black, screen, paint)
        }
      }
    }
  }

  private func label(
    _ tag: String, _ text: String, width: CGFloat, fill: Color, ink: Color, _ screen: Screen, _ paint: Paint
  ) -> some View {
    ZStack {
      Plate(
        tag: tag + "Box", width: width, height: screen.c(40), corner: screen.c(20), fill: fill,
        line: paint.buttonLine, lineWidth: screen.c(1))
      Words(
        tag, text, size: screen.c(15), weight: paint.weight(.bold), color: ink, room: width - screen.c(16),
        inside: tag + "Box")
    }
  }
}
