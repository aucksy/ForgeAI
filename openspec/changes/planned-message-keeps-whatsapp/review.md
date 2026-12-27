# Review (fresh critic, 24 Dec 2026: plan, panel code, tests)

No serious find. 13 finds. The repairs are written and NOT RUN yet.

1. Personal lists (a new one each day) pushed a message's list out of the newest 20 while its button still stood. Repaired: a personal list goes on the next day; a message's list and its group note stay 40 days (30 days ahead, 7 days after, 3 to spare). Only a full storage cuts them to the newest 20.
2. A group with one app member is marked `person` by 0198, so its button was hidden, and another phone said nothing. Repaired: the group's note is read first. Without a note the help line stands also for 1 receiver, except for praise and a prize. Left: a group announcement sent now that reached 1 app member looks exactly like praise, so another phone says nothing for it.
3. After "Cancel" on the Messages page the assistant's card still offered WhatsApp. Repaired: the card keeps the message id, hides the button and says that the message was cancelled or taken back. The list is read again after a cancel.
4. Another phone does not know who is done. Repaired: a line under the button says that it counts only this phone or computer.
5. The same words next week looked done already. Repaired: the memory goes by the message id; before the send, by the words and the India day. An old record is read without a crash and counts as not done.
6. For a group, the card promised the button on any phone. Repaired: "on this phone or computer only".
7. The group was kept only after a good answer. Repaired: it is kept before the send, tied to the row with the same words and time (10 minutes) after a lost answer, and removed when the server refused.
8. The card counted members whom the list leaves out. Repaired: one count for the card, its words and the list. With 0 there is no button and no promise. A group member who got the app since stays counted, because the server never shows him that message (D3 in `design.md`).
9. No test could fail for the group. Repaired: `apps/dashboard/e2e/messages.spec.mjs` J35d sends a real group message; unit tests for joined, left and app since; the praise row has the mark `person`.
10. The list was sorted for each message on each letter typed. Repaired: once for everyone, once for each group, only when the data changes.
11. The gym's name was in the memory's key. Repaired with 5.
12. Sign-out keeps the member ids. Written in `design.md`, D8.
13. The help article and D2 named the wrong time. Repaired: "until 7 days after they go out"; 7 days before joining (0106), not 14.
