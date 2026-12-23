import SwiftUI

/// One page for all messages: "Not saved", "Start a workout on your phone", the locked page and the others.
struct MessagePage: View {
  let face: MessageFace
  var onOK: () -> Void = {}
  @Environment(\.isLuminanceReduced) private var dim

  var body: some View {
    let paint = Paint(dim: dim)
    Stage { screen in
      if face.list.isEmpty {
        page(screen, paint).frame(width: screen.width, height: screen.room)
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
    let blocks = face.blocks.enumerated().map { index, text in
      Words(
        "text\(index + 1)", text, size: screen.c(15), weight: paint.weight(.medium), color: paint.grey, room: room,
        lines: face.blocks.count > 1 ? 2 : 5)
    }
    let textLines = blocks.reduce(0) { $0 + $1.fit.lines.count }
    return VStack(spacing: 0) {
      if face.symbol != .none && textLines <= 3 {
        Mark(
          tag: "symbol", name: face.symbol.rawValue, size: screen.c(26),
          color: face.symbol == .check ? paint.accent : paint.grey
        )
        .frame(height: screen.c(26))
        Gap(screen.c(4))
      }
      Words(
        "title", face.title, size: screen.c(19), weight: paint.weight(.extrabold), color: paint.ink, room: room,
        lines: 2, leastOfOne: screen.c(15))
      Gap(screen.c(3))
      VStack(spacing: screen.c(3)) {
        ForEach(Array(blocks.enumerated()), id: \.offset) { _, words in words }
      }
      if !face.list.isEmpty {
        Gap(screen.c(6))
        list(screen, paint, room)
      }
      if face.ok {
        Gap(screen.c(6))
        okButton(screen, paint)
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
