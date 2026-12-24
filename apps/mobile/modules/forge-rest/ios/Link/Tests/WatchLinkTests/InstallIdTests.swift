import Foundation
import XCTest

@testable import WatchLink

final class InstallIdTests: XCTestCase {
  // Red when: the id is not saved, so every start would look like a new install.
  func testTheIdStaysOverARestart() throws {
    let disk = MemoryStorage()
    let first = try InstallId.current(storage: disk, device: "phone A")
    XCTAssertFalse(first.isEmpty)
    XCTAssertEqual(try InstallId.current(storage: disk, device: "phone A"), first)
  }

  // Scenario: reinstall or a new phone. Red when: a file copied from another phone keeps the old phone's id.
  func testACopiedFileOnAnotherPhoneGetsANewId() throws {
    let disk = MemoryStorage()
    let old = try InstallId.current(storage: disk, device: "phone A")
    let new = try InstallId.current(storage: disk, device: "phone B")
    XCTAssertNotEqual(new, old)
    XCTAssertEqual(try InstallId.current(storage: disk, device: "phone B"), new)
  }

  // Red when: "Erase or start over" keeps the old id.
  func testRenewGivesAnotherIdThatStays() throws {
    let disk = MemoryStorage()
    let old = try InstallId.current(storage: disk, device: "phone A")
    let new = try InstallId.renew(storage: disk, device: "phone A")
    XCTAssertNotEqual(new, old)
    XCTAssertEqual(try InstallId.current(storage: disk, device: "phone A"), new)
  }

  // Red when: an id that is not on the disk is used.
  func testAFullDiskGivesNoId() {
    let disk = MemoryStorage()
    disk.isFull = true
    XCTAssertThrowsError(try InstallId.current(storage: disk, device: "phone A"))
  }
}
