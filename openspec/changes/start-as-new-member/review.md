# Review: start-as-new-member (goldfish-critic, 17 Dec 2026)

Reviewer: goldfish-critic helper (fresh, no chat context), given this folder, docs/system-map, openspec/specs and the
code at origin/main 58d2dffe1. Read-only. Its report, condensed; then what the plan changed.

## Findings

SERIOUS 1. The button can delete a real person's MettleUp account, including the owner's own (proven by code). The
keep rules rarely fire: owner/trainer profiles are only made by old calls; Plus is not live; a sign-in link at a real
gym is deleted when the member leaves. Anyone who joined Crispy Curves with a personal Google account would lose that
account and its workouts in one tap. Phone accounts are worse: the SQL took every account ever made for the number
(m-<code> and m-<code>-<n>), and an older one can belong to the last owner of a reused number or a family member.
Fix asked: reset only accounts made around or after the person joined the test gym, and only the newest account per
number; keep the rest with a new reason; a database test per case.

A2. The security test fails: the new anon-callable function is not on supabase/tests/security.sql's anon_ok list.
A3. Task 3.1 cannot run: the demo gym answers every call inside the page and refuses test-gym calls.
A4. A slow answer (15 s panel timeout) and a second tap give "not found", shown as "Check your internet connection";
the phone step or kept reason never shows.
A5. Two test members on one Google account: resetting one deletes the other's account (no check for another member).
B6. Result words: "Clear storage" is Android only; "(or MettleUp)" may send him to wipe his real app; a mixed result
(one deleted, one kept) says "was kept"; "sign in with a different Google account" is wrong for a phone account; a
profile with a gym set was called "to sign in to a gym panel".
B7. States that end on "could not find their account" although one exists: left before the reset, Google sign-in
after joining, an older account on the phone. Not in the spec.
B8. A list-only person (no app) was told to tap "Delete my account".
B9. Task 4.5 named feature lines that do not list these files.
B10. The other side: a family member or tester on the test gym loses their account with no message; the pop-up does
not show whose account goes.
C11. If the panel call ever carries a signed-in Supabase session, the Plus clean-up trigger can delete the caller's
own Plus rows when the reset account has no saved items (0124 _plus_rows_go_with_copy).
C12. Demo gyms counted as real gyms. C13. Speed: one pattern match per number (fine today). C14. 0151's header still
says "NOT APPLIED LIVE".
Checked and fine: one transaction (any error undoes all); no foreign key blocks the delete; calling 0134 inside works.

## What the plan changed (every A finding and every B under 10 minutes)

| Finding | Change |
|---|---|
| SERIOUS 1 | E3 keep rules rewritten: OLDER (account made more than 1 day before the person's first join at this gym) keeps any personal or older account; only the NEWEST phone account per number is looked at; STAFF / PLUS / REAL_GYM / OTHER_MEMBER kept as before or new. SQL Appendix A, spec scenarios, tests c3, c15-c17 |
| A2 | Task 1.4 adds the function to security.sql anon_ok with its comment line |
| A3 | Task 3.1 rewritten on the pretend server (openApp + startOnlineGym, as r916-app-member-uat.spec.mjs) with page.route answers |
| A4 | E12: a second call within 30 minutes after a finished reset returns the stored answer (again: true); test c18 |
| A5 | OTHER_MEMBER keep rule; test c17 |
| B6 | E7 words rewritten: Android and iPhone steps, "the app they tested with" via the icon, mixed line, "another Google account or phone number", reasons fixed (STAFF words) |
| B7, B8 | One no-account line that is right in every such state (in-app "Erase all data" then "Delete my account"); states listed in the spec |
| B9 | Task 4.5 adds a new feature line F-panel-3903 with exact text |
| B10 | The OLDER rule means only accounts made for this test gym can go; the pop-up says so. Masked account in the pop-up: not built (needs a second server call; the OLDER rule covers the risk). Other side table updated |
| C11 | _test_account_reset deletes member_items only when there are rows (the trigger then never sees an empty delete); test c19 |
| C12 | REAL_GYM ignores demo gyms (is_demo); test c20 |
| C13 | Later (fine at today's size) |
| C14 | Task 4.2 fixes the 0151 header line |
