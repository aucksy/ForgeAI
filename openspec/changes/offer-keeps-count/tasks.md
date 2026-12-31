# Tasks: offer-keeps-count
Start only when F673 part 1 (challenge-days-right) is on main. Fresh branch of origin/main. Nothing live without his Yes by name and a ticket of MAIN.

## 1. Database
- [x] 1.1 `supabase/migrations/0240_offer_keeps_count.sql`: header (what, needs, undo), first check, column `new_phone_at`, the swaps of D2, D3 and D4 in four functions. Look on main for the next free number first.
- [x] 1.2 `supabase/tests/0240_offer_keeps_count.sql`: every scenario of the spec; red without the file, green with it; ends with RESULT PASS. The joins go the real way: `member_join` signed in, and `_member_join_into` through the verification.
- [x] 1.3 Read the reminders in tag v0.87.0 (`autoReminders.ts`): only for JOINED. Written in the impact map.
- [x] 1.4 `undo/make-undo.sql`: prints the four functions and their rights as they are before 0240. The test of the undo: 0240, then the undo, then the database tests of 0025, 0189 and 0236 are green.

## 2. Proof
- [ ] 2.1 Try-out: the file alone and every database test. Then the quick check and the landing.
- [x] 2.2 One emulator proof with the real app 0.87.0 or newer: new install, card "Join the offer", tap, "6 of 10", and the next date is counted. DONE 1 Jan 2027, app 0.89.0, part u1422real, run 53035075750 (second start): new phone, card "Join the offer", one tap, "1 of 60" (picture u1422-again-3-joined), one more workout, "2 of 60" (step of the test and count on the server). The last day after the tap is the first one: proved in the database test; the phone test checks it from its next run on (it moves the last day one day back first).
- [x] 2.3 A fresh reader (code and design) before the landing.
- [ ] 2.4 One line in the help article `workout-offer-admin`: "A member with a new phone taps "Join the offer" once, and the count goes on." It is true only from 0240 on: it lands with the live day of 0240. All help together stays under its limit.
- [ ] 2.5 docs/system-map (the row of the workout offer), docs/qa/live-db-changes.txt on the live day, D:/Brain gap register.

## 3. Live
- [ ] 3.0 Count the running offers and their running rows (numbers only). Not 0: tell MAIN first. Save the answer of `undo/make-undo.sql` and read it back.
- [ ] 3.1 After 0236. Then a read that the four functions have the mark 0240, and a dated read at Crispy Curves.

W1 and W2 (words of "Give all") are not part of this change. They go to the later audit batch.
