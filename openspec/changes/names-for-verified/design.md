# Design

`_sees_gym_mates(gym_members)` is true when the number was verified with WhatsApp (`phone_checked_at`) or the gym's list holds the person (`roster_id`). Three functions ask it. The step changes the live text of each function with one swap for each place, so the parts of 0223 stay as they are. If a place is not found exactly once, nothing changes at all.

| Function | Answer for a person who is not verified |
|---|---|
| `member_board` | the own row and the own place in both lists; the challenge as before |
| `member_mate_board` | two empty lists |
| `member_mate_profile` | `NOT_SHARED`, which each app version can read already |

## Who sees what

| Who | Sees |
|---|---|
| Verified, or on the gym's list | all as before |
| Joined, not verified | the own row only |
| Owner, desk, HQ | no change |

## Other side

| Action | Who must know | What they see | How told | How fast |
|---|---|---|---|---|
| Verifies the number | that person | all names | the next look at the page | at once |

## Impact map

| Neighbour | Still works |
|---|---|
| Visit challenges (0223) | still works: the own challenge number |
| Sharing the own workouts | still works: share and stop sharing |
| Leaving a gym | still works: refused after leaving |

One small line is not exact, and that is accepted: a person who is not verified and has no workout reads "No workouts logged yet" while others did log. It tells a stranger less, not more.
