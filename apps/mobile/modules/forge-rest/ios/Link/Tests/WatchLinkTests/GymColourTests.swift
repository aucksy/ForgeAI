import Foundation
import XCTest

@testable import WatchLink

/// The cases of BrandColourTest.kt of the Wear OS app, and the table of design.md section 4 (plan
/// apple-watch-phone-silent). "Guard" = green before the code too.
final class GymColourTests: XCTestCase {
  private let orange: UInt32 = 0xF26B2A
  private let navy: UInt32 = 0x1E3A8A
  private let green: UInt32 = 0x16A34A

  private func channels(_ rgb: UInt32) -> [Int] {
    [Int((rgb >> 16) & 0xFF), Int((rgb >> 8) & 0xFF), Int(rgb & 0xFF)]
  }

  func testParse() {
    XCTAssertEqual(GymColour.parse("#1E3A8A"), navy)
    XCTAssertEqual(GymColour.parse("1e3a8a"), navy)
    XCTAssertEqual(GymColour.parse("  #1E3A8A "), navy)
  }

  // Guard.
  func testATextThatIsNoColour() {
    for text in ["", " ", "red", "#abc", "#12345G", "#1234567", "+12345", "-1E3A8", "rgb(1,2,3)"] {
      XCTAssertNil(GymColour.parse(text), text)
      XCTAssertNil(GymColour(hex: text), text)
    }
  }

  func testContrastOnBlack() {
    XCTAssertEqual(GymColour.contrastOnBlack(0xFFFFFF), 21.0, accuracy: 0.01)
    XCTAssertEqual(GymColour.contrastOnBlack(0x000000), 1.0, accuracy: 0.01)
    XCTAssertGreaterThan(GymColour.contrastOnBlack(orange), 6.0)
  }

  // Guard.
  func testAReadableColourStays() {
    XCTAssertEqual(GymColour.readable(orange), orange)
    XCTAssertEqual(GymColour.readable(green), green)
  }

  func testNavyKeepsItsHueAndIsOnlyAsLightAsItNeeds() {
    let out = GymColour.readable(navy)
    XCTAssertGreaterThanOrEqual(GymColour.contrastOnBlack(out), 4.5)
    let was = GymColour.toHsl(navy)
    let new = GymColour.toHsl(out)
    XCTAssertEqual(new.h, was.h, accuracy: 0.02)
    XCTAssertGreaterThan(new.s, 0.3)
    XCTAssertGreaterThan(new.l, was.l)
    XCTAssertLessThan(GymColour.contrastOnBlack(GymColour.fromHsl(new.h, new.s, new.l - 0.02)), 4.5)
  }

  func testToHslAndBackWithinOne() {
    for colour: UInt32 in [orange, navy, green, 0xFFFFFF, 0x808080] {
      let hsl = GymColour.toHsl(colour)
      let back = GymColour.fromHsl(hsl.h, hsl.s, hsl.l)
      for (a, b) in zip(channels(colour), channels(back)) { XCTAssertLessThanOrEqual(abs(a - b), 1) }
    }
  }

  func testTimesRoundsDown() {
    XCTAssertEqual(GymColour.times(0xFFFFFF, 0.77), 0xC4C4C4)
    XCTAssertEqual(GymColour.times(0x010203, 0.77), 0x000102)
  }

  func testTheTableOfThePlan() {
    let table: [(hex: String, bright: UInt32, dim: UInt32, picked: UInt32)] = [
      ("#0A1F44", 0x3473E1, 0x3B72D2, 0x081224),
      ("#1E3A8A", 0x4B6FD8, 0x5773C5, 0x0C1223),
      ("#1DB954", 0x1DB954, 0x168E40, 0x051E0D),
      ("#986C52", 0x986C52, 0x966B51, 0x18110D),
      ("#B00020", 0xED002B, 0xEE002B, 0x260007),
      ("#000000", 0xFFFFFF, 0xC4C4C4, 0x292929),
      ("#FFFFFF", 0xFFFFFF, 0xC4C4C4, 0x292929),
      ("#808080", 0xFFFFFF, 0xC4C4C4, 0x292929),
      ("#101214", 0xFFFFFF, 0xC4C4C4, 0x292929),
    ]
    for line in table {
      let gym = GymColour(hex: line.hex)
      XCTAssertEqual(gym?.bright, line.bright, line.hex)
      XCTAssertEqual(gym?.dim, line.dim, line.hex)
      XCTAssertEqual(gym?.picked, line.picked, line.hex)
    }
  }

  func testTwoHundredColoursCanBeRead() throws {
    for index: UInt32 in 0..<200 {
      let digits = String((index * 82_373 + 4_099) % 0x100_0000, radix: 16)
      let hex = "#" + String(repeating: "0", count: 6 - digits.count) + digits
      let gym = try XCTUnwrap(GymColour(hex: hex), hex)
      XCTAssertGreaterThanOrEqual(GymColour.contrastOnBlack(gym.bright), 4.5, hex)
      XCTAssertGreaterThanOrEqual(GymColour.contrastOnBlack(gym.dim), 4.5, hex)
    }
  }
}
