import SwiftUI

/// One page for all messages: "Not saved", "Start a workout on your phone", the locked page and the others.
struct MessagePage: View {
  let face: MessageFace
  var onOK: () -> Void = {}
  var onLink: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim
  @Environment(\.gymColour) private var gym

  var body: some View {
    let paint = Paint(dim: dim, gym: gym)
    Stage { screen in
      if face.list.isEmpty {
        page(screen, paint).underClock(screen)
      } else {
        // More sets on one page: it scrolls with the crown.
        ScrollView {
          page(screen, paint)
            .padding(.vertical, screen.c(Look.bottom))
            .frame(width: screen.width)
            .frame(minHeight: screen.room)
        }
        .frame(width: screen.width, height: screen.room)
      }
      if let heart = face.heart {
        TopHeart(heart: heart, screen: screen, paint: paint)
      }
    }
  }

  private func page(_ screen: Screen, _ paint: Paint) -> some View {
    let room = screen.width - screen.c(2 * Look.sideMessage)
    // One size on all these pages: a long text takes more lines, never smaller letters.
    let textSize = max(screen.c(15), Look.smallest)
    let blocks = face.blocks.enumerated().map { index, text in
      Words(
        "text\(index + 1)", text, size: textSize, weight: paint.weight(.medium), color: paint.grey, room: room,
        lines: 5, least: textSize)
    }
    let textLines = blocks.reduce(0) { $0 + $1.fit.lines.count }
    let title = Words(
      "title", face.title, size: screen.c(19), weight: paint.weight(.extrabold), color: paint.ink, room: room,
      lines: 2, leastOfOne: screen.c(15))
    let link = linkWords(screen, paint, room)
    let linkHeight = screen.c(link.fit.lines.count > 1 ? 44 : 40)
    let textHeight = blocks.reduce(title.height) { $0 + screen.c(3) + $1.height }
    // More air over a button than between two lines of text.
    let air = screen.c(10)
    // The symbol goes when the page has no room for it.
    let withLink = face.link.isEmpty ? 0 : air + linkHeight
    let withOK = face.ok ? air + screen.c(40) : 0
    let needed = screen.c(30) + textHeight + withLink + withOK + 2 * screen.c(Look.bottom)
    let symbolFits = needed <= screen.room - screen.clockEnd / 2 + 0.01
    return VStack(spacing: 0) {
      // A page with a list scrolls: without the symbol he sees one more set at once.
      if face.symbol != .none && textLines <= 3 && symbolFits && face.list.isEmpty {
        Mark(
          tag: "symbol", name: face.symbol.rawValue, size: screen.c(26),
          color: face.symbol == .check ? paint.accent : paint.grey
        )
        .frame(height: screen.c(26))
        Gap(screen.c(4))
      }
      title
      Gap(screen.c(3))
      VStack(spacing: screen.c(3)) {
        ForEach(Array(blocks.enumerated()), id: \.offset) { _, words in words }
      }
      if !face.link.isEmpty {
        Gap(air)
        linkButton(link, screen, paint, height: linkHeight)
      }
      if !face.list.isEmpty {
        Gap(screen.c(6))
        list(screen, paint, room)
      }
      if face.ok {
        Gap(air)
        okButton(screen, paint)
      }
    }
  }

  /// The words of the link: one line down to the smallest size, else two lines.
  private func linkWords(_ screen: Screen, _ paint: Paint, _ room: CGFloat) -> Words {
    Words(
      "link", face.link, size: screen.c(14), weight: paint.weight(.bold), color: paint.ink,
      room: room - screen.c(Self.linkSides), lines: 2, inside: "linkBox")
  }

  /// The space left and right of the words in the link's button, together, in c.
  private static let linkSides: CGFloat = 28

  /// A dark button like "OK", as wide as its words.
  private func linkButton(_ words: Words, _ screen: Screen, _ paint: Paint, height: CGFloat) -> some View {
    Tap(face.link, action: onLink) {
      ZStack {
        Plate(
          tag: "linkBox", width: words.fit.width + screen.c(Self.linkSides), height: height, corner: screen.c(20),
          fill: paint.buttonFill, line: paint.buttonLine, lineWidth: screen.c(1))
        words
      }
    }
  }

  private func list(_ screen: Screen, _ paint: Paint, _ room: CGFloat) -> some View {
    VStack(spacing: screen.c(3)) {
      ForEach(Array(face.list.enumerated()), id: \.offset) { index, text in
        Words(
          "set\(index + 1)", text, size: screen.c(13), weight: paint.weight(.medium), color: paint.ink, room: room,
          lines: 2)
      }
    }
  }

  private func okButton(_ screen: Screen, _ paint: Paint) -> some View {
    Tap(WatchWords.ok, action: onOK) {
      ZStack {
        Plate(
          tag: "okBox", width: screen.c(100), height: screen.c(40), corner: screen.c(20), fill: paint.buttonFill,
          line: paint.buttonLine, lineWidth: screen.c(1))
        Words(
          "ok", WatchWords.ok, size: screen.c(16), weight: paint.weight(.bold), color: paint.ink, room: screen.c(80),
          inside: "okBox")
      }
    }
  }
}
