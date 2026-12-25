import SwiftUI

/// "Rest over", for 5 seconds after a rest that ran to its end by itself. Full accent; black on the dim screen.
struct RestOverPage: View {
  let face: RestOverFace
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    let paint = Paint(dim: dim, gym: gym)
    Stage(fill: dim ? .black : paint.accent) { screen in
      // From both ends: with one end the page has a line only at its right side after half of the time.
      EdgeLine(
        screen: screen, left: face.left, thickness: dim ? 1.5 : 2, color: dim ? paint.accent : .black, track: nil,
        ends: .both)
      RestOverBody(face: face, screen: screen, paint: paint)
    }
  }
}

private struct RestOverBody: View {
  let face: RestOverFace
  let screen: Screen
  let paint: Paint

  private var room: CGFloat { screen.width - 2 * screen.pick(14, 10.5) }
  /// The lowest line stands where the edge line goes round the corners, so it has less room.
  private var roomLow: CGFloat { screen.width - 2 * screen.pick(15.5, 13) }
  private var ink: Color { paint.dim ? paint.ink : .black }
  private var second: Color { paint.dim ? paint.grey : .black }

  /// "Rest over", then what comes next: the word "Next" or the name of another exercise, the numbers, the old numbers.
  var body: some View {
    InkColumn(wholeGlass: screen) {
      Words(
        "restOver", WatchWords.restOver, size: screen.pick(24, 19), weight: paint.weight(.extrabold), color: ink,
        room: room
      )
      .inkRow(tail: false)

      if !face.status.isEmpty {
        Words(
          "status", face.status, size: screen.pick(16, 13), weight: paint.weight(.bold), color: ink, room: room, lines: 3
        )
        .inkRow(gap: screen.pick(18, 14))
      } else {
        next
      }
    }
  }

  private var isAnother: Bool { !face.name.isEmpty }

  @ViewBuilder private var next: some View {
    let first = screen.pick(26, 21)
    if isAnother {
      Words(
        "name", face.name, size: screen.pick(15, 12), weight: .bold, color: ink, room: room, lines: 2,
        leastOfOne: screen.pick(15, 12)
      )
      .inWeight(paint.weight(.bold))
      .inkRow(gap: first, tail: false)
    }
    if let word {
      Words("word", word, size: screen.pick(15, 12.5), weight: paint.weight(.bold), color: ink, room: room)
        .inkRow(gap: isAnother ? screen.pick(10, 8) : first, tail: false)
    }
    if !face.goal.isEmpty {
      Words(
        "goal", face.goal, size: screen.pick(32, 25), weight: .extrabold, color: paint.dim ? paint.accent : .black,
        room: room
      )
      .inWeight(paint.weight(.extrabold))
      .inkRow(gap: isAnother ? screen.pick(13, 10) : screen.pick(12.2, 9.8))
    }
    if !face.previous.isEmpty {
      Words.previous(
        "previous", face.previous, size: screen.pick(14, 12), weight: paint.weight(.semibold), color: second,
        room: roomLow
      )
      .inkRow(gap: screen.pick(13, 11), tail: false)
    }
  }

  /// "Warm-up" or "Drop set"; else "Next", but not beside the name of another exercise and not without numbers.
  private var word: String? {
    if !face.kind.isEmpty { return face.kind }
    return isAnother || face.goal.isEmpty ? nil : WatchWords.next
  }
}
