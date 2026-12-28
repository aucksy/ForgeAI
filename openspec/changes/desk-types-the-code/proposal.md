# The front desk types the code when WhatsApp is down (change id: desk-types-the-code, tracker F647, card R-1403)

Read in the code of 28 Dec 2026 (main 691c14034). Nothing live was changed.

## Owner summary

**Why now.** A new member verifies her number with one WhatsApp message before she joins a gym. This way depends on one company. It works today. If it stops one day, no new member can join a gym in the app.

**My view.** Good idea, and small. Build it now, keep it asleep. It wakes up by itself only while WhatsApp is really down.

**What changes**
1. **Member:** her phone shows a 6-digit code already. She reads it to the front desk.
2. **Front desk and owner:** a card "MettleUp’s WhatsApp is not working now" shows on Today. They tap "Verify a member", type her number and the code and tap "Verify member". Her app goes on by itself.
3. **Member, with the next app version:** the waiting screen says that WhatsApp is down and "Show this code to the front desk".
4. **Owner:** Joined in the app says who confirmed the number.

**What needs what**

| Part | Needs |
|---|---|
| Card for the desk, the server, the note for the owner | one live step in one evening, on the owner's yes: the two databases (0227 and D1 0022), then the panel. **No app release** |
| New words on the member's waiting screen, Android and iPhone | the next app release |

Until that release, a member's phone keeps today's words ("We have not got your message yet"), with the code under them. The card tells the desk where to find it.

**What it does not do.** The desk's yes joins her to this gym. It does not switch on the backup of her workouts: she can do that with Google, or with WhatsApp when it is back. A number that is in use in the app already still needs WhatsApp.

**Cost.** Rs 0 to run.

**When the card shows: A, decided by MAIN, 28 Dec.** It shows by itself, only while our own watch sees that WhatsApp is down, so nobody has to hurry. When Meta cuts our number, that takes minutes. When messages only stop to come, the watch first needs 5 people who waited. (B, not taken: only after a new deploy with a yes on that day.)

## Mentor view

- **Right problem: yes.** Joining is the first thing that every new member does, and today it has one door only.
- **Simpler way:** let people join with no proof. Not good: a wrong number would join the wrong person's membership.
- **Other ways looked at:** SMS codes (cost per message, and a registration of weeks: guess); email (many gyms keep no email of a member); a second WhatsApp number (falls with the same company; can still be added later in settings).
- **What not to build:** a way for a person at home, a list of codes for the desk, or a button "Verify" with no code.
- **Recommendation:** build it, asleep.

## Agreed behaviour (lock)

| What | Where |
|---|---|
| Joining a gym needs a verified number; no join before the proof | owner, 10 Dec 2026, decision 1 (joinQuiet.ts) |
| "Verify later" stays, and never joins | D1 of R-1059 |
| Words: "verify" with WhatsApp; "check in" is for visits only | project rules |
| Only the plan now; the build waits for the owner's yes with the picture | main chat, 28 Dec 2026, 12:35 |

## What changes

- A route of the panel server that takes a member's number and her code from a signed-in owner or front desk.
- A database step: the desk's confirmation is written down with gym, number, person and time, and **counts for that one gym only**. In the gym's list it is the same as the desk's yes to a typed number of today; it never says "verified with WhatsApp".
- A card on Today (owner and staff), only while the door is open.
- The status answer to the app says two new things: WhatsApp is down, and the desk can confirm.
- The app's waiting screen (Android and iPhone, shared code) shows them.

**Out of scope:** the owner's forgotten PIN and a new gym's sign-up (they have other ways), the web form "Become a member" (the desk adds the person by hand; the page says so), a person who is not at the gym.

**Removed or hidden for users:** nothing.

## Root cause

- **What was missed:** joining has one outside company in its only path, and no plan asked "what if it stops for a week?".
- **First stage that could have caught it:** the plan of R-1023 (verify first, then join), at the user states: "WhatsApp itself is down" was not in the list.
- **Type:** ONE-DOOR (one outside service, no second way). Stage fix: the state "the outside service is down" stands in this plan's list of states, and goes to the plan rules as a proposal (RULE-CHANGES.md).

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (order of the main chat, 28 Dec 2026)
Critic review: review.md, 28 Dec 2026 (5 blockers, 10 major, 4 minor; all repaired in the plan)
No new design: the card uses the panel's own card, boxes and buttons; the owner saw its real cloud picture before his yes (28 Dec 2026, 14:10, branch check/try/desk-code-card, run 52258097049); the app screen gets real cloud pictures before it lands (task 4.2)
Preview: no: the phone part is one screen that needs WhatsApp to be down; the QA build shows it with a made-up answer
When the card shows: A, decided by MAIN, 28 Dec
Owner yes: "Build it" (28 Dec 2026, 14:28 IST, typed in the main chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217, under the picture of the card; a yes to build only, going live needs one more yes)
