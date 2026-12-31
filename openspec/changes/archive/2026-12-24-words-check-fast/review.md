# Critic review (goldfish-critic, 24 Dec 2026, read the code, ran nothing)

"May it be built: yes, after repair of 1, 2, 3, 4, 5 and 6." All 12 are repaired in the plan.

| # | P | Find | Repair |
|---|---|---|---|
| 1 | P1 | A relative remote breaks 12 tests: `add()` pushes from a linked work folder elsewhere | D2: absolute path, written into the config of the copy |
| 2 | P2 | "Each word is there but not in that order" passes today for 1 to 3 words (two cuts) | Scenario for 4 words, and a neighbour for 3 words |
| 3 | P2 | The fast reader may take a text that the slow one refuses | Named as the one exception; the syntax check refuses it; `list(...)` inside the `try` |
| 4 | P2 | A third full run of `--all` in the new test could pass the 120 s of a test run alone | The spy goes into the test that runs `--all` already |
| 5 | P2 | "Each file once, each phrase once" was not true or not decided | Requirement made exact; the sizes of the memories are named; a test with `cache_info` |
| 6 | P2 | Nothing tested that the near-limit line is really printed | A test through `run_steps` |
| 7 | P2 | Read-only git files stay behind on Windows | `TemporaryDirectory` for the template, `onerror` in `tearDown` |
| 8 | P3 | The line of test_ios_tool_died has a comment behind it, so the push does not see it as a self-test | The comment gets its own line |
| 9 | P3 | Nothing keeps the READS of the two steps equal later | A test in test_step_reads.py |
| 10 | P3 | "About half" had no measure | Pass mark: each step under 300 seconds |
| 11 | P3 | The comparison was too narrow | `--uses`, `--variants`, `--files` and stale_flow_words.py are compared too |
| 12 | P3 | Wrong counts (27 lines, 27 tests, 23 with repos, 10 git starts) | Corrected |
