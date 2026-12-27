import Foundation

/// Which page the watch shows now, and what each tap does (plan apple-watch-screens, design.md sections 5, 7 and 8).
///
/// It has no clock of its own: the caller asks `page(now:)` again at `nextChange(now:)`, each second of a rest, and
/// after each message. All calls come from one thread (the main actor in the app). What must stay over a restart is in
/// `WatchEngine`, `rest.json` and `tip.json`; the rest of it is only memory.
final class WatchPages {
  static let overMs: Int64 = 5000
  static let savedPageMs: Int64 = 4000
  static let pillMs: Int64 = 2000
  /// A second tap this soon after a page came is the end of a double tap on the page before it.
  static let settleMs: Int64 = 1000
  /// The same for the effort question. Shorter, because it is open for only 4 seconds.
  static let effortSettleMs: Int64 = 500
  /// Two rests that began less than this apart are the same one. No two of the watch's own rests begin closer than 2
  /// seconds, so the two clocks may differ by almost that. The twin of `SAME_REST_MS` in restFromWatch.ts.
  static let sameRestMs: Int64 = 1900
  private static let buttonStep: Int64 = 15_000
  private static let file = "rest.json"
  private static let tipFile = "tip.json"

  /// The phone can be reached now. `WatchSession` sets it.
  var phoneNear = false {
    didSet { silent.near(phoneNear, now: clock.now()) }
  }

  /// What Apple's session gives now. The watch app sets it; it is in no file and in no message.
  var heartNow = HeartNow()
  /// The steps of the day; nil = none. The same.
  var stepsNow: StepsNow?

  private let engine: WatchEngine
  private let storage: any LinkStorage
  private let clock: any LinkClock

  /// The phone's state that the newest `received` handed in, never `engine.state` direct: the engine takes a message on
  /// Apple's queue a moment earlier. A page drawn in between would follow a rest whose answers it has not used yet.
  private var seen: PhoneState?
  private var kept: KeptRest
  /// The numbers of each set that he tapped or turned, until Done.
  private var edits: [RowKey: SetEdit] = [:]
  private var exercise = ExerciseNow()
  private var rowNow: RowKey?
  /// The exercise of the row that stood here before `rowNow`; nil = not known.
  private var cameFrom: String?
  private var asking: Asking?
  private var newest: NewestSet?
  private var mark: SavedMark?
  private var notSaved: NotSaved?
  private var updateSeen = false
  private var openWorkout: Int64?
  private var workoutSavedAt: Int64?
  private var wokeAt: Int64?
  private var front = Front.nothing
  private var frontSince: Int64 = 0
  /// Is the phone in reach, and gives it no answer (plan apple-watch-phone-silent, design.md section 2)?
  private var silent = SilentPhone()
  /// The start of the rest in which the pill already said "Saved on your watch" for a silent phone.
  private var saidIn: Int64?
  /// A screen reader heard the words of this silence.
  private var isSpoken = false
  private var toSpeak: String?
  private var tips: TipCount
  /// Has the rest that began then a row for the steps? Decided when its page is drawn for the first time.
  private var stepsRow: (start: Int64, has: Bool)?
  /// When the iPhone rings, as its newest message with a rest said. The rest leaves its messages a moment before or after
  /// the end; the alert still comes then.
  private var alertAt: Int64?
  /// The start of the newest rest whose end had its answer and no sure buzz of the watch: the iPhone's turn, its alert
  /// was shown, a try, or nobody. Not in `kept.buzzed`, so that the iPhone's alert is never held back for it.
  private var leftToPhone: Int64?
  /// The start of the rest whose alert was held back because the watch buzzes: now it must.
  private var heldBack: Int64?

  /// `isAsleep`: the arm is down already, so `leaveScreen` came before these pages were made.
  init(engine: WatchEngine, storage: any LinkStorage, clock: any LinkClock, isAsleep: Bool = false) throws {
    self.engine = engine
    self.storage = storage
    self.clock = clock
    kept = try storage.load(KeptRest.self, from: Self.file) ?? KeptRest()
    tips = try storage.load(TipCount.self, from: Self.tipFile) ?? TipCount()
    seen = engine.state
    if isAsleep { silent.slept() }
    let now = clock.now()
    // A rest that is over is no rest any more. Its button may still have to reach the phone.
    if let rest = kept.rest, rest.isCut || rest.endsAt <= now { kept.rest = nil }
    sync(now)
    if let button = kept.button {
      engine.askRest(startedAt: button.startedAt, endsAt: button.endsAt, id: button.id, at: button.at)
    }
  }

  // MARK: - The page

  /// The first line of the table in design.md section 7 that is true.
  func page(now: Int64) -> WatchFace {
    sync(now)
    let state = seen
    if let lock = state?.lock {
      show(.message, now)
      let title = WatchWords.trimmed(lock.title)
      return message(.lock, title.isEmpty ? WatchWords.lockTitle : title, WatchWords.lockBlocks(lock.text))
    }
    if let asking {
      show(.effort, now)
      return .effort(
        EffortFace(line: asking.line, left: shareLeft(now - asking.at, of: WatchEngine.effortMs), heart: heart(now)))
    }
    if let notSaved {
      show(.notSaved, now)
      return withHeart(notSaved.page, now)
    }
    if let notice = NoticePage.first(of: engine.notices) {
      show(.notices(notice.ids), now)
      return withHeart(notice.face, now)
    }
    if phoneAppIsTooOld(state) {
      show(.update, now)
      return withHeart(
        MessageFace(
          symbol: .phone, title: WatchWords.updateTitle, blocks: [WatchWords.updatePhoneApp], list: [], ok: true), now)
    }
    if let workout = state?.workout { return workoutPage(workout, now) }
    show(.message, now)
    if let at = workoutSavedAt, within(now - at, Self.savedPageMs) {
      return message(.check, WatchWords.workoutSaved, [WatchWords.workoutSavedReason])
    }
    if let open = openPhonePage(now) { return open }
    if state == nil && !phoneNear {
      return message(.phoneOff, WatchWords.phoneNotConnected, [WatchWords.keepPhoneNear])
    }
    return message(.phone, WatchWords.startAWorkout, [WatchWords.nothingOpen])
  }

  private func workoutPage(_ workout: LinkWorkout, _ now: Int64) -> WatchFace {
    let shown = shownNow
    if let rest = runningRest(now) {
      show(.rest(rest.startedAt), now)
      let silentNow = isSilent(now)
      if silentNow && !isAsleep && saidIn != rest.startedAt {
        saidIn = rest.startedAt
        // Before `restFace` reads the pill.
        if pill(now) == .none { mark = SavedMark(pill: .savedOnWatch, at: now, isForSetPage: false) }
      }
      return .rest(restFace(rest, workout: workout, shown: shown, now: now, silent: silentNow))
    }
    if let rest = restJustOver(now) {
      show(.message, now)
      return .restOver(restOverFace(rest, workout: workout, shown: shown, now: now))
    }
    if let shown {
      show(.set(RowKey(shown), opens: opensWith(shown)), now)
      let numbers = numbersNow(shown)
      var face = SetFace(
        workout: shown.workout, row: shown.row, unit: shown.unit, w: numbers.w, r: numbers.r, picked: numbers.picked,
        isNew: LogRules.newExercise(exercise, row: shown.row), heart: heart(now), saved: savedLine(now))
      addTip(to: &face)
      return .set(face)
    }
    show(.message, now)
    if let open = openPhonePage(now) { return open }
    let words = noRowWords(workout)
    let title = WatchWords.trimmed(workout.title)
    return message(
      hasNoExercise(workout) ? .phone : .check, title.isEmpty ? WatchWords.allSetsDoneShort : title, [words])
  }

  /// The phone is in reach and gives no answer, and no set is left or no workout is open. nil = it is not silent.
  private func openPhonePage(_ now: Int64) -> WatchFace? {
    guard isSilent(now) else { return nil }
    let text = WatchWords.safeOnWatch(unanswered.count)
    speak("\(WatchWords.openOnPhone). \(text)")
    return message(.phone, WatchWords.openOnPhone, [text])
  }

  private func restFace(
    _ rest: KeptRest.Rest, workout: LinkWorkout, shown: ShownSet?, now: Int64, silent: Bool
  ) -> RestFace {
    var face = RestFace(
      name: WatchWords.allSetsDoneShort, startedAt: min(rest.startedAt, rest.endsAt), endsAt: rest.endsAt, now: now,
      frozen: false, pill: pill(now), previous: "", status: WatchWords.tapFinish, line: "",
      lineWorks: !isYoung(now), heart: heart(now), steps: steps(rest, now))
    // Also with no set left: that rest says "Tap Finish on your phone", and only a screen reader hears of the silence.
    if silent { speak("\(WatchWords.savedOnWatch). \(WatchWords.openOnPhoneShort)") }
    if let shown {
      face.name = shown.row.title
      face.previous = WatchWords.previous(shown.row.last)
      face.status = ""
      if silent {
        face.previous = ""
        face.status = WatchWords.openOnPhoneShort
      }
    } else if hasNoExercise(workout) {
      face.name = workout.title
      face.status = WatchWords.addAnExercise
    }
    face.line = WatchWords.restLine(next: shown?.row, goal: shown.map { opened($0).goal } ?? "")
    return face
  }

  private func restOverFace(
    _ rest: KeptRest.Rest, workout: LinkWorkout, shown: ShownSet?, now: Int64
  ) -> RestOverFace {
    let left = shareLeft(now - rest.endsAt, of: Self.overMs)
    guard let shown else {
      return RestOverFace(kind: "", previous: "", goal: "", status: noRowWords(workout), left: left)
    }
    let before = rest.after ?? cameFrom
    let isAnother = before != nil && before != shown.row.exKey
    return RestOverFace(
      name: isAnother ? shown.row.title : "", kind: WatchWords.kindOfSet(shown.row),
      previous: WatchWords.previous(shown.row.last), goal: WatchWords.trimmed(opened(shown).goal), status: "", left: left)
  }

  private func message(_ symbol: Symbol, _ title: String, _ blocks: [String]) -> WatchFace {
    .message(MessageFace(symbol: symbol, title: title, blocks: blocks, list: [], ok: false))
  }

  // MARK: - The heart rate and the steps

  private func heart(_ now: Int64) -> Heart? { VitalRules.heart(heartNow, now: now) }

  /// Only the pages about a set show the heart rate, so `message` leaves it out.
  private func withHeart(_ face: MessageFace, _ now: Int64) -> WatchFace {
    var face = face
    face.heart = heart(now)
    return .message(face)
  }

  /// The page moves when the row comes, so steps that were not known at the start of this rest wait for the next one.
  private func steps(_ rest: KeptRest.Rest, _ now: Int64) -> Int? {
    let count = stepsNow.flatMap { VitalRules.steps($0.count, at: $0.at, now: now, calendar: .current) }
    if stepsRow?.start != rest.startedAt { stepsRow = (start: rest.startedAt, has: count != nil) }
    return stepsRow?.has == true ? count : nil
  }

  private func hasNoExercise(_ workout: LinkWorkout) -> Bool { workout.empty == true }

  private func noRowWords(_ workout: LinkWorkout) -> String {
    hasNoExercise(workout) ? WatchWords.addAnExercise : WatchWords.allSetsDone
  }

  private func phoneAppIsTooOld(_ state: PhoneState?) -> Bool {
    guard let state, !updateSeen else { return false }
    let waiting = Set(engine.waitingSets.map { $0.id })
    return state.answers.contains { $0.a == .update && waiting.contains($0.id) }
  }

  /// The gym's colour as the phone sent it; "" = no gym.
  var accent: String { seen?.settings.accent ?? "" }

  // MARK: - The phone does not answer

  private var isAsleep: Bool { silent.isAsleep }

  /// The sets that the phone has said nothing about, in the order of their Done. The one whose effort question is open
  /// has not left yet.
  private var unanswered: [WatchSet] {
    let answered = Set((seen?.answers ?? []).map { $0.id })
    return engine.waitingSets.filter { !answered.contains($0.id) && $0.id != asking?.id }
  }

  private func isSilent(_ now: Int64) -> Bool {
    let isIt = silent.says(unanswered, now: now)
    if !silent.isSaying { isSpoken = false }
    return isIt
  }

  /// One time for each silence, and only when he can see the page.
  private func speak(_ words: String) {
    if isAsleep || isSpoken { return }
    isSpoken = true
    toSpeak = words
  }

  /// The words that a screen reader says now, one time.
  func takeSpoken() -> String? {
    defer { toSpeak = nil }
    return toSpeak
  }

  // MARK: - The tip

  /// "Tap a box, turn the crown". It counts one time for an exercise. With the arm down nothing can be tapped: no tip.
  private func addTip(to face: inout SetFace) {
    if isAsleep { return }
    let exercise = "\(face.workout) \(face.row.exKey)"
    let isHere = tips.countedFor == exercise
    face.tip = TipRules.shows(tips, isHere: isHere, row: face.row, picked: face.picked)
    guard !isHere, face.saved == nil else { return }
    guard LogRules.thirdLine(face).text == WatchWords.tapThenTurn else { return }
    tips.shown += 1
    tips.countedFor = exercise
    saveTips()
  }

  /// His numbers of this set after a tap or a turn.
  private func change(_ shown: ShownSet, to new: SetEdit?) {
    let key = RowKey(shown)
    if tips.uses < TipRules.mostUses && TipRules.isUse(before: edits[key], after: new) {
      tips.uses += 1
      saveTips()
    }
    edits[key] = new
  }

  /// A count that cannot be written still counts; only a restart would forget it.
  private func saveTips() { try? storage.save(tips, to: Self.tipFile) }

  // MARK: - When to draw again

  /// The next moment at which the page changes by itself, besides the seconds of a rest; nil = only a tap or a message
  /// changes it.
  func nextChange(now: Int64) -> Int64? {
    sync(now)
    var moments: [Int64] = []
    if let asking { moments.append(asking.at + WatchEngine.effortMs) }
    if let mark { moments.append(mark.at + Self.pillMs) }
    if let at = workoutSavedAt { moments.append(at + Self.savedPageMs) }
    if let rest = kept.rest, !rest.isCut { moments += [rest.endsAt, rest.endsAt + Self.overMs] }
    if case .rest = front { moments.append(frontSince + Self.settleMs) }
    moments += silent.nextChanges(unanswered, now: now)
    moments += VitalRules.changes(heartNow, now: now)
    return moments.filter { $0 > now }.min()
  }

  /// The moments at which the dim screen draws: the full minutes up to the end of the rest, its end, 5 seconds after it,
  /// and each change of the heart rate. All are after `now` and in order, none two times; empty = nothing changes.
  func dimMoments(now: Int64) -> [Int64] {
    sync(now)
    var moments = VitalRules.changes(heartNow, now: now)
    if let rest = kept.rest, !rest.isCut {
      let first = (now / 60_000 + 1) * 60_000
      // Never more than two hours of minutes, also when the clock was set back.
      moments += stride(from: first, to: rest.endsAt, by: 60_000).prefix(120)
      moments += [rest.endsAt, rest.endsAt + Self.overMs].filter { $0 > now }
    }
    return Set(moments).sorted()
  }

  // MARK: - The buzz at the end of a rest

  /// The moment at which the rest asks for its buzz; nil = no rest, or it had it. The watch app sleeps until then.
  func buzzAt(now: Int64) -> Int64? {
    sync(now)
    guard let rest = kept.rest, !rest.isCut, now - rest.endsAt <= BuzzRules.lateMs else { return nil }
    return isSame(rest.startedAt, kept.buzzed) || isSame(rest.startedAt, leftToPhone) ? nil : rest.endsAt
  }

  /// Who buzzes now? One answer for each rest; nil = no rest ran out just now, or it had its answer. The caller plays the
  /// buzz for `.watch` and `.tryWatch`.
  func buzz(place: WatchPlace, session: Bool, now: Int64) -> Buzzer? {
    guard buzzAt(now: now) != nil, let rest = kept.rest, BuzzRules.due(restNow(rest), now: now, buzzed: kept.buzzed)
    else { return nil }
    let isLate = now - rest.endsAt > BuzzRules.sameEndMs
    let buzzer =
      isSame(rest.startedAt, heldBack) ? .watch : who(place, session, endsAt: rest.endsAt, isLate: isLate)
    if buzzer == .watch {
      kept.buzzed = rest.startedAt
      saveRest()
    } else {
      leftToPhone = rest.startedAt
    }
    return buzzer
  }

  /// The iPhone's alert came while MettleUp is in front: true = show nothing (`BuzzRules.hides`).
  func hides(_ alert: RestAlert, place: WatchPlace, session: Bool, now: Int64) -> Bool {
    // With no buzz to come the watch is no reason to hide the alert.
    let buzzer = buzzAt(now: now).map { who(place, session, endsAt: $0) } ?? .nobody
    guard let rest = kept.rest else { return BuzzRules.hides(alert, rest: nil, buzzed: kept.buzzed, who: buzzer) }
    let isHidden = BuzzRules.hides(
      alert, rest: restNow(rest), buzzed: kept.buzzed, who: buzzer, isAsked: isSame(rest.startedAt, kept.button?.startedAt))
    let hasSameEnd = abs(alert.endsAt - rest.endsAt) < BuzzRules.sameEndMs
    // `buzz` must know what became of the alert of this rest: one buzz, not two and not none.
    if alert.startedAt.map({ isSame(rest.startedAt, $0) }) ?? hasSameEnd {
      if !isHidden {
        leftToPhone = rest.startedAt
      } else if buzzer == .watch && hasSameEnd {
        heldBack = rest.startedAt
      }
    }
    return isHidden
  }

  private func who(_ place: WatchPlace, _ session: Bool, endsAt: Int64, isLate: Bool = false) -> Buzzer {
    BuzzRules.who(
      place: place, session: session, phoneNear: phoneNear, alertAt: alertAt, endsAt: endsAt, isLate: isLate)
  }

  /// What is known about the end of the rest that began at `start`: it goes to the new start of the same rest, or away
  /// (nil) when the rest goes on, because its new end gets its own buzz.
  private func moveEnd(of start: Int64, to new: Int64?) {
    if isSame(start, kept.buzzed) { kept.buzzed = new }
    if isSame(start, leftToPhone) { leftToPhone = new }
    if isSame(start, heldBack) { heldBack = new }
  }

  private func restNow(_ rest: KeptRest.Rest) -> RestNow {
    RestNow(startedAt: rest.startedAt, endsAt: rest.endsAt, isCut: rest.isCut)
  }

  // MARK: - The taps and the crown

  func tapWeight() { tap(.weight) }

  func tapReps() { tap(.reps) }

  private func tap(_ box: Box) {
    guard let shown = setInFront(clock.now()) else { return }
    let mine = edits[RowKey(shown)]
    change(shown, to: LogRules.tap(mine, box: box, row: shown.row, place: opened(shown).place))
  }

  /// True = a number on the page changed: one click for the finger.
  @discardableResult
  func crown(steps: Int, now: Int64) -> Bool {
    guard let shown = setInFront(now) else { return false }
    let before = numbersNow(shown)
    let mine = edits[RowKey(shown)]
    change(shown, to: LogRules.crown(mine, row: shown.row, place: opened(shown).place, steps: steps))
    let after = numbersNow(shown)
    return before.w != after.w || before.r != after.r
  }

  /// The set on the page, when a tap or a turn may change it.
  private func setInFront(_ now: Int64) -> ShownSet? {
    guard !LogRules.wakeTurn(wokeAt, now: now) else { return nil }
    sync(now)
    guard case .set(let key, _) = front, let shown = shownNow, RowKey(shown) == key else { return nil }
    return shown
  }

  /// Done. `shown`, `w` and `r` are what the page drew, so a message that came in between moves nothing.
  func done(shown: ShownSet, w: Double?, r: Int?, now: Int64) {
    guard !LogRules.wakeTurn(wokeAt, now: now) else { return }
    guard case .set(let key, _) = front, key == RowKey(shown), !isYoung(now) else { return }
    guard LogRules.canLog(shown.row, w: w, r: r) else { return }
    sync(now)
    front = .nothing
    let set: WatchSet
    do {
      set = try engine.done(shown, w: shown.row.wOn ? w : nil, r: shown.row.rOn ? r : nil)
    } catch {
      notSaved = NotSaved(shown: shown, w: w, r: r)
      newest = nil
      mark = nil
      return  // `edits` stays: the boxes keep his numbers.
    }
    edits[key] = nil
    newest = NewestSet(id: set.id, hasRest: shown.row.rest > 0)
    if shown.row.rest > 0 {
      dropButton()
      kept.rest = KeptRest.Rest(
        workout: set.workout, setId: set.id, after: set.exKey, startedAt: set.at,
        endsAt: set.at + Int64(shown.row.rest) * 1000)
      kept.newestStart = set.at
      saveRest()
    }
    if LogRules.asksEffort(shown.row) {
      let line = WatchWords.numbers(w: w, r: r, row: shown.row, unit: shown.unit)
      // `now`, not `set.at`: that one is read a moment later, and a question that starts after "now" is closed at once.
      asking = Asking(id: set.id, at: now, line: line)
    } else {
      newestLeft(now)
    }
    sync(now)
  }

  /// nil = Skip. Not in the first half second: "Skip" stands where Done was.
  func effort(_ rpe: Double?) {
    let now = clock.now()
    guard !LogRules.wakeTurn(wokeAt, now: now), let open = asking else { return }
    if abs(now - open.at) < Self.effortSettleMs { return }
    closeEffort(rpe, now)
    sync(now)
  }

  /// Not in the first second of the rest page: "−15s" and "+15s" stand where the effort numbers were.
  func minus15(now: Int64) {
    if isYoung(now) { return }
    press(now) { max($0 - Self.buttonStep, now + 1000) }
  }

  func plus15(now: Int64) {
    if isYoung(now) { return }
    press(now) { max($0, now) + Self.buttonStep }
  }

  /// The orange line: the rest ends and the boxes open. Not in the first second after it came.
  func endRest(now: Int64) {
    if isYoung(now) { return }
    press(now, isEnd: true) { _ in now }
  }

  private func press(_ now: Int64, isEnd: Bool = false, _ newEnd: (Int64) -> Int64) {
    guard !LogRules.wakeTurn(wokeAt, now: now), case .rest = front else { return }
    sync(now)
    guard var rest = runningRest(now) else { return }
    rest.endsAt = newEnd(rest.endsAt)
    rest.isCut = isEnd
    let button = KeptRest.Button(
      id: UUID().uuidString, workout: rest.workout, setId: rest.setId, startedAt: rest.startedAt, endsAt: rest.endsAt,
      at: now)
    kept.rest = rest
    kept.button = button
    saveRest()
    if isEnd { front = .nothing }
    engine.askRest(startedAt: button.startedAt, endsAt: button.endsAt, id: button.id, at: now)
  }

  /// OK closes what the page showed, and nothing that came after it. Not in the first second, so that a double tap
  /// never closes a page that he has not read.
  func ok() {
    let now = clock.now()
    guard !LogRules.wakeTurn(wokeAt, now: now), !isYoung(now) else { return }
    switch front {
    case .notSaved: notSaved = nil
    case .notices(let ids): for id in ids { engine.noticeSeen(id: id) }
    case .update: updateSeen = true
    default: return
    }
    front = .nothing
    // After "Not saved" the page does not say "Saved".
    mark = nil
  }

  /// The sets that a message of the phone answered: call it after `WatchEngine.receive`, also with none. `state`: what
  /// the engine held right after that message.
  func received(_ answered: [AnsweredSet], state: PhoneState?, now: Int64) {
    // Two messages may be handed in the wrong way round: an older state of the same phone app changes nothing.
    if let state, state.link != seen?.link || state.seq >= (seen?.seq ?? 0) { seen = state }
    let saved = answered.filter { $0.answer.a == .saved }
    let hasNewest = saved.contains { $0.set.id == newest?.id }
    if !saved.isEmpty {
      mark = SavedMark(pill: .saved, at: now, isForSetPage: hasNewest && newest?.hasRest == false)
    } else if answered.contains(where: { $0.set.id == newest?.id && $0.answer.a != .already }) {
      mark = nil
    }
    for one in answered where one.answer.a == .already || one.answer.a == .differs { joinRest(of: one.set.id, now) }
    sync(now)
  }

  /// This set was ticked on the phone first, so the phone's rest is the rest of this set: the own rest takes its start.
  /// A button that the phone has not heard names that start from now on, with a new id.
  private func joinRest(of setId: String, _ now: Int64) {
    guard let phone = seen?.rest else { return }
    let isAsked = kept.button?.setId == setId
    let isOwn = kept.rest?.setId == setId
    guard let start = isOwn ? kept.rest?.startedAt : (isAsked ? kept.button?.startedAt : nil) else { return }
    // The same start needs nothing. A later one is another, newer rest.
    guard phone.startedAt < start, !isSame(phone.startedAt, start) else { return }
    var goesOn = false
    if isOwn, var rest = kept.rest {
      goesOn = !isAsked && phone.endsAt > max(now, rest.endsAt + BuzzRules.sameEndMs)
      // The page stays the same page: its first second does not begin again.
      if case .rest(let drawn) = front, drawn == rest.startedAt { front = .rest(phone.startedAt) }
      rest.startedAt = phone.startedAt
      if !isAsked { rest.endsAt = phone.endsAt }
      kept.rest = rest
    }
    kept.newestStart = phone.startedAt
    moveEnd(of: start, to: goesOn ? nil : phone.startedAt)
    if stepsRow?.start == start { stepsRow?.start = phone.startedAt }
    if isAsked, var button = kept.button {
      button.id = UUID().uuidString
      button.startedAt = phone.startedAt
      kept.button = button
      engine.askRest(startedAt: button.startedAt, endsAt: button.endsAt, id: button.id, at: button.at)
    }
    saveRest()
  }

  /// The wrist went down, or another app came. The 4-second timer may stop with our app, so the set leaves now.
  func leaveScreen(now: Int64) {
    // First: the end of the effort question asks whether the phone is silent, and the words never start on a dim page.
    silent.slept()
    toSpeak = nil
    if asking != nil { closeEffort(nil, now) }
    sync(now)
  }

  func woke(at: Int64) {
    wokeAt = at
    silent.woke(now: at)
  }

  // MARK: - What follows from a message or from the time

  private func sync(_ now: Int64) {
    if let open = asking, !within(now - open.at, WatchEngine.effortMs) {
      closeEffort(nil, min(now, open.at + WatchEngine.effortMs))
    }
    let state = seen
    followWorkout(state, now)
    followRow(state)
    followEdits()
    followRest(state, now)
    if let waits = notSaved, waits.isLogged(in: state) { notSaved = nil }
    // The answer may have got lost: the phone gives the same one again.
    if silent.asksAgain(unanswered, now: now) { engine.connected() }
  }

  private func followWorkout(_ state: PhoneState?, _ now: Int64) {
    let open = state?.workout?.id
    if let was = openWorkout, open != was, let ended = state?.ended, ended.id == was, ended.how == "saved" {
      workoutSavedAt = now
    }
    openWorkout = open
  }

  private func followRow(_ state: PhoneState?) {
    let next = shownNow
    exercise = LogRules.named(exercise, workout: state?.workout?.id, row: next?.row)
    guard let shown = next else { return }
    let key = RowKey(shown)
    if key != rowNow {
      cameFrom = rowNow?.workout == key.workout ? rowNow?.exKey : nil
      rowNow = key
    }
  }

  /// A number that he turned stays with its own set, also while another row stands in front or the phone does not name
  /// the set for a moment. It goes with Done, another unit or another workout; a number typed on the phone wins over it.
  /// `engine.state`, not `seen`: the row in front comes from there too.
  private func followEdits() {
    guard !edits.isEmpty, let state = engine.state, let workout = state.workout else { return }
    let unit = state.settings.unit
    for (key, mine) in edits {
      if key.workout != workout.id || mine.place.unit != unit {
        edits[key] = nil
      } else if let row = workout.rows.first(where: { $0.exKey == key.exKey && $0.setKey == key.setKey }) {
        let shown = ShownSet(workout: workout.id, row: row, unit: unit)
        edits[key] = LogRules.fromPhone(mine, place: opened(shown).place)
      }
    }
  }

  /// The rest of design.md section 7: the later of the phone's rest and the watch's own, and over both his button, until
  /// the phone says that it has heard it.
  private func followRest(_ state: PhoneState?, _ now: Int64) {
    let old = kept
    defer { if kept != old { saveRest() } }
    guard let state, let open = state.workout?.id else {
      kept.rest = nil
      dropButton()
      return
    }
    if let rest = kept.rest, rest.workout != open { kept.rest = nil }
    if let phone = state.rest { alertAt = phone.alertAt }
    if let button = kept.button, button.workout != open { dropButton() }

    if let button = kept.button {
      let isNewer = (state.rest?.startedAt ?? 0) >= button.startedAt + Self.sameRestMs
      guard isNewer || state.restHeard == button.id else { return }
      dropButton()
    }
    if let phone = state.rest {
      followPhone(phone, workout: open, now)
    } else if let over = state.restOver, var rest = kept.rest, !rest.isCut, now < rest.endsAt,
      over > rest.startedAt - Self.sameRestMs
    {
      // This rest is over on the phone. Less than a second before the end, it ran out by itself. The same when only the
      // phone's clock says so: then it runs to its end here too.
      if rest.endsAt - now < 1000 {
        rest.endsAt = now
      } else if state.at < rest.endsAt - 1000 {
        rest.isCut = true
      }
      kept.rest = rest
    }
  }

  private func followPhone(_ phone: RestState, workout: Int64, _ now: Int64) {
    // A start that is still to come was written before the clock was set back.
    let newest = kept.newestStart > now + Self.sameRestMs ? 0 : kept.newestStart
    guard phone.startedAt > newest - Self.sameRestMs else { return }
    if var rest = kept.rest, isSame(phone.startedAt, rest.startedAt) {
      if phone.endsAt > max(now, rest.endsAt + BuzzRules.sameEndMs) {
        moveEnd(of: rest.startedAt, to: nil)  // "+15s" on the phone just before the end.
      }
      rest.endsAt = phone.endsAt
      if phone.endsAt > now { rest.isCut = false }
      kept.rest = rest
    } else {
      kept.rest = KeptRest.Rest(
        workout: workout, setId: nil, after: nil, startedAt: phone.startedAt, endsAt: phone.endsAt)
      kept.newestStart = phone.startedAt
    }
  }

  private func isSame(_ start: Int64, _ other: Int64?) -> Bool {
    other.map { abs(start - $0) < Self.sameRestMs } == true
  }

  private func dropButton() {
    if kept.button == nil { return }
    kept.button = nil
    engine.dropRestAsk()
  }

  /// A rest that cannot be written still runs; only a restart would forget it.
  private func saveRest() { try? storage.save(kept, to: Self.file) }

  private func runningRest(_ now: Int64) -> KeptRest.Rest? {
    guard let rest = kept.rest, !rest.isCut, now < rest.endsAt else { return nil }
    return rest
  }

  private func restJustOver(_ now: Int64) -> KeptRest.Rest? {
    guard let rest = kept.rest, !rest.isCut, within(now - rest.endsAt, Self.overMs) else { return nil }
    return rest
  }

  private func closeEffort(_ rpe: Double?, _ now: Int64) {
    guard let open = asking else { return }
    asking = nil
    engine.setEffort(id: open.id, rpe: rpe)
    newestLeft(now)
  }

  /// The newest set goes to the phone now. When the phone is not near, or gives no answer, the watch says that it keeps
  /// the set.
  private func newestLeft(_ now: Int64) {
    guard let newest else { return }
    if !phoneNear { silent.leftWithoutPhone(newest.id) }
    guard !phoneNear || isSilent(now) else { return }
    mark = SavedMark(pill: .savedOnWatch, at: now, isForSetPage: !newest.hasRest)
  }

  // MARK: - Small things

  /// The set that shows now. The only place that asks for it: the pages, the taps and the crown must mean the same set.
  private var shownNow: ShownSet? { engine.nextSet(phoneNear: phoneNear) }

  /// The set with the numbers its boxes open with, and the words of its goal.
  private func opened(_ shown: ShownSet) -> (place: SetPlace, goal: String) {
    let row = shown.row
    var place = SetPlace(
      workout: shown.workout, exKey: row.exKey, setKey: row.setKey, unit: shown.unit, w: row.w, r: row.r,
      typedW: row.typedW, typedR: row.typedR)
    guard
      let above = LogRules.takeAbove(
        row: row, waiting: engine.waitingSets, workout: shown.workout, unit: shown.unit)
    else { return (place: place, goal: row.goal) }
    place.w = above.w
    place.r = above.r
    place.taken = true
    return (place: place, goal: above.goal)
  }

  /// The unit and the numbers that the boxes open with. His own turn of the crown is not in them, and it is no change
  /// when the phone sends the same numbers that were taken from the set above, or marks one of them as typed.
  private func opensWith(_ shown: ShownSet) -> SetPlace {
    var place = opened(shown).place
    place.taken = false
    place.typedW = false
    place.typedR = false
    return place
  }

  private func numbersNow(_ shown: ShownSet) -> (w: Double?, r: Int?, picked: Box) {
    let place = opened(shown).place
    if let mine = edits[RowKey(shown)], mine.place.isSameSet(as: place) {
      return (w: mine.w, r: mine.r, picked: mine.picked)
    }
    return (w: place.w, r: place.r, picked: .none)
  }

  private func pill(_ now: Int64) -> Pill {
    guard let mark, within(now - mark.at, Self.pillMs) else { return .none }
    return mark.pill
  }

  private func savedLine(_ now: Int64) -> SavedLine? {
    guard let mark, mark.isForSetPage else { return nil }
    switch pill(now) {
    case .none: return nil
    case .saved: return .phone
    case .savedOnWatch: return .watch
    }
  }

  private func show(_ page: Front, _ now: Int64) {
    if page == front { return }
    front = page
    frontSince = now
  }

  /// The page in front came less than a second ago. A clock that was set back far does not lock the page.
  private func isYoung(_ now: Int64) -> Bool { abs(now - frontSince) < Self.settleMs }

  private func within(_ passed: Int64, _ length: Int64) -> Bool { passed >= 0 && passed < length }

  private func shareLeft(_ passed: Int64, of length: Int64) -> Double {
    min(1, max(0, 1 - Double(passed) / Double(length)))
  }
}

// MARK: - What it remembers

private struct RowKey: Hashable {
  let workout: Int64
  let exKey: String
  let setKey: String

  init(_ shown: ShownSet) {
    workout = shown.workout
    exKey = shown.row.exKey
    setKey = shown.row.setKey
  }
}

/// The page that was drawn: a tap belongs to it, whatever came since.
private enum Front: Equatable {
  case nothing
  /// Another number or unit in the boxes is another page: the first second begins again.
  case set(RowKey, opens: SetPlace)
  case effort
  case rest(Int64)
  case notSaved
  case notices([String])
  case update
  /// A page with no button.
  case message
}

/// The effort question that is open.
private struct Asking {
  let id: String
  let at: Int64
  let line: String
}

/// The set of the newest Done.
private struct NewestSet {
  let id: String
  let hasRest: Bool
}

private struct SavedMark {
  let pill: Pill
  let at: Int64
  /// It speaks of the newest set, and no rest page came after that one.
  let isForSetPage: Bool
}

/// `rest.json`: the rest, the newest button that the phone has not heard, the start of the newest rest, and of the
/// newest one for which the watch buzzed.
private struct KeptRest: Codable, Equatable {
  struct Rest: Codable, Equatable {
    var workout: Int64
    /// The set of this watch that started it; nil = the phone did.
    var setId: String?
    /// The exercise of that set.
    var after: String?
    /// The first start, ms. It never changes: the phone knows the rest by it.
    var startedAt: Int64
    var endsAt: Int64
    /// Ended by his tap or on the phone, so "Rest over" does not show.
    var isCut: Bool = false
  }

  struct Button: Codable, Equatable {
    var id: String
    var workout: Int64
    var setId: String?
    var startedAt: Int64
    var endsAt: Int64
    /// The time of the tap.
    var at: Int64
  }

  var rest: Rest?
  var button: Button?
  var newestStart: Int64 = 0
  /// A file of an older watch app has none.
  var buzzed: Int64?
}
