# Review

## Critic, 23 Dec 2026, 20:21 (goldfish-critic, first plan): "do not build yet", 12 finds

The first plan raised the limit for all messages to 2,000 and 5,000 and asked the gym key. The finds showed that this can use up the free
database that sign-in codes and payments need. The plan is now smaller.
1 (HQ reads the table each minute): the limit for all stays at 1,000, so nothing gets worse; the HQ reads are their own row, F554.
2 (a refused try writes 4 to 6 rows): taken, A6: the address is counted before the once-only id is written. A limit in front of the Worker: with F554.
3 (counters get slow): no new counters. 4 (a demo key is "known"): no key asked for saving; AI for demo gyms as today, under the 1,000.
5 (a new person is stopped by a script): taken, from 800 on the first 3 of each address still go through.
6 (delete requests get lost): taken, own limit of 3 for each address, no AI, no stop on a busy day.
7 (a question not given back): no question is taken for saving; a delete request takes none (B4). 8 (HQ number wrong): no rows in ai_usage.
9 (untrue words): taken, two sentences (A4). 10 (open decisions): A2, A5 and A6 give the order; the free AI counts are 24 hours by rows, not by day.
11 (many at the same moment): a few more than the limit can pass; harmless at these numbers. 12 (tests and papers): in tasks 1.1 and 1.3.

# Code review, 23 Dec 2026 (fresh eyes, 7 finds)

1. SERIOUS: delete requests had no total, and used up the 1,000 of all: fixed, A8, test "delete requests have a total for the day".
2. SERIOUS: a refused try on a full day still wrote and read much: fixed, A6 and A7, test "200 tries of one address write nothing".
3. A saved message could be answered "not sent" while the AI still answers: fixed, A6, test "the retry of message 100".
4. Answers that gyms pay used up the free ones: fixed, B2, test "a gym paid, use up no free answer".
5. Many questions at one moment passed the free limit: fixed, B2, test "90 questions at the same moment".
6. Limits of an address restart at 05:30 India time: written in A9 and in the code.
7. Tests that could not see 1 to 4: the tests above were added.
