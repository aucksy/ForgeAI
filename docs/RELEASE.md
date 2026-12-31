# Releasing the phone app (R-1050, 13 Dec 2026)

Owner approved (13 Dec 2026 ~22:40 IST, "Yes, build it"): one release command; cards fill their own proof and the
release only checks the proof is there; the iPhone goes to TestFlight with the same command.

## The one command

From a clean, fresh copy of live `main`, after his "release" message:

    python scripts/release.py <version> --approval "<his release message, quoted, with its date and time>"
    python scripts/release.py <version> --approval "<same quote>" --go

The first line is the dry run (the default): it prints every step and changes nothing. `--go` is the real run.
`--no-iphone` sends Android only. `--card R-<n>` names the card the version commit carries (default: the newest
card with code in the release). It never waits for a cloud run: it prints the run links and stops.

With `--go`, right after the approval it pushes `docs/LAND-PAUSED.md` ("Release <version>") straight to main, so
nothing else lands (docs/LANDING.md "Release pause"), and deletes it after the tag is pushed or when any step stops.
If main moves under it, it says "main moved while releasing: run the release again".

Each step stops the run with the reason in plain words:

1. **Approval.** Refused unless `--approval` quotes his message with the word "release", its date and its time
   (owner rule R-309). The quote goes into the version commit and the tag message.
2. **Cards.** `scripts/ci/card_fill.py` writes any empty G4 proof from the first green `ci.yml` run on a commit at
   or after the card's last code change (pushed straight to main: cards are paperwork). Then
   `scripts/ci/card_ready.py`: every card with code since the last `v*` tag has every gate its lane owes
   (`card_check.py --release`, android and, when the iPhone goes, ios), and each run id in its G4 and G6 proof
   passed on its first attempt (a run green only after "Re-run failed jobs" never counts), sits on the release
   commit or before it, at or after the card's last code change, and (a partial phone run) ran the card's own flows.
   A run on a land-branch commit the landing robot rebased away still counts when the card's own files there are
   byte-identical to its last code commit on main.
3. **Phone gate.** `scripts/ci/phone_gate.py` on the release commit, read-only. A run that tested exactly the same
   files (notes, cards and the version line may differ) counts, also when its commit is not in the line (30 Dec 2026). TestFlight also needs the iPhone gate
   (`phone_gate.py --ios`); until it exists the command prints "iPhone gate not built yet: blocked" and sends
   Android only.
4. **Version and What's new.** The version must be above `apps/mobile/app.json` and every `v*` tag;
   `apps/mobile/src/lib/whatsNew.ts` must hold an entry for it (the lines he picked, written with the member-words
   skill) and pass `release_notes_check.py --strict`. Then only the `"version"` line is bumped and pushed straight to
   main (docs/LANDING.md allows a version-line-only bump).
5. **Tag.** An annotated `v<version>` tag on the bump commit, pushed. It starts `release-apk.yml` (gates, build,
   GitHub release, then `play-upload.yml` to the Play testing tracks). `ios-release.yml` has no tag trigger, so the
   command starts it with `gh workflow run ios-release.yml --ref v<version>`.
6. **Links.** Prints the Android, iPhone and release-page links. A plain script in the main chat watches them.

## Before running it

- The What's new entry for the version is written and landed (it may need a date change in `whatsNew.ts`, which is
  code: land it through `land/release-<version>`).
- Cards: `python scripts/ci/card_ready.py` any time shows what would stop the release, in seconds to a minute.
  `python scripts/ci/card_fill.py --write` fills empty G4 proof by hand.

## After it

- Quote the play-upload log's "Release notes" block in chat (owner rule R-313).
- TestFlight test notes: `docs/release/whats-new-<version>.txt` with `scripts/ci/asc_beta.py` (as for 0.84.0).
- Update the tracker page and every open card's G7.
