import CoreText
import SwiftUI

// The look of the Apple Watch pages (plan apple-watch-screens, design.md sections 3, 4 and 6): sizes, colours, fonts.
// All sizes are points on a screen 208 wide ("c"); `Screen.c` turns them into points of this watch.

enum Look {
  /// The middle of Apple's clock, as a share of T, measured in run 51500423088: the small watch has it higher.
  static let barCentre: CGFloat = 0.5
  static let barCentreSmall: CGFloat = 0.388

  /// Real points on the watch: Apple's minimum, and the only smaller one, for "Previous workout ..." with numbers that
  /// are too wide also without their unit (`Words.previous`).
  static let smallest: CGFloat = 12
  static let smallestPrevious: CGFloat = 10.5

  /// The message pages, in c. The pages of a set, a rest, "Rest over" and "How hard was it?" hold their own numbers
  /// (design.md section 4b).
  static let bottom: CGFloat = 8
  static let sideMessage: CGFloat = 10

  /// The height of a line, as a share of the text size: large numbers, and all other text.
  static let tight: CGFloat = 1.0
  static let loose: CGFloat = 1.2
}

// MARK: - The screen of this watch

struct Screen: Equatable, Sendable {
  /// The whole glass, in points.
  var width: CGFloat
  var height: CGFloat
  /// T: the height of the band with Apple's clock.
  var top: CGFloat

  func c(_ points: CGFloat) -> CGFloat { points * width / 208 }

  /// Real points, drawn for two watches: `large` for 45 mm and more, `small` for 40 to 44 mm. The other watches keep the
  /// sizes and the gaps of these two; their free height goes over and under the page.
  func pick(_ large: CGFloat, _ small: CGFloat) -> CGFloat { width < 195 ? small : large }

  /// The height under Apple's clock, down to the bottom edge.
  var room: CGFloat { height - top }

  /// The middle of Apple's clock, measured from the line under the band. It is above it, so below 0.
  var clockMiddle: CGFloat { top * (width < 170 ? Look.barCentreSmall : Look.barCentre) - top }

  /// Where the digits of Apple's clock end, measured from the line under the band: at 31.5 on 46 mm and 20.5 on 40 mm
  /// (runs 51534128512 and 51576118822).
  var clockEnd: CGFloat { clockMiddle + 5 }

  /// In points: the width on the line of Apple's clock from `side` (c) up to 8 before the clock. With its widest time
  /// ("20:48") the clock takes 68 c at the right; "11:41" is much narrower, so a picture alone does not show it.
  func roomBeforeClock(from side: CGFloat) -> CGFloat { width - c(68 + side) - 8 }
}

struct ScreenKey: PreferenceKey {
  static let defaultValue = Screen(width: 0, height: 0, top: 0)

  static func reduce(value: inout Screen, nextValue: () -> Screen) {
    let next = nextValue()
    if next.width > 0 { value = next }
  }
}

/// Every page stands on a stage: it fills the glass under Apple's clock and tells the page how large the glass is.
/// The content has its zero point at the left edge, right under the band with the clock.
struct Stage<Content: View>: View {
  let fill: Color
  let content: (Screen) -> Content

  init(fill: Color = .black, @ViewBuilder content: @escaping (Screen) -> Content) {
    self.fill = fill
    self.content = content
  }

  var body: some View {
    GeometryReader { geo in
      let screen = Screen(
        width: geo.size.width,
        height: geo.size.height + geo.safeAreaInsets.top,
        top: geo.safeAreaInsets.top
      )
      ZStack(alignment: .topLeading) {
        content(screen)
      }
      .frame(width: geo.size.width, height: geo.size.height, alignment: .topLeading)
      .preference(key: ScreenKey.self, value: screen)
    }
    .ignoresSafeArea(edges: [.bottom, .horizontal])
    .background(fill.ignoresSafeArea())
  }
}

extension View {
  /// In the free height from the digits of Apple's clock down to the edge of the glass, in the middle. The band of the
  /// clock ends much lower than its digits: a page in the middle under the band has more space over it than under it.
  func underClock(_ screen: Screen, alignment: Alignment = .center) -> some View {
    frame(width: screen.width, height: screen.room - screen.clockEnd, alignment: alignment)
      .offset(y: screen.clockEnd)
  }
}

/// A gap of a fixed height.
struct Gap: View {
  let height: CGFloat

  init(_ height: CGFloat) { self.height = height }

  var body: some View { Color.clear.frame(width: 1, height: height) }
}

// MARK: - Colours

extension Color {
  init(rgb: UInt32) {
    self.init(
      .sRGB,
      red: Double((rgb >> 16) & 0xFF) / 255,
      green: Double((rgb >> 8) & 0xFF) / 255,
      blue: Double(rgb & 0xFF) / 255,
      opacity: 1
    )
  }
}

private struct GymColourKey: EnvironmentKey {
  static let defaultValue: GymColour? = nil
}

extension EnvironmentValues {
  /// The colour of the member's gym; nil = no gym, or a gym with no colour: the pages are orange.
  var gymColour: GymColour? {
    get { self[GymColourKey.self] }
    set { self[GymColourKey.self] = newValue }
  }
}

/// The colours and weights of a page, bright or dim. The dim screen has no fill at all.
struct Paint {
  let dim: Bool
  /// Its colours stand in the place of our orange.
  var gym: GymColour? = nil

  var ink: Color { dim ? Color(rgb: 0xBDBDBD) : .white }
  var grey: Color { dim ? Color(rgb: 0x7A7A7A) : Color(rgb: 0xB0B0B0) }
  var accent: Color { dim ? Color(rgb: gym?.dim ?? 0xB9592C) : Color(rgb: gym?.bright ?? 0xF26B2A) }

  var boxFill: Color { dim ? .clear : Color(rgb: 0x161616) }
  var boxLine: Color { dim ? .clear : Color(rgb: 0x4A4A4A) }
  var pickedFill: Color { dim ? .clear : Color(rgb: gym?.picked ?? 0x2A1A12) }

  /// A round or wide button: filled when bright, only a line when dim.
  var buttonFill: Color { dim ? .clear : Color(rgb: 0x2A2A2A) }
  var buttonLine: Color { dim ? Color(rgb: 0x4A4A4A) : .clear }

  /// The mark on Done, when Done works and when it is grey.
  var doneFill: Color { dim ? .clear : Color(rgb: gym?.bright ?? 0xF26B2A) }
  var doneMark: Color { dim ? Color(rgb: 0x7A7A7A) : .black }
  var greyMark: Color { dim ? Color(rgb: 0x7A7A7A) : Color(rgb: 0x808080) }

  /// The line around the glass: the part that is gone. None on the dim screen.
  var track: Color? { dim ? nil : Color(rgb: 0x242424) }
  var effortLine: Color { Color(rgb: 0x7A7A7A) }

  func weight(_ weight: Weight) -> Weight {
    guard dim else { return weight }
    switch weight {
    case .extrabold, .bold: return .medium
    case .semibold, .medium: return weight
    }
  }

  func nameWeight(_ weight: Weight) -> Weight { dim ? .semibold : weight }
}

// MARK: - Fonts

/// The raw value is the name of the font file.
enum Weight: String, CaseIterable, Sendable {
  case medium = "manrope_medium"
  case semibold = "manrope_semibold"
  case bold = "manrope_bold"
  case extrabold = "manrope_extrabold"
}

/// Manrope, each file loaded by its path: all four files carry the same inner name, so a font asked for by its name
/// would always be the same one.
enum Fonts {
  private static let files: [Weight: CGFont] = {
    var found: [Weight: CGFont] = [:]
    for weight in Weight.allCases {
      let place =
        Bundle.main.url(forResource: weight.rawValue, withExtension: "ttf")
        ?? Bundle.main.url(forResource: weight.rawValue, withExtension: "ttf", subdirectory: "fonts")
      guard let url = place, let data = CGDataProvider(url: url as CFURL), let font = CGFont(data) else { continue }
      found[weight] = font
    }
    return found
  }()

  /// False when a font file is not in the app: then every text counts as cut, so no wrong picture passes.
  static var complete: Bool { files.count == Weight.allCases.count }

  /// `equalWidth`: numbers that all have the same width, for numbers that change.
  static func font(_ weight: Weight, size: CGFloat, equalWidth: Bool = false) -> CTFont {
    guard let file = files[weight] else { return CTFontCreateWithName("Helvetica" as CFString, size, nil) }
    return CTFontCreateWithGraphicsFont(file, size, nil, equalWidth ? equalNumbers : nil)
  }

  private static let equalNumbers: CTFontDescriptor = {
    let feature: [String: Any] = [
      kCTFontOpenTypeFeatureTag as String: "tnum",
      kCTFontOpenTypeFeatureValue as String: 1,
    ]
    let attributes: [String: Any] = [kCTFontFeatureSettingsAttribute as String: [feature]]
    return CTFontDescriptorCreateWithAttributes(attributes as CFDictionary)
  }()

  static func width(_ text: String, _ weight: Weight, size: CGFloat, equalWidth: Bool = false) -> CGFloat {
    let key = NSAttributedString.Key(kCTFontAttributeName as String)
    let words = NSAttributedString(string: text, attributes: [key: font(weight, size: size, equalWidth: equalWidth)])
    let line = CTLineCreateWithAttributedString(words as CFAttributedString)
    return CGFloat(CTLineGetTypographicBounds(line, nil, nil, nil))
  }
}
