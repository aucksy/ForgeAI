# Proposal: after a repair of a phone test, only the red tests run again (R-1293), and two small rule changes (R-1294)

## Owner summary
You said (25 Dec 2026, 21:26 IST, chat "Needs you"): "running only the failed test because the test was wrong and not the
whole test. We have discussed this so many fucking times. [...] So, if it is not done yet, of course, please do it now.
[...] So yes to all three for number 5."
Until now one repaired test file made every phone test of the branch start again. Now each test that passed on the same
app keeps its pass, and only the red or repaired tests run.

## Mentor view
Right thing to build. The pass must stay honest: same app, same test files, and a test that finished. If we cannot
read a result, that test runs again. If the app changed, everything runs again, as before.

## Family: where one repaired test makes good tests run again
| Place | Repeats? | Now |
|---|---|---|
| Landing robot, Android default and owner phone (some parts or a whole round) | yes | repaired |
| Landing robot, iPhone group (about 20 names in one run) and the names that run alone | yes | repaired |
| Landing robot, journeys (one run) | yes | repaired: a green run stays when no journey file changed; a red one runs whole |
| preview.yml (green owner-phone parts on the SAME commit, preview_parts_check.py) | yes | open, see tasks |
| qa-autostart.yml (after landing, the changed flows' parts on both phones) | probably: they already ran on the branch | card for MAIN |
| ci.yml (panel browser tests, database parts), quick check, nightly | not examined | open, see tasks |
| Release check | per part, but it did not count a landing round: one more whole round of the same app | tasks 1.11, 1.13 to 1.15 |

## Gate
- Owner yes: "So yes to all three for number 5." (25 Dec 2026, 21:26 IST)
- Owner yes for the release check (tasks 1.11, 1.13 to 1.15): "Yes, change it" (26 Dec 2026, 08:24 IST, MAIN chat): it does
  not ask for the test of a page that is switched off, and it also counts the full test round that ran just before the
  app went into the main code
- Lane: Full (the landing robot decides what reaches main)
- Preview: no (no app change)
