import Accessibility
import Foundation
import Observation
import WatchKit

/// Joins the pages to the link (plan apple-watch-screens, design.md section 7): it holds the one `WatchPages`, tells it
/// what Apple says, and says when `WatchRoot` must draw again.
///
/// `face(at:)` is called while SwiftUI draws, and SwiftUI may call it more times than it draws. That does no harm: the
/// second call for the same moment finds the same page and changes nothing, the moment is always the real one and never
/// one to come, and nothing that SwiftUI watches (`change`) changes in it.
@MainActor
@Observable
final class WatchModel {
  static let shared = WatchModel()

  /// A timeline may wake a little before its moment; then its moment counts. Else the old second would stay.
  private static let early: Int64 = 100
  /// So long after a failure the watch's own files are tried again.
  private static let retryMs: Int64 = 2000
  /// A longer rest gets a new plan after this time.
  private static let longestPlan: Int64 = 600_000

  /// Goes up when the page may have changed. The only thing that SwiftUI watches.
  private var change = 0

  /// nil = the watch's own files cannot be read yet.
  @ObservationIgnored private var pages: WatchPages?
  /// Between `left` and `woke`. Kept here too, for pages that are made only after the arm went down.
  @ObservationIgnored private var isArmDown = false
  /// The newest moment that was drawn: the time of a page never goes back by a few ms.
  @ObservationIgnored private var newest: Int64 = 0
  /// The last moment of the plan: when it is drawn, a new plan is needed. nil = nothing changes by itself.
  @ObservationIgnored private var until: Int64?
  /// The gym's colour, and the text of the phone that it was made from.
  @ObservationIgnored private var colour: GymColour?
  @ObservationIgnored private var colourText = ""

  private let clock = SystemLinkClock()

  private init() {}

  // MARK: - What the app and the link tell

  /// One time, when the app starts and after `WatchSession.start`.
  func start() {
    _ = ready()
  }

  /// After each message of the phone, also with no answered set. nil = no message: the session is active now, or the
  /// phone came near or went away. `state`: what the engine held right after the message.
  func heard(_ answered: [AnsweredSet]?, state: PhoneState?) {
    if let pages = ready() {
      pages.phoneNear = WatchSession.shared.isPhoneNear
      if let answered { pages.received(answered, state: state, now: moment()) }
    }
    redraw()
  }

  /// The screen is bright and our app is in front again.
  func woke() {
    isArmDown = false
    if let pages = ready() {
      pages.phoneNear = WatchSession.shared.isPhoneNear
      pages.woke(at: clock.now())
    }
    WatchSession.shared.connected()
    redraw()
  }

  /// The wrist went down, or another app is in front.
  func left() {
    isArmDown = true
    pages?.leaveScreen(now: moment())
    redraw()
  }

  // MARK: - The page

  /// The page for this tick of the timeline.
  func face(at date: Date, dim: Bool) -> WatchFace {
    _ = change
    guard let pages else { return Self.notReady }
    let face = pages.page(now: moment(date))
    return dim ? Self.withoutSaved(face) : face
  }

  /// The gym's colour for the page; nil = our orange. It is made anew only when the phone sent another text.
  func gym() -> GymColour? {
    _ = change
    let text = pages?.accent ?? ""
    if text != colourText {
      colourText = text
      colour = GymColour(hex: text)
    }
    return colour
  }

  /// When the page is drawn: now, and then the moments up to the next change that comes by itself. No moment after now
  /// = nothing runs. Bright: a rest each second, in step with its end; the effort question and "Rest over" four times a
  /// second. Dim: the full minutes of a rest, its end and 5 seconds after it.
  func moments(dim: Bool) -> [Date] {
    _ = change
    let now = moment()
    until = nil
    guard let pages else {
      if dim { return Self.dates([now]) }
      until = now + Self.retryMs
      return Self.dates([now, now + Self.retryMs])
    }
    if dim { return Self.dates([now] + pages.dimMoments(now: now)) }

    // The page first: `nextChange` speaks of the page in front.
    let face = pages.page(now: now)
    guard let next = pages.nextChange(now: now) else { return Self.dates([now]) }
    let last = min(next, now + Self.longestPlan)
    until = last

    let beat: Int64
    var tick: Int64
    switch face {
    case .rest(let rest):
      beat = 1000
      tick = rest.endsAt - (LogRules.secondsLeft(now: now, endsAt: rest.endsAt) - 1) * 1000
    case .effort, .restOver:
      beat = 250
      tick = now + beat
    default:
      return Self.dates([now, last])
    }
    var all = [now]
    while tick < last {
      all.append(tick)
      tick += beat
    }
    return Self.dates(all + [last])
  }

  /// The dim screen draws so seldom that "Saved" would stay in the place of the name for up to a minute.
  private static func withoutSaved(_ face: WatchFace) -> WatchFace {
    switch face {
    case .rest(var rest):
      rest.pill = .none
      return .rest(rest)
    case .set(var set):
      set.saved = nil
      return .set(set)
    default:
      return face
    }
  }

  /// A tick was drawn. A screen reader hears its new words one time. The last tick of a plan asks for the next plan.
  func drew(at date: Date) {
    if let words = pages?.takeSpoken() { AccessibilityNotification.Announcement(AttributedString(words)).post() }
    guard let until, moment(date) >= until else { return }
    if pages == nil { _ = ready() }
    redraw()
  }

  // MARK: - The taps and the crown

  func tapWeight() { act { $0.tapWeight() } }

  func tapReps() { act { $0.tapReps() } }

  /// True = a number on the page changed, so he feels one click.
  func turn(_ steps: Int) -> Bool {
    guard let pages, pages.crown(steps: steps, now: moment()) else { return false }
    redraw()
    return true
  }

  /// `face` is the page that he saw at the tap: its row and its numbers are saved, whatever came since.
  func done(_ face: SetFace) {
    let shown = ShownSet(workout: face.workout, row: face.row, unit: face.unit)
    let now = moment()
    act { $0.done(shown: shown, w: face.w, r: face.r, now: now) }
  }

  /// nil = Skip.
  func effort(_ rpe: Double?) { act { $0.effort(rpe) } }

  func minus15() {
    let now = moment()
    act { $0.minus15(now: now) }
  }

  func plus15() {
    let now = moment()
    act { $0.plus15(now: now) }
  }

  func endRest() {
    let now = moment()
    act { $0.endRest(now: now) }
  }

  func ok() { act { $0.ok() } }

  private func act(_ work: (WatchPages) -> Void) {
    guard let pages else { return }
    work(pages)
    redraw()
  }

  // MARK: - Inside

  private func redraw() { change += 1 }

  /// Made one time, with the engine and the folder of `WatchSession`. It fails while the watch gives no id of this
  /// device or its files are still locked, just after a restart; it is tried again at each call.
  private func ready() -> WatchPages? {
    if let pages { return pages }
    let session = WatchSession.shared
    session.take(device: WKInterfaceDevice.current().identifierForVendor?.uuidString)
    guard let own = try? session.own() else { return nil }
    guard
      let made = try? WatchPages(engine: own.engine, storage: own.storage, clock: clock, isAsleep: isArmDown)
    else { return nil }
    made.phoneNear = session.isPhoneNear
    pages = made
    // A message that came before the files could be read was not used. Apple still has the newest one.
    session.readStored()
    return made
  }

  /// The real time; or the moment of this tick, when the timeline woke a little before it.
  private func moment(_ date: Date? = nil) -> Int64 {
    var now = clock.now()
    let tick = date.map { Int64(($0.timeIntervalSince1970 * 1000).rounded()) } ?? 0
    for other in [tick, newest] where other > now && other - now <= Self.early { now = other }
    newest = now
    return now
  }

  private static func dates(_ moments: [Int64]) -> [Date] {
    moments.map { Date(timeIntervalSince1970: Double($0) / 1000) }
  }

  /// Without its files the watch can use no message and keep no set, so for him the phone is not connected.
  private static let notReady = WatchFace.message(
    MessageFace(
      symbol: .phoneOff, title: WatchWords.phoneNotConnected, blocks: [WatchWords.keepPhoneNear], list: [], ok: false))
}
