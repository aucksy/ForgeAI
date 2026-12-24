# Proposal: online payment at join goes off; members pay at the desk (slice 0 of pay to join)

Tracker rows: F431 (money risk), with F429, F430, F432 planned in openspec/changes/pay-to-join-safe.

## Owner summary

**What you decided (21 Dec 2026, 19:40 IST, launch-blockers chat):** "Yes, desk only". The question was: switch off
"pay online when joining" until F429-F432 are fixed; members pay at the desk.

**My view, in 3 lines.**
1. Right call. A plain UPI "I have paid" tap is not proof, so a desk could approve a member who never paid.
2. The switch already exists and every screen already has an "off" state, so this is one setting, not new screens.
3. Online renewal shares the same switch, so it is held too. That is safe: it has the same proof gap.

**What changes.** The join page and the gym web page say "Pay at the desk" and offer no UPI app, UPI ID or payment
link. The desk's Today card says "Make them members when they come in and pay." and shows no "Approve" for new
requests. The owner's "Take payments when people join online" switch and its help article are hidden. Online
renewal from the member app is held. Nothing else changes.

## Mentor view
- The risk is real and money-related; switching off is the smallest safe step before launch.
- No new words: every "off" state was built and approved in R-555 (15 Nov 2026).
- Old requests made while the switch was on still show their payment state on Today; the 10-minute check still
  settles any company payment already started (there are 0 live users, so none are expected).

## Agreed-behaviour lock
- "Yes, desk only" (21 Dec 2026 19:40 IST, launch-blockers chat local_99a603a3, recorded on main dbb81cb66, R-1113).
- R-555 (15 Nov 2026): while JOIN_PAY is off, every join page says pay at the desk, and the admin app hides the
  owner's switch, the help article and the Approve line.

## Root cause
F431 is planned in pay-to-join-safe (root cause there). This slice only closes the door while that is built.

## Out of scope
F429, F430, F431's real fix and F432: openspec/changes/pay-to-join-safe.

## Removals (his yes needed first)
Hidden while off: the join page's "Pay now", the owner's "Take payments when people join online" switch and its help
article, online renewal. His yes: "Yes, desk only" (21 Dec 2026 19:40 IST).

## Impact
deploy/panel/wrangler.jsonc (JOIN_PAY "off"), deploy/panel/switches.test.mjs (pin test). Shared file:
wrangler.jsonc (1b and F396 deploy the same Worker; 1b's deploy is done, tag on 8432fa5fd).

## Gate
- Lane: Full (money); proof is the existing R-555 off tests plus the new pin test, CI only, no phone runs.
- Source: my find (launch check, 21 Dec 2026)
- Chat: local side session of local_99a603a3 (pay to join planning)
- Preview: no: no app build changes; the join page is served by the panel.
- Critic review: none needed: one setting back to an already-tested state (R-555).
- No new design: no screen changes; existing "off" states.
- Owner yes: "Yes, desk only" (21 Dec 2026 19:40 IST)
