# When the AI stops, Aakash gets an email and an alert (R-1263)

## Owner summary

HQ now watches the AI service (Claude) in the same way as it watches WhatsApp. It watches two parts, each by itself: the AI Assistant of the gym owners, and the AI answers in Help. When real questions to one part get no answer again and again, you get an email and an alert on your phones, and HQ shows one red line. The email says which part stopped, since when, who feels it, why, and what to do. When the reason is "the credit is used up", it says that only you can repair it, and where.

| When | What you get |
|---|---|
| The AI service refuses our key, has no credit, or no longer knows the AI model: 2 questions in a row fail. It is too busy or has a fault: 5 in a row fail, over 10 minutes or more. HQ must see it in 2 looks, 10 minutes apart | One email: "The AI Assistant stopped", "The AI in Help stopped", or "The AI stopped" for both; an alert on your phones, one red line on every page of HQ and under "Needs you". By night "too busy" and "a fault" are an email only |
| You were told of one part, and the other stops too | A new email, but not when it is the same fault of the service: then HQ's line names both |
| It is still stopped a day later | One reminder a day. It says so when nobody has asked since the last email |
| The first reason was "too busy" or "a fault", and now it is the key, the credit or a retired AI model | A new email at once, because that does not end by itself |
| Good answers come again in each part that stopped | One email that names the parts, for example "The AI Assistant works again", with how long it was broken |

| Who | Sees |
|---|---|
| Aakash | the email, the alert, the red line in HQ |
| Gym owner, staff, trainer, member | no change |

| One side | The other side |
|---|---|
| A member or a gym asks in Help, or an owner asks the AI Assistant, and the AI service does not answer | Aakash is told 10 to 20 minutes after the question that makes it a stop |

**What it does not tell you:**
- The AI service answers, but each answer is unusable, or it says that each question has a wrong form.
- Our own monthly limit for Help is used up.
- People close the screen before the wait for the AI is over.

After a repair the alarm ends only when somebody gets a good answer, so ask one question yourself.

**Cost:** nothing. No test question is sent, so no AI money is used.
**Questions for you:** none. Going live needs your yes: one panel deploy and one HQ deploy. No database step.

## Mentor view

Is it the right problem? Yes. Help and the AI Assistant depend on another company and on prepaid credit, and only you can add credit.
Is there a simpler way? A test question every 10 minutes costs money and says less than real questions do. So we count how real questions end.
What not to build: a second AI company as a reserve, or a page with AI statistics.
Recommendation: build it. It is small and uses the alarm that is there.

## Agreed-behaviour lock

- R-1223: an alarm comes only after 2 bad looks in a row, a reminder after 24 hours, "works again" only when it is true, nothing written on a normal day. The same here.
- R-1238 and R-1245: an alarm is an email and a short alert on his devices. The same here.
- R-1249: a log line never holds the words of a question or of the AI service. The same here.
- R-488 and F209: a failed answer gives the question back to the gym. Unchanged.

## Out of scope

The chat on a gym's public page, the AI that matches a list during an import, and spoken words (other companies). Nothing that users see is removed.

Stops that are not told:
- each question gets a 400 (a wrong form) or an answer that we cannot use: this is not a failure of the service, and the log says it;
- our own monthly limit of Help: the AI is not asked;
- a person who closes the screen before the time-out: the server may stop before it counts;
- no key is set: the AI is switched off on purpose.

## Gate

Lane: Standard
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: my find (audit list, D-06); card R-1263
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list" (owner, 23 Dec 2026, 17:23 IST)
Live yes: "YES" (Aakash, Websites chat, 25 Dec 2026, 18:10 IST) to the question "May the next gym panel go live?", with the changes listed in it. Taken as pick A: Saturday 26 Dec 2026, after 22:00, only if the last whole run is green.
Critic review: a fresh critic, 25 Dec 2026, 12 finds, all accepted and repaired, see review.md
No new design: one more red line in the places and the form of the WhatsApp line; no new screen
Preview: no: no change in the Android app
