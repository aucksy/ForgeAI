# Proof

Fresh reader, 26 Dec 2026, cloud run 51898831158

The case names are the labels in `supabase/tests/0212_desk_answers_the_app.sql`. The run passed all 48 checks with the file. The files under `supabase/` are the same in the tested commit (57ccde6fb) and in 3264ff58b, the commit that was read.

| Scenario | Proof | Result |
|---|---|---|
| added with no plan | 01noplan (linked, one pop-up, exact words), 01request (request closed with the record) | PASS |
| a plan on an old record | 04oldrecord (exact words, one pop-up); 04before shows that a name change alone lets nobody in | PASS |
| a plan that began long ago, a longer plan, an archived record back, a pass company, the number or the name put right | 03oldplan, 05longer, 06back, 15pass, 07number, 08asked, 12rename (each: exact words, one pop-up) | PASS |
| still works: person and plan | 02twosaves, 02onesave (one pop-up, "Welcome!"), 01waits, 02now (when each is due) | PASS |
| a plan much later | 01later (the count stays 1 and the sent words stay) | PASS |
| a member with a running plan | 15renewed | PASS |
| two people wait with one number | 12named, 12neither and 12rename pass, but all of them sell no plan. With a plan from now, 0147 links and tells the second person too (read in the code: `_r950_joined` takes the only record with the number, whatever the name, and does not look if another app member uses it) | FAIL |
| the app was installed again | 15again (the number is put right; the new install is told) | PASS |
| still works: a member who is in | 01later (a plan for a person who is in), 30import (new records, nobody waits for them). No case freezes or changes such a member, and the renewal in 02other does not look at the renewed person's own pop-ups | PARTLY |
| nobody can say who it is | 11two (two records), 09inuse and 10family (another app member uses the record) | PASS |
| a fault | 17fault (the record is saved), 17written (the fault is written down) | PASS |
| declined | 20declined (exact words, so no reason, note or desk name), 21again (one time) | PASS |
| two people with one number | 22named, 24daughter (the one who asked the desk is not told) | PASS |
| they are on the list already | 25onlist (only the "added" line) | PASS |
| still works: "Close as not a member" | 29plain (exact words) | PASS |

## Not proven

- Nothing was seen on a real phone.
- No test does a real commit. The test runs the work that waits for the end of the save by hand, inside one transaction that is always taken back.
- The case of two people with one number and a plan from now was read in the code, not run.
- No case imports a list in two saves, first the people and then their old plans, while a person waits. By the code, a person whose plan ended more than 12 months ago is linked and told between the two saves.
- No case calls the sender on a line of this file. 01waits reads only the time that is set on it; the test of 0205 proves that the sender leaves a line of the future alone.
- Two saves at the same moment, or a save and the sender at the same moment, were not run.
- The speed of an import of 1,000 people was not measured. 30import adds 500 people and looks only at the count of pop-ups.
- The file was not run twice, and its undo was not run.
