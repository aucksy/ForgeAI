# The words of the owner stay (change id: kept-words, card R-1391)

Read in the code of 27 Dec 2026 (1002970d3). Nothing live was read. Source: audit rows A-28, C-35, C-96, D-59, A-70, D-71, D-89, A-66 and D-90. Of their open finds, 1 was repaired already (D-71: Branding names its branch since R-1207), 8 are repaired here, and 2 wait on a later list with a reason (below).

## Mentor view

- **Right problem: yes.** The owner corrects an AI message by hand and taps "Shorter". The AI then shortens its own first words, and the owner's correction is gone. He can send a wrong date to all members.
- **Simpler way:** hide "Shorter" after an edit. Not good: that is the moment when he wants it.
- **What not to build:** an undo list for each message, or drafts on the server.
- **My recommendation:** one function that reads the words on the card, used by each button.

## Owner summary

1. **AI message card.** "Shorter", "More polite", "Add last date of offer", "Add Hindi" and the language buttons work on the words that you typed. The other language is written again from your words. When you change only one of two languages and both go out, one line tells you to read the other. Before, your changes were lost.
2. **Ask box.** Words that you typed and did not send stay when you close the AI Assistant. When you close the voice screen with the cross, the words that it heard go into the box. "Cancel" drops them.
3. **A pass member who still owes money.** Their page no longer says "no dues". It says "They still owe your gym ₹1,000."
4. **Date of birth.** The member form says "Needed for the birthday wish." The birthday setting says that it works only for members with a date of birth.
5. **Branding and Invite, for a gym with no member app:** the title "Turn on the member app first" shows now.
6. **AI rules.** The AI never promises a result for the body ("lose 10 kg in 30 days"). When the voice service is down, the failed try does not use up your speaking time of the day.
7. **History and credits.** History names the message with your title, and an expense with the amount that you saved. After a change of branch, the AI Assistant shows the credits of the branch that is open.

**Cost.** Rs 0. No database step. One panel deploy, on your yes. No app release.

**Questions for you:** none.

Who sees what, and the other side: design.md.

## Root cause

- **What was missed:** each button of the message card was planned for a card that nobody had changed by hand.
- **First stage that could have caught it:** the plan, question "what does this button do after the person changed the words?".
- **Type:** STATE-NOT-COVERED. It is in the gap register.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| R-501 (Aakash, 14 Nov 2026): Hindi or Both writes the Hindi first, and the button moves when it comes | the language buttons | Kept; it now also starts when the English was changed by hand |
| R-514: a "Gym closed" message always names its day | the message | Kept; the day line is not sent twice |
| 03-design §2 B: 5 rewrites for each card | the message card | Kept |
| F123: a pass member has no plan and no dues | the member's page | Kept when nothing is owed; money of an earlier plan is said |
| R-488: a failed answer gives the question back | the voice route | Kept, and now also for the speaking time |
| R-1207: Branding names the branch | Branding | Kept, no work |

## Not in it, with the reason

- Free days that show as paid after a moved start (receipts): it changes a paper of money, so it gets its own small card.
- One tick that lets all members train at both branches: a new control and a choice of the gym, so it is not a repair.

## Gate

- Lane: Standard
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, not the Android app
- Critic review: done 27 Dec 2026, 11 points, all answered in review.md (10 changed the code, 1 is accepted with a reason)
- No new design: words and one line on cards that exist
- Needs his own yes later: the panel deploy

## Capabilities

### New Capabilities
- `kept-words`: what happens to words that the owner typed or said, and four small words that must be true.

## Impact

apps/dashboard/src/crm/assistant/{conversation,useAssistant}.ts; apps/dashboard/src/crm/assistant/ui/{useConversation.ts,AssistantHome.tsx,VoiceSheet.tsx,Cards.tsx}; apps/dashboard/src/crm/ui/screens/MemberDetail.tsx; apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx; apps/dashboard/src/crm/logic/{autoReminders,whatsNew}.ts; apps/dashboard/src/crm/shop/JoinCode.tsx; apps/dashboard/src/crm/brand/BrandingScreen.tsx; apps/dashboard/src/crm/lang/hinglish.ts; deploy/panel/{assist,pageChat}.js; docs/audit/AI-ASSISTANT-REVIEW-2026-12-12.md.
