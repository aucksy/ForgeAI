# Each gym counts by its own internet address, and a forgotten sign-in ends (F550, R-1221)

## Owner summary

**What is wrong today.** Every request from the gym panel goes through our own server. That server does not pass on who is calling. So
the gym server sees one and the same address for every gym in India. Proven on the live server on 23 Dec 2026: the 2 real gyms
have the same address.

| Who | Today | After |
|---|---|---|
| New gym owners | Only 5 new gyms an hour, for all of India together. Number 6 sees "busy" | 5 new gyms an hour for each internet address |
| An owner or desk person, when a stranger types wrong codes for their number | The stranger's tries count as theirs: 5 wrong ones, and they wait 15 minutes, also with a right code | Tries from another address do not make them wait. Two safeties stay, for tries from anywhere: a PIN locks after 5 wrong tries ("Forgot PIN" opens it at once), and a one-time code dies after 10 |
| HQ, when it reads who signed in from where | One useless address | The real network of each device |
| A phone or computer with the panel open that nobody uses for 30 days | Signed in for ever. A lost phone keeps the member list | Signed out. The next sign-in is by PIN, or "Forgot PIN" with WhatsApp. Unsent work stays. Alerts on that device go on until somebody signs it out |
| A gym that paid for Starter while its Pro days still ran | It stays on Pro for ever while online buying is off | It moves to Starter on the right day. 0 gyms are in this state today |

**Cost:** nothing. **Risk:** nobody is signed out on the first day; all sign-ins start with 30 full days. This change also repairs an old fault: a person who works in the panel each day counted as "not seen", and
after 90 days "Forgot PIN" refused them.
**Questions for you:** none. It needs your yes for one database change (0178), one panel deploy and one HQ deploy.

## Mentor view

Right problem, and it becomes urgent with marketing: the sixth gym in one hour is turned away. The better way is not a higher limit
(a script would use it), but the true address, signed by our server so that nobody can type one in. What not to build: a new
sign-in system, a CAPTCHA, or a table of blocked addresses. The three parts go in one database file because each database change
needs your yes. My recommendation: build it now, right after the gym QR.

## Out of scope

- The 5-wrong-tries lock of a PIN: it stays. It protects a PIN of 6 digits.
- "Sign out of all devices" in HQ, and the panel's words for a sign-in that ended by itself: SIGNIN-CONTRACT-for-admin.md (own change).
- Limits in our own server (help, leads, phone codes): they read the true address already.
- The mobile network case: many people behind one address (India's mobile networks) still share a count, as with every address limit.

## Removed or hidden

Nothing.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list, live read 23 Dec 2026)
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: server rules only, no screen and no word on a screen changes here
Preview: no: no change in the Android app
Critic review: 23 Dec 2026, goldfish-critic, 11 finds (1 serious), all answered in review.md and in this plan
