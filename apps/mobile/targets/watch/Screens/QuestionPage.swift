import SwiftUI

/// "Heart rate and steps", before Apple asks: two texts and one button that goes on to Apple's own page. It never
/// scrolls.
struct QuestionPage: View {
  let face: QuestionFace
  var onYes: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    let paint = Paint(dim: dim, gym: gym)
    Stage { screen in
      QuestionBody(face: face, screen: screen, paint: paint, onYes: onYes)
    }
  }
}

private struct QuestionBody: View {
  let face: QuestionFace
  let screen: Screen
  let paint: Paint
  let onYes: () -> Void

  private var room: CGFloat { screen.width - screen.c(2 * Look.sideMessage) }

  var body: some View {
    let look = self.look
    VStack(spacing: 0) {
      Gap(look.above)
      look.title
      Gap(screen.c(look.step.gaps.title))
      look.text
      Gap(screen.c(look.step.gaps.text))
      look.small
      Gap(screen.c(look.step.gaps.button))
      button(height: screen.c(look.step.button))
    }
    .underClock(screen, alignment: .top)
  }

  // MARK: Which sizes fit

  /// All in c. `bottom` = at least this much stays free under the button.
  private struct Step {
    var gaps: (title: CGFloat, text: CGFloat, button: CGFloat)
    var button: CGFloat
    var bottom: CGFloat
  }

  private struct Sizes {
    var title: Words
    var text: Words
    var small: Words
    var step: Step
    /// The free room over the title, in points.
    var above: CGFloat
    var fits: Bool
  }

  /// First the texts get smaller, both together, from 15 down to the smallest size. Then the gaps, then the button,
  /// then the bottom margin with the title (down to 15): only the 40 mm watch needs these.
  private var look: Sizes {
    let wide = Step(gaps: (title: 4, text: 8, button: 10), button: 40, bottom: Look.bottom)
    let near = Step(gaps: (title: 2, text: 3, button: 6), button: 40, bottom: Look.bottom)
    let low = Step(gaps: near.gaps, button: 36, bottom: Look.bottom)
    let last = Step(gaps: near.gaps, button: 36, bottom: 6)
    let titleSize = screen.c(19)

    var size = max(screen.c(15), Look.smallest)
    while true {
      let found = sizes(wide, title: titleSize, text: size)
      if found.fits { return found }
      if size <= Look.smallest { break }
      size = max(Look.smallest, size - 0.5)
    }
    for step in [near, low] {
      let found = sizes(step, title: titleSize, text: Look.smallest)
      if found.fits { return found }
    }
    let leastTitle = max(screen.c(15), Look.smallest)
    var title = titleSize
    while true {
      let found = sizes(last, title: title, text: Look.smallest)
      if found.fits || title <= leastTitle { return found }
      title = max(leastTitle, title - 0.5)
    }
  }

  private func sizes(_ step: Step, title titleSize: CGFloat, text textSize: CGFloat) -> Sizes {
    let title = Words(
      "title", face.title, size: titleSize, weight: paint.weight(.extrabold), color: paint.ink, room: room,
      leastOfOne: screen.c(15))
    let text = words("text", face.text, size: textSize)
    let small = words("small", face.small, size: textSize)
    let gaps = screen.c(step.gaps.title + step.gaps.text + step.gaps.button)
    let free = screen.room - title.height - text.height - small.height - gaps - screen.c(step.button)
    // The sizes come from the height under the band; the place is the middle from the digits of the clock down.
    let above = max(0, (free - screen.clockEnd) / 2)
    let fits = free + 0.01 >= screen.c(step.bottom) && !title.fit.cut && !text.fit.cut && !small.fit.cut
    return Sizes(title: title, text: text, small: small, step: step, above: above, fits: fits)
  }

  private func words(_ tag: String, _ text: String, size: CGFloat) -> Words {
    Words(
      tag, text, size: size, weight: paint.weight(.medium), color: paint.grey, room: room, lines: 5, least: size)
  }

  // MARK: The button

  private func button(height: CGFloat) -> some View {
    Tap(face.yes, action: onYes) {
      ZStack {
        Plate(
          tag: "yesBox", width: screen.c(176), height: height, corner: min(screen.c(20), height / 2),
          fill: paint.doneFill, line: paint.buttonLine, lineWidth: screen.c(1))
        Words(
          "yes", face.yes, size: screen.c(16), weight: paint.weight(.bold), color: paint.dim ? paint.ink : .black,
          room: screen.c(156), inside: "yesBox")
      }
    }
  }
}
