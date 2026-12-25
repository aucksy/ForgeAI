import Foundation

/// The gym's colour on the watch, the twin of BrandColour.kt of the Wear OS app (plan apple-watch-phone-silent, design.md
/// section 4). Colours are `0xRRGGBB`.
struct GymColour: Equatable, Sendable {
  /// The colour on the bright page.
  let bright: UInt32
  /// The colour on the dim page.
  let dim: UInt32
  /// The ground of the picked box.
  let picked: UInt32

  /// nil = no colour, or a text that is none: the pages stay orange.
  init?(hex: String) { return nil }

  /// "#RRGGBB" or "RRGGBB"; spaces around it do not count.
  static func parse(_ hex: String) -> UInt32? { nil }

  static func contrastOnBlack(_ rgb: UInt32) -> Double { 1 }

  static func readable(_ rgb: UInt32) -> UInt32 { rgb }

  static func times(_ rgb: UInt32, _ share: Float) -> UInt32 { rgb }

  static func toHsl(_ rgb: UInt32) -> (h: Float, s: Float, l: Float) { (h: 0, s: 0, l: 0) }

  static func fromHsl(_ h: Float, _ s: Float, _ l: Float) -> UInt32 { 0 }
}
