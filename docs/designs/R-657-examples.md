# R-657 examples table (G3, "examples" check)

What a gym member sees in the app's gym inbox, under the new rule. Each answer below is checked by the server test
`supabase/tests/0106_new_member_messages.sql` (cloud CI runs it on a fresh database with every migration).

**The rule.** A gym message sent BEFORE the member joined the app shows only if it was sent at most 7 days before
the join. It then comes already marked as read: no red dot, no pop-up. A message sent at the same moment as the join,
or after, shows as before: unread, red dot. Withdrawn messages never show. The inbox holds at most 50 messages.

**Settings.** No setting changes this rule. The gym owner's "send later" time and "only to these members" choice are
covered as rows (r08, r09).

## Member A: joined the app 2 hours ago (today)

| Row | Kind | Sent | Shows? | Read already? | Red dot? |
|---|---|---|---|---|---|
| r01 | announcement | 16 days ago | no | - | - |
| r02 | gym closed | 6 days ago | yes | yes | no |
| r03 | offer | 8 days ago | no | - | - |
| r04 | event | 1 day ago | yes | yes | no |
| r05 | reminder | 1 minute before joining | yes | yes | no |
| r06 | timing change | 1 minute after joining | yes | no | yes |
| r07 | offer, withdrawn by the gym | 3 days ago | no | - | - |
| r08 | announcement only to member B | 1 day ago | no | - | - |
| r09 | announcement written 3 days ago, set to send 30 minutes after A joined | 30 min after joining | yes | no | yes |
| r10 | gym closed | 7 days and 1 minute before joining | no | - | - |
| r11 | announcement | 6 days 23 hours ago | yes | yes | no |
| r12 | announcement | 63 days ago | no | - | - |
| r13 | announcement | 20 days ago | no | - | - |
| r14 | announcement | the same moment A joined | yes | no | yes |
| r15 | event | exactly 7 days before joining | yes | yes | no |

Red dot count for member A: **3** (r06, r09, r14). Tomorrow and later A sees the same list: the 7 days count back from
the join, so nothing A saw on day one disappears.

## Member B: joined the app 60 days ago

Shows r01, r02, r03, r04, r05, r06, r08, r09, r10, r11, r13, r14, r15, all unread (B has opened none yet), and r12
(sent 3 days before B joined) as read. Hidden: r07 (withdrawn).

## Gym owner's "who read it" count

| Message | Before A opens the inbox | After A opens r02 and r06 |
|---|---|---|
| r02 (sent before A joined) | 0 | 0 (A joined after it was sent, so A is not counted) |
| r06 (sent after A joined) | 0 | 1 |

## Phone pop-up (push) for a message sent 3 hours ago, still sending

| Member | Joined the app | Gets the pop-up? |
|---|---|---|
| C | 1 hour ago (after the message) | no |
| D | 5 hours ago (before the message) | yes |

## numbers-coach review (29 Nov 2026), 8 findings, and what was done

1. r11 / r12 vanish later (7 days counted from today): **fixed.** The 7 days now count back from the join (migration
   and test changed; r10 and r15 are the new edges; r12 shows read for B).
2. r02 / r04: a closure or event still ahead arrives read: **kept on purpose** (the main chat's rule: nothing from
   before joining adds a red dot). Messages store no "ends on" date, so the server cannot tell "still ahead".
3. r03: an offer still running is hidden after 7 days: **open question with the main chat** (option B: a "Show until"
   date on the compose screen).
4. r02 owner count stays 0 after A opens it: **unchanged, as today** (owner_messages counts only members who were
   there when it was sent; 0025's rule, not part of this change).
5. Missing case, reinstall or new phone: a member's join time is the app link; re-linking makes a new member row
   (design note section 10). Owned by the identity card R-653; not changed here.
6. Missing case, a message only for A sent 10 days before A joined: hidden like any old message. Accepted.
7. Missing case, exactly 7 days: **added** (r15). 8. The 50 limit keeps the newest 50 (the old order, unchanged).
