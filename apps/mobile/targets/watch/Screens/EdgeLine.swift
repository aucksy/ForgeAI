import SwiftUI

/// Where the edge line stands: its middle from the edge in c, and its corner as a share of the width.
enum EdgeShape {
  static let inset: CGFloat = 4.5
  static let corner: CGFloat = 0.26
}

/// The path of the edge line on the whole glass, a "U": from the right edge, a little under Apple's clock, down, along
/// the bottom, and up the left side to the same height. The line of the clock stays free: the heart rate stands there.
struct EdgePath: Shape {
  let top: CGFloat

  func path(in rect: CGRect) -> Path {
    let c = rect.width / 208
    let inset = EdgeShape.inset * c
    let left = rect.minX + inset
    let right = rect.maxX - inset
    let begin = rect.minY + top + 6 * c
    let lower = rect.maxY - inset
    let corner = EdgeShape.corner * rect.width

    var path = Path()
    path.move(to: CGPoint(x: right, y: begin))
    path.addLine(to: CGPoint(x: right, y: lower - corner))
    path.addArc(
      tangent1End: CGPoint(x: right, y: lower), tangent2End: CGPoint(x: right - corner, y: lower), radius: corner)
    path.addLine(to: CGPoint(x: left + corner, y: lower))
    path.addArc(
      tangent1End: CGPoint(x: left, y: lower), tangent2End: CGPoint(x: left, y: lower - corner), radius: corner)
    path.addLine(to: CGPoint(x: left, y: begin))
    return path
  }
}

/// How the edge line gets shorter: toward its start at the right, or from both ends at the same time, so its left and
/// its right side are equal at each moment.
enum EdgeEnds: Equatable, Sendable { case one, both }

/// The line that shows how much time is left.
struct EdgeLine: View {
  let screen: Screen
  /// 1 = all the time is left, 0 = none.
  let left: Double
  /// In c.
  let thickness: CGFloat
  let color: Color
  /// The colour of the part that is gone; nil = nothing is drawn there.
  let track: Color?
  var ends: EdgeEnds = .one

  var body: some View {
    let style = StrokeStyle(lineWidth: screen.c(thickness), lineCap: .round, lineJoin: .round)
    let share = CGFloat(min(1, max(0, left)))
    let from: CGFloat = ends == .both ? (1 - share) / 2 : 0
    ZStack {
      if let track {
        EdgePath(top: screen.top).stroke(track, style: style)
      }
      EdgePath(top: screen.top)
        .trim(from: from, to: from + share)
        .stroke(color, style: style)
    }
    .frame(width: screen.width, height: screen.height)
    .offset(y: -screen.top)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
