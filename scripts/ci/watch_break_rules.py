"""R-1166, R-1167, R-1168: do the Swift tests of the Apple Watch really guard its rules?

It breaks one rule at a time, runs the package tests and puts the file back. A rule that is broken while every test stays
green is a gap: then the job is red and names it. It runs on Linux in the job `kit` of try-apple-watch-screens.yml, only
when the message of the newest commit has [break-rules]. It never runs on the laptop (`swift` is not there).

    python3 scripts/ci/watch_break_rules.py            all of them
    python3 scripts/ci/watch_break_rules.py --look     only look if every text is still in its file, one time
"""
import re
import subprocess
import sys
from pathlib import Path

LINK = Path(__file__).resolve().parents[2] / "apps/mobile/modules/forge-rest/ios/Link"
RULES = LINK / "Sources/WatchLink"

# (card, what goes wrong for the member, file, the right text, the broken text)
BREAKS = [
    ("R-1166", "two taps on Done make two sets", "Outbox.swift",
     "if let waiting = heldSet(workout: workout, row: row) { return waiting }", ""),
    ("R-1166", "a set that the disk did not take looks saved", "Outbox.swift",
     "next.sets.append(new)\n    try storage.save(next, to: Self.file)", "next.sets.append(new)"),
    ("R-1166", "a set leaves the watch before the phone has saved it", "Outbox.swift",
     "answered.filter { $0.answer.a.isFinal }", "answered.filter { _ in true }"),
    ("R-1166", "an answered set stays on the watch for ever", "Outbox.swift",
     "next.sets.removeAll { leaving.contains($0.id) }", ""),
    ("R-1166", "the set goes out while the effort question is open", "Outbox.swift",
     "saved.sets.filter { !asking.contains($0.id) }", "saved.sets"),
    ("R-1166", "the phone counts a set two times that came two times", "Inbox.swift",
     "next.entries.firstIndex(where: { $0.set.id == set.id })", "next.entries.firstIndex(where: { _ in false })"),
    ("R-1166", "the phone says that it has a set that it could not write", "Inbox.swift",
     "    } catch {\n      return false\n    }\n    saved = next\n    return true",
     "    } catch {\n      return true\n    }\n    saved = next\n    return true"),
    ("R-1166", "the sets of the watch come in the wrong order", "Inbox.swift",
     "($0.watch, $0.set.n) < ($1.watch, $1.set.n)", "($0.watch, $0.set.n) > ($1.watch, $1.set.n)"),
    ("R-1166", "an old message of the phone wins after a new installation", "LinkEngine.swift",
     "guard fresh || lastLink.isEmpty || new.link == lastLink else { return [] }", ""),
    ("R-1166", "Erase or start over leaves the workout on the watch", "LinkEngine.swift",
     "      latest = .nothingOpen\n", ""),
    ("R-1166", "a set that the phone refused goes with no notice", "LinkEngine.swift",
     "let isNoted = (try? kept.add(Notice.made(by: new, waiting: outbox.sets))) != nil", "let isNoted = true"),
    ("R-1167", "Done takes a set with no reps", "LogRules.swift", "row.rOn && (r ?? 0) <= 0", "row.rOn && r == nil"),
    ("R-1167", "the crown jumps from 61 to 63.5 and not to 62.5", "LogRules.swift",
     "line = up ? place.rounded(.up) : place.rounded(.down)", "line = up ? place + 1 : place - 1"),
    ("R-1167", "a turn just after waking changes a number", "LogRules.swift",
     "return now >= wokeAt && now - wokeAt < wakeMs", "return false"),
    ("R-1167", "a warm-up set asks how hard it was", "LogRules.swift", "row.askEffort && !row.warm &&", "row.askEffort &&"),
    ("R-1167", "a number typed on the phone does not win", "LogRules.swift",
     "if place.typedW || !edit.mineW {", "if !edit.mineW {"),
    ("R-1167", "the end of a double tap logs the next set", "WatchPages.swift",
     "guard case .set(let key, _) = front, key == RowKey(shown), !isYoung(now) else { return }",
     "guard case .set(let key, _) = front, key == RowKey(shown) else { return }"),
    ("R-1167", "his tap on the orange line says Rest over", "WatchPages.swift", "    rest.isCut = isEnd\n", ""),
    ("R-1167", "the rest of an old message comes back", "WatchPages.swift",
     "guard phone.startedAt > newest - Self.sameRestMs else { return }", ""),
    ("R-1167", "Not saved does not show", "WatchPages.swift",
     "notSaved = NotSaved(shown: shown, w: w, r: r)\n", ""),
    ("R-1167", "the dim screen misses the end of the rest", "WatchPages.swift",
     "moments += [rest.endsAt, rest.endsAt + Self.overMs].filter { $0 > now }", ""),
    ("R-1168", "two buzzes for one rest", "WatchPages.swift", "      kept.buzzed = rest.startedAt\n", ""),
    ("R-1168", "the iPhone's alert is held back and the watch does not buzz", "WatchPages.swift",
     "let buzzer = buzzAt(now: now).map { who(place, session, endsAt: $0) } ?? .nobody",
     "let buzzer = who(place, session, endsAt: alert.endsAt)"),
    ("R-1168", "an old heart rate stays white", "VitalRules.swift", "age <= whiteMs", "age <= strapMs"),
    ("R-1168", "yesterday's steps show after midnight", "VitalRules.swift",
     ", calendar.isDate(date(at), inSameDayAs: date(now))", ""),
    ("R-1168", "he raises his arm for the iPhone's alert and the watch buzzes too", "BuzzRules.swift",
     "if isLate && phoneRings { return .phone }", ""),
    ("R-1168", "the alert was shown and the watch buzzes too", "WatchPages.swift",
     "if !isHidden {\n        leftToPhone = rest.startedAt\n", "if !isHidden {\n"),
    ("R-1168", "the alert was held back and no buzz comes", "WatchPages.swift",
     "        heldBack = rest.startedAt\n", ""),
    ("R-1168", "the old alert shows after his -15s on the watch", "BuzzRules.swift",
     "!rest.isCut, !isAsked,", "!rest.isCut,"),
    ("R-1168", "the alert after +15s on the phone is held back", "BuzzRules.swift",
     "      return false  // \"+15s\" on the phone", "      return true  // \"+15s\" on the phone"),
    ("R-1168", "the alert of the rest before buzzes in the new rest", "BuzzRules.swift",
     "else { return start < rest.startedAt }", "else { return false }"),
    ("R-1168", "a joined rest that goes on has no buzz", "WatchPages.swift",
     "to: goesOn ? nil : phone.startedAt)", "to: phone.startedAt)"),
    ("R-1168", "a fast phone clock takes the buzz away", "WatchPages.swift",
     "} else if state.at < rest.endsAt - 1000 {", "} else {"),
    ("R-1168", "his lifting and the other app's workout count two times", "RunRules.swift",
     "run.takenAt ?? now, now)", "now)"),
    ("R-1168", "MettleUp stops the cardio app that he started late", "RunRules.swift", "run.takenAt == nil, ", ""),
    ("R-1168", "a new start of the phone app forgets the watch's question", "LinkEngine.swift",
     "if new.watch == inbox.lastWatch && new.seq == inbox.lastSeq { newestAsks = new.asks ?? [] }", ""),
]


def text_of(name: str) -> str:
    return (RULES / name).read_text(encoding="utf-8")


def tests() -> tuple[str, list[str]]:
    """("green" / "red" / "no build", the tests that failed)."""
    r = subprocess.run(["swift", "test"], cwd=LINK, capture_output=True, text=True, errors="replace")
    said = r.stdout + r.stderr
    failed = sorted(set(re.findall(r"Test Case '([^']+)' failed", said)))
    if r.returncode == 0:
        return "green", []
    if failed or "Fatal error" in said:
        return "red", failed or ["the test run stopped"]
    return "no build", re.findall(r"error: .*", said)[:3]


def main() -> int:
    odd = [f"{n}: {what} ({text_of(f).count(right)} times)" for n, what, f, right, _ in BREAKS if text_of(f).count(right) != 1]
    if odd:
        print("::error::These rules are not in their file one time any more:\n" + "\n".join(odd))
        return 1
    if "--look" in sys.argv:
        print(f"All {len(BREAKS)} texts are there.")
        return 0
    if tests()[0] != "green":
        print("::error::The tests are not green before anything is broken.")
        return 1
    gaps = 0
    print("| Card | Broken on purpose | Tests that see it |\n|---|---|---|")
    for card, what, file, right, wrong in BREAKS:
        path, old = RULES / file, text_of(file)
        path.write_text(old.replace(right, wrong), encoding="utf-8")
        try:
            said, names = tests()
        finally:
            path.write_text(old, encoding="utf-8")
        if said == "red":
            print(f"| {card} | {what} | {len(names)}: {', '.join(names[:3])} |", flush=True)
        else:
            gaps += 1
            print(f"| {card} | {what} | **{'NONE' if said == 'green' else 'it does not compile: ' + '; '.join(names)}** |", flush=True)
    print(f"\n{len(BREAKS) - gaps} of {len(BREAKS)} are seen.")
    return 1 if gaps else 0


if __name__ == "__main__":
    sys.exit(main())
