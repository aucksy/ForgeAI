# Review: ask-member-for-photo (F454)

goldfish-critic, 19 Dec 2026 (extra high effort), on the change, the system map, openspec/specs and the code.

| # | Finding | Fix in the plan |
| --- | --- | --- |
| SERIOUS 1 | Privacy notice and store forms do not cover an app-sent face photo; "Only staff see it" is false (7-day backup copy) | D14 notice rows (English, Hindi), data-flows row, Send = consent, new card line; store forms his step (task 5.6); privacy requirement |
| SERIOUS 2 | A member could send a friend's face over a desk photo; send without an ask | D5 send only with an open ask, once; D6 desk photo stays until "Use this photo" (question 1) |
| A1 | 200 KB / 512 px broke 0043's 100,000-byte limit | D7: 400 px, quality 0.7 then 0.5, at most 95,000 bytes |
| A2 | Profile photo pick would overwrite the Profile photo | D8: 'gym-photo' pick purpose and pick-only functions |
| A3 | Two member ids; push filter in _roster_app_members | D2: keyed by gym list id, 0104/0121 link, no push filter, p_key only |
| A4 | Panel drops unknown alert kinds; digest misses 70 s | D10: gymAlerts, bellGroups, alertHandled; urgent |
| A5 | Copying a fixed kind list stops other alerts | D9: self-updating kind checks + test of old kinds |
| A6 | Photo cache never re-reads | D10: forgetPhoto() |
| A7 | Older apps get a dead-end alert | D5: photo_ready_at; NO_APP until stamped |
| A8 | Asks never end; repeat asks | D3: unique open ask, 14-day expiry, close on leave, 7 days after Not now (question 3) |
| A9 | Trainers cannot be hidden | D1: anyone who takes desk photos |
| B1 | Retries and two phones | D5, D13: p_once, open → sent or declined only |
| B2 | Server without the migration; p_key convention | D11, D5 |
| B3 | "Asked" without an alert | D4: alerted flag and line |
| B4 | pushPlan.ts does not route taps | D12, task 3.4 in workoutAlerts.ts |
| B5 | Missing tasks; stale 0167 reference; storage | tasks 3.6, 5.5; design facts fixed; D15 reserves 0172 |
| C1-C3 | Alert body, separate read, permission lines | D4 body, task 2.1 new read, D16 |
