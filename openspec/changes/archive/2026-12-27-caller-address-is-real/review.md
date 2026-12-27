# Critic review, 23 Dec 2026 (goldfish-critic, 11 finds)

1. SERIOUS: a daily user signed out by the new rule can then be refused by "Forgot PIN" (0123): taken, B3 writes last_seen_at too; new scenario.
2. Address form (/32, IPv4 inside IPv6, not an address): taken, `_ip_form`, tests.
3. Alerts would stop with no word: taken the other way: web alerts do not change (B6).
4. The 10 devices of one person: taken, `_new_session` in B2.
5. The undo brings dead sign-ins back: taken, the undo is written.
6. The billing answer and its test: taken, C2 and task 3.1.
7. A wrong secret is not seen: taken, one line in WHATSAPP-SETUP.md and a count.
8. WebSocket and odd paths: taken, A1.
9. The panel's words for "idle": in the contract, with the date.
10. The owner summary said too much: words changed.
11. Proof gaps: taken, tasks 5.2 and 5.4.

# Code review, 23 Dec 2026 (fresh eyes)

1. MONEY: a planned plan change could undo HQ's own later choice, and one gym with no plan stopped the change for all gyms, every night.
   Fixed: `hq_set_plan` deletes the planned change; `hq_plan_changes_due` moves only monthly and yearly gyms; tests 17a and 17b, two scenarios.
2. The undo left the column `used_at`: a second 0178 later would read old dates and sign daily users out at once.
   Fixed: the last undo step drops the column.
3. Web alerts go on in a browser after sign-out, when the earlier sign-in there ended by itself. Not fixed here: it belongs to the panel change
   of the Admin chat, and must be live before day 30 after 0178.
4. The panel's words for `idle`: the same panel change, the same date.
