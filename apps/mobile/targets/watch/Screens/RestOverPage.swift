import SwiftUI

/// "Rest over", for 5 seconds after a rest that ran to its end by itself. Full accent; black on the dim screen.
struct RestOverPage: View {
  let face: RestOverFace
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    let paint = Paint(dim: dim)
    Stage(fill: dim ? .black : paint.accent) { screen in
      EdgeLine(
        screen: screen, left: face.left, thickness: dim ? 1.5 : 2, color: dim ? paint.accent : .black.opacity(0.4),
        track: nil)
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

  /// What to lift now: the exercise when it is another one, then the numbers, the largest words. Then the old numbers.
  var body: some View {
    let lines = self.lines
    VStack(spacing: 0) {
      ForEach(Array(lines.enumerated()), id: \.offset) { _, line in
        Gap(line.gap)
        line.words
      }
    }
    .frame(width: screen.width, height: screen.room)
    .offset(y: -lift(lines))
  }

  private struct Line {
    /// The gap above it, in points.
    var gap: CGFloat
    var words: Words
  }

  private var lines: [Line] {
    // The numbers are the largest words. Without numbers "Rest over" is. Before another exercise its name says more
    // than "Rest over", so there the name is the larger one of the two.
    let title: CGFloat = face.goal.isEmpty ? 34 : (face.name.isEmpty ? 20 : 16)
    var all = [
      Line(
        gap: 0,
        words: Words(
          "restOver", WatchWords.restOver, size: screen.c(title),
          weight: paint.weight(.extrabold), color: ink, room: room))
    ]
    if !face.status.isEmpty {
      let status = Words(
        "status", face.status, size: screen.c(16), weight: paint.weight(.bold), color: ink, room: room, lines: 3)
      return all + [Line(gap: screen.c(6), words: status)]
    }
    if !face.name.isEmpty {
      let name = Words(
        "name", face.name, size: screen.c(18), weight: paint.weight(.bold), color: ink, room: room, lines: 2)
      all.append(Line(gap: screen.c(10), words: name))
    }
    if !face.kind.isEmpty {
      let kind = Words("kind", face.kind, size: screen.c(16), weight: paint.weight(.bold), color: ink, room: room)
      all.append(Line(gap: screen.c(face.name.isEmpty ? 10 : 0), words: kind))
    }
    if !face.goal.isEmpty {
      let goal = Words(
        "goal", face.goal, size: screen.c(36), weight: paint.weight(.extrabold),
        color: paint.dim ? paint.accent : .black, room: room)
      all.append(Line(gap: screen.c(face.name.isEmpty && face.kind.isEmpty ? 8 : 0), words: goal))
    }
    if !face.previous.isEmpty {
      all.append(Line(gap: screen.c(6), words: previous))
    }
    return all
  }

  private var previous: Words {
    Words.previous(
      "previous", face.previous, size: screen.c(14), weight: paint.weight(.semibold), color: second,
      room: screen.width - screen.c(22))
  }

  /// The page stands 12 over the middle: the band with the clock is empty at the left, so in the middle it looks low.
  /// The previous numbers are a long line at the bottom, where the edge line goes round the corner. The page goes up as
  /// far as they need to stay 4 away from it, but not nearer than 2 to the band with the clock.
  private func lift(_ lines: [Line]) -> CGFloat {
    if !face.status.isEmpty || face.previous.isEmpty { return 0 }
    let free = (screen.room - lines.reduce(0) { $0 + $1.gap + $1.words.height }) / 2
    let old = previous.fit
    // The letters stand on a line one fifth of their size above the bottom of their box.
    let stands = free + old.size * 0.2
    let needed = screen.edgeHeight(clearOf: (screen.width - old.width) / 2 - screen.c(4), thickness: 2)
    return max(0, min(max(needed - stands, screen.c(12)), free - screen.c(2)))
  }
}
