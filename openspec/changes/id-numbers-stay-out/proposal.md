# ID numbers never slip through a member import, and four untrue lines (R-1241)

## Owner summary

**What is wrong:** when a gym brings its old member list into MettleUp, the screen says "Aadhaar and PAN numbers are never imported". That is not always true. An Aadhaar number that is typed in Hindi digits (२३४५…), or with dots or slashes, is saved on the member. A PAN number with a space in it (ABCPE 1234 F) is saved too, and the AI that reads the column names could see it. And the file "Download skipped rows" has the ID numbers in it again. Four more lines are not fully true: who can see a member's photo, where the records are kept (in the short notice that a gym gives to its members), what we have about a person who never signed in, and the backup line in the draft text for Google Play.

**What we do:**

| | Before | After |
|---|---|---|
| Aadhaar number in Hindi or another script, with long dashes, dots or slashes; PAN number with a space or a dash | saved on the member | cut out, and the row says so |
| The file "Download skipped rows" | has the ID numbers | "[ID number removed]" stands in their place |
| Desk, photo of a member | "Only your gym's staff can see this photo." | "Your gym's staff see this photo… Other members do not see it. The member sees it if you send them their card. MettleUp keeps it with your gym's records." |
| Short notice that a gym gives to its members | "a gym software with servers in Mumbai, India" | the main database is in Mumbai, and the nightly backup copies are kept in many countries |
| Page "Delete your MettleUp account" | "nothing is saved on our server" if you never signed in | your full workout log is only on your phone; what we have if you joined a gym, and when it is deleted |
| Draft text for Google Play (not public) | "Back up to Google Drive" | "Your workouts are saved with your MettleUp account." |

**What stays as it was:** about 1 in 10 other numbers that look like 4-4-4 digits (a list of fees with spaces between) is taken for an Aadhaar number and cut out. The row says so, and the gym still has its own file. An Aadhaar number with a typing error inside a note is not seen.

**Questions for you:** none here. Two questions about privacy stand on your yes list (a child on the member list; how long we keep a join by web page).

## Mentor view

Right: an Aadhaar number in our database is the one thing that a gym owner is told can never happen. The rule was right; the ways to write a number were too few. We do not ask the owner anything new: the row already says "An Aadhaar or PAN number was left out."

## Agreed-behaviour lock

- Tracker #47, option A (23 Oct 2026): a column of ID numbers is left out; a number inside a text is cut out; the row says so. Kept, for more ways to write it.
- Review of #47: a mobile written "91" + 10 digits is never taken for an Aadhaar number. Kept.
- F107: the desk photo is private, seen by the gym's staff only. Kept; only the words change.
- The data agreement keeps its version, so no owner has to accept it again: only the sample notice below it changes.

## Out of scope

Members who were imported before and have such a number in a note: we never read a gym's member records. The privacy notice itself (its next change needs the answer to the two questions above).

## Removed or hidden

Nothing.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: audit finds FN-A8-panel-logic-1-4-07, FN-A8-panel-screens-1-3-02, FN-B-words-panel-forms-01, FN-B-words-web-pages-01, FN-L4-web-pages-02, FN-A3-website-1-04 (R-630 and R-631, read against the code of 24 Dec 2026)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
Critic review: openspec/changes/id-numbers-stay-out/review.md
No new design: no new screen and no new control; words change in place
Preview: no: no change in the Android app
