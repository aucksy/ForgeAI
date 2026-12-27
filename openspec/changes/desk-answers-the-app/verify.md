# Proof

Third fresh reader, 26 Dec 2026, cloud run 51901030489

The case names are the labels in `supabase/tests/0212_desk_answers_the_app.sql`. The run passed all 54 checks with the file, and the same test fails without it. The files under `supabase/` are the same in the tested commit (9b4e845d1) and in aea278f73, the commit that was read.

| Scenario | Proof | Result |
|---|---|---|
| added with no plan | 01noplan (linked, one pop-up, exact words), 01request (request closed with the record) | PASS |
| a plan on an old record | 04oldrecord (exact words, one pop-up); 04before shows that a name change alone lets nobody in | PASS |
| a plan that began long ago, a longer plan, an archived record back, a pass company, the number or the name put right | 03oldplan, 05longer, 06back, 15pass, 07number, 08asked, 12rename (each: exact words, one pop-up) | PASS |
| still works: person and plan | 02twosaves, 02onesave (one pop-up, "Welcome!"), 01waits, 02now (when each is due) | PASS |
| a plan much later | 01later (the count stays 1 and the sent words stay) | PASS |
| a member with a running plan | 15renewed | PASS |
| an import with an old member's recycled number | 30people (nobody linked or told between the two saves), 30plans (the stranger still not; the person with a plan that is not that old linked and told) | PASS |
| taken away again at once | 30undo (the record is removed, the line is gone). The same for a record that is archived was read in the code, not run | PARTLY |
| two people wait with one number, and the desk sells a plan | 12plan (two saves), 12planone (one save): one linked and told "Welcome!", the other one not | PASS |
| two people wait with one number | 12named, 12neither, 12rename, 12asked | PASS |
| the app was installed again | 15again (the number is put right; the new install is told) | PASS |
| still works: a member who is in | 01later (a plan for a person who is in), 30import (new records, nobody waits for them). No case freezes or changes such a member, and the renewal in 02other does not look at the renewed person's own pop-ups | PARTLY |
| nobody can say who it is | 11two (two records), 09inuse and 10family (another app member uses the record) | PASS |
| a fault | 17fault (the record is saved), 17written (the fault is written down) | PASS |
| declined | 20declined (exact words, so no reason, note or desk name), 21again (one time) | PASS |
| two people with one number (the desk's no) | 22named, 24daughter (the one who asked the desk is not told) | PASS |
| they are on the list already | 25onlist (only the "added" line) | PASS |
| still works: "Close as not a member" | 29plain (exact words) | PASS |

## Not proven

- Nothing was seen on a real phone.
- No test does a real commit. The test runs the work that waits for the end of the save by hand, inside one transaction that is always taken back.
- One person with two installs that both wait, and another form of the name on the record: found by this reader and repaired after it. Test 12twice; its run is in docs/changes/R-1317.json.
- The speed of an import was not measured. This reader found that each plan of an import read the plans of the gym; the look for a waiting number comes first now, so an import for a gym where nobody waits with that number ends there.
- A record that is archived and brought back within 30 seconds: no case. By the code the line is deleted and does not come again.
- No case calls the sender on a line of this file. 01waits reads only the time that is set on it; the test of 0205 proves that the sender leaves a line of the future alone.
- Two saves at the same moment, or a save and the sender at the same moment, were not run.
- The file was not run twice, and its undo was not run. By the code, a second run leaves the two changed functions (0147, 0167) as they are.
- The change of the text of the two older functions ran on a database that was made from the files. The text on the live database was not read; if it is different there, the file stops and nothing changes.
