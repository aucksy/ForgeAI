# Tasks: landing-train (F406 change 11, R-1091)

Read first: design.md (the rules), specs/test-trust/spec.md (the scenarios). Every place in the code is named by its
quoted text (line numbers move); the anchors were read on main 80d80194b (18 Dec 2026). Lane: Standard for C, F and
G2; Full-lane care for G, D and E (they rule what lands on main): every test named below is written, and the
fresh-eyes review in part 10 reads all of it.

Laptop rule: nothing heavy. Locally run at most one small test file at a time (python -m unittest on one file, or the
scan script on a temp folder). Everything else runs in GitHub Actions on the land/ branch. Commit with
`git commit -F <file>` (message file written without a byte-order mark), author simpleapps108@gmail.com, ending
with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Stage by path, never `git add -A`.

Real log lines used by the tests (copied 18 Dec 2026 from the job logs; the label prefix "[label] APP BUG crash scan:
CAUGHT ERROR (<PART>): " removed). Copy them byte for byte, backslash included:

```
R1  run 50012002281 job 154171467394 part INV:
12-17 09:28:37.985 W/ReactNativeJS( 9241): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R2  run 50036724269 job 154285266420 part UATR630SHORT:
12-17 14:55:42.059 W/ReactNativeJS(18853): '[ForgeErr] our server address https://forgeai.aakashpahuja.in/sb failed (no answer); https://app.mettleup.fit/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R3  run 50056730557 job 154408049569 part UATGT:
12-17 17:53:50.984 W/ReactNativeJS(16717): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R4  same job, part UATT74 (4 lines, times 18:05:19.451, .550, .567, .901; only the time differs):
12-17 18:05:19.451 W/ReactNativeJS(22365): '[ForgeErr] our server address https://forgeai.aakashpahuja.in/sb failed (no answer); Supabase\'s own for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R5  run 50056730557 job 154408049595 part UATR878D:
12-17 18:20:41.163 W/ReactNativeJS( 3031): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R6  run 50036727912 job 154285743726 part UATF203 (2 lines, times 21:11:40.983 and 21:11:40.984):
12-17 21:11:40.983 W/ReactNativeJS(18853): '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R7  same job, final logcat copy of R6 (threadtime form; also at .984):
12-17 21:11:40.983 18853 18901 W ReactNativeJS: '[ForgeErr] our server address https://app.mettleup.fit/sb failed (no answer); https://forgeai.aakashpahuja.in/sb for 10 minutes', { [Error: fetch failed: Fetch request has been canceled] cause: undefined }
R8  same job, part UATPICS ("database call rejected", stays a finding):
12-17 19:03:48.924 W/ReactNativeJS(12858): '[ForgeErr] start/account', { [Error: Call to function 'NativeDatabase.prepareAsync' has been rejected.
L1  the whole F408 label line as GitHub's job log holds it (log line 1493 of job 154285743726):
2026-12-17T15:42:48.9908757Z [label] APP BUG crash scan: CAUGHT ERROR (UATPICS): 12-17 19:03:48.924 W/ReactNativeJS(12858): '[ForgeErr] start/account', { [Error: Call to function 'NativeDatabase.prepareAsync' has been rejected.
```

## 0. Start

- [x] 0.1 [proof below] Make a fresh worktree of origin/main on branch land/landing-train (never D:\Apps\ForgeAI\Codebase); copy this
      change folder openspec/changes/landing-train/ from plan/c11-landing-train into it unchanged. Proof:
      `git merge-base --is-ancestor 42f602a53 HEAD` exits 0 (change 10 is inside) and `git diff --stat
      origin/plan/c11-landing-train -- openspec/changes/landing-train` prints nothing.

## 1. C: the allow rule in the crash scan (apps/mobile/qa/qa_report.py)

Commit order matters for the fault row (part 3): commit 1.1 (tests, the lock) first, then commit 1.3 (code, the fix).

- [x] 1.1 Write apps/mobile/test/lib/qaServerFallback.test.ts (vitest, same harness as
      apps/mobile/test/lib/qaExpectedErrors.test.ts: copy its `findPython`, `SCRIPT` and `scan` helpers; the `scan`
      helper here also takes `passed: string[]` and `failed: string[]` and writes `part-<name lower case>.xml` in the
      folder root with `<testsuites><testsuite failures="0"/></testsuites>` for passed and `failures="1"` for failed;
      `describe.runIf(PY != null)`). One `it` per case, each test's name quoting its spec scenario. Use the real
      lines R1 to R8 above as constants. Cases and exact expectations (code = exit status, out = stdout):
      (a) part INV passed, its log `part-inv/x/device-logcat.txt` holds R1: code 0; out matches
      `/SERVER FALLBACK \(INV\): 12-17 09:28:37\.985/`, `/scan: clean/` and
      `/\[qa\] Server fallbacks: 1 \(the app moved to its next address\)/`.
      (b) the other wordings, one passed part each: R2 (from forgeai to app.mettleup.fit); R1 with "(no answer)"
      changed to "(no answer in 10 s)"; R4 (with the backslash); R4 with `Supabase\'s` changed to `Supabase's`:
      each code 0.
      (c) negative: R1 with "(no answer)" changed to "(answer 503 without the gym server's stamp)" in a passed part:
      code 1, out matches `/CAUGHT ERROR \(INV\)/`.
      (d) negative: R1 with both addresses changed to https://example.com/sb in a passed part: code 1,
      `/CAUGHT ERROR \(INV\)/`.
      (e) negative: R8 in passed part UATPICS: code 1, `/CAUGHT ERROR \(UATPICS\)/`, and no "SERVER FALLBACK".
      (e2) negative (coordinator addition, 18 Dec 2026; fault row TF-138, a real app bug): R9 "[ForgeErr] profile
      photo: start check failed" in passed part I2: code 1, `/CAUGHT ERROR \(I2\)/`, and no "SERVER FALLBACK". R9 is
      the text in R8's format, NOT a copied log line: phone run 50219836127 (part I2) was still running and its log
      could not be read; replace R9 with the real line once that run ends.
      Answer (part 10, 18 Dec 2026): R9 is now the real line, byte for byte, from run 50219836127 attempt 1,
      job 154894305651 (1-history-routines), log line 641: `12-18 11:09:01.541 W/ReactNativeJS(23055):
      '[ForgeErr] profile photo: start check failed', { [Error: Call to function
      'NativeDatabase.prepareAsync' has been rejected.` Expectations unchanged; (e2) through the scan
      script on a temp folder: code 1, CAUGHT ERROR (I2), no SERVER FALLBACK.
      (f) negative: R1 in part INV listed as failed: code 1, `/CAUGHT ERROR \(INV\)/`.
      (g) run 50056730557's shape: passed part UATGT holds R3, passed part UATT74 holds the 4 R4 lines: code 0,
      `/Server fallbacks: 5 \(the app moved to its next address\)/`, no "SERVER OR NETWORK DOWN".
      N1 below = R1 with "Fetch request has been canceled" replaced by "Network request failed" (a fallback that is
      not a canceled fetch; critic 2 finding 4: canceled fetches never count toward the outage limit).
      (h) a 3rd event (negative): passed parts P1, P2, P3 hold N1 with its time 09:28:37.985 replaced by
      09:00:00.000, 09:00:10.000 and 09:00:20.000: code 1, out matches `/SERVER OR NETWORK DOWN\? \(P3\): 3 server
      fallback events in this test piece \(at most 2 allowed\): 12-17 09:00:20\.000/`.
      (h2) the same 3 parts and times with R1 (canceled fetches): code 0, no "SERVER OR NETWORK DOWN", out matches
      `/Server fallbacks: 3 \(the app moved to its next address\); 3 canceled fetches \(not counted\); 0 counted
      events \(at most 2\)/`.
      (h3) the 8 real lines (critic 2 finding 4): passed part INV holds R1, UATR630SHORT holds R2, UATGT holds R3,
      UATT74 holds the 4 R4 lines, UATR878D holds R5 (hours apart, about 5 events if counted): code 0, no "SERVER OR
      NETWORK DOWN", out matches `/Server fallbacks: 8 \(the app moved to its next address\); 8 canceled fetches
      \(not counted\); 0 counted events/`. Fails before the canceled rule (red "SERVER OR NETWORK DOWN?").
      (i) no readable time: passed part P1 holds N1 at 09:00:00.000 plus 2 copies of N1 with the first 19
      characters removed (no time head): code 1, `/SERVER OR NETWORK DOWN\?/` (3 events).
      (j) New Year: passed part P1 holds N1 with its head "12-17 09:28:37.985" replaced by "12-31 22:00:00.000",
      "12-31 23:59:58.000" and "01-01 00:00:02.000": code 0 (2 events: the January line counts as the next year, 4 s
      after 23:59:58).
      (k) run 50036727912's shape: passed part UATF203 holds R6 twice (.983 and .984), passed part UATPICS holds R8,
      the folder's logcat.txt holds R7 twice (.983 and .984): code 1; out has 2 matches of
      `/EXCUSED IN ITS PART \(final logcat\): 12-17 21:11:40\.98[34] 18853 18901/`; the only findings are
      `CAUGHT ERROR (UATPICS)` (count the lines starting "[qa]   CAUGHT ERROR": exactly 1); no "SERVER OR NETWORK
      DOWN" (the 2 lines 1 ms apart and their 2 final copies are 1 event).
      (k2) the final copies add no event: R6 and R7 below each with "Fetch request has been canceled" replaced by
      "Network request failed" (so they count): passed part UATF203 holds R6 at 21:11:40.983 and R6 with its time
      changed to 21:20:00.000; logcat.txt holds R7 at both times: code 0, 2 matches of `/EXCUSED IN ITS PART \(final
      logcat\)/`, `/2 counted events/`, no "SERVER OR NETWORK DOWN" (2 events; if the copies counted as their own
      events it would be 4).
      (l) negative: logcat.txt holds R7 and no part log holds R6: code 1, `/CAUGHT ERROR \(final logcat\)/`.
      (m) a failed part's fallback line and its final copy (third check fix 1, 18 Dec 2026): part UATF203 listed as
      failed holds R6 (.983), logcat.txt holds R7 (.983): code 1, both `/CAUGHT ERROR \(UATF203\): 12-17
      21:11:40\.983/` and `/CAUGHT ERROR \(final logcat, copy of UATF203\): 12-17 21:11:40\.983 18853 18901/`, and
      no line matches `/CAUGHT ERROR \(final logcat\): /` (a failed part's line is never allowed, so its key is not
      in fallback_keys; the final copy with the same time, process id and text is marked as that part's copy, so
      the labeller makes it the INFO row of task 2.2). Fails before (the copy prints "(final logcat)").
      (m2) negative, the copy at another time: as (m), but logcat.txt holds R7 with its time changed to
      21:11:45.000: code 1, `/CAUGHT ERROR \(final logcat\): 12-17 21:11:45\.000/`, no "copy of" anywhere in out.
      (m3) negative, the copy from another process: as (m), but R7's "18853 18901" changed to "19999 18901": code 1,
      `/CAUGHT ERROR \(final logcat\): /`, no "copy of" anywhere in out.
      (m4) negative, not a fallback line: part UATPICS listed as failed holds R8, logcat.txt holds R8 in the
      threadtime form ("12-17 19:03:48.924 12858 12900 W ReactNativeJS: " + R8's text from "'[ForgeErr]" on): code
      1, `/CAUGHT ERROR \(final logcat\): 12-17 19:03:48\.924/`, no "copy of" anywhere in out (only SERVER FALLBACK
      lines are marked as copies).
      (n) negative: passed part UATF203 holds R6, logcat.txt holds R7 and the two CRASH lines of
      qaExpectedErrors.test.ts: code 1, `/APP CRASH \(final logcat\)/`.
      (o) run 49940420957's shape: expected-errors.txt "U1014\tstart-up failed", part U1014's log holds the BOOT line
      of qaExpectedErrors.test.ts, logcat.txt repeats BOOT in the same threadtime form: code 0, out matches
      `/EXCUSED IN ITS PART \(final logcat\)/`, no `(final logcat)` finding.
      (p) no fallback line anywhere (one passed part with a plain info line): out has the line `[qa] Server
      fallbacks: 0`.
      (q) order: in (a), the index of "scan: clean" < the index of "Server fallbacks: 1" < the index of
      "SERVER FALLBACK (INV)".
      (r) negative, the same text at another time: passed part UATF203 holds R6 (.983); logcat.txt holds R7 with its
      time 21:11:40.983 changed to 21:11:45.000: code 1, out matches `/CAUGHT ERROR \(final logcat\): 12-17
      21:11:45\.000/`.
      (s) negative, the same text from another process: passed part UATF203 holds R6; logcat.txt holds R7 with
      "18853 18901" changed to "19999 18901": code 1, `/CAUGHT ERROR \(final logcat\)/`.
      (t) a dashed part name: part-br-welcome.xml passed, part-br.xml failed (scan helper: passed ["BR-WELCOME"],
      failed ["BR"]), `part-br-welcome/x/device-logcat.txt` holds R1: code 0, out matches `/SERVER FALLBACK
      \(BR-WELCOME\): 12-17 09:28:37\.985/`.
      (u) negative: part-br-welcome.xml failed, the same log: code 1, `/CAUGHT ERROR \(BR-WELCOME\)/`.
      (v) negative, a final line with no time: passed part INV holds R1; logcat.txt holds R1 with its first 19
      characters removed: code 1, `/CAUGHT ERROR \(final logcat\)/`.
      (w) negative, same millisecond (critic 2 finding 8): passed part INV holds R1 and, right after it, R8 with its
      head "12-17 19:03:48.924 W/ReactNativeJS(12858)" replaced by "12-17 09:28:37.985 W/ReactNativeJS( 9241)" (same
      time, process id and tag as R1, a different [ForgeErr] error): code 1, out matches `/SERVER FALLBACK \(INV\):
      12-17 09:28:37\.985/` and `/CAUGHT ERROR \(INV\): 12-17 09:28:37\.985 W\/ReactNativeJS\( 9241\): '\[ForgeErr\]
      start\/account'/`. Fails with a head clause (the second line would be let through), passes without it.
      Proof (fails before): with main's qa_report.py, run case (a) by hand: make the temp folder, then
      `python apps/mobile/qa/qa_report.py scan <folder>`; it prints "CAUGHT ERROR (INV)" and exits 1. Record that
      output in the commit message.

- [x] 1.2 Edit scripts/ci/ci_scope.py: the comment on the line `"apps/mobile/qa/qa_report.py",  #
      lib/qaExpectedErrors.test.ts` becomes `# lib/qaExpectedErrors.test.ts, lib/qaServerFallback.test.ts`. Commit
      1.1 and 1.2 together as "landing-train C: tests for the server-fallback allow rule (lock)". Proof: CI's
      check-scope test (scripts/ci/test_ci_scope.py) stays green on the branch.

- [x] 1.3 [proof below] Edit apps/mobile/qa/qa_report.py (the fix), exactly as design.md "C. The exact allow rule":
      (1) next to `JS_SWALLOWED = re.compile(...)` add `OUR_SB`, `SERVER_FALLBACK` (the regex text of design.md,
      character for character), `FALLBACK_EVENTS_MAX = 2`, `FALLBACK_GAP_S = 5`, and `import datetime` with the
      other imports;
      (2) `part_of(path, out)` (critic finding 10): replace `m = re.match(r"part-([a-z0-9]+)", rel)` and its return
      with: `first = rel.split("/")[0]`; return `first[len("part-"):].upper()` when `first.startswith("part-")`,
      else `rel` (as now). So part-br-welcome/x/device-logcat.txt gives "BR-WELCOME", the name `parts()` gives
      part-br-welcome.xml; part-inv/... still gives "INV". `skipped` and `fired_dialog_taps` call the same function
      and now show the whole name of a dashed part too (that is the fix, not a side effect to undo);
      (3) move `result_of` out of `summary` to module level as `def part_result(out, part, results=None,
      timeline=None):` (results default `dict(parts(out))`, timeline default `read(os.path.join(out,
      "timeline.txt"))`), same body; `summary` calls `part_result(out, p, results, timeline)` in both places. A part
      counts as passed only when it returns exactly "passed";
      (4) a pure function `def entry_key(l):` -> `(time, pid, text)` or None: `head = ENTRY_HEAD.match(l)`; None when
      there is no head; time = `re.match(r"\d\d-\d\d \d\d:\d\d:\d\d\.\d+", l).group(0)`; pid = the first
      `re.search(r"\d+", head.group(1)[len(time):]).group(0)`; text = `l[head.end():].strip()`. Both head forms give
      the same key: R6 and R7 both give ("12-17 21:11:40.983", "18853", the text from ": '[ForgeErr]" on);
      (5) in `scan`: before the `for path in logs:` loop read `results = dict(parts(out))` and `timeline =
      read(os.path.join(out, "timeline.txt"))` once and set `fallbacks = []` (tuples (part, key, line), one per
      SERVER FALLBACK line), `copies = []` (tuples ("final logcat", key, line), the excused final copies of allowed
      fallback lines), `fallback_keys = set()`, `excused_keys = set()`, `final_excused = []`, `failed_fallback = {}`
      (key -> the failed part's name, third check fix 1) (no `allowed` set: see (7)); inside `for l in
      text.splitlines():` the first statement is `here = where`, and every `findings.append` and `warns.append` in
      the checks below (NATIVE CRASH to JS warning) uses `here` in place of `where`;
      (6) in the EXPECTED branch, before its `continue`: `k = entry_key(l)`; when k, `excused_keys.add(k)`;
      (7) right after the EXPECTED branch, before `if any(p.search(l) for p in NATIVE_CRASH):`, add: when
      `path != final and erring and SERVER_FALLBACK.search(l) and part_result(out, where, results, timeline) ==
      "passed"`: `k = entry_key(l)`, append `(where, k, l.strip())` to `fallbacks`, add k to `fallback_keys` when k
      is not None, `continue`. Every allowed line must itself match SERVER_FALLBACK: there is NO head clause and no
      `allowed` set (critic 2 finding 8, answered 18 Dec 2026), so a different [ForgeErr] line with the same
      millisecond, process id and tag is never let through. In a failed part (`path != final and erring and
      SERVER_FALLBACK.search(l)` and the part result is not "passed"): `k = entry_key(l)`; when k is not None,
      `failed_fallback.setdefault(k, where)`; no `continue`: the line falls through and stays "CAUGHT ERROR
      (<part>): <line>";
      (8) also before the NATIVE_CRASH check: when `path == final and erring and not any(p.search(l) for p in
      NATIVE_CRASH) and not ANR.search(l)`: `k = entry_key(l)`; when `k is not None and k in fallback_keys`: append
      `l.strip()` to `final_excused` and `("final logcat", k, l.strip())` to `copies`, `continue`; when `k is not
      None and k in excused_keys`: append `l.strip()` to `final_excused`, `continue`; when `k is not None and k in
      failed_fallback`: `here = f"final logcat, copy of {failed_fallback[k]}"` and go on to the checks below (it
      stays a finding, printed "CAUGHT ERROR (final logcat, copy of <part>): <line>"; the final log is read last, so
      every part's key is known by then). Any other final line (no key, or a key no part allowed, excused or failed
      with a fallback line) goes on to the checks below and stays a finding as now, "(final logcat)". java_crash
      blocks are found before the line loop and are never excused;
      (9) a pure function `def fallback_events(entries):` (entries = tuples (part, key, line)) returns a list of
      events, each a list of entries: first keep one entry per key in list order (an entry whose key is None is
      always kept); time of an entry = `datetime.datetime.strptime("2000-" + key[0], "%Y-%m-%d %H:%M:%S.%f")`, with
      year 2001 for a time starting "01-" when any kept time starts "12-"; an entry with no key, or whose time does
      not parse, is an event of its own; sort the timed entries by time; a gap over `FALLBACK_GAP_S` seconds from
      the previous entry starts a new event; the untimed events go after the timed ones, in list order;
      (10) after the line loops (critic 2 finding 4, answered 18 Dec 2026: a canceled fetch is allowed and listed but
      never counted): `CANCELED_FETCH = "Fetch request has been canceled"` at module level next to
      `FALLBACK_GAP_S`; `canceled = [e for e in fallbacks if CANCELED_FETCH in e[2]]`; `events =
      fallback_events([e for e in fallbacks + copies if CANCELED_FETCH not in e[2]])` (part entries first, so a copy
      always joins its part's entry); when `len(events) > FALLBACK_EVENTS_MAX`, append the finding
      `f"SERVER OR NETWORK DOWN? ({e[0][0]}): {len(events)} server fallback events in this test piece (at most
      {FALLBACK_EVENTS_MAX} allowed): {e[0][2]}"` where `e = events[FALLBACK_EVENTS_MAX]`;
      (11) scan.txt lines, after the findings block or the clean line and before the "JS warnings" block: when
      `fallbacks`: `[qa] Server fallbacks: <len(fallbacks)> (the app moved to its next address); <len(canceled)>
      canceled fetches (not counted); <len(events)> counted events (at most <FALLBACK_EVENTS_MAX>)`, then
      `[qa]   SERVER FALLBACK (<part>): <line>` for each of `fallbacks`, then `[qa]   EXCUSED IN ITS PART (final
      logcat): <line>` for each of `final_excused`; when there are none: `[qa] Server fallbacks: 0`, then the
      `final_excused` lines the same way (an excused expected line is still listed). Never cut these lists. The
      count is SERVER FALLBACK lines only; the summary's "Crash / ANR / JS-error scan" block already copies scan.txt;
      (12) the `expected_errors` docstring: "anywhere else (another part, the final logcat) the same line still
      fails" becomes "anywhere else (another part, the final logcat) the same line still fails, unless a part's own
      log excused the same moment (same time, process id and text)"; in
      apps/mobile/test/lib/qaExpectedErrors.test.ts the header line " *   - the same line in another part, or in
      the final logcat, still fails the run;" becomes " *   - the same line in another part, or in the final logcat,
      still fails the run, unless a part's own log excused the same moment (same time, process id and text);" (that
      test's own final-logcat case has no part log, so it still fails: keep it unchanged). Commit as
      "landing-train C: the scan allows the app's server fallback line in a passed part (fix)". Proof: case (a) by
      hand now exits 0 and prints "SERVER FALLBACK (INV)"; CI runs both test files.

## 2. C.4 to C.6: the labeller (scripts/ci/qa_label.py)

- [x] 2.1 INFO rows in scripts/ci/qa_label.py: in `label_dir`'s flow loop, after `flow = ...` and before
      `label_flow`, when `rel.split("/")[0].startswith("info-")`: build the row the same way, put it in
      `info` (a new list) instead of `rows`, add the flow and the folder to `labelled`, `continue`. `label_dir`
      returns `{"rows": rows, "info": info, "flaky": flaky, "resets": resets}`. `markdown` adds, after the rows
      table or "No red flow or check.", one line per info row: `**INFO** (information only, never fails the run):
      <flow>: <why>`. `report` gathers `d.get("info", [])` from each labels.json into `res["info"]` (with
      `shard`). Tests in scripts/ci/test_qa_label.py: a folder with `info-w3l1f/real-workout-w3-line/commands-x.json`
      made by `shutil.copytree(UA2, os.path.join(tmp, "info-w3l1f"))` (the UA2 fixture the existing
      test_dir_labels_every_failed_flow_and_reads_flaky_lines copies) gives `rows == []`, `len(info) == 1`, and the
      markdown holds "**INFO** (information only, never fails the run): "; negative: the same copy under `part-ua2/`
      gives one red row and no info row (as before). Proof: the test fails before (rows has an UNKNOWN row).

- [x] 2.2 SERVER OR NETWORK DOWN in scripts/ci/qa_label.py: `SCAN_FIND` gains `SERVER OR NETWORK DOWN\?` in its
      alternation; in `label_dir`'s scan loop a match whose text starts with "SERVER OR NETWORK DOWN?" makes
      `row(UNKNOWN, "crash scan", <text> + "; check app.mettleup.fit, then re-run: gh run rerun <id> --failed")`
      (the `<id>` stays as written). Test in scripts/ci/test_qa_label.py: a scan.txt with "[qa] CRASH / ANR /
      JS-ERROR SCAN: 1 finding(s)" and "[qa]   SERVER OR NETWORK DOWN? (P3): 3 server fallback events in this test
      piece (at most 2 allowed): x" gives one UNKNOWN row whose why ends with "; check app.mettleup.fit, then re-run:
      gh run rerun <id> --failed" and does not hold "outage alarm"; negative: a scan.txt that also holds "[qa]
      Server fallbacks: 2 (the app moved to its next address)" and "[qa]   SERVER FALLBACK (INV): y" gives no row
      for those two lines. Proof: fails before (no row for the DOWN line).
      Answer (build blocker, 18 Dec 2026): SCAN_FIND's trailing `\b` cannot match after "DOWN?" ("?" then a space
      is no word boundary), so the trailing `\b` becomes `(?!\w)`; every existing alternative ends in a word
      character, so they match exactly as before. Extra test: the real "SERVER OR NETWORK DOWN? (P3): ..." line
      matches SCAN_FIND, and an existing phrase followed by a letter ("CAUGHT ERRORS") still does not.
      Fallback line in a failed part (critic 2 finding 3, answered 18 Dec 2026), same file: add `OUR_SB` and
      `SERVER_FALLBACK` near SCAN_FIND, character for character the same regex text as design.md C gives
      qa_report.py (a copy: qa_label cannot import apps/mobile/qa); in `label_dir`'s scan loop, before the APP_BUG
      append: `why = l.replace("[qa]", "").strip()`; when `fm := re.match(r"CAUGHT ERROR \(([^)]*)\): (.*)", why)`
      and `fm.group(1) != "final logcat"` and `SERVER_FALLBACK.search(fm.group(2))`: append `row(UNKNOWN, "crash
      scan", short("INFO: server fallback line in a failed part (not the cause): " + fm.group(2), 300))` to `info`
      (the list of 2.1) and `continue`; never to `rows`, so it is never WRONG TEST, never a time-lost row and never
      in the labels `should_rerun` reads. (After C a passed part never reports this line, so a part-named one is
      from a failed part; task 1.3 (8) marks the final-log copy of a failed part's line "(final logcat, copy of
      <part>)", whose group(1) is not "final logcat", so it is an INFO row too (third check fix 1, 18 Dec 2026); a
      plain "(final logcat)" one has no matching failed part and stays an APP BUG row, as design.md C says.) Tests in
      scripts/ci/test_qa_label.py class `FallbackInFailedPart`: a scan.txt with "[qa] CRASH / ANR / JS-ERROR SCAN: 1
      finding(s)" and "[qa]   CAUGHT ERROR (UATF203): " + R6 -> `rows == []`, one info row whose why starts "INFO:
      server fallback line in a failed part (not the cause): 12-17 21:11:40.983", and the markdown holds
      "**INFO** (information only, never fails the run): crash scan: INFO: server fallback"; the final copy:
      "[qa]   CAUGHT ERROR (final logcat, copy of UATF203): " + R7 -> `rows == []`, one info row whose why starts "INFO:
      server fallback line in a failed part (not the cause): 12-17 21:11:40.983 18853 18901" (fails before: an APP
      BUG row); both lines in one scan.txt -> `rows == []`, two info rows; negative, no matching failed part: the
      same line as "CAUGHT ERROR (final logcat): " + R7 -> one APP BUG row, no info row; negative: "CAUGHT ERROR (UATPICS): "
      + R8 -> one APP BUG row (not a fallback line); a lock against drift: load apps/mobile/qa/qa_report.py
      with `importlib.util.spec_from_file_location` from ROOT (add `ROOT =
      os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))` to qa_label.py here) and assert `qa_report.SERVER_FALLBACK.pattern ==
      qa_label.SERVER_FALLBACK.pattern`. Proof: fails
      before (the R6 row is an APP BUG row).

- [x] 2.3 [proof below] The too-broad rules, shared by the fault-log check and the labeller (design.md C.4 to C.6, critic finding
      6). (1) New file scripts/ci/fixtures/real_app_errors.txt (UTF-8, no byte-order mark), exactly these 6 lines in
      the labeller's why form (the first three in Android's own log formats; the last three are the real lines R8 and
      R1 above with their label heads):
      `APP CRASH (UATA1): 10-17 18:00:06.000  1234  1234 E AndroidRuntime: FATAL EXCEPTION: main Process: com.mettleup.app, PID: 1234`
      `NATIVE CRASH (UATA1): 12-17 10:00:00.000  1234  1234 F libc    : Fatal signal 11 (SIGSEGV), code 1 (SEGV_MAPERR), fault addr 0x0 in tid 1234 (mqt_js), pid 1234 (com.mettleup.app)`
      `ANR (UATA1): 12-17 10:00:00.000   500   520 E ActivityManager: ANR in com.mettleup.app (com.mettleup.app/.MainActivity)`
      `CAUGHT ERROR (UATA1): 12-17 10:00:00.000 W/ReactNativeJS( 1234): '[ForgeErr] workout/save', { [TypeError: Cannot read property 'id' of undefined] }`
      `CAUGHT ERROR (UATPICS): ` + R8 (byte for byte)
      `CAUGHT ERROR (INV): ` + R1 with both addresses changed to https://example.invalid/sb.
      (2) In scripts/ci/test_faults.py add `REAL_APP_ERRORS = os.path.join(HERE, "fixtures", "real_app_errors.txt")`
      and a pure `def line_problems(line, real=None):` returning a list of messages, `real` defaulting to the
      non-empty lines of REAL_APP_ERRORS (read once and cached; a missing file gives the message "fixtures/
      real_app_errors.txt is missing" so a broken checkout never lets a pattern through): when `re.compile(line)`
      raises `re.error`, return exactly ["line must be a valid Python pattern"]; else, in this order, add "line must
      start with CAUGHT ERROR: only caught-error rows can be relabelled" when `not line.startswith("CAUGHT ERROR")`;
      add "line is too broad: at least 20 plain characters" when, after removing the texts `.*?`, `.+?`, `.*`, `.+`,
      `\S+`, `\S*`, `\w+` and `[^)]*` (in that order, as plain text) and then every character of `\()[]{}|^$.?*+`,
      fewer than 20 characters are left; add "line also matches a real app error: <that line>" for the first real
      line that `re.search(line, real_line)` matches. Tests in scripts/ci/test_test_faults.py class `LineProblems`:
      the line of design.md F (with real = the fixture file) gives []; `.*` gives exactly 3 messages: "must start",
      "too broad" and "line also matches a real app error: APP CRASH (UATA1): ..." (the 1st fixture line);
      `CAUGHT ERROR .*` gives exactly 2: "line is too broad: at least 20 plain characters" and "line also matches a
      real app error: CAUGHT ERROR (UATA1): ..." (the 4th fixture line); `CAUGHT ERROR
      \([^)]*\): .*'\[ForgeErr\] start/account'` gives exactly the one "line also matches a real app error: CAUGHT
      ERROR (UATPICS): ..." message; `(` gives exactly ["line must be a valid Python pattern"]; the fixture file has
      6 non-empty lines and its 6th line holds "example.invalid". Proof: fails before (no line_problems).

- [x] 2.4 [proof below] Known faulty lines in scripts/ci/qa_label.py (design.md C.4 to C.6): use ROOT (added in 2.2), add a module value `_FAULT_ROWS =
      "unread"` (the cache), and `def main_fault_rows():` that returns the cache when it is not "unread"; else runs
      `subprocess.run(["git", "rev-parse", "--is-shallow-repository"], cwd=ROOT, capture_output=True, text=True,
      timeout=30)`; then `subprocess.run(["git", "fetch", "--quiet", "--no-tags"] + (["--depth=1"] if <that output,
      stripped, is "true"> else []) + ["origin", "main"], cwd=ROOT, capture_output=True, text=True, timeout=120)`
      (critic 2 finding 7, answered 18 Dec 2026: main lands in FETCH_HEAD, no ref is written, so the fetch is never
      refused as a non-fast-forward, and a full clone is never made shallow), then `subprocess.run(["git", "show",
      "FETCH_HEAD:docs/qa/test-faults.jsonl"], cwd=ROOT, capture_output=True, text=True, timeout=60)`; a non-zero
      exit of the fetch or the show, an `OSError` or `subprocess.SubprocessError`, or any non-empty line that
      is not JSON gives None; else the list of parsed rows. It stores the answer in `_FAULT_ROWS` and returns it
      (read once a run). Never the branch's own docs/qa/test-faults.jsonl. Add `FAULT_LOG_UNREAD = "Known faulty
      lines: main's fault log could not be read; no row was relabelled."` and `def known_faulty(rows, log_rows, failed_parts=()):`
      (`import test_faults` inside it): for each row whose why starts with "CAUGHT ERROR" and whose part (the text in
      `re.match(r"CAUGHT ERROR \(([^)]*)\)", why)`) is NOT in failed_parts (critic 2 finding 3: a failed part's row is
      skipped, never WRONG TEST, never a time-lost row, never a reason to re-run), the first fault row in
      list order whose "verdict" is WRONG_TEST or CHECKER, that has a "line", whose `test_faults.line_problems(line)`
      is empty, and with `re.search(line, row["why"])`, turns the row into label WRONG TEST, why `short("known faulty
      test: " + id + ": " + old why, 300)`; every other row is untouched (CRASH, NATIVE CRASH, ANR, SERVER OR
      NETWORK DOWN and all non-scan rows). Returns rows. Calls, read lazily (main's log is fetched only when some row's
      why starts with "CAUGHT ERROR"): at the end of `label_dir` before its sort, `log_rows = main_fault_rows()`,
      `failed = {w[len("part-"):].upper() for w in (r.get("where") or "" for r in rows) if w.startswith("part-")} |
      {os.path.basename(p)[len("part-"):-len(".xml")].upper() for p in glob.glob(os.path.join(root, "part-*.xml")) if
      re.search(r'failures="[1-9]', read_text(p))}`, `known_faulty(rows, log_rows or [], failed)`, and the returned dict gains `"fault_log_unread": log_rows is None`
      (False when no row needed it); in `label_job` before `r["job"] = ...` the same for `[r]` with no failed_parts (a job log does not say
      which parts failed). `markdown` adds, after
      the INFO lines, `FAULT_LOG_UNREAD` on its own line when `res.get("fault_log_unread")`; `report` sets
      `res["fault_log_unread"] = True` when any labels.json holds it true. Tests in scripts/ci/test_qa_label.py: a
      `setUpModule()` that sets `qa_label._FAULT_ROWS = []` (no test reaches git; the two main_fault_rows tests set it
      back to "unread" and restore it); class `KnownFaulty` with log_rows given directly: the why "CAUGHT ERROR
      (UATF203): " + R6 with a WRONG_TEST row {"id": "TF-138", "line": <design.md F's line>} becomes WRONG TEST
      "known faulty test: TF-138: CAUGHT ERROR (UATF203): ..."; negatives: the why "SERVER OR NETWORK DOWN? (P3): 3
      server fallback events ...: " + R1 keeps UNKNOWN; an "APP CRASH (UATA1): ..." why with a fault row whose line
      is `APP CRASH.*` keeps APP BUG; "CAUGHT ERROR (UATPICS): " + R8 keeps APP BUG; a fault row whose line is `.*`
      or `(` is skipped with no error; a CLOUD verdict row with the matching line is ignored; failed parts (critic 2
      finding 3): the TF-138 case with `failed_parts={"UATF203"}` keeps APP BUG and its why unchanged (fails before:
      no failed_parts), and with `failed_parts={"INV"}` still becomes WRONG TEST (negative: only the named part is
      skipped); through `label_dir`: a folder with part-uatf203.xml holding `failures="1"`, scan.txt holding "[qa]
      CRASH / ANR / JS-ERROR SCAN: 1 finding(s)" and "[qa]   CAUGHT ERROR (UATF203): " + R6, and `_FAULT_ROWS` set
      to the TF-138 row -> no WRONG TEST row and no "known faulty test" text in rows, one INFO row (2.2);
      `main_fault_rows` with
      `subprocess.run` patched to return exit 1 gives None, and `markdown({"rows": [], "fault_log_unread": True})`
      holds FAULT_LOG_UNREAD; patched to return one TF row line gives that row. The fetch commands (record the
      patched calls): with rev-parse answering "true" the fetch is exactly `["git", "fetch", "--quiet", "--no-tags",
      "--depth=1", "origin", "main"]`; with "false" it is the same without "--depth=1" (negative: a full clone is
      never fetched with --depth); the show reads "FETCH_HEAD:docs/qa/test-faults.jsonl"; negative: no recorded
      call holds "refs/remotes/origin/main" or an argument starting with "+". Proof: fails before (no
      known_faulty).

- [x] 2.5 [scripts/ci/qa_label.py] Commit 2.1 to 2.4 as "landing-train C.4-C.6: INFO rows, server-down rows, known
      faulty lines and the too-broad rules". Also add `qa_label._FAULT_ROWS = []` in a `setUpModule()` (add one, or
      add the line to the one there; `import qa_label` inside it) of
      scripts/ci/test_fix_me.py (it calls `label_job` through fix_me.py). Proof: run `python -m unittest discover -s
      scripts/ci -p test_qa_label.py` and `python -m unittest discover -s scripts/ci -p test_test_faults.py`
      locally once each (seconds); CI runs them again.

## 3. F: the fault row (docs/qa/test-faults.jsonl, scripts/ci/test_faults.py)

- [x] 3.1 scripts/ci/test_faults.py: add to `CAUSES` the key `"test-flags-designed-app-line"` with the text "a
      phone-test scan rule failed a line the app writes by design (the server fallback); lock: the exact allow line
      and its test" (one entry, same style as its neighbours), and add the key to `TEST_CAUSES`. In `row_problems`,
      after the run_minutes check: when `"line" in r`, extend the problems with `line_problems(r["line"])` (task
      2.3). Tests in scripts/ci/test_test_faults.py: a WRONG_TEST row with cause test-flags-designed-app-line, a fix
      sha, a lock sha and the line of design.md F has no problems; negatives: the same row with line "(" has exactly
      the problem "line must be a valid Python pattern"; with line `.*` it has the "line must start with CAUGHT
      ERROR: ..." problem; with line `CAUGHT ERROR .*` it has "line is too broad: at least 20 plain characters"; with
      the F408-matching line of task 2.3 it has "line also matches a real app error: CAUGHT ERROR (UATPICS): ...";
      a row with an unknown cause still reports the cause problem. Proof: fails before (cause unknown). Commit as
      "landing-train F: a cause for a scan rule that fails a designed app line; line patterns are checked".

- [x] 3.2 [proof below, scripts/ci/test_faults.py] Work out the new id at this moment: `git fetch origin`, then
      `python -c "import sys; sys.path.insert(0, 'scripts/ci'); import test_faults as t; print(t.next_number(t.taken_rows()))"`
      (main and every land/ branch). It printed 138 on 18 Dec 2026; use the number it prints now, written TF-<n>
      (call it TF-N below). Proof: the printed number is in the commit message of 3.4.

- [x] 3.3 [proof below, scripts/ci/test_faults.py] TF-119 and TF-120 fix commit: read main first with
      `git show origin/main:docs/qa/test-faults.jsonl | grep -E '"id": "TF-1(19|20)"'`. When both rows still say
      `"fix": "fc2c4ebc7"` (a commit that is not on main; flaky-fence landed as the squash 9ff3b0185), change both to
      `"fix": "9ff3b0185"` in docs/qa/test-faults.jsonl, nothing else on those rows. When main already shows another
      value, leave both rows untouched and write "TF-119/TF-120 already repointed on main" in the 3.4 commit
      message. Proof: `python scripts/ci/test_faults.py check --ref WORKTREE` prints "ok" after 3.4.

- [x] 3.4 Add the row to the end of docs/qa/test-faults.jsonl (one line, keys in this order): `{"id": "TF-N", "date":
      "2026-12-17", "workflow": "qa-device.yml", "signature": "Android device QA crash scan: CAUGHT ERROR '[ForgeErr]
      our server address ... failed (no answer)' in parts that passed (the app's designed server fallback)", "runs":
      [49940420957, 50012002281, 50036724269, 50036727912, 50056730557], "verdict": "WRONG_TEST", "cause":
      "test-flags-designed-app-line", "what": "The crash scan failed the app's own line for one of our two server
      addresses not answering and the app moving to the next address, in parts whose test passed (INV, UATR630SHORT,
      UATGT, UATT74, UATR878D, UATF203). The scan now allows that exact line in a passed part, at most 2 events per
      test piece (canceled fetches listed, not counted). Run 50012002281 is also TF-136 (flaky-fence, CLOUD) and run 49940420957 also TF-121 (APP_BUG,
      U1014).", "fix": "<sha12 of commit 1.3>", "lock": "<sha12 of commit 1.1>", "line": "<the line of design.md F,
      JSON-escaped: each backslash doubled>"}`. Then run `python scripts/ci/test_faults.py minutes` (fills
      run_minutes from GitHub). Proof: `python scripts/ci/test_faults.py check --ref WORKTREE` prints "ok" (no
      BAD ROW, no id clash), and `python -c "import json,re; r=json.loads(open('docs/qa/test-faults.jsonl',
      encoding='utf-8').read().splitlines()[-1]); print(bool(re.search(r['line'], 'CAUGHT ERROR (UATF203): ' +
      open('r6.txt', encoding='utf-8').read().strip())))"` prints True, with r6.txt holding line R6 (a temp file
      outside the repo).
      Answer: fill only the new row (run_minutes 1019.2 set on TF-139 alone; `minutes` has no id option and would
      rewrite all 121 rows; the other 120 rows unchanged).

- [x] 3.5 Add the time-lost row to docs/TIME-LOST/time-lost-to-faulty-tests.md, as the last row of the table under
      "## Every faulty-test case" (header "| Row | Date | Test | Cause | What happened | Red runs | Minutes |"):
      `| TF-N | 2026-12-17 | phone: crash scan, server fallback line (INV, UATR630SHORT, UATGT, UATT74, UATR878D,
      UATF203; both phones) | test-flags-designed-app-line | The scan failed the app's designed "our server address
      ... failed (no answer)" line in parts that passed. Fixed in <sha12 of 1.3>: a passed part's exact fallback
      line is allowed, at most 2 events a test piece (canceled fetches listed, not counted). Runs 50012002281 (TF-136) and 49940420957 (TF-121) are
      counted under those rows. | 50036724269, 50036727912, 50056730557 | <M> |` where M = the whole minutes printed
      by `python -c "import sys; sys.path.insert(0, 'scripts/ci'); import test_faults as t;
      print(round(t.run_minutes([50036724269, 50036727912, 50056730557])))"`. Commit 3.3 to 3.5 as one commit
      "landing-train F: TF-N, one row for the 17 Dec server-fallback reds" (body: the id from 3.2, the 3.3 outcome).
      Proof: the time-lost hook (~/.claude/hooks/time_lost_guard.py) passes on the next chat turn, and
      `python scripts/ci/test_faults.py check --ref WORKTREE` prints "ok".

## 4. G2: the re-run robot reads crash-scan labels (scripts/ci/qa_label.py) - BEFORE part 5

- [x] 4.1 Test first, in scripts/ci/test_qa_label.py, class `JobLogLabelLines`:
      (a) `qa_label.label_log(L1 + "\n2026-12-17T15:42:48.3605931Z ##[error]The process '/usr/bin/sh' failed with
      exit code 1\n")` returns label "APP BUG", flow "crash scan", and a why that holds "NativeDatabase.prepareAsync";
      (b) negative: the same with "[label] APP BUG crash scan:" changed to "[label] WRONG TEST crash scan: known
      faulty test: TF-138:" returns label "WRONG TEST" and flow "crash scan" (not APP BUG);
      (c) still works: "2026-12-17T10:00:00.0000000Z [label] UNKNOWN uat-a2: wanted text 'x'" plus the same error
      line returns UNKNOWN with flow "uat-a2";
      (d) still works: "[qa] WHY u401: WRONG TEST: tapped too early" plus the error line returns WRONG TEST, flow
      "u401";
      (e) the existing test_the_job_log_shows_the_part_failed stays as it is.
      Proof (fails before): run `python -m unittest discover -s scripts/ci -p test_qa_label.py` with main's
      qa_label.py: (a) fails (today the label line is skipped, the log falls to UNKNOWN or CLOUD).

- [x] 4.2 Edit scripts/ci/qa_label.py `label_log`: in the "labels the run already wrote" loop, the pattern
      `r"\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (\S+): (.*)"` becomes
      `r"\[label\] (APP BUG|WRONG TEST|CLOUD MACHINE|UNKNOWN) (.+?): (.*)"`; the `[qa] WHY` pattern stays. Commit
      4.1 and 4.2 as "landing-train G2: the job-log reader reads crash-scan labels (flow names with a space)". Proof:
      the same unittest run passes, all 4.1 cases included.

## 5. G: one re-run by itself on land/ branches (qa_label.py, qa-cloud-retry.yml, land.py)

- [x] 5.1 [proof below] scripts/ci/qa_label.py `should_rerun(labels, attempt, conclusion, newer, branch="",
      workflow="", unread=False)` (design.md G1): returns False unless `attempt == 1 and conclusion == "failure" and
      not newer and not unread`; then, when `branch.startswith("land/") and workflow == "qa-device.yml"`: `APP_BUG
      not in labels` (an empty list re-runs); else `bool(labels) and all(l == CLOUD for l in labels)` (as now).
      Docstring: "T-05 and landing-train G: re-run a finished run's failed jobs once. An Android phone run
      (qa-device.yml) on a land/ branch: when no red job is an app bug. iPhone, journeys and other branches: only
      when every red job is the cloud machine. Never with an unread log." Add a pure `def newer_run(run, others):`
      (design.md G1b): `key = lambda r: (LAND_KEY.search(r.get("display_title") or "") or [None, None])[1]` with
      `LAND_KEY = re.compile(r" \[land ([0-9a-f]{12})\]$")`, `bare = lambda r: LAND_KEY.sub("",
      r.get("display_title") or "")`; for each `o` in others with `o["id"] != run["id"]` and `o.get("created_at",
      "") > run.get("created_at", "")`: on a land/ branch (`run.get("head_branch", "").startswith("land/")`) it is
      newer when `key(o) != key(run) or bare(o) == bare(run)`; on other branches when `o.get("display_title") ==
      run.get("display_title")` (as now). Tests in scripts/ci/test_qa_label.py: class `RerunTable`, one `subTest`
      per cell of design.md's re-run table, named "<row> / <column>", the columns being (branch "land/x", workflow
      "qa-device.yml"), (branch "land/x", workflow "ios.yml" and again "qa-journeys.yml") and (branch "main",
      workflow "qa-device.yml"); rows: none = []; CLOUD only = [CLOUD]; WRONG TEST only; UNKNOWN only; CLOUD +
      WRONG TEST + UNKNOWN; any APP BUG = [APP_BUG, WRONG_TEST]; log not read = [UNKNOWN] with unread=True; attempt
      2, both newer rows (newer=True) and conclusion "cancelled" with [CLOUD]; the other-profile row = [WRONG_TEST]
      with newer=False, land/x qa-device.yml column only (its "not applicable" cells have no subTest); the fork row is
      tested through `cloud_retry` in 5.2. Class `NewerRun`: on land/x with keys k1 = "aaaaaaaaaaaa", k2 =
      "bbbbbbbbbbbb": a later "Device QA (Android emulator) [land k1]" for a red run of the same title -> True; a
      later "Device QA (Android emulator) [land k2]" -> True; negative: a later "Device QA (owner phone, api 34)
      [land k1]" -> False; negative: an earlier run with k2 -> False; on main: a later run of the same title -> True,
      a later run of another title -> False. The old test_rerun_decision stays and passes (its calls have no branch).
      Proof: fails before (no newer_run; the land/ qa-device.yml cells with WRONG TEST, UNKNOWN or no labels return
      False).

- [x] 5.2 [proof below] scripts/ci/qa_label.py `job_log` and `cloud_retry` (design.md G1a, G1b, G3): `job_log`
      returns None (not "") when the log cannot be read; `label_job` keeps working with None (it already reads
      `log_text or ""`). In `cloud_retry`: for each red job `text = job_log(...)`; when text is None, the job's row
      is `row(UNKNOWN, j.get("name", "job"), "log could not be read: no automatic re-run")` with `job` set, and
      `unread = True`; else `label_job(j, text)` as now. The newer read becomes `newer = newer_run(run,
      others.get("workflow_runs", []))` (a read error still sets newer True). `go = own and should_rerun(labels,
      run.get("run_attempt", 1), run.get("conclusion"), newer, branch=run.get("head_branch", ""),
      workflow=os.path.basename(run.get("path", "")), unread=unread)`. The markdown call gets `{"rows": rows,
      "fault_log_unread": _FAULT_ROWS is None}`. The "No re-run" reason is the first that holds, in this
      order: unread: "log could not be read: no automatic re-run"; APP_BUG in labels: "an APP BUG row: a crash that
      passes once is still a bug"; attempt not 1: "not the first attempt"; newer: "a newer run started (a later run
      of the same kind, or one for a newer change key)"; conclusion not "failure": "the run was not 'failure'
      (cancelled? a red canary stops its round: re-run it by hand)"; not own: "not this repository's own dispatch,
      schedule or push"; rows present: "a red job is not the cloud machine (only Android phone runs on land/ branches
      re-run other reds)"; else "no red job". The started line on a land/ branch for qa-device.yml is design.md G3's
      text exactly: "**Re-run started** (land/ branch: no red job is an app bug). Only the failed and cancelled jobs
      run again; green jobs and the build are kept. Attempt 1 stays red in the record; a part that turns green is
      listed as flaky."; everywhere else the started line stays as now. Tests in scripts/ci/test_qa_label.py class
      `CloudRetry` with `qa_label.api` and `qa_label.job_log` replaced by fakes (unittest.mock.patch; the fake api
      answers the run, its jobs and `{"workflow_runs": <a list per case>}` for the newer-run read, and records
      POSTs; the run is `{"id": 7, "run_attempt": 1, "conclusion": "failure", "event": "workflow_dispatch",
      "head_repository": {"full_name": "aucksy/ForgeAI"}, "head_branch": "land/x", "path":
      ".github/workflows/qa-device.yml", "display_title": "Device QA (Android emulator) [land aaaaaaaaaaaa]",
      "created_at": "2026-12-18T10:00:00Z", "workflow_id": 1}` changed per case; the red job is `{"id": 1, "name":
      "device-qa (8-uat-e)", "conclusion": "failure", "steps": [{"name": "Set up job", "conclusion": "success"},
      {"name": "Run the phone test", "conclusion": "failure"}]}`): (a) its log is L1 plus the error line: returns
      False, the printed text holds "No re-run: an APP BUG row: a crash that passes once is still a bug." and no POST
      was made; (b) the WRONG TEST log of 4.1 (b): True, one POST to ".../rerun-failed-jobs", the text holds
      "**Re-run started** (land/ branch: no red job is an app bug)"; (c) negative: (b) on branch main: False, "a red
      job is not the cloud machine (only Android phone runs on land/ branches re-run other reds)"; (d) negative: (b)
      with path ".github/workflows/ios.yml", and again with ".github/workflows/qa-journeys.yml": False, the same
      reason; (e) still works: (d) with the red job's `"steps": []` (label_job reads that as CLOUD MACHINE "no runner
      picked the job (no step ran)"): True;
      (f) negative: fork (head_repository other/ForgeAI): False, "not this repository's own dispatch, schedule or
      push"; (g) negative: run_attempt 2: False, "not the first attempt"; (h) negative: the newer-run list holds a
      run created 10:05 titled "... [land bbbbbbbbbbbb]": False, "a newer run started (a later run of the same kind,
      or one for a newer change key)"; (i) the list holds "Device QA (owner phone, api 34) [land aaaaaaaaaaaa]" at
      10:05: True; (j) negative: job_log returns None: False, the text holds "log could not be read: no automatic
      re-run" twice (row and reason), on land/x and on main; (k) negative: conclusion "cancelled": False, "the run was
      not 'failure' (cancelled? a red canary stops its round: re-run it by hand)". Proof: fails before.

- [x] 5.3 [proof below] .github/workflows/qa-cloud-retry.yml (design.md G4, G6): replace the comment lines from the
      one starting "# R-884 (TEST-SYSTEM-REVIEW T-05" through the one ending "= no re-run, nothing hidden." with
      these words (keep the "# Never:" lines and the workflow_call lines after them as they are):
      "# R-884 (TEST-SYSTEM-REVIEW T-05, owner 4 Dec 2026: \"I just don't want time wasted in incorrect test
      cases\"), widened by landing-train (F406 change 11, R-1091, 18 Dec 2026). Every red job is labelled from its
      own log by scripts/ci/qa_label.py (APP BUG, WRONG TEST, CLOUD MACHINE or UNKNOWN). Then its failed jobs run
      once more by themselves: for an Android phone run (qa-device.yml) on a land/ branch when no red job is an APP
      BUG; for iPhone runs, cross-role journeys and every other branch only when every red job is the cloud machine
      (no runner, the emulator did not boot, a download failed, \"iOS driver not ready in time\", a refused port).
      An app bug never re-runs, on any branch: a crash that passes once is still a bug. An unread log never
      re-runs. Nothing hidden: attempt 1 stays red in the run record, and every Android red-then-green goes on the
      fix-me list as flaky. Green jobs and the app build are kept (GitHub's \"re-run failed jobs\"; cancelled pieces
      of a fail-fast round run again too)." (as comment lines of at most 118 characters, each starting "# "). The
      checkout step stays as it is (`sparse-checkout: scripts/ci`): `known_faulty` reads main's fault log with git
      show, which works in that checkout. No trigger, `if:`, permission or timeout changes. Test in
      scripts/ci/test_qa_label.py `test_the_retry_workflow_states_the_rules`: the comment lines (each with its
      leading "# " removed, joined with single spaces) hold "for an Android phone run (qa-device.yml) on a land/
      branch when no red job is an APP BUG", "An app bug never re-runs, on any branch", "An unread log never
      re-runs", "every Android red-then-green goes on the fix-me list"; the file holds "sparse-checkout: scripts/ci",
      "types: [completed]" and "timeout-minutes: 15". Proof: fails before (no such words).

- [x] 5.4 scripts/ci/land.py `phone_line`: in the bits loop, when `res == "wait"` and `run` and
      `(run.get("run_attempt") or 1) > 1`: login = `(run.get("triggering_actor") or {}).get("login") or "unknown"`;
      the bit is `f"{it['id']}: re-running its red jobs by itself (attempt {n}) (run {run['id']})"` when login is
      "github-actions[bot]", else `f"{it['id']}: re-running its red jobs (attempt {n}, started by {login}) (run
      {run['id']})"`. Tests in scripts/ci/test_land.py class `RerunLine`: a going attempt-2 run with
      triggering_actor github-actions[bot] gives "a: re-running its red jobs by itself (attempt 2) (run 7)"; with
      aucksy gives "a: re-running its red jobs (attempt 2, started by aucksy) (run 7)" and never "by itself";
      negative: a going attempt-1 run gives the old "a wait (run 7)"; still works: a passed attempt-2 run still
      shows "FLAKY: passed on re-run attempt 2". Proof: fails before.

- [x] 5.5 [proof below] Commit 5.1 to 5.4 as "landing-train G: a land/ branch's red with no app-bug row re-runs once by itself".
      Proof: `python -m unittest discover -s scripts/ci -p test_qa_label.py` passes locally; test_land.py runs in
      CI (and in land.yml's own self-test step).

## 6. D: the robot wakes itself (scripts/ci/land.py, .github/workflows/land.yml, new land-rearm.yml)

- [x] 6.1 scripts/ci/land.py, pure parts: add `REARM_SLEEP_MIN = 28` near `STUCK_AFTER_S`; add
      `def wait_reason(a, st):` (PURE) returning: "wait" -> "CI or main's check is going"; "kick" or "retry" ->
      "ci.yml started"; "rebase" or "rebase_land" -> None when `st.get("conflict") or st.get("deleted") or
      st.get("landed")`, else "rebased, CI started"; "phones_wait" -> "phone tests going or due" when
      `st["phones"].get("later")` or any item result is "wait", "missing" or "retry", else None; "land" -> "main moved
      while landing" when `st.get("land_failed")`, else None; anything else -> None. Add
      `def note_wait(waits, b, a, st):` (PURE apart from appending) -> appends `(b, wait_reason(a, st))` to waits
      when that is not None. `def rearm_plan(waits):` (PURE) -> `{"wanted": bool(waits), "why": "; ".join(f"{b}:
      {w}" for b, w in waits), "sleep_minutes": REARM_SLEEP_MIN}`; `def rearm_path(env=os.environ):` ->
      `os.path.join(env.get("RUNNER_TEMP") or tempfile.gettempdir(), "land-rearm.json")`; `def
      write_rearm(waits):` writes `json.dumps(rearm_plan(waits))` to `rearm_path()`; `def sweep_event(env):` (PURE)
      -> "schedule" when `env.get("REARM_RUN")`, else `env.get("GITHUB_EVENT_NAME", "")` (so `parked()` treats a
      re-arm run like a timer run, design.md D). Tests in scripts/ci/test_land.py class `RobotTable`: one `subTest`
      per cell of the 11 phone-verdict rows of design.md's robot table (passed, going, missing, red, re-running bot,
      re-running person, cancelled with a name, cancelled with no name first, second, stale key, no phone tests) x
      the 3 action columns ("CI pass, main inside" = base "land", "CI pass, main moved by code" = base "rebase", "CI
      going" = base "wait"), named "<verdict> / <column>": build the item results for the row (passed = ("pass",
      run); going = ("wait", attempt-1 run); missing = ("missing", None); red = ("fail", failure run); re-running bot
      or person = ("wait", attempt-2 run with that triggering_actor); cancelled with a name = ("cancelled", run); no
      name first = ("retry", run); no name second = ("fail", cancelled run); stale key = ("missing", None); no phone
      tests = no items), action = `gate_phones(base, phones_verdict(results))`, assert the cell's action, and assert
      that `note_wait` adds a wait exactly when the row's Re-arm column says so for that cell. The Re-arm column is
      for the first two columns; every "CI going" cell has action "wait" and re-arms ("CI or main's check is
      going"). Negatives inside the table: the "cancelled with a name" row's phones_wait cell re-arms nothing; the
      "red" and "cancelled twice" rows' phones_red cells never re-arm. The table's other 4 rows are tested where
      they live: "paused" -> `wait_reason("paused", st) is None` here (negative); "state could not be read" in 6.2
      (c); "sweep did not finish" under 6 and the 6th in 6.3. Plus `sweep_event({"REARM_RUN": "5",
      "GITHUB_EVENT_NAME": "workflow_dispatch"}) == "schedule"` and `sweep_event({"GITHUB_EVENT_NAME": "push"}) ==
      "push"`. Proof: fails before (no such functions).

- [x] 6.2 scripts/ci/land.py `sweep` and the action functions: `do_rebase` sets `st["conflict"] = True` in its CONFLICT
      branch, `st["deleted"] = True` in its "already on main; branch deleted" branch and `st["landed"] = True` in its
      land_now success branch; `do_land` sets `st["land_failed"] = True` in its "main moved while landing" branch. In
      `sweep` (design.md D, critic finding 11): `event = os.environ.get("GITHUB_EVENT_NAME", "")` becomes `event =
      sweep_event(os.environ)`; `waits = []` next to `states, parked_list = [], []`; in the states loop's `except
      Exception as e:` branch, after its "could not read its state" line, add `if not dry: waits.append((b, "its
      state could not be read"))`. In the action loop, the line right after `a, b = after_move(st["action"],
      start_main, main_sha), st["branch"]` opens `try:`; the rest of the loop body (the `ph = st.get("phones")` lines,
      the phone-start block, the `if dry or a in ("wait", "paused", "held", "phones_wait"):` branch with its
      `continue`, and the existing `try: ... except LandError` block) moves one level in, inside it; its `finally:`
      runs `if not dry: note_wait(waits, b, a, st)`. After the action loop, right before the last
      `write_summary(lines)`, add `if not dry: write_rearm(waits)`. This is the ONLY call: the `except LandError`
      block gets no call (critic 2 finding 1, answered 18 Dec 2026). A robot error therefore leaves NO wait file, so
      the next step counts that run as "did not finish" (6.3): it re-arms, counts, and stops after 6 with the
      warning; it never reads a half-made file that says "nothing waits" while younger branches were never reached.
      Tests in scripts/ci/test_land.py class `SweepRearm` (reuse
      the fakes of test_sweep_starts_missing_items_and_names_phones_red; set RUNNER_TEMP to a temp folder): (a) one
      branch waiting on CI writes `{"wanted": true, "why": "land/x: CI or main's check is going", "sleep_minutes":
      28}`; (b) negative: `wait_reason("rebase", st)` is None for st with "conflict", "deleted" or "landed" set to
      True, and `wait_reason("land", {})` is None; (c) a branch whose `state()` raises writes `"why": "land/y: its
      state could not be read"`; (d) negative: a dry sweep (`sweep(dry=True)`) writes no file; (e) two branches, the
      first (the older, so the loop reaches it first) waiting on CI and the second's action raising LandError: when
      the error leaves `sweep`, NO file exists at `rearm_path()` (fails before this rule if the except block writes
      one); then `rearm(start=fake, gh=lambda path: <no earlier runs>)` on that missing file makes one start call
      whose why is "the sweep did not finish (1 in a row)" (a robot error re-arms, it never sleeps); (f) negative: one branch that is red writes `{"wanted":
      false, "why": "", "sleep_minutes": 28}`. Proof: fails before.

- [x] 6.3 [proof below] scripts/ci/land.py command `rearm` (design.md D): in `main`, `if cmd == "rearm": return
      rearm()`; `REARM_STOP_AT = 6`. The count of earlier unfinished runs comes from GitHub's list of earlier
      land.yml runs, never from an input (critic 2 finding 6, answered 18 Dec 2026: any wake, not only a re-arm
      chain, keeps the count). Add PURE `def land_job(jobs):` -> the job named "land" whose conclusion is not
      "skipped" and whose steps hold "Arm the next sweep (land-train D)" with a conclusion other than "skipped", else
      None (drops dry sweeps and skipped workflow_run starts); PURE `def sweep_finished(job):` -> True when the job's
      step named "Land what is green" has conclusion "success", else False (failed, skipped because the self-test
      failed, or cancelled); and `def unfinished_before(run_id, gh=None):` (gh defaults to `api`) -> GET
      `/repos/aucksy/ForgeAI/actions/workflows/land.yml/runs?status=completed&per_page=20` (newest first), and for
      each run whose id is not run_id: GET `/repos/aucksy/ForgeAI/actions/runs/<id>/jobs`, `j = land_job(jobs)`;
      None -> go on to the next run (it neither counts nor breaks the chain); `sweep_finished(j)` -> stop; else
      count it; stop once the count reaches REARM_STOP_AT. Any exception from gh -> print `::warning::Could not read
      earlier robot runs: <error>; counted <k> so far.` and return k. (GitHub's API does not return step summaries,
      so the count reads the same fact the summary line shows, the "Land what is green" step's result.) `def
      rearm(path=None, now=None, run_id=None, start=None, gh=None, env=os.environ):` with `run_id = str(run_id or
      env.get("GITHUB_RUN_ID", ""))`. It reads the plan from `path or rearm_path()`. A file that reads as a plan: print
      and append to GITHUB_STEP_SUMMARY (when set) "Sweep finished: yes", and do NOT call `unfinished_before`. No
      file or unreadable JSON (the self-test failed, the sweep failed, or a robot error): `n = unfinished_before(run_id,
      gh) + 1`; print and append to the summary `Sweep finished: no (did not finish <n> in a row)`; when `n >=
      REARM_STOP_AT`: no
      start call; print `::warning::The landing robot did not finish 6 sweeps in a row; re-arming stopped. Look at
      the step "Robot self-test (seconds)" or "Land what is green" of run <run_id>. A push to a land/ branch or the end of a test
      run wakes it again.` and append the same line to the file named by env GITHUB_STEP_SUMMARY when it is set;
      return 0. Below that the plan is `{"wanted": True, "why": f"the sweep did not finish ({n} in a row)"}`. Not
      wanted: print "No re-arm: nothing waits that the robot can move on by itself." and return 0. Wanted: call
      `(start or dispatch)("land-rearm.yml", "main", {"armed_by": run_id, "sleep_minutes": str(REARM_SLEEP_MIN)})`; on `urllib.error.URLError` or `OSError` print `::warning::Re-arm not started:
      <error>. The next run end or the timer still wakes the robot.` and return 0; on success print `Next sweep armed
      for <HH:MM> UTC (re-arm by run <run_id>: <why>)` with HH:MM = (now in UTC) + 28 minutes, and return 0. The
      module docstring's command list gains the line "  rearm                    land.yml's last step: start
      land-rearm.yml when a sweep left work the robot can move on by itself". Tests in scripts/ci/test_land.py class
      `RearmCommand` (fake start, fake gh that answers the runs list and each run's jobs from a made-up list of
      earlier runs, newest first, each "finished" (Land what is green success), "unfinished" (failure), "dry" (re-arm
      step skipped) or "skipped job"; fixed now 2026-12-18 10:05 UTC, env {"GITHUB_RUN_ID": "99"}): wanted file
      "land/x: ci.yml started" -> one start call with inputs exactly {"armed_by": "99", "sleep_minutes": "28"}, the
      printed line "Next sweep armed for 10:33 UTC (re-arm by run 99: land/x: ci.yml started)", "Sweep finished: yes",
      and gh never called; no file, earlier runs [finished] -> one start, why "the sweep did not finish (1 in a row)";
      no file, earlier runs [unfinished x4, finished] -> why "(5 in a row)"; the chain is not a re-arm chain: the
      fake runs' events are push and schedule, and the count still reads 4 (fails before: an input-carried count
      resets to 0 on any other wake); negative: no file, earlier runs [unfinished, dry, unfinished, skipped job,
      unfinished, unfinished, unfinished] -> 5 counted (dry and skipped job pass through), n = 6 -> no start call,
      the printed "::warning::The landing robot did not finish 6 sweeps in a row; re-arming stopped." line, and the
      same line in a temp GITHUB_STEP_SUMMARY file; a wanted file after 5 unfinished earlier runs -> one start (a
      finished sweep resets the count) and gh never called; negative: no file and gh raises URLError on the list ->
      the "::warning::Could not read earlier robot runs" line, n = 1, one start; negative: the current run's id 99
      in the list as unfinished is not counted; negative: not wanted -> no start call and the "No re-arm" line;
      negative: start raises URLError -> "::warning::Re-arm not started" and return 0. `land_job` and
      `sweep_finished` each get a direct subTest table (skipped job, skipped re-arm step, missing re-arm step, normal;
      Land step success, failure, skipped, cancelled). Proof: fails before ("unknown command rearm").

- [x] 6.4 [proof below] .github/workflows/land.yml: (1) under `name:` add `run-name: ${{ inputs.rearm_run && format('Land robot
      (re-arm {0})', inputs.rearm_run) || inputs.after_run && format('Land robot (told by run {0})', inputs.after_run)
      || 'Land robot' }}`; (2) a workflow_dispatch input `rearm_run:` with description "landing-train D: the re-arm
      run that started this robot (land-rearm.yml)", `required: false`, `default: ""` (no count input: the count
      is read from earlier runs, 6.3); (3) on the "Land what is green" step's env add
      `REARM_RUN: ${{ inputs.rearm_run }}`; (4) a last step: "- name: Arm the next sweep (land-train D)" with `if:
      ${{ always() && inputs.dry != 'true' }}`, `continue-on-error: true`, env `GITHUB_TOKEN: ${{ github.token }}`,
      run `python3 scripts/ci/land.py rearm` (permissions `actions: write` already lets it read runs and jobs); (5) a header
      comment line "# landing-train (F406 change 11, R-1091): every sweep that leaves work the robot can move on arms
      one next sweep 28 minutes later (land-rearm.yml); the timer below stays a last net." Triggers, concurrency
      (group land, cancel-in-progress false), permissions and `timeout-minutes: 30` stay. Test in
      scripts/ci/test_land.py class `RearmWorkflows`: land.yml text holds "Arm the next sweep (land-train D)",
      "always() && inputs.dry != 'true'", "python3 scripts/ci/land.py rearm", "REARM_RUN: ${{ inputs.rearm_run }}",
      "group: land", "cancel-in-progress: false" and "timeout-minutes: 30"; negative: neither "REARM_UNFINISHED" nor
      "unfinished" appears in land.yml; parsed with yaml (the self-test step installs pyyaml), its workflow_dispatch
      inputs hold rearm_run, and its `on` keys (pyyaml reads the key `on` as True: use `doc.get("on",
      doc.get(True))`) are still exactly push, workflow_run, schedule and workflow_dispatch, with no `paths` under
      push. Proof: fails before; test_flows_gate.py's
      test_land_yml_starts_on_pushes_and_phone_runs still passes.

- [x] 6.5 [proof below] New .github/workflows/land-rearm.yml with exactly this content (design.md D, critic finding
      9). Proof: the RearmWorkflows test also reads it: it holds "group: land-rearm", "cancel-in-progress: true",
      "timeout-minutes: 40", "gh workflow run land.yml --ref main -f rearm_run=", "actions: write",
      "if: github.event_name == 'workflow_dispatch'" and "Land robot re-arm (pause file changed)"; negative:
      "unfinished" does not appear in it; parsed with yaml, its push trigger has branches [main] and paths
      [docs/LAND-PAUSED.md], and its dispatch inputs are exactly armed_by and sleep_minutes. The pause-file name matches land.py's PAUSE_FILE (assert
      `land.PAUSE_FILE == "docs/LAND-PAUSED.md"` in the same test).
      Answer: armed_by optional, default empty = pause file removed (owner-chat decision (B), 18 Dec 2026; the
      required input broke the family guard Followups.test_every_push_on_main_workflow_is_handled, which stays as it
      is and must pass). land.py's followups then start land-rearm.yml with no inputs when a landed commit changes the
      pause file. The step "Start the landing robot" prints and writes to its summary "pause file removed" for an
      empty armed_by, else "armed by run <armed_by>". Tests: test_land.py RearmWorkflows
      test_land_rearm_armed_by_is_optional_and_empty_means_pause_file_removed (required false, default "", no
      required inputs, followups of the pause file give ("land-rearm.yml", {})),
      test_land_rearm_empty_armed_by_reads_pause_file_removed (the step run in bash with a fake gh) and the negative
      test_land_rearm_given_armed_by_names_the_arming_run.

```yaml
name: Land robot re-arm

# landing-train (F406 change 11, R-1091, 18 Dec 2026): GitHub's 15-minute timer for the landing robot fired about 4% of
# the time (24 of about 600 due, counted 18 Dec 2026). A sweep that leaves work the robot can move on by itself
# (scripts/ci/land.py rearm) starts this run; it sleeps, then starts the robot again. A newer arm replaces an older
# one (the group below), so one armed sweep waits at a time. land.yml's own concurrency keeps one robot run going.
# A push that adds or deletes docs/LAND-PAUSED.md on main starts it too, with no sleep: deleting the pause file wakes
# the robot at once. (A push made with a workflow's own key raises no push event; the timer stays the net then.)
# armed_by is optional: land.py starts this run with no inputs when a landed commit changes the pause file, and a
# push has none either; an empty armed_by reads "pause file removed" in the step log and summary.
on:
  workflow_dispatch:
    inputs:
      armed_by:
        description: "The land.yml run that armed this sweep (empty = the pause file was removed)"
        required: false
        default: ""
      sleep_minutes:
        description: "Minutes to wait before the next sweep (1 to 28)"
        required: false
        default: "28"
  push:
    branches: [main]
    paths: [docs/LAND-PAUSED.md]

run-name: ${{ github.event_name == 'push' && 'Land robot re-arm (pause file changed)' || format('Land robot re-arm (armed by run {0})', inputs.armed_by) }}

concurrency:
  group: land-rearm
  cancel-in-progress: true

permissions:
  actions: write
  contents: read

jobs:
  rearm:
    runs-on: ubuntu-24.04
    timeout-minutes: 40
    steps:
      - name: Sleep until the next sweep is due
        if: github.event_name == 'workflow_dispatch'
        env:
          SLEEP_MINUTES: ${{ inputs.sleep_minutes }}
        run: |
          m="$SLEEP_MINUTES"
          case "$m" in ''|*[!0-9]*) m=28;; esac
          [ "$m" -lt 1 ] && m=1
          [ "$m" -gt 28 ] && m=28
          echo "Sleeping $m minutes, then starting the landing robot"
          sleep $((m * 60))
      - name: Start the landing robot
        env:
          GH_TOKEN: ${{ github.token }}
          GH_REPO: ${{ github.repository }}
          ARMED_BY: ${{ inputs.armed_by }}
        run: |
          if [ -n "$ARMED_BY" ]; then why="armed by run $ARMED_BY"; else why="pause file removed"; fi
          echo "Starting the landing robot ($why)"
          gh workflow run land.yml --ref main -f rearm_run="$GITHUB_RUN_ID"
          echo "Landing robot started ($why)." >> "$GITHUB_STEP_SUMMARY"
```

- [x] 6.6 New scripts/ci/sweep_gaps.py `<YYYY-MM-DD>` (design.md D "Proof"; GETs only, through `gh api`, never a
      write): (1) list land.yml runs created that UTC day and the next UTC day
      (`/repos/aucksy/ForgeAI/actions/workflows/land.yml/runs?created=<day>&per_page=100`, all pages; the next day
      is read only to find the next start after the day's last runs); (2) for each run, GET
      `/repos/aucksy/ForgeAI/actions/runs/<id>/jobs` and keep it only through `land_job(jobs)` and set failed with
      `not sweep_finished(job)`, both imported from land.py (6.3: `from land import land_job, sweep_finished`; the
      script sits in scripts/ci beside land.py): the job named "land" whose conclusion is not "skipped" and whose
      steps hold "Arm the next sweep (land-train D)" with a conclusion other than "skipped", else None (this drops dry sweeps, workflow_run starts from other branches
      whose job is skipped, and runs from before landing that have no such step); (3) for each kept run of the day,
      GET the job log `/repos/aucksy/ForgeAI/actions/jobs/<job id>/logs` (any error -> log None) and cut it with
      PURE `step_log(text)`: the lines from the first line holding "##[group]Run python3 scripts/ci/land.py rearm"
      up to (not including) the next line holding "##[group]Run ", or None when that line is missing;
      (4) PURE `gaps(runs, now)` where each run is `{"id", "start", "end", "log", "failed"}` (start and end = the
      land job's `started_at` and `completed_at` as UTC datetimes; failed = True when the land job's conclusion is
      "failure" or its step "Land what is green" has a conclusion other than "success"; runs sorted by start; the
      list holds both days' kept runs, only the day's runs have a log read): a day run "left work waiting" when it
      failed (a run that ended in error is NEVER skipped, whatever its log says: critic 2 finding 1), and otherwise
      unless its log holds "No re-arm: nothing waits" or "re-arming stopped" (a None log counts as waiting; a log
      with "::warning::Re-arm not started" counts as waiting); for each waiting run, gap = the start of the first kept run whose start is at or after its end,
      minus its end, in whole minutes rounded up; with no such run, gap = `now` minus its end and the line says
      "no next robot run yet". It returns `[(run id, end, next id or None, next start or None, minutes)]`.
      Output: one line per waiting run `<id> ended <HH:MM:SS> next robot <next id> at <HH:MM:SS>: <m> min`, then
      `Longest gap: <m> min (run <id> to run <next id>)`, then `PASS` when the longest is 32 or less and exit 0,
      else `FAIL: run <id> ended <HH:MM:SS> and the next robot run <next id> started <m> min later. The GitHub re-arm
      did not keep the robot awake; the fallback is a Cloudflare timer, which needs a GitHub key through the key box
      and his separate yes.` and exit 1; a day with no waiting run prints "No robot run left work waiting that
      day." and exits 2. `main(argv, gh=None, now=None)` takes fakes for tests. Test scripts/ci/test_sweep_gaps.py
      (made-up runs, no network): (a) 4 waiting runs with gaps 28, 30, 31 and the last to a next-day run at 29 ->
      "Longest gap: 31 min" and PASS, exit 0; (b) spec "the proof catches a robot that slept": a run whose log holds
      "::warning::Re-arm not started: <urlopen error>" and the next run starts 50 minutes after its end -> FAIL
      naming both run ids, exit 1; (c) spec "the proof skips runs with nothing waiting": a run whose log holds "No
      re-arm: nothing waits that the robot can move on by itself." and the next run 3 hours later, beside one
      waiting run with a 29-minute gap -> PASS, the 3-hour gap not printed; (d) a log holding "re-arming stopped"
      is not counted; (e) negative: a None log with a 40-minute gap -> FAIL; (f) `step_log` of a job log where "No
      re-arm: nothing waits" sits in the "Land what is green" section and not in the re-arm section returns text
      without it (so that run counts as waiting); (g) `land_job`: a job with conclusion "skipped" -> None; the
      re-arm step "skipped" (dry) -> None; a job with no re-arm step -> None; a normal job -> the job; (h) a waiting
      run with no next run and `now` 20 minutes after its end -> "no next robot run yet", 20 min, PASS; (i) a day
      with only skipped runs -> exit 2; (j) spec "a run that ended in error is never skipped": a run with failed
      True whose log holds "No re-arm: nothing waits that the robot can move on by itself." and the next run 3 hours
      later -> it is printed as waiting and the result is FAIL naming both run ids, exit 1 (fails if the "No re-arm"
      skip is checked before failed); (k) negative: the same run with failed False -> skipped, as in (c). Proof:
      fails before (no module); passes locally (`python -m unittest
      discover -s scripts/ci -p test_sweep_gaps.py`, seconds). Answer: test_sweep_gaps.py added to ci.yml
      (its own line in the "Landing robot and pre-push self-tests (R-929)" step).

- [x] 6.7 [scripts/ci/land.py] Commit 6.1 to 6.6 as "landing-train D: the landing robot arms its own next sweep while work waits". Proof:
      test_land.py and test_sweep_gaps.py pass in the branch's CI; the land.yml self-test step runs test_land.py.

## 7. E: one named cancel (scripts/ci/cancel_run.py, scripts/ci/land.py)

- [x] 7.1 New scripts/ci/cancel_run.py exactly as design.md E: `python scripts/ci/cancel_run.py <run id> --who <owner
      | chat session id> --why <reason>`; who must match `owner` or `^(local_)?[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$`;
      why 3 to 200 characters, no "@", no run of 10 or more digits. A wrong who prints "--who must be owner or your
      chat session id (for example local_00000000-0000-0000-0000-000000000000)." and a wrong why prints "--why must
      be 3 to 200 characters, with no @ and no number of 10 or more digits (no email or phone number)."; both exit 2
      and call nothing. It reads the run with `gh api repos/aucksy/ForgeAI/actions/runs/<id>`; a completed run prints
      "Run <id> has already finished (<conclusion>); nothing to cancel." and exits 0 with no write. Otherwise it POSTs
      `gh api -X POST repos/aucksy/ForgeAI/commits/<head_sha>/comments -f body=<text>` where text is the 5 lines
      "Robot record: cancelled run <id> attempt <run_attempt>", "Who: <who>", "Why: <why>", "Workflow: <path>",
      "Branch: <head_branch>"; then `gh api -X POST repos/aucksy/ForgeAI/actions/runs/<id>/cancel`; then prints
      "Cancelled run <id> attempt <n> (<workflow file name> on <branch>). Recorded on commit <sha12>." and exits 0. A
      failed comment POST prints "Could not write the record on <sha12>: <error>. Nothing was cancelled." and exits
      1; a failed cancel after the record prints "Recorded on commit <sha12>, but GitHub refused the cancel:
      <error>" and exits 1. `main(argv, gh=None)` takes a fake for tests. Test scripts/ci/test_cancel_run.py: a
      running run -> the comment call comes before the cancel call, and the printed line; a finished run -> no
      write; negatives: who "bob", why "ab", why "mail me at a@b.c", why "call 9876543210" each exit 2 with no gh
      call; a refused comment -> no cancel call, exit 1. Proof: fails before (no module).
      Answer (decided fix, 18 Dec 2026): ci.yml runs test_cancel_run.py on its own line (never joined with "&&") in
      the "Landing robot and pre-push self-tests (R-929)" step, right after test_sweep_gaps.py; test_land.py
      `test_ci_yml_runs_the_landing_train_tests_each_on_its_own_line` checks both files (failed before, passes after).

- [x] 7.2 scripts/ci/land.py: add `def record_in(comments, run_id, attempt):` (PURE): the first comment whose body's
      first line is exactly `Robot record: cancelled run <run_id> attempt <attempt>` gives `(who, why)` from its
      "Who: " and "Why: " lines, else None; `def cancel_record(run):` calls `api(f"/repos/{REPO}/commits/
      {run['head_sha']}/comments?per_page=100")` (memoized like every GET; URLError or OSError -> None) and returns
      `record_in(..., run["id"], run.get("run_attempt") or 1)`. `item_result(item, runs, red_ids=(), named=None)`:
      pass, wait and fail as now; then for only-cancelled runs: when the newest run's id is in named ->
      ("cancelled", newest); else count only runs not in named (1 -> "retry", 2 or more -> "fail"). In
      `phones_state`'s `read`: also build `named = {run id: (who, why)}` for cancelled runs of this key whose id is
      not in red_ids and whose `cancel_record` is not None, pass it to item_result, return it with the results; the
      returned state gains `"named": named`. `phones_verdict` docstring: "a named cancel ("cancelled") is a wait".
      Tests in scripts/ci/test_land.py class `NamedCancel`: record_in finds the record for run 5 attempt 1; negative:
      a record for attempt 1 when attempt 2 is the cancelled one -> None; item_result with the newest run cancelled
      and named -> "cancelled"; negative: unnamed once -> "retry", unnamed twice -> "fail"; a named run plus an older
      unnamed one -> "cancelled"; a failed job (red_ids) wins over a record -> "fail"; phones_verdict of a
      "cancelled" item -> "wait". Proof: fails before.

- [x] 7.3 scripts/ci/land.py `phone_line`: an item whose result is "cancelled" shows
      `f"{it['id']}: cancelled by {who}: {why}. It starts again after a new push, or re-run it: gh run rerun {run['id']}"`
      (who and why from `ph.get("named", {})`); an item whose result is "retry" or "fail" and whose run's conclusion
      is "cancelled" gets " cancelled with no name given" after its bit. `start_phones` stays as it is (it starts only
      missing and retry). Tests in scripts/ci/test_land.py class `NamedCancel`: the named line for run 5 with who
      "owner" and why "wrong key, pushing a fix"; the unnamed suffix; negative: a "fail" item with conclusion
      "failure" has no suffix; start_phones with a "cancelled" item makes no dispatch call. Proof: fails before.
      Answer (decided fix, 18 Dec 2026): a cancelled run with a failed job whose name holds "canary" (qa-device.yml
      "A red canary stops the round" cancels its own run) is red ("fail") and its bit says " stopped by its red
      canary", never " cancelled with no name given"; `phones_state` returns `"canary"` = those run ids (read from
      `failed_jobs`). Tests in NamedCancel: the canary-stopped line (failed before); a real nameless cancel keeps the
      old words (passed before, still works); phones_state finds the canary from the run's jobs (failed before).

- [x] 7.4 [proof below] docs/LANDING.md: a new section at the end, "## Landing train (F406 change 11, 18 Dec 2026)", with 4 bullets:
      "An Android phone run (qa-device.yml) on a land/ branch that ends red with no APP BUG row re-runs its failed
      jobs once by itself, within 15 minutes; an app bug never re-runs, and iPhone and journeys runs keep the old rule
      (they re-run only when every red is a cloud machine fault). Attempt 1 stays red in the record, and a part that turns green is listed flaky."; "While work waits,
      every robot run arms the next one 28 minutes later (land-rearm.yml), so a waiting branch is looked at at least
      every 30 minutes. Deleting docs/LAND-PAUSED.md on main wakes the robot at once."; "Cancel a robot phone run only with python
      scripts/ci/cancel_run.py <run id> --who <your chat session id or owner> --why \"<reason>\". It writes who and
      why on the run's commit; the robot then waits for a new push or a re-run instead of starting the run again. A
      guard on his laptop refuses a plain gh run cancel of such a run."; "The crash scan allows the app's own
      server-fallback line in a part that passed (at most 2 events a test piece; a canceled fetch is listed but never
      counted) and lists each one under \"Server
      fallbacks\" in scan.txt." Commit 7.1 to 7.4 as "landing-train E: one named cancel command; the robot reads who
      cancelled". Proof: test_cancel_run.py passes locally once; test_land.py in CI.

## 8. H: the fix-me sweep starts at the end of each iPhone run (scripts/ci/run_end.py, .github/workflows/fix-me.yml)

- [x] 8.1 [proof below] Test first, in scripts/ci/test_run_end.py (design.md H "Proof"): replace
      `test_iphone_and_journeys_runs_wake_the_robot_and_the_cloud_re_run_but_not_the_fix_list` with two tests.
      `test_iphone_runs_wake_the_robot_the_fix_list_sweep_and_the_cloud_re_run`, with
      `S = lambda r: ("fix-me.yml", {"run_id": r, "attempt": "1", "sweep": "true"})`: `plan("ios.yml", "land/x",
      BOT, 9, True)` == `[self.L("9"), S("9"), self.C("9")]`; `plan("ios.yml", "land/x", BOT, 9, False)` ==
      `[self.L("9"), S("9")]`; `plan("ios.yml", "main", BOT, 8, False)` == `[S("8")]` (the nightly); negative:
      `plan("ios.yml", "land/x", BOT, 9, False, cancelled=True)` == `[self.L("9")]` (a cancelled run starts no
      sweep); negative: `plan("ios.yml", "land/x", "aucksy", 9, True)` == `[]` (a person's run gets GitHub's own
      workflow_run event). `test_journeys_runs_wake_the_robot_and_the_cloud_re_run_but_not_the_fix_list`: the two
      old qa-journeys.yml lines unchanged (`[self.L("9"), self.C("9")]` red, `[self.L("9")]` green). Proof (fails
      before): `python -m unittest discover -s scripts/ci -p test_run_end.py` with main's run_end.py gives a
      failure in the iPhone test (main returns `[L, C]` for the red iPhone run).

- [x] 8.2 [proof below] scripts/ci/run_end.py `plan`: right after the two lines
      `if workflow_file == "qa-device.yml" and (failed or not cancelled):` and its `out.append(("fix-me.yml",
      dict(ids)))`, add:
      `    if workflow_file == "ios.yml" and (failed or not cancelled):  # landing-train H: the iPhone sweep at once`
      `        out.append(("fix-me.yml", dict(ids, sweep="true")))`.
      Change nothing else (STARTED already holds fix-me.yml, so `test_it_never_starts_a_test_run` still passes).
      Proof: test_run_end.py passes locally (seconds).

- [x] 8.3 [proof below] .github/workflows/fix-me.yml (design.md H), six edits (5 and 6 from critic 2 finding 2,
      answered 18 Dec 2026: the sweep lists only finished runs, and run_end.py starts it from inside the iPhone run
      before that run has finished):
      (1) under `workflow_dispatch: inputs:`, after `attempt:`, add the input
      `sweep:` with `description: "landing-train H: 'true' runs the iPhone and panel sweep instead of the record
      (run_end.py starts it at the end of an iPhone run)"`, `required: false`, `default: "false"`;
      (2) the `workflow_run:` list becomes exactly `workflows: ["Device QA (Android emulator)", "iPhone build
      (simulator)"]`;
      (3) job `record`'s `if:` becomes exactly these lines:
      `    if: >-`
      `      (github.event_name == 'workflow_dispatch' && inputs.sweep != 'true') ||`
      `      (github.event_name == 'workflow_run' && github.event.workflow_run.name == 'Device QA (Android emulator)' &&`
      `       contains(fromJSON('["success","failure"]'), github.event.workflow_run.conclusion))`
      (4) job `sweep`'s `if:` becomes exactly these lines:
      `    if: >-`
      `      github.event_name == 'schedule' ||`
      `      (github.event_name == 'workflow_dispatch' && inputs.sweep == 'true') ||`
      `      (github.event_name == 'workflow_run' && github.event.workflow_run.name == 'iPhone build (simulator)' &&`
      `       contains(fromJSON('["success","failure"]'), github.event.workflow_run.conclusion))`
      and the comment line above job `sweep` gains "; landing-train H: also at the end of each iPhone run";
      (5) in job `sweep`, right after the checkout step, the same wait step the record job has:
      `      - name: Wait until the iPhone run has finished (landing-train H)`
      `        id: done`
      `        if: github.event_name != 'schedule'`
      `        env:`
      `          GITHUB_TOKEN: ${{ github.token }}`
      `          RUN_ID: ${{ github.event.workflow_run.id || inputs.run_id }}`
      `          ATTEMPT: ${{ github.event.workflow_run.run_attempt || inputs.attempt }}`
      `        run: python3 scripts/ci/run_end.py wait "$RUN_ID" --max 900 --strict --ends success,failure --attempt "$ATTEMPT"`
      (6) the step "Sweep the iPhone and panel runs onto the fix-me list" gains `if: github.event_name ==
      'schedule' || steps.done.outputs.go == 'true'` and the env line `RUN_ID: ${{ github.event.workflow_run.id ||
      inputs.run_id || '' }}`, and its command becomes `python3 scripts/ci/fix_me.py sweep ${RUN_ID:+--run
      "$RUN_ID"} | tee -a "$GITHUB_STEP_SUMMARY" || rc=$?` (the timer sweep passes no run). The rest of the
      sweep's steps, the record's steps, the cron and the "no concurrency group" note stay as they are.
      Tests in scripts/ci/test_fix_me.py: in `test_the_sweep_job_runs_every_two_hours_and_ends_red_when_a_read_failed`
      replace `self.assertIn("if: github.event_name == 'schedule'", job)` with
      `self.assertIn("github.event_name == 'schedule' ||", job)` and replace the `rec` assertion's text
      `"github.event_name == 'workflow_dispatch' || contains("` with
      `"(github.event_name == 'workflow_dispatch' && inputs.sweep != 'true') ||"`; add
      `test_an_iphone_run_end_starts_the_sweep_and_never_the_record` (reads fix-me.yml as text; `rec` = the text
      from "  record:" to "\n  sweep:\n", `job` = the text from "\n  sweep:\n"): `job` holds
      "inputs.sweep == 'true'" and "github.event.workflow_run.name == 'iPhone build (simulator)'"; `rec` holds
      "inputs.sweep != 'true'" and "github.event.workflow_run.name == 'Device QA (Android emulator)'"; the file
      holds `workflows: ["Device QA (Android emulator)", "iPhone build (simulator)"]` and, in the 8 lines after
      "      sweep:", `default: "false"`; negative: `rec` does not hold "iPhone build (simulator)" (an iPhone run
      never starts a record of an Android run); negative: `job` does not hold "Device QA (Android emulator)"; `job`
      holds "Wait until the iPhone run has finished (landing-train H)", `run_end.py wait "$RUN_ID" --max 900
      --strict --ends success,failure`, "steps.done.outputs.go == 'true'" and `${RUN_ID:+--run "$RUN_ID"}`;
      negative: the wait step's text holds "if: github.event_name != 'schedule'" (the timer sweep never waits).
      Proof: fails before (no sweep input, no wait step); `python -m unittest discover -s scripts/ci -p
      test_fix_me.py` passes locally after (seconds).

- [x] 8.4 [proof below] scripts/ci/fix_me.py (critic 2 finding 2): `sweep(since, path=LIST_PATH, must=None)`; `main`
      calls `sweep(a.since or days_ago(SWEEP_DAYS), a.file, must=int(a.run) if a.run else None)`. In the kind loop,
      for kind "iphone" only, when `must` is set and no run in `runs` has id == must: `r = pg.api(f"/repos/{pg.REPO}/
      actions/runs/{must}")` (phone_gate.api takes only the path; it keeps no memo); add r to `runs` when
      its status is "completed" and `branch_read(r)` is True. The `todo` sort key becomes `lambda r: (r.get("id")
      != must, r.get("created_at") or "")` so the told run is read first and never cut by SWEEP_MAX. After the kind
      loop, when must is set: the list's `read.iphone` holds a key starting with `f"{must}."` -> said gets
      `f"iPhone run {must}: recorded"`; r is on another branch -> `f"iPhone run {must} is on {branch}: the list reads
      only main and land/ branches"` (not red); else -> `f"could not read iphone run {must}: it was not recorded
      (not finished or not readable); the next sweep tries again"` (starts with "could not read", so main returns 3
      and the job ends red). Tests in scripts/ci/test_fix_me.py with the fakes of
      test_the_sweep_reads_each_kind_oldest_first_and_names_a_run_it_cannot_read: (a) the told run 9 is missing from
      the finished list but GET runs/9 answers completed on land/x -> it is recorded, "iPhone run 9: recorded" is
      said and read.iphone holds "9.1" (fails before: sweep takes no must and never reads run 9); (b) the told run
      among more than SWEEP_MAX older unread runs -> it is read first; (c) negative: GET runs/9 answers in_progress
      -> the "could not read iphone run 9" line and `main(["sweep", "--run", "9", ...])` returns 3; (d) negative: run
      9 on preview/x -> the "is on preview/x" line and return 0; (e) negative: no --run -> runs/9 is never fetched.
      Proof: fails before; `python -m unittest discover -s scripts/ci -p test_fix_me.py` passes locally (seconds).

- [x] 8.5 [scripts/ci/run_end.py] Commit 8.1 to 8.4 as "landing-train H: the end of each iPhone run starts the fix-me
      sweep". Proof: test_run_end.py and test_fix_me.py pass in the branch's CI; after landing, the first robot
      iPhone run's end shows a fix-me.yml run with sweep "true" whose job `sweep` ran its wait step and job `record`
      was skipped, AND that run is RECORDED: the sweep's log says "iPhone run <id>: recorded" and docs/qa/fix-me.json
      on main holds "<id>.<try>" under read.iphone (run ids and the line in verify.md, task 11.1).

## 9. The cancel guard on his laptop (outside the repo; his yes "yes go with A", 18 Dec 2026)

- [x] 9.1 [proof below] New C:\Users\Aakash Pahuja\.claude\hooks\cancel_guard.py (PreToolUse, Bash and PowerShell), same shape as
      qa_dispatch_guard.py (reads the hook JSON on stdin, prints the deny JSON with "permissionDecision": "deny"),
      exactly as design.md E: first collect the inner commands: while the command holds `$(...)` with no "(" or ")"
      inside, or a backtick pair `` `...` ``, add the inside text to a list of extra commands and replace that
      `$(...)` or backtick pair in the command with a space (so nested ones open from the inside out); then split
      the command and each extra command with `re.split(r"&&|\|\||[;&|\n]", ...)` (so a single `&` splits too) and
      drop empty statements. Every statement holding a cancel is checked on its own (third check fix 4, 18 Dec
      2026): a named-cancel statement passes only itself and never lets another statement's cancel through. A
      statement passes as the named cancel ONLY when its parsed words say so (critic 2 finding 9, answered 18 Dec
      2026): `words = [w.strip("'\"") for w in shlex.split(stmt, comments=True, posix=False)]` (posix=False keeps
      Windows backslashes; a ValueError -> not the named cancel); the first word's file name, lower-cased, is
      exactly one of python, python3, py or python.exe; the first later word that does not start with "-" has its
      backslashes turned to "/" and equals or ends with "scripts/ci/cancel_run.py". A comment, an echo, a string
      or any other program naming cancel_run.py never counts. A statement with `gh run cancel <x>` or `actions/runs/<x>/cancel` or
      `actions/runs/<x>/force-cancel` is judged: `-R` or `--repo` naming a repo other than aucksy/ForgeAI, or a REST
      path `repos/<owner>/<name>/` other than aucksy/ForgeAI -> allow; x not all digits (missing, `$x`, `$env:X`)
      -> deny; else `gh api repos/aucksy/ForgeAI/actions/runs/<x>` with a 15 s timeout: timeout or other failure ->
      deny; "Not Found" or HTTP 404 -> allow; deny when the run's `path` ends with qa-device.yml, ios.yml or
      qa-journeys.yml and its `head_branch` starts with "land/", else allow. Deny text: the exact CANCEL GUARD text of
      design.md E. `--selftest` with a fake lookup covers: a land/ qa-device run denied; the same through
      `.../actions/runs/123/force-cancel` denied; `python scripts/ci/cancel_run.py 123 --who x --why y` allowed,
      and the same with `py`, `python3` and `& python.exe scripts\ci\cancel_run.py 123 ...` allowed; negatives
      (123 a land/ qa-device run): `gh run cancel 123 # cancel_run.py` denied, `echo cancel_run.py; gh run cancel
      123` denied, `gh run cancel 123 cancel_run.py` denied, `node scripts/ci/cancel_run.py; gh run cancel 123`
      denied (the critic's cases: a "statement holds cancel_run.py" rule lets each one pass); third check fix 4
      negatives (each fails before: the single `&` and the inner command are not split out):
      `python scripts/ci/cancel_run.py 1 --who a --why b & gh run cancel 123` denied, `echo $(gh run cancel 123)`
      denied, ``echo `gh run cancel 123` `` denied; a main ci.yml run allowed; `-R
      other/repo` allowed; `gh run cancel $id` denied; a lookup timeout denied; "git status; gh run cancel 123" with
      123 a land/ ios.yml run denied. Test file C:\Users\Aakash Pahuja\.claude\hooks\test_cancel_guard.py runs the
      same cases with unittest. Proof: `python "C:\Users\Aakash Pahuja\.claude\hooks\cancel_guard.py" --selftest`
      prints all PASS; the test file passes; it fails before (no file).

- [x] 9.2 [proof below] C:\Users\Aakash Pahuja\.claude\settings.json: in the PreToolUse group whose matcher is "Bash|PowerShell" and
      that holds release_tag_guard.py, red_main_guard.py and qa_dispatch_guard.py, add after qa_dispatch_guard.py:
      `{"type": "command", "command": "\"C:\\Users\\Aakash Pahuja\\AppData\\Local\\Programs\\Python\\Python312\\python.exe\" \"C:\\Users\\Aakash Pahuja\\.claude\\hooks\\cancel_guard.py\"", "timeout": 25}`.
      Proof (live, both kinds): `gh run cancel <the id of a finished qa-device.yml run on a land/ branch>` is refused
      with the CANCEL GUARD text; `gh run cancel <the id of a finished ci.yml run on main>` is let through (GitHub
      answers that the run is already completed); the three neighbour guards still fire on their own selftests
      (`python <guard> --selftest` for qa_dispatch_guard.py; test_release_tag_guard.py and test_red_main_guard.py
      pass). Not in the repo: no commit in aucksy/ForgeAI; list both files in PROGRESS.md.

## 10. Push, checks and proof

- [ ] 10.1 Push land/landing-train (`git push origin HEAD:land/landing-train`, never --no-verify). Proof: the pre-push
      fast check runs the direct checks of the changed files (qaServerFallback.test.ts, test_qa_label.py,
      test_land.py, test_test_faults.py, test_cancel_run.py, test_sweep_gaps.py, test_run_end.py, test_fix_me.py)
      and passes; the branch's ci.yml
      run id is written in PROGRESS.md.

- [x] 10.2 [proof below, apps/mobile/qa/qa_report.py] Read the branch's robot phone runs when they end (the robot starts them: the change touches
      apps/mobile/qa/). Proof per run id: every piece's scan.txt has a "[qa] Server fallbacks:" line; no "CAUGHT
      ERROR" finding holds "our server address" in a passed part; any red is labelled with evidence (global rule
      20). A faulty-test red gets its fault row and time-lost row the same day.
      Proof (18 Dec 2026): the robot started NO branch phone run ("phones: none needed", robot run 50261980639):
      flows_to_check.py maps only apps/mobile/qa/*.yaml files to parts, so a qa_report.py change plans none
      (`flows_to_check.py --json --base f125c3d3d --head 0c74cdf0f` -> {"parts": []}; a gap of its own, reported).
      So a whole Android run on main 4d3b81cb8 was started through qa_dispatch.py: run 50267790351, green (12:24
      UTC). All 10 pieces print the line: 9 say "[qa] Server fallbacks: 0"; 4-workout says "1 (the app moved to its
      next address); 0 canceled fetches (not counted); 1 counted events (at most 2)" with its SERVER FALLBACK
      (UATR763_OLD) line, and the piece passed. No "CAUGHT ERROR" with "our server address", no APP BUG or WRONG
      TEST label anywhere (no red to label). The label path on a real red is still unproven live: the next red
      phone run (main or land/) shows it.

- [ ] 10.3 A fresh-eyes review by a fresh helper (high effort) of the whole diff against design.md and the spec: the
      allow rule's regex, the event count, the final-log rule, G2's pattern, the re-run reasons, the re-arm
      waits, the named-cancel reading, the guard, and H (run_end.py's iPhone line and fix-me.yml's two job
      conditions and sweep input). Fixes go in as new commits on land/landing-train. Proof: the
      review's findings and their fix commits are listed in PROGRESS.md.
      Answer (review fix 1, SERIOUS): label_job no longer runs known_faulty. The run's own label_dir already
      applied main's fault log and printed its labels; a job log's first APP BUG line was being relabelled WRONG TEST
      even when a second, real app bug sat in the same job, so the robot re-ran it. Test: test_qa_label.py
      JobLogLabelLines `test_a_job_log_keeps_the_labels_the_run_printed` (red before: WRONG TEST).
      Answer (review fix 2): qa_report.py skips a canceled line from the outage count ONLY when it says "(no
      answer)" (`not_counted`); a "(no answer in 10 s)" line always counts. Tests: qaServerFallback.test.ts (h4) 3
      timed-out canceled lines fail the piece, (h5) a canceled "(no answer)" line next to 2 of them is not counted
      (both red before; the same cases run through the scan script on temp folders: FAIL before, PASS after).
      Answer (review fix 3): land.py `record_in` (so `cancel_record`) reads a "Robot record: cancelled" comment only
      from github-actions[bot] or aucksy (`RECORD_LOGINS`); anyone else's is ignored and the cancel stays unnamed.
      Tests: test_land.py NamedCancel `test_record_in_a_record_from_anyone_else_is_ignored` (red before) and
      `test_record_in_still_works_for_the_bot_and_the_owner`.
      Answer (review fix 4): a sweep in which only branches whose state could not be read waited counts toward the
      same 6-in-a-row stop. rearm_plan sets "unread_only"; rearm prints `::warning::Only branches whose state could not
      be read wait (<n> in a row)` and stops at 6; unfinished_before counts an earlier finished run whose land job's
      annotations hold that mark (GET check-runs/<job id>/annotations, path checked on run 50261980639); land.yml gains
      `checks: read`. Tests: test_land.py `test_unread_only_sweeps_count_toward_the_6_in_a_row_stop`,
      `test_an_unread_only_sweep_under_6_still_rearms`, `test_c_a_state_that_could_not_be_read_arms`,
      `test_land_yml_can_read_its_runs_annotations` (all red before); negatives `test_c2_...` and
      `test_still_works_a_finished_sweep_without_the_mark_breaks_the_chain`.
      Answer (review fix 5, laptop only, outside the repo): ~/.claude/hooks/cancel_guard.py GH_CANCEL also matches a
      quoted path to gh.exe ("...\gh.exe" run cancel 123) and the list form 'gh','run','cancel' (the run id is read
      past commas and brackets). Five deny cases added to --selftest (28 PASS) and test_cancel_guard.py (46 OK),
      plus an allow case for the list form on a main run; the old pattern allowed all five (scratchpad
      fix5before.py). Review items 6 and 7 stay as they are (coordinator: safe side and harmless; review.md).

- [ ] 10.4 After landing: run `python scripts/ci/sweep_gaps.py <the first full UTC day after landing>` on the
      laptop (GETs only). Proof: PASS with the longest gap, written in verify.md; on FAIL, write the fallback line
      in the tracker's "Waiting for you" (a GitHub key through the key box and his separate yes) and stop.
      Not yet run (19 Dec 2026 is the first full UTC day; run it after 00:00 UTC 20 Dec). Interim only, not the proof:
      `sweep_gaps.py 2026-12-18` at 09:40 UTC -> PASS, longest 16 min (50261980639 -> 50264947155), but pushes
      and CI events woke the robot, not the re-arm.
      SERIOUS live find (18 Dec 2026): the step "Arm the next sweep (land-train D)" prints `unknown command rearm`
      (exit 1, hidden by continue-on-error) in every sweep whose last git checkout was an old branch: robot runs
      50261980639, 50264947155, 50266260296, 50267350843, 50289136443, 50291643174, 50291908861, 50292060135,
      50292322956. land.py do_rebase checks out each branch head; a CONFLICT does `rebase --abort` and leaves the
      tree on that old branch (land/r953-gallery, land/r1007-bell, land/r1081-iphone-testflight have no "rearm"),
      so the step runs that branch's old land.py. It works only when the last checkout was main-based (a landing:
      50266794790, 50289590170 "No re-arm: nothing waits"; a clean rebase: 50287107361 "Next sweep armed for 12:07
      UTC"). Expect 10.4 to FAIL until the step runs main's land.py (a fix with its own change: e.g. the step first
      does `git fetch -q origin main && git checkout -q --detach FETCH_HEAD`, plus a test that it never runs a
      branch's code).

- [ ] 10.5 [proof below] Tracker (project-tracker skill): R-1091's row moves to built with the land/landing-train run ids; a new row
      for the "database call rejected" line ('[ForgeErr] start/account' NativeDatabase.prepareAsync rejected: UATR438B
      in run 49940420957, UATPICS in 50036727912, P2A in 50056730557) as a possible app bug, if no row for it exists
      yet (search the tracker for "prepareAsync" first). Proof: the tracker page shows both rows (picture in the
      report).

- [ ] 10.6 [proof below] PROGRESS.md: one entry for landing-train (what changed for him in plain words first: fewer false reds,
      a red with no app bug re-runs itself, the robot no longer sleeps, every cancel has a name, the iPhone fix-me
      list updates at the end of each iPhone run instead of waiting for its 2-hour timer; then the commits,
      run ids, TF-N, the guard files). No What's new, ADMIN_NEWS or help article: no member, owner or visitor sees
      anything new. Proof: the CI run on the PROGRESS.md commit is green (docs go straight to main).

## 11. Verify and archive

- [ ] 11.1 A fresh agent runs openspec-verify-change: verify.md names every scenario of specs/test-trust/spec.md with
      built, proof (test name, run id or picture) and PASS; G's live re-run, the named-cancel live record and a
      sweep_gaps day are PASS only with a real run id, else NOT PROVEN with the next chance named. Proof: verify.md.

- [ ] 11.2 [proof below, openspec/specs/test-trust/spec.md] openspec-archive-change: before archiving, compare every "(today)" requirement name of this spec with
      openspec/specs/test-trust/spec.md and the open changes phones-before-landing and robot-starts-after-phones;
      drop from this change a requirement already in the main spec with the same rule; add system-map rows for the
      landing robot, the crash scan (apps/mobile/qa/qa_report.py), the labeller and the fault log
      (docs/qa/test-faults.jsonl, apps/mobile/test/lib/qaExpectedErrors.test.ts) in docs/system-map; fix the two
      F-server-623 rows in docs/system-map/features.json. Proof: `openspec validate --strict` after archive and the
      system map review on the archive commit.

## Open from build

- What if `next_number(taken_rows())` prints a number other than 138? Answer: use the number it prints (task 3.2);
  the robot's renumber (machine-wait) fixes a later clash on rebase, and `check --ref WORKTREE` must print "ok".
- What if main already moved TF-119 and TF-120 to 9ff3b0185 or any other commit? Answer: leave both rows as main has
  them and say so in the 3.4 commit message (task 3.3).
- What if the pre-push fast check does not list qaServerFallback.test.ts as a direct check? Answer: CI's mobile
  test job runs it anyway; write that line in PROGRESS.md and go on.
- What if a land/ phone run of this branch is red only from a faulty test? Answer: once part 5 is on the branch the
  re-run robot re-runs it once by itself; still add its fault row and time-lost row that day (task 10.2).
