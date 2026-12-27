# Verify: child-at-the-desk-and-join-record (R-1244)

Who and when: a fresh agent that built none of this, 26 Dec 2026, after 22:53 IST. Commit: d76034db1, live (HQ 21:48 IST, gym panel and websites 22:21 IST).
Run: 51978057883 on d76034db1 (tag deploy-panel-20261226T164505Z), all test jobs green: database, panel (264 files, 4,437 tests, and the Worker tests), mobile (739 files), browser journeys 1 to 3 (356, 358 and 358 tests).
Live database: 0194 since 26 Dec 2026, 21:41 IST ("read back right", docs/qa/live-db-changes.txt). Its own test ran in the cloud only (run 51978057883), not on the live database; on live the file was read back.
PASS = the named test was green in that run and I opened it and read that it asserts the THEN. "Read, not run" is never a PASS for something that a person sees. I tried nothing on the live site or in the live database.

| Scenario (exact title) | Verdict | Proof |
|---|---|---|
| a child is added without a name | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`, "a new member under 18 is saved only with the name of the parent or guardian": not saved, the box and the wrong mobile number are marked at the same time |
| a child is added with a name | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`, the same test: name, day and staff name are on the server |
| an old yes stays | PASS | `apps/dashboard/test/crm/guardian.test.ts`, "the same date, now 18 by age: no box, the yes stays" |
| a second desk has the form open | PASS | `apps/dashboard/test/crm/guardian.test.ts`, "two desks with the same form open: ..." (the second form sends nothing about the parent)<br>`apps/dashboard/test/crm/offlinePayments.test.ts`, "an edit that waits holds a third text, and another desk saves the name later: both are there" (an edit changes only the details that it sends) |
| a wrong birth date is corrected to an adult one | PASS | `apps/dashboard/test/crm/guardian.test.ts`, "the date changed to an adult one: the box goes and no yes is kept" and "the name or the birth date changed: it sends what is kept now, also "none""<br>`apps/dashboard/e2e/r978-uat.spec.mjs`, the first test: the box goes when the date becomes an adult one |
| the same person is on the list | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`, ""Same person": no box; the birth date under 18 is not saved, and the form says so" |
| the page of a child | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`: "Sunita Rao agreed on 17 Oct 2026" (first test), "Not asked yet. Add the name with "Edit"." (third test) |
| the 18th birthday | PASS | `apps/dashboard/test/crm/guardian.test.ts`, "17 years and 364 days: yes. On the 18th birthday: no" (this rule decides the box; the browser test shows no box for an adult) |
| an edit makes a member under 18 | NOT PROVEN | Proven: the rule says that the name is needed (`apps/dashboard/test/crm/guardian.test.ts`, "no date or an adult date before, under 18 now: the name must be typed"). Not proven: that "Edit member" stops the save and shows its own words ("... Leave the date of birth as it was for now."). The browser test stops only a new member; for an edit I read the code, not run. Smallest missing proof: one browser step: edit a member with no birth date, type a date under 18, save, and see the marked box |
| children in an Excel list | PASS | `apps/dashboard/e2e/import.spec.mjs`, "J18b R-1244 import: ..." (the line in the preview, both rows come in)<br>`apps/dashboard/test/crm/importMembers.test.ts`, R-1244 (0, 1 and 3 people, a person on two rows counts once) |
| a record of 366 days | PASS | `supabase/tests/0194_join_record_12_months.sql` (28 checks), "2old", "2enquiry", "7joingone" (by the nightly clean-up itself) |
| a free trial of 366 days | PASS | `supabase/tests/0194_join_record_12_months.sql`, "3code", "3shape", "3day", "3noplain", "5coded" (the second free trial is refused), "7trialcoded" |
| a parent reads the notice | PASS | Read on the live page app.mettleup.fit/privacy, 27 Dec 2026, 01:04 IST, English and Hindi: section 9 says that a gym may have members under 18 on its list, that the gym must have the yes of a parent or guardian, that we keep the name, the day and who asked, and that a parent can ask the gym or us |
| still works: an adult is added with no birth date | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`, the first test: no box while the date is empty |
| still works: an old member under 18 is edited | PASS | `apps/dashboard/e2e/r978-uat.spec.mjs`, "an old member under 18 is edited and saved with an empty box, in English and Hinglish": the calm line, and it is saved (the test changes the notes, not the number) |
| still works: a list is imported | NOT PROVEN | Proven: rows and preview as before (`apps/dashboard/e2e/desk.spec.mjs` J9, `import.spec.mjs` J18), and an empty birth date counts as 0 people. Not proven: that the new line is absent from the preview (read, not run). Smallest missing proof: in J18 one line that expects 0 of `import-under-18` |
| still works: an offline desk adds a member | PASS | `apps/dashboard/test/crm/offlineDesk.test.ts`, "R-1244: a member under 18 added with no internet keeps the parent’s yes, and it is sent with the member" |
| still works: a person asks for a second free trial | PASS | `supabase/tests/0194_join_record_12_months.sql`, "5plain" and "5coded"; `supabase/tests/0088_join_trial.sql` (57 checks) |
| still works: the nightly clean-up | NOT PROVEN | Proven: one broken rule is reported and the other rules still run (`supabase/tests/0136_keep_rules.sql`, 3e to 3g). Not proven: the part of one gym fails and the other gyms still run. No test makes a gym function fail. Smallest missing proof: one check in the 0194 test: a gym function that fails for one gym, and the old join record of another gym is gone |
| still works: members see no new tick | PASS | `apps/mobile/test/shop/termsReask.test.ts`: the tick of 21 Dec 2026 stays valid with the notice of 26 Dec 2026 (its exact words are on the list of notices that need no new tick) |
| owners are asked one time, for the version of 24 Dec 2026 (changed 27 Dec 2026) | PASS | `apps/dashboard/e2e/terms.spec.mjs`, "J75 a gym that accepted the old version is asked once more, and told why; ...". The first plan said "not asked again"; R-1252 put the line about members under 18 into its new version, so the scenario was wrong, not the code |

Count: 18 PASS, 0 FAIL, 3 NOT PROVEN.

Seen green by name only, not opened by me: `0088_join_trial.sql`, J9 and J18. No PASS rests on them alone.

What the plan says and the live pages do not: the notice says "Last updated: 26 Dec 2026" and the agreement "Version 2026-12-24"; the plan wanted to keep 21 Dec and 12 Dec. The news line is in the live ADMIN_NEWS of d76034db1.
