import SwiftUI

// The rows of a page (design.md section 4b, round 3). A line of words has empty height over and under its letters, and
// the eye sees only the letters. So the gaps count from letters to letters, and the free height of the page stands in
// two equal parts over the first row and under the last one. All sizes here are real points.

/// The part of a row that the eye sees.
struct Ink: Equatable, Sendable {
  /// From the top of the view down to its letters.
  var above: CGFloat = 0
  var high: CGFloat = 0
  /// To the row over it; the first row has none.
  var gap: CGFloat = 0

  /// Of the font: the height of "H", and half of the part of a "p" that goes under the line.
  static let capital: CGFloat = 0.72
  static let halfTail: CGFloat = 0.12
  /// From the middle of a line down to the line on which its letters stand.
  static let baseUnderMiddle: CGFloat = 0.383
}

struct InkKey: LayoutValueKey {
  static let defaultValue = Ink()
}

extension Words {
  /// `tail`: letters like "p" and "g" count for half of their depth. A title and a name do not count them.
  func ink(gap: CGFloat = 0, tail: Bool = true) -> Ink {
    let row = fit.size * line
    let above = row / 2 + fit.size * (Ink.baseUnderMiddle - Ink.capital)
    let more = row * CGFloat(fit.lines.count - 1)
    return Ink(above: above, high: fit.size * (Ink.capital + (tail ? Ink.halfTail : 0)) + more, gap: gap)
  }

  /// This text as a row of an `InkColumn`.
  func inkRow(gap: CGFloat = 0, tail: Bool = true) -> some View {
    layoutValue(key: InkKey.self, value: ink(gap: gap, tail: tail))
  }
}

extension View {
  /// A box, a button or a line of more parts as a row of an `InkColumn`.
  func inkRow(_ ink: Ink) -> some View { layoutValue(key: InkKey.self, value: ink) }

  func inkRow(high: CGFloat, gap: CGFloat) -> some View {
    layoutValue(key: InkKey.self, value: Ink(above: 0, high: high, gap: gap))
  }
}

/// Puts its rows under each other, all in the middle of the width.
struct InkColumn: Layout {
  /// The free height begins here (the lower end of the digits of Apple's clock) and ends here, both from the top of the
  /// stage.
  let from: CGFloat
  let to: CGFloat
  /// The page stands this much higher than the middle: large words at the bottom look lower than they are.
  var lift: CGFloat = 0

  /// `edgeLine`: the thickness of the edge line in c, 0 = no line. The page then ends in the middle between the inner
  /// side of the line and the edge of the glass.
  init(_ screen: Screen, edgeLine: CGFloat = 0, lift: CGFloat = 0) {
    from = screen.clockEnd
    to = screen.room - (edgeLine > 0 ? screen.c(EdgeShape.inset + edgeLine / 2) / 2 : 0)
    self.lift = lift
  }

  /// In the middle of the whole glass: for a page with nothing at the top left. There the eye does not see the line of
  /// the clock as the upper end, and words in the middle under the clock look too low.
  init(wholeGlass screen: Screen) {
    from = -screen.top
    to = screen.room
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    proposal.replacingUnspecifiedDimensions()
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let rows = subviews.map { $0[InkKey.self] }
    let used = rows.reduce(CGFloat(0)) { $0 + $1.high + $1.gap } - (rows.first?.gap ?? 0)
    var top = bounds.minY + from + (to - from - used) / 2 - lift
    for (index, view) in subviews.enumerated() {
      let row = rows[index]
      if index > 0 { top += row.gap }
      view.place(
        at: CGPoint(x: bounds.midX, y: top - row.above), anchor: .top,
        proposal: ProposedViewSize(width: bounds.width, height: nil))
      top += row.high
    }
  }
}
