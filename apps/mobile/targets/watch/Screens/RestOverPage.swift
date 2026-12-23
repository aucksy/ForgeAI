import SwiftUI

/// "Rest over", for 5 seconds after a rest that ran to its end by itself. Full accent; black on the dim screen.
struct RestOverPage: View {
  let face: RestOverFace
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    let paint = Paint(dim: dim)
    Stage(fill: dim ? .black : paint.accent) { screen in
      EdgeLine(
        screen: screen, left: face.left, thickness: dim ? 1.5 : 2, color: dim ? paint.accent : .black, track: nil)
      RestOverBody(face: face, screen: screen, paint: paint)
    }
  }
}

private struct RestOverBody: View {
  let face: RestOverFace
  let screen: Screen
  let paint: Paint

  private var room: CGFloat { screen.width - screen.c(2 * Look.sideWithLine) }
  private var ink: Color { paint.dim ? paint.ink : .black }
  private var second: Color { paint.dim ? paint.grey : .black }

  var body: some View {
    VStack(spacing: 0) {
      Words(
        "restOver", WatchWords.restOver, size: screen.c(34), weight: paint.weight(.extrabold), color: ink, room: room)
      Gap(screen.c(4))
      if face.status.isEmpty {
        if !face.setLine.isEmpty {
          Words(
            "set", face.setLine, size: screen.c(16), weight: paint.weight(.bold), color: ink, room: room)
        }
        if !face.previous.isEmpty {
          Gap(screen.c(2))
          Words(
            "previous", face.previous, size: screen.c(14), weight: paint.weight(.semibold), color: second, room: room,
            least: Look.smallestPrevious)
        }
        if !face.goal.isEmpty {
          Gap(screen.c(4))
          next
        }
      } else {
        Words(
          "status", face.status, size: screen.c(16), weight: paint.weight(.bold), color: ink, room: room, lines: 3)
      }
    }
    .frame(width: screen.width, height: screen.room)
  }

  /// "Next" and the numbers: one line, or two when the numbers are longer than 10 characters.
  @ViewBuilder private var next: some View {
    let word = Words(
      "next", WatchWords.next, size: screen.c(15), weight: paint.weight(.bold), color: second, room: room)
    if face.goal.count > 10 {
      VStack(spacing: screen.c(1)) {
        word
        numbers(size: 26, room: room)
      }
    } else {
      HStack(alignment: .firstTextBaseline, spacing: screen.c(6)) {
        word
        numbers(size: 30, room: room - word.fit.width - screen.c(6))
      }
    }
  }

  private func numbers(size: CGFloat, room: CGFloat) -> Words {
    Words(
      "goal", face.goal, size: screen.c(size), weight: paint.weight(.extrabold),
      color: paint.dim ? paint.accent : .black, room: room)
  }
}
