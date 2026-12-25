import SwiftUI

/// "New on your watch": one or two lines, one time after an update.
struct NewsPage: View {
  let face: NewsFace
  var onOK: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    let paint = Paint(dim: dim, gym: gym)
    Stage { screen in
      page(screen, paint).underClock(screen)
    }
  }

  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideMessage)
    let texts = Array(face.lines.prefix(2).enumerated())
    func words(_ index: Int, _ text: String, size: CGFloat, least: CGFloat) -> Words {
      Words(
        "news\(index + 1)", text, size: size, weight: paint.weight(.medium), color: paint.grey, room: room, lines: 3,
        least: least)
    }
    // Both lines have one size: the size of the one that needs the smaller letters.
    let sizes = texts.map { index, text in
      words(index, text, size: screen.c(14), least: Look.smallest).fit.size
    }
    let size = sizes.min() ?? Look.smallest
    return VStack(spacing: 0) {
      Words(
        "title", face.title, size: screen.c(19), weight: paint.weight(.extrabold), color: paint.ink, room: room,
        leastOfOne: screen.c(15))
      Gap(screen.c(5))
      VStack(spacing: screen.c(5)) {
        ForEach(texts, id: \.offset) { index, text in
          words(index, text, size: size, least: size)
        }
      }
      Gap(screen.c(8))
      okButton(screen, paint)
    }
  }

  private func okButton(_ screen: Screen, _ paint: Paint) -> some View {
    Tap(face.ok, action: onOK) {
      ZStack {
        Plate(
          tag: "okBox", width: screen.c(110), height: screen.c(40), corner: screen.c(20), fill: paint.doneFill,
          line: paint.buttonLine, lineWidth: screen.c(1))
        Words(
          "ok", face.ok, size: screen.c(16), weight: paint.weight(.bold), color: paint.dim ? paint.ink : .black,
          room: screen.c(90), inside: "okBox")
      }
    }
  }
}
