# A short fault says "try again", and a full day does not blame you (change id: server-gives-the-right-reason, card R-1418)

Read in the code of 30 Dec 2026 (052b42e47). Nothing live was read. Source: the audit list (D-30, B-05, B-26).

## Mentor view

- **Right problem: yes.** When our small database did not answer for a moment, the gym panel hid the whole AI Assistant until the page was opened again. The words said "not switched on yet". Both were wrong.
- **Simpler way:** only new words. No: the panel hides the assistant because of the reason in the answer, so the reason must change too.
- **What not to build:** a new screen for faults. The line under the question exists.
- **My recommendation:** build it.

## Owner summary

**What changes for a gym owner.** After a short fault on our side, the AI Assistant stays there. It says: "Something went wrong on our side. Please try again in a minute." The question stays in the box.

**What changes for desk payments (this part is switched off today).** When a member pays in cash, the panel closes the open payment link, so that nobody pays twice. After a short fault, our server said "not switched on". The panel then forgot to close the link. Now the server says "try again", and the panel tries again by itself.

**What changes at a limit of everybody together.** Three places said "you did this too often", also when it was the sum of all people:
1. Speaking to the AI Assistant: "Speaking is resting for today. Type your request, or speak again tomorrow."
2. Speaking a feedback in the member app: the same, with "Type your message".
3. The demo form of the website: "This form is full for today. Please write to contact@mettleup.fit, or try again tomorrow." (also in Hindi)

Two more limits had the wrong words:
- Many people on one Wi-Fi: "Many voice messages came from this internet connection today. Type your message, or try tomorrow."
- HQ set the speaking time of a gym to 0: "Speaking is off for your gym. Type your request."

**New tests.** A sign-in code works one time and for 30 minutes. 20 codes, 15 shop orders in an hour and 30 friends in a day are the limits. No test tried this before. The rules themselves do not change.

**Cost.** Rs 0. No database step, no app release. One panel deploy.

**Questions for you:** none.

### Who sees what

| Who | Sees | Can do |
| --- | --- | --- |
| Gym owner | The right reason, and the assistant stays | Ask again, or type |
| Staff, trainer | Nothing new (they have no assistant) | Nothing |
| Member who speaks a feedback | The right reason | Type it, or speak tomorrow |
| Visitor of the website | A mail address when the form is full | Write to us |
| Aakash in HQ | Nothing new; the server log names a full day | Nothing |

### Other side

| When this happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| Our small database does not answer | The person who asked | The line under the question | At once |
| Everybody together is at the limit | MettleUp | A fault line in the server log | At once |

## Left out, with the reason

- joinPay.js and renewPay.js have the same two-in-one answer. That part (JOIN_PAY) is switched off, and its panel keeps no note, so nothing is lost. The change that switches it on must take it with it.

## Root cause

- **What was missed:** one answer ("off") stood for two cases: never set up, and away for a moment. One limit text stood for "you" and for "everybody".
- **First stage that could have caught it:** the plan, list of states of each control ("server away" was not in it when F201 was built).
- **Type:** ONE-ANSWER-TWO-CASES. R-1374 repaired the same type on the gym page and the join page.

## Agreed-behaviour lock

| Decision | Where | Kept as |
| --- | --- | --- |
| All limits (50 questions, 10 spoken minutes, 20 clips, 5 and 300 demo requests) | assist.js, voice.js, leads.js | Unchanged |
| R-488: the owner's own limit says that credits are safe | assist.js | Unchanged |
| A switched-off assistant is hidden | useConversation.ts | Unchanged |

## Impact map

- Uses `why: 'NOT_READY'` of /api/pay/*: useDeskPay.ts (forgets the note of a link that must be closed), PaySettings and paidOnlineJob.tsx. 'TRY_AGAIN' with 503 goes the way of any other server fault: the note stays, and the panel asks again. The member app takes each 5xx as no answer.
- Uses `reason: 'off'`: useConversation.ts, VoiceSheet.tsx (hide), aiImport.ts (own matching stands). 'busy' goes the way of any other failure in all three.
- Uses the words of /api/feedback/voice: feedbackVoice.ts of the member app shows the words of a 429 or 503. No app release is needed.
- Uses /api/lead: home.js of the website only (the member app does not send to it any more).

## Gate

- Lane: Full (a part of the desk payments)
- Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
- Source: audit
- Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Preview: no: it changes the gym panel, the website and the server, not the Android app
- Critic review: review.md
- No new design: words in lines that exist
- Needs his own yes later: the panel deploy
