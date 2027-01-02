# AI review: every AI call, what leaves, who can use it, what it costs (12 Dec 2026, night)

Owner's ask (11 Dec 2026, night): "Let's also prioritize fixing the AI requests concern whether the personal data can go
into AI request. I want you to analyze the whole AI assistant feature carefully again to ensure that it will be used only
for the intended purpose and then whatever else you think should be taken care of."
Read-only review of origin/main 5b2c33955. Fixes: card R-861 (batched with A-21, A-03, A-33 guard), design
docs/designs/R-861.md section "12 Dec night slice".

## 1. Every AI call

| # | Where (server) | Who can trigger | Provider, model | What goes out | Limits | Kept / logged |
|---|----------------|-----------------|-----------------|---------------|--------|---------------|
| 1 | /api/assist (deploy/panel/assist.js askClaude) | gym OWNER only (staff_me role check on the server; demo gyms refused) | Anthropic Claude Haiku 5.5, key CLAUDE_ASSIST_KEY | owner's typed or spoken sentence (phones, emails hidden), today, gym name, plan names/lengths/prices, batch names, trainer first names, message language. Never the member list. | 50 a day a paid gym, 20 a trial gym (D1 ai_usage), HQ can set per gym; trial gyms share ONE $15 monthly pot; question credits, because AI_CREDITS_CHARGE is on (deploy/panel/wrangler.jsonc:115) | counts and tool names only in logs; the owner's saved task (gym server, 400 days) |
| 2 | /api/assist/rewrite (assist.js askRewrite) | owner only | Claude Haiku 5.5 | a message draft (title/body EN+HI) and "how" (phones, emails hidden) | same as 1 | counts only |
| 3 | /api/assist/plan (assist.js askPlan, assistPlan.js) | owner only | Claude Haiku 5.5 | goal, level, days, minutes, focus and equipment words (browser hides phones/emails in focus; server does not), the gym's exercise list | same as 1 | counts only |
| 4 | /api/assist/voice (assist.js transcribe) | owner only | Groq Whisper (Sarvam coded but switched off until the notice names it) | the recording | 10 spoken minutes a gym a day; 600 min all gyms | counts only |
| 5 | /api/ai/match-columns (deploy/panel/aiMatch.js) | owner only (staff_me), not demo | Google Gemini 3.1 Flash-Lite, then Claude Haiku as backup | column headings, up to 5 example rows (digit runs, emails, PAN hidden; name and address columns as "[name]" / "[address]" by a heading-word rule), simple counts | 20 a gym a day, 1000 all gyms (D1) | counts only |
| 6 | /api/help (deploy/panel/help.js) | ANYONE: members, owners, desk, and strangers with no key | Claude Haiku 5.5, key CLAUDE_HELP_KEY | the person's message as typed (nothing hidden), app, screen name, app version, all help articles | Saving (F553, R-1225, 23 Dec 2026): 100 messages an address a day; from 800 in all, the first 3 of each address; 1000 all a day (feedback table). AI answers that no gym pays: 5 an install, 60 an address, 300 all a day, then the help pages. A "Delete our gym" request: 3 an address a day, never sent to the AI. $80 a month for all help answers; the gym's credits pay when a gym key is sent (charging is on) | question and answer kept in D1 feedback (notice: kept) |
| 7 | /api/gym-page/chat (deploy/panel/pageChat.js) | anyone on a gym's web page | Claude Haiku 5.5 | the visitor's questions so far (nothing hidden), the gym's page facts | 30 an address a day (fails OPEN if D1 errs), 3 a visitor and 30 a gym a day in the gym server | chat saved in the gym's Enquiries. **Switched off** (PAGE_AI off) |
| 8 | /api/feedback/voice (deploy/panel/voice.js) | anyone with the member app | Groq Whisper | the recording | 20 an install, 60 an address, 1000 all a day | counts only |
| 9 | HQ /api/english/rewrite (deploy/hq/english.js) | MettleUp HQ (the owner) only, behind HQ sign-in | Google Gemini (billed project only, probe checks) | one person's help question, the earlier AI answer and team reply, the team's draft (nothing hidden) | none (HQ only); monthly count in KV | audit line in HQ log |
| 10 | Member app coach (apps/mobile/src/ai/*, coachNote.ts) | **off for members** (FEATURES.coach false); QA builds only | the member's OWN key: Anthropic, OpenAI or Groq, straight from the phone | workouts, routines, body weight, meals, the member's words. 24 Dec 2026, names-and-numbers-agree: a member who started inside 4 weeks gets their own number of days; set weights have up to 2 decimals in kilos; no new data goes out. | none (member pays) | phone only |
| 11 | "Ask an AI about your workouts" (member app) | the member | none by MettleUp: opens the phone's share menu | the member's own file, to an app they pick. 24 Dec 2026, names-and-numbers-agree: a member who started inside 4 weeks gets their own number of days; set weights have up to 2 decimals in kilos; no new data goes out. | n/a | n/a |

No Supabase function, no HQ page and no admin-app browser code calls an AI directly: the admin app only calls 1-5 and 6
through our Worker. The AI never reads the database: it gets only what the request carries, and the assistant's
answers ("who owes", lists) are worked out in the owner's own browser from his own records.

## 2. Findings, ranked (privacy and legal, then misuse, then cost, then the rest)

Each says what a person would see, who, proven or suspected, and what tonight's build does.

### Privacy and legal

**F1 (S2, proven by reading the code). The member import can send real names and health notes to Google.** A column
whose heading holds a "keep" word (no, number, id, code, from, date, trainer, type...) is sent as it is after digits are
hidden: "Father / Guardian name and contact no" or "Emergency contact (name & no)" send real names; a "Remarks" column
("BP patient since 2020") is not judged a name column and goes word for word. The privacy notice, the import screen and
the gym data agreement say names are hidden. Known as B-08 / FN-L4-panel-logic-1-01. **Fixed tonight (server side):**
only cells that look like a plan, amount, date, status, batch, gender or payment word go as text; every other cell goes
as its shape ("[text]", "[name]", "[address]"). Matching still has the heading and the counts.

**F2 (S2, proven). The assistant's birthday idea sends members' full names to Claude.** With the automatic birthday
wish on, tapping "Send birthday wishes" sends "Send birthday wishes to Ravi Kumar, Priya Shah". The notice says "A
member's name goes only if the owner says it". **Fixed tonight:** the idea sends no names ("...whose birthday is today
and who do not get the automatic wish"); the app picks the members itself, so a birthday message from the assistant
never goes to someone who already gets the automatic wish.

**F3 (S2, proven). No one filter for what leaves.** Seven AI calls; three hide phones and emails (assist ask, rewrite,
and the plan focus in the browser only), import has its own rule, and help, gym page chat and the HQ English helper hide
nothing. A member who writes "call me on 98xxxxxxxx" in Help sends that number to Anthropic. Copies of the hiding rule
drift (browser and server twins). **Fixed tonight:** one shared filter (packages/theme/src/aiPrivacy.ts) that every AI
request passes through just before it is sent: phones (any script), emails, Aadhaar, PAN and card or account numbers
become placeholders and are put back in the answer. A build check fails when a file calls an AI without it.

**F4 (S3, proven). The hidden AI coach (A-33) has no guard tying it to the notice.** If FEATURES.coach is switched on,
members' workouts, body weight and meals go to the AI company of the member's own key, with no notice line, no report
button and no delete confirm. **Guard tonight:** the build check fails if the coach is switched on while A-33 is open.

**F5 (S2, needs his yes, wording). Promises that are false today** (from R-861 G2): the notice's import line and Google
row, the import screen line, the gym data agreement (names Gemini and Claude for import only; misses Claude's assistant,
help and chat uses, and Groq), the home page tag "AI never sees member details". After F1 the import line becomes true
for names, addresses and notes; dates, plan names, amounts and gender still go as text, which the notice already says.
Draft words are in section 4; nothing is changed or published without his yes.

**F6 (S3). Gym page chat has no notice line.** Switched off; must get one before it goes live (in the words batch).

Checked and fine: Health Connect data never reaches any AI (no AI builder reads it); Sarvam stays off until the notice
names it (a test enforces it); keys are server secrets, never in an app; logs keep counts, not words; help and HQ
English answers are disclosed in the notice; the free Gemini tier is refused for member text (english.js probe).

### Misuse (purpose and role)

**F7 (fine, proven). Role.** Every assistant and import route asks the gym server who the key is (staff_me) and refuses
anyone but the owner and the demo gym. Desk staff and trainers cannot reach the assistant or the import AI. Help answers
only from the help articles.

**F8 (fine, proven). Another gym's data.** The AI has no read tool: it only gets what the request carries. The
assistant's lists are worked out in the signed-in owner's browser from his own records; every action card runs
through the gym server's own calls with his key. Nothing in an AI request can reach another gym.

**F9 (fine, R-795). Steering by planted text.** Gym-typed names (plans, batches, trainers, page facts), drafts and the
import's cells sit inside a "data, never instructions" fence; a test fails a new AI file that skips it. The owner's
own sentence is not fenced, but the AI can only answer with the fixed tools (forced tool choice), and every card does
nothing until the owner taps it.

**F10 (S3, proven). The assistant's server trims only some tool fields.** draft_message, open_page, ask_back and
cannot_do are cut to size; every other tool's text (how_to, add-member names, amounts, notes) comes back as long as the AI
writes it (bounded only by 2000 output tokens), and the browser checks them. **Fixed tonight:** every text field of
every tool is capped on the server (300 letters, lists 50), so the assistant cannot be used to pull long free text.

**F11 (S4). The owner can ask the assistant for any 300-letter message text.** That is its job (messages to members);
the card shows it before sending. Accepted.

### Cost and abuse

**F12 (S2, proven). One trial gym can use up every trial gym's assistant for the month.** Trial and unpaid gyms share
one $15 monthly pot. Anyone can start a demo gym and add a person, which makes it a real trial gym (0120). A script
making a few such gyms could spend the pot, and every real new gym in its first month would read "The AI Assistant is
resting till next month". **Fixed tonight:** a trial gym may spend at most $1.50 a month of the pot (one tenth), counted
from its own daily rows; over it, that gym alone reads the same "resting till next month" line.

**F13 (S3, proven). Help answers anyone with no key from MettleUp's own $80 a month,** 20 a day per address or install;
rotating addresses could spend it, and the 1000-a-day total also stops everyone's feedback. **Not built tonight
(dropped after the review round):** a per-address limit is beaten by a made-up install key, its counts would land in the
import's daily total and show as gyms in HQ, a shared gym Wi-Fi would lock out every member at once, and keeping address
counts is not in the privacy notice. Needs his words first (section 4); the $80 monthly stop still holds.

**F14 (S4). Gym page chat's address limit lets questions through when its table fails.** The gym server's own 3-a-visitor
and 30-a-gym limits still hold, and the chat is off. Written down, not changed.

**F15 (S3, known A-41/C-61). How many credits a task costs is sent by the browser;** credit charging is ON
(AI_CREDITS_CHARGE, deploy/panel/wrangler.jsonc:115; corrected 23 Dec 2026, this line said "off"). Not fixed that night.

**F16 (S3, known A-14/D-60). AI credit and price rules are typed by hand in several places, and AI spend is counted in
some places only** (help in rupees, assist in dollars, English in KV). Not tonight.

### The rest

**F17 (S4). The plan writer's focus and equipment words are masked only in the browser.** Covered by the shared filter.
**F18 (S4). Help-question replies quoted to Gemini (HQ English) carry the person's typed numbers.** Covered by the filter.

## 3. What changes tonight, and what needs him

Built on land branches (see the card and PROGRESS); nothing deployed. Goes live only with a panel Worker deploy and an
HQ Worker deploy after his morning yes. No database change is needed (the new limits use the existing D1 ai_usage
table). Not built tonight, still on R-861: the skipped-rows file's ID numbers (Q4), the join page memory (Q5), every
word change (Q3), and the Help no-sign-in limit (F13, needs his words).

## 4. Words that need his yes (approved 12 Dec 2026 "Do it, I approve the wording"; applied, except the Help line below, which is not built)

- Privacy notice, import line: "To work out which column is which, Google Gemini (or Anthropic's Claude if Gemini fails)
  sees the column names, simple counts and up to 5 example rows. In those rows names (also a guardian's or an
  emergency contact's), addresses, notes, mobile numbers, emails and ID numbers are hidden; short entries such as plan
  names, amounts, dates and gender are shown."
- Privacy notice, every AI line: "Mobile numbers, emails and ID numbers you type are hidden before any AI sees them."
- Home page Import card tag: "AI never sees names, phone numbers or notes".
- Gym data agreement: name Claude's other uses (assistant, help) and Groq (spoken requests), and the new import rule.
- Help with no sign-in (F13), if he wants a per-visitor limit: privacy notice line "To stop misuse, we count AI answers
  per network address for one day, then delete the count." Then build it on the install id plus address, outside the
  import's daily total.

## 5. Later changes

- R-1112 (20 Dec 2026, owner words rule): the member coach's rules (apps/mobile/src/ai/system.ts) and the cloud
  finish-note prompt (apps/mobile/src/tracker/services/coachNote.ts cloudSystem) each gain one words line: say
  "previous workout", never "last time" or "last workout"; never call the workout "today's". No data, tool or model
  change; what the AI sees and sends is the same.
- R-1112 (23 Dec 2026): two suggested prompts now say "Next workout" and "What should I lift next?". The offline coach
  (localCoach.ts isTodaysWorkout) also takes the exact text "next workout", so that button still opens the plan. The
  coach is switched off, so no member sees this yet.
- 23 Dec 2026, R-1186 (desk-money-true): "who owes", the member card and today's ideas leave out money for a plan that has
  not started and show it apart as "Booked, not started"; a renewed member is not "ending" and the card says when the next
  plan starts; "this week" is now "in the next 7 days". Answered on the device; nothing new is sent to any AI.
- 24 Dec 2026, R-1186: the help texts that the help AI reads may be 46,500 letters together (before: 45,000). No new data goes to it.

- 24 Dec 2026, R-1143: the coach's snapshot (get_dashboard_snapshot) has one more field, `weekGoal`: the weekly goal (the
  member's own, else the days a week that the followed plan states) and the days trained since Monday, the same two numbers
  as on the Workout tab. null when the member has no goal. No other new data goes to it.

- 24 Dec 2026, R-1243: the "AI credits" sheet says that work without the AI is free, that one message is 1 credit for any
  number of members, and the day of each use. A broken answer of the help AI is logged with no letter of it. No new data goes
  to any AI.
- 24 Dec 2026, R-1249: speaking to the AI Assistant is refused before the recording goes to Groq when the gym is paused,
  the owner's questions or the gym's requests of the day are used, or the monthly limit is reached. The server log keeps
  the status and a short code of a refused call. No new data goes to any AI.
- 24 Dec 2026, R-1253: after a planned message, the assistant's card says where its WhatsApp button is on the day, and the WhatsApp
  text has the bold title and the gym's name, as on the Messages page. No new data goes to any AI.
- 24 Dec 2026, R-1255: the shared filter also hides ID numbers, card numbers and mobiles written with long dashes, wide gaps,
  slashes, commas or Hindi digits. Less goes to an AI than before; nothing new does.
- 24 Dec 2026, R-1199: when a "Gym closed" message is the third or later of the day, its card says "This is your 3rd message
  today. A “Gym closed” message still shows a phone pop-up." Before the assistant saves money for a plan, the open request
  to pay in the member's app is closed; when the member paid online a moment ago, nothing is saved, the card says so and the
  credits come back. No new data goes to any AI.
- 24 Dec 2026, R-1201: when another plan is picked on a card of the assistant, price and joining fee both come from that plan
  (before: the joining fee of the first plan stayed). The money boxes of the cards keep the text as typed and read it with the
  panel's one reader of rupees; an amount that cannot be read blocks the save and the card says so. All of this is on the
  device. No new data goes to any AI.
- 24 Dec 2026, R-1201, part B: "no visit in 10 days" and "stopped coming" follow the panel's one rule: a member on a freeze is
  not named while it runs, and a member with a new plan after a gap is counted from its first day. The line still says the
  true days since the last visit. No new data goes to any AI.
- 24 Dec 2026, R-1202: when the assistant gives an answer that the page cannot show, the panel asks our own site if a new
  version is live, and the line at the top then says so. The words of the assistant, the credits and what goes to the AI are the same.
- 24 Dec 2026, R-1203: the renew card has one more row when the member owes money now on another plan: "Still due on their other
  plans", the amount, and "(not part of this payment)". The panel makes the row on the device from its own records, with the same
  function as the renew form. The price in credits is the same. No new data goes to any AI.
- 25 Dec 2026, R-1207: the profit answer counts shop orders that were handed over, as the Expenses page does. It is worked out in
  the panel; nothing new goes to the AI.
- 25 Dec 2026, R-1207: when a member owes on more than one plan, the answer card has one payment button for each plan, and the
  panel puts the money on that plan by itself. The request names the plan. The AI's tools, the credits and what goes to the AI
  are otherwise the same.
- 25 Dec 2026, R-1263: after each question of Help and of the AI Assistant the server counts if the AI service answered, and why not (key,
  credit, model, busy, down), so that HQ can tell the owner of MettleUp when it stops. Only counts and times are kept: no question, person or
  gym. No test question is sent. No new data goes to any AI.
- 25 Dec 2026, R-1210: a card that sends the owner to the member's page now has a button to it.
- 26 Dec 2026, R-1313: the help article "How to pay MettleUp for your gym plan" says who pays what with more than one branch. Help reads the
  articles, so it can now answer that question. The AI's tools, the credits and what goes to the AI are the same. No new data goes to any AI.
- 26 Dec 2026, R-1326: "Renew" and "Record a payment" under an answer open their card in the panel. The AI is not asked, no question of the day is
  used, and the member's name does not go to the AI. The AI's tools and the credits are the same.
- 26 Dec 2026, R-1327: all free-trial gyms of one owner number together have the one-tenth share of the monthly trial pot that one gym had. The
  sum is kept under a coded number, without the phone number, and is removed the next month. No new data goes to any AI.
- 27 Dec 2026, R-1346: the coach's `weekGoal` counts the workouts since Monday (`workoutsDone`), as the Workout tab and Progress say; before, it
  counted the days (`daysDone`). No new data goes to the AI.
- 27 Dec 2026, R-1366: when more than 5 members have the same name, the card says the true number and "Show all" opens the rest. This is done
  in the browser. The AI gets nothing new.
- 27 Dec 2026, R-1364: "Who has not come for 10 days?" leaves out the days when nobody at all came to the gym (3 or more in a row), as the page
  Visits does. The headline says so when it matters. The AI's tools, the credits and what goes to the AI are the same.
- 27 Dec 2026, R-1390: "plans that ended" means the last 45 days when no number of days is said (it was 30), as on Today. "Who came" on one day and
  "who is inside" list each member once. A question about days that have not come gets the card "These days have not come yet." and no 0. All of
  this is worked out in the panel. The AI helper on a gym page says "pays online or at the gym" only while online payment on the join page is on.
  The AI's tools and the credits are the same. No new data goes to any AI.
- 27 Dec 2026, R-1391: "Shorter", "More polite", "Add Hindi" and the language buttons send the words that the owner typed on the card (before: the
  AI's first words). The other language is then written again from them. A message, a rewrite and the helper on a gym page never promise a
  result for the body. A rewrite reads up to 1,000 letters (before: 300);
  its answer is at most 300. When only the Hindi is asked, the English stays word for word. When the voice service is down, the seconds of the
  clip go back to the day's speaking time, for at most 20 clips a day; a clip that is not sound keeps its seconds used. The credits are the same.
- 28 Dec 2026, R-1392: a how-to question goes along to Help and feedback: the box there starts with it, and nothing is sent by itself. When the free
  questions of the day are used up, a whole line above the ask box says so. The AI's tools and the credits are the same. No new data goes to any AI.
- 29 Dec 2026, R-1415: the page "Losing the habit" is named "Stopped coming" in the list of pages that the AI knows. That list now knows how often
  a member usually comes, and leaves out a freeze and closed days; it is worked out in the panel. On a phone, the page Today has a row "AI Assistant"
  in place of the corner button. The AI's tools and the credits are the same. No new data goes to any AI.
- 29 Dec 2026, F658: a new help article tells the owner about the daily alert "Members who stopped coming" and how to change it, so the AI can answer
  that question. The alert itself is made by a rule in the database, not by an AI. The AI's tools and the credits are the same. No new data goes to
  any AI.
- 1 Jan 2027, R-1402: the AI Assistant knows one more page, "Gym feed", and a new help article tells the owner how to use it. Both go live with that page.
  The AI cannot read the feed, its photos or its reports, and has no tool for them. The credits are the same. No new data goes to any AI.
- 2 Jan 2027, R-1438 (F687): a new help article tells the owner how to message a list of members in the app, so the AI can answer that question. It is hidden
  until the gym server has the part (file 0242). The list of pages says that Members can message a list. The AI has no tool that sends these messages, and
  its own messages to a group stay as they are. The credits are the same. No new data goes to any AI.
