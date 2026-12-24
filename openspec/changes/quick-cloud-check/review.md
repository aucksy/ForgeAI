# Critic review, 24 Dec 2026 (goldfish-critic, 10 finds)

No way was found for unchecked code to reach main: the full build check on land/ runs after every cloud check.

1. The new way sends two times, and the tool did not use `--no-thin`: true. Repaired. The owner summary now says that the whole way is not measured, and that it is not faster when the sending is slow.
2. A topic like land/x was accepted, and its push would pass guards that read a change's name: true. Repaired (D9); test.
3. A step's own error line cut off the faults after it: true. Repaired; test with two faults and with a long log.
4. check/ copies stay for ever: true. Not automatic yet (D10); task 4.6 deletes the two of today. With `--no-thin` a push does not read every branch.
5. The report leaves out some waiting: true. Task 4.4 names it and compares with the board.
6. More than 6 changed vitest files are only named in the log: true. D2 says so now. Not changed.
7. Every open branch must join main after the landing: true. In the impact map and in task 4.2.
8. The fault log's hold answers only after the sending: true, rare. Not changed (D10).
9. The wait can read an older run of the same commit: true, rare. It never skips a check. Not changed (D10).
10. The main spec said that the steps always run, and a test did not name build/: true. A MODIFIED requirement; build/x is in the test.
