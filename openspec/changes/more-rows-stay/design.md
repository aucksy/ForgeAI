# Design: more-rows-stay

- **D1 One rule for two menus.** `useLateRows` answers for the side menu and for More, so they can never differ. Six rows wait for the server: AI Assistant, All branches, Member messages, Training progress, Member questions, Your web page.
- **D2 Four answers.** Yes: the row is there. No: it is not. Not known yet: what this device kept, else the usual answer for that person (owner: the assistant, messages and the two trainer rows; front desk: messages). An answer that nobody can read (the AI credits): what this device kept, else no row, as before.
- **D3 What is kept.** Only a real yes or no, in this browser, for one person in one branch, at most 12 of them. No name, no number and no message. When the browser's store is blocked, the usual answer counts.
- **D4 No new power.** A row is only a link. The server still decides what a person may read, and each page says so when it is not for them. The questions are still asked only for a person whom the server named as owner or trainer, never because of a kept row.
- **D5 The pages behind the rows.** They must work when they are opened before the answer: "All branches" waits for its list, and has "Try again" when the list does not come. The assistant asks once more for the credits before it goes back to Today.
- **D6 No internet.** No answer is "not known yet", so the rows stay. A tap gives the card "needs the internet", as for Shop.
