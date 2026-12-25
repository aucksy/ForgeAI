import Foundation

/// The gym's colour on the watch, the twin of BrandColour.kt of the Wear OS app (plan apple-watch-phone-silent, design.md
/// section 4). Colours are `0xRRGGBB`.
struct GymColour: Equatable, Sendable {
  /// The least contrast on the black screen: WCAG AA for plain text.
  static let leastContrast: Double = 4.5
  /// The dim page has this share of the bright colour.
  static let dimShare: Float = 0.77
  /// The ground of the picked box has this share of it.
  static let pickedShare: Float = 0.16
  /// Channels less than this apart are a grey, and a grey Done reads as one that cannot be tapped.
  static let greyRange: UInt32 = 40
  private static let white: UInt32 = 0xFFFFFF

  /// The colour on the bright page.
  let bright: UInt32
  /// The colour on the dim page.
  let dim: UInt32
  /// The ground of the picked box.
  let picked: UInt32

  /// nil = no colour, or a text that is none: the pages stay orange.
  init?(hex: String) {
    guard let sent = Self.parse(hex) else { return nil }
    let light = Self.readable(sent)
    let shown = Self.isGrey(light) ? Self.white : light
    bright = shown
    dim = Self.readable(Self.times(shown, Self.dimShare))
    picked = Self.each(shown) { (Float($0) * Self.pickedShare).rounded() }
  }

  /// "#RRGGBB" or "RRGGBB"; spaces around it do not count.
  static func parse(_ hex: String) -> UInt32? {
    let text = hex.trimmingCharacters(in: .whitespacesAndNewlines)
    let digits = text.hasPrefix("#") ? String(text.dropFirst()) : text
    // Each one by itself: `UInt32("+12345", radix: 16)` is a number too.
    guard digits.count == 6, digits.allSatisfy({ $0.isASCII && $0.isHexDigit }) else { return nil }
    return UInt32(digits, radix: 16)
  }

  static func contrastOnBlack(_ rgb: UInt32) -> Double {
    let (red, green, blue) = channels(rgb)
    let luminance = 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue)
    return (luminance + 0.05) / 0.05
  }

  /// The colour made light enough to read on black: its hue stays, so a navy gym stays blue.
  static func readable(_ rgb: UInt32) -> UInt32 {
    if contrastOnBlack(rgb) >= leastContrast { return rgb }
    let hsl = toHsl(rgb)
    var light = hsl.l
    while light < 1 {
      light = min(1, light + 0.01)
      let lighter = fromHsl(hsl.h, hsl.s, light)
      if contrastOnBlack(lighter) >= leastContrast { return lighter }
    }
    return white
  }

  /// Each channel times `share`, rounded down.
  static func times(_ rgb: UInt32, _ share: Float) -> UInt32 {
    each(rgb) { (Float($0) * share).rounded(.down) }
  }

  static func toHsl(_ rgb: UInt32) -> (h: Float, s: Float, l: Float) {
    let (red, green, blue) = channels(rgb)
    let r = Float(red) / 255
    let g = Float(green) / 255
    let b = Float(blue) / 255
    let most = max(r, g, b)
    let least = min(r, g, b)
    let l = (most + least) / 2
    if most == least { return (h: 0, s: 0, l: l) }
    let range = most - least
    let s = l > 0.5 ? range / (2 - most - least) : range / (most + least)
    let sixth: Float
    if most == r {
      sixth = (g - b) / range + (g < b ? 6 : 0)
    } else if most == g {
      sixth = (b - r) / range + 2
    } else {
      sixth = (r - g) / range + 4
    }
    return (h: sixth / 6, s: s, l: l)
  }

  static func fromHsl(_ h: Float, _ s: Float, _ l: Float) -> UInt32 {
    if s == 0 { return join(l * 255, l * 255, l * 255) }
    let q: Float = l < 0.5 ? l * (1 + s) : l + s - l * s
    let p: Float = 2 * l - q
    let third: Float = 1 / 3
    let red = hue(p, q, h + third)
    let green = hue(p, q, h)
    let blue = hue(p, q, h - third)
    return join(red * 255, green * 255, blue * 255)
  }

  // MARK: - Small things

  private static func hue(_ p: Float, _ q: Float, _ turn: Float) -> Float {
    var t = turn
    if t < 0 { t += 1 }
    if t > 1 { t -= 1 }
    let range = q - p
    let twoThirds: Float = 2 / 3
    if t < 1 / 6 { return p + range * 6 * t }
    if t < 1 / 2 { return q }
    if t < twoThirds { return p + range * (twoThirds - t) * 6 }
    return p
  }

  /// The light of one channel, 0 to 1 (WCAG).
  private static func linear(_ channel: UInt32) -> Double {
    let c = Double(channel) / 255
    if c <= 0.03928 { return c / 12.92 }
    return pow((c + 0.055) / 1.055, 2.4)
  }

  private static func isGrey(_ rgb: UInt32) -> Bool {
    let (red, green, blue) = channels(rgb)
    return max(red, green, blue) - min(red, green, blue) < greyRange
  }

  private static func channels(_ rgb: UInt32) -> (UInt32, UInt32, UInt32) {
    ((rgb >> 16) & 0xFF, (rgb >> 8) & 0xFF, rgb & 0xFF)
  }

  private static func each(_ rgb: UInt32, _ change: (UInt32) -> Float) -> UInt32 {
    let (red, green, blue) = channels(rgb)
    return join(change(red), change(green), change(blue))
  }

  /// Three channels, 0 to 255, each to its nearest number.
  private static func join(_ red: Float, _ green: Float, _ blue: Float) -> UInt32 {
    func whole(_ value: Float) -> UInt32 { UInt32(min(255, max(0, value.rounded()))) }
    return (whole(red) << 16) | (whole(green) << 8) | whole(blue)
  }
}
