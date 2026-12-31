# Proposal: MettleUp Plus free for life for the first 200 members (F617, R-1405)

## Owner summary

**What you asked (28 Dec 2026).** The marketing reel promises "MettleUp Plus, free for life" to the first 200 members who do 4 workouts. "So
just wanted to make sure that we do have that, and if we don't, then we have to build it as a first priority." And "some kind of, celebratory
confirmation screen when they complete their 4th workout, telling them they are now with MettleUp Plus."

**The answer.** We do not have it. Nothing counts the workouts or the 200 places today. This plan builds it. **Do not post the reel before the new
app is on Google Play for everyone and you have started the offer.**

**My view, in 3 lines.**
1. Good offer. Four workouts is about the first one or two weeks, and a member who comes back 4 times often stays.
2. It costs Rs 0 now, because nobody can buy Plus today. Later we lose what these 200 members would have paid.
3. The danger is a broken promise. So the server counts, the app stops promising shortly before the places end, and HQ rings your phone at 180 and at 200.

**What changes.**
- **Member, workouts 1 to 3:** one quiet line on the finish page: "3 more workouts and MettleUp Plus is yours, free for life. First 200 members only."
- **Member, workout 4:** the finish page as always. After "Done", one full page with our logo and the PLUS label: "MettleUp Plus is yours. Free for
  life. You finished 4 workouts." It shows once.
- **After that:** Settings and the Plan page say "MettleUp Plus, free for life". The PLUS label shows and the watch app opens.
- **Members who already have 4 workouts** get it when they open the new version, while places are left.
- **What counts:** workouts done live in our app; sets logged on our watch are part of them. Imported workouts and workouts typed in later do not count.
- **It stays** on a new phone and after leaving a gym. It ends only when the member deletes the account; the delete question says so.
- **Member 201:** a member who saw the promise line reads one time, on the finish page: "All 200 places for MettleUp Plus for life are taken." Others read nothing. The free month goes on.
- **iPhone:** the place is counted and kept, but the iPhone app says nothing yet. Every feature is open there today, and Apple's review is still
  open. The page shows on iPhone when Plus starts there.
- **You, in HQ:** one card, "37 of 200 places given", with a button to start or stop the offer. It starts switched off.
- **Gym owners, staff, trainers:** no change.

**Who sees what** (full table in design.md).
| Who | Sees |
| --- | --- |
| Member with 1 to 3 workouts, places left | One quiet line on the finish page |
| Member at workout 4, places left | The celebration, once |
| Member 201 who saw the promise line | One time: "All 200 places for MettleUp Plus for life are taken." |
| Other members after place 200, or no account | Nothing about the offer |
| Member with gym Plus | The same celebration, plus "It stays yours when your gym plan ends." |
| Member on iPhone | Nothing yet; the place is kept |

**Other side.**
| What happens | Who must know | How | How fast |
| --- | --- | --- | --- |
| A member finishes workout 4 | The member | The celebration page | 2 seconds with internet, else at the next start |
| 180 and 200 places are given | You | Phone alert and email | 10 minutes (180 not at night) |
| You stop the offer | Nobody loses anything | - | - |

**Design:** a new page, so you see real pictures of it first (part 1). Nothing goes live before your yes.

**Time and money.** Rs 0. The work goes in two parts: first the pictures for your look, then the rest.

**Questions:** none. Each choice is made in the plan. Later we need three things from you: your yes to the pictures, your yes to the server change, and your tap on "Start the offer".

**NOT in this plan:** giving Plus to one person by hand from HQ; asking for feedback (you removed it on 25 Dec); any price change.

## Mentor view

- **Right problem?** Yes. A public promise with nothing behind it is the worst kind of gap: the first member who does 4 workouts and gets nothing tells others.
- **Do most users need it?** The first 200 do. It also gives a new member a small goal in the most fragile weeks.
- **Simpler way?** (a) Give Plus by hand from a list: no safe count, no page, and it does not hold for 200 people. (b) A longer free month: cheap, but it is not what
  the reel says. (c) Count on the phone only: no "first 200" is possible. The server count is the smallest thing that keeps the promise.
- **What we do not build:** a page "sorry, all places are taken", push messages, a list of winners, a progress card, giving Plus by hand.
- **What it risks:** a member near the end reads the line and is too late. The line says "First 200 members only.", stops 10 places before the end, and such a
  member is told one time that the places are taken.
- **What it pushes aside:** no other work stops; it needs one place in the next app version.
- **Recommendation:** build it, server first, and hold the reel until the offer is started.

## Agreed-behaviour lock

| Agreed | Where |
| --- | --- |
| "MettleUp Plus free for life for first 200 members who complete 4 workouts" | His words, 28 Dec 2026, about 22:20 IST |
| "build it as a first priority. I mean, not stopping any other work" | the same |
| "celebratory confirmation screen when they complete their 4th workout, telling them they are now with MettleUp Plus" | the same |
| No feedback is asked | His change of the reel, 25 Dec 2026 |
| Each connected, bought and staff Plus works as today; prices stay | R-721 (30 Nov 2026), R-242 (31 Oct 2026) |
| iPhone: every feature open, no Plus word until its switch is on | R-899 |
| Decisions 1 to 16, and the decisions after the plan (place 201, imports, verify ask, terms words) | MAIN, 28 Dec 2026 (marked "MAIN" in design.md) |

## Why

The reel promises something that the product does not have. A promise in an advert must be true on the day it is posted.

## What Changes

- Server: file 0228 with the offer (200 places, one switch), the gift for each account, one function for the phone and two for HQ.
- App: a new reason "gift" for Plus, the ask, the two quiet lines, the celebration page, the words on the Plan page and in Settings, the delete question.
- HQ: the card, the switch and two alerts.
- Papers: terms 3a, privacy notice, help article. What's new does not name the offer, because it is off at the release.

Nothing that users see goes away. For a gift member the card "Connect your gym membership" on the Plan page does not show, as for a member with gym Plus today.

## Capabilities

### New Capabilities
- `plus-for-life`: who gets the gift, the count, the line, the celebration, the plan words, iPhone, the papers.
- `hq-plus-for-life`: the HQ card, the switch, the alerts, the rights.

### Modified Capabilities
- none (openspec/specs has no spec for these areas; today's behaviour stands as "(today)" and "still works" scenarios).

## Impact

Roles: member (Android, iPhone, Wear OS watch), Aakash in HQ. Owner, staff and trainer: none. Areas: packages/theme, apps/mobile, supabase, deploy/hq, apps/hq,
deploy/panel (help), docs/legal and the website copies. Impact map: design.md.

## Order

Part 1: the screens on lab/plus-for-life with made-up answers. Part 2: server (offer off) → HQ → app → Google Play for everyone → "Start the offer" → the reel.
This is one change in two parts and one app release (37 tasks): a part alone would not keep the promise of the reel.

## Gate
Lane: Full
Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd
Source: new work
Critic review: openspec/changes/plus-for-life/review.md (goldfish-critic, 28 Dec 2026, 13 finds, all answered in the plan)
Owner yes: "I'm good with everything" (29 Dec 2026 08:18:06 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217; his answer to question 69, the look of both features, with the real pictures of both boards. His order to build: "So you have to get this made and tested by Wednesday afternoon.", 28 Dec 2026 22:56:54 IST)
Colour of the card (R-1425): "orange" (31 Dec 2026 08:38:15 IST, chat Needs you, question 95): the orange card with every word, the logo and the small PLUS in one dark ink. His yes to the new pictures: "And yes, all three, yes, the features that I've already said yes to, yes again." (31 Dec 2026 15:07 IST, MAIN chat; answer to question 108, "May the orange card go into the next app version?", with the pictures 1, 2, 4 and 5 of the real app). After the pictures one repair, no new look: on "Your plan" the word "Active" stands beside the plan name, because the round chat button covered it at the right edge.
Preview: no: he tests on Google's internal track by his order of 28 Dec 2026 22:56 ("we will put the app on internal as soon as possible so I can test the whole thing")
Design board: https://claude.ai/artifact/BrQB9ptJsoRbJXTrBt3yYL (slug 57e11d0b-53d9-4380-b119-8bf9701f70f9; 12 real pictures, run 52408843883)
