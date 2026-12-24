import SwiftUI

/// Where the edge line stands: its middle from the edge in c, and its corner as a share of the width.
enum EdgeShape {
  static let inset: CGFloat = 4.5
  static let corner: CGFloat = 0.26
}

/// How much room the edge line leaves near the bottom, where it goes round the corner. Heights count up from the
/// bottom edge of the glass; `thickness` is in c.
extension Screen {
  private var edgeCorner: CGFloat { width * EdgeShape.corner }
  private var edgeCornerMiddle: CGFloat { c(EdgeShape.inset) + edgeCorner }

  /// The inner side of the line at this height, counted from the left (or the right) edge of the glass.
  func edgeInner(at height: CGFloat, thickness: CGFloat) -> CGFloat {
    let radius = edgeCorner - c(thickness / 2)
    let down = max(0, edgeCornerMiddle - height)
    return edgeCornerMiddle - sqrt(max(0, radius * radius - down * down))
  }

  /// The lowest height at which the inner side of the line is not further in than `side`.
  func edgeHeight(clearOf side: CGFloat, thickness: CGFloat) -> CGFloat {
    let radius = edgeCorner - c(thickness / 2)
    let across = max(0, edgeCornerMiddle - side)
    return edgeCornerMiddle - sqrt(max(0, radius * radius - across * across))
  }
}

/// The path of the edge line on the whole glass: from the right edge, a little under Apple's clock, down, along the
/// bottom, up the left side, to the middle of the top edge. It stays open at the top right, where the clock is.
struct EdgePath: Shape {
  let top: CGFloat

  func path(in rect: CGRect) -> Path {
    let c = rect.width / 208
    let inset = EdgeShape.inset * c
    let left = rect.minX + inset
    let right = rect.maxX - inset
    let upper = rect.minY + inset
    let lower = rect.maxY - inset
    let corner = EdgeShape.corner * rect.width

    var path = Path()
    path.move(to: CGPoint(x: right, y: rect.minY + top + 6 * c))
    path.addLine(to: CGPoint(x: right, y: lower - corner))
    path.addArc(
      tangent1End: CGPoint(x: right, y: lower), tangent2End: CGPoint(x: right - corner, y: lower), radius: corner)
    path.addLine(to: CGPoint(x: left + corner, y: lower))
    path.addArc(
      tangent1End: CGPoint(x: left, y: lower), tangent2End: CGPoint(x: left, y: lower - corner), radius: corner)
    path.addLine(to: CGPoint(x: left, y: upper + corner))
    path.addArc(
      tangent1End: CGPoint(x: left, y: upper), tangent2End: CGPoint(x: left + corner, y: upper), radius: corner)
    path.addLine(to: CGPoint(x: rect.midX, y: upper))
    return path
  }
}

/// The line that shows how much time is left. It gets shorter toward its start, at the top right.
struct EdgeLine: View {
  let screen: Screen
  /// 1 = all the time is left, 0 = none.
  let left: Double
  /// In c.
  let thickness: CGFloat
  let color: Color
  /// The colour of the part that is gone; nil = nothing is drawn there.
  let track: Color?

  var body: some View {
    let style = StrokeStyle(lineWidth: screen.c(thickness), lineCap: .round, lineJoin: .round)
    ZStack {
      if let track {
        EdgePath(top: screen.top).stroke(track, style: style)
      }
      EdgePath(top: screen.top)
        .trim(from: 0, to: CGFloat(min(1, max(0, left))))
        .stroke(color, style: style)
    }
    .frame(width: screen.width, height: screen.height)
    .offset(y: -screen.top)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}
