# Critic review, 23 Dec 2026 (goldfish-critic, 14 finds; 1 to 5 could miss a stop or send a false email)

1. False "works again" when the gym is quiet; slow gyms never alarm: taken, A3 counts from the last message that we heard, over 2 days; "works again" needs a new message.
2. iPhone test robots start real tries and never send: taken, A4 and task 1.6.
3. The small alarm (replies) hides the big one: taken, two entries.
4. A database fault gave "ok": taken, `database`.
5. The second way hung on HQ's timer: taken, GitHub's watch reads the panel itself.
6. The question to Meta can stay blind; FLAGGED numbers still work: taken, named list, live step needs `sure: true`.
7. Many messages leave no row: taken, one "heard" row (A2).
8. Repeat emails when KV refuses, two runs close together, too many writes: taken, B.
9. More than one false email a day: taken, at most one pair a day.
10. The 5-minute memory may not work with no-store: taken, A6.
11. Wrong time and wrong first step in the words: taken, B2.
12. Off on purpose by an empty number: taken, the doc names one switch; grey line on HQ.
13. HQ's number in the menu: taken, B3.
14. Live steps: taken, 2.1 to 2.4.

## Code review 23 Dec 19:35

1. An Android test (part u1023, flow uat1a) also starts real tries, with 9000 + clock digits: changed to the reserved list; the test reads run-device-qa.sh too. Every other flow that taps "Verify with WhatsApp" uses the made-up answer of the QA build, or only looks at the button.
2. 100 keyed hashes for each status request (10 ms of CPU on the free plan): gone. The row is marked `robot-<key>` when it is written; a real person with such a number still verifies (tested).
3. Robot rows with random numbers stay up to 2 days: tries before `COUNT_FROM` (24 Dec 2026, 06:00 IST) are never counted; task 2.5 reads a live count before the HQ deploy and again 2 days later.
4. The watch stayed quiet when the status address answered 500: now an alarm with its own words; 404 stays "not deployed yet"; the 3 tries are as for the other checks.
5. A different fault within 24 hours after a pair sent no email: now it does; the same fault stays quiet for 24 hours. Task 2.4 deletes its KV entry.
6. Meta got 5 of HQ's 6 seconds: now 2.5.
7. A stranger could make D1 read on each request: what the rows say is kept 60 seconds; a D1 fault is not kept. Because of these 60 seconds, "works again" after `silent` now compares with the last message in the entry, not with our first bad check: else a message in that minute was never seen as new.
8. For `silent`, HQ's "since" and "broken for about" used our first bad check: now the last message, as in the email.
9. The replies line stayed when Meta took the key but would not say how the number is: a new field `keyOk` ends it. An answer of 500 or more from Meta does not count, it says nothing about the key. "Works again" says when the replies are still broken.
10. Writes that D1 refuses are not seen by `database`: written under "Known limits", with what does see it.
Also: the test "pop-ups still go" sent no pop-up; now one is really sent before the alarm, with the alarm hanging and failing.
