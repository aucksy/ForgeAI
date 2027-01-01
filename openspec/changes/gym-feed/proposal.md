# Gym feed: gym mates see each other's workouts, beside the ranking (F153, F241, F670)

> **CHANGED 31 DEC 2026, 08:19. This box wins over every line below, and over design.md, tasks.md and the specs, that says
> the leaderboard goes.** The owner keeps the ranking. The files below follow this box since 31 Dec 2026, 08:50.
>
> **His words (MAIN chat):** "I'm thinking to not remove the ranking tab and just add the social feed tab, because I think the
> ranking tab is good. I see there are kind of first, second, third member in the app today, and the fourth and fifth says third
> only. Yeah, that's a bug. [...] Also, their names are not visible, which means they're not getting the toggle to enable ranking
> and be part of it. The ranking should be same as the social feed. Same toggle should tell them that when they enable it, their
> name will be visible and their profile will be visible and their workouts will be visible. Like whatever we are doing in these
> two features, they all should be visible, and that's only the way they can see others. Now, of course, we don't have to explain
> it. Just like I said, a simple toggle and a concise plain English summary of what it is."
>
> **Agreed (his):**
> - L15. The ranking stays as a tab. The feed is a new tab. (Replaces L1.)
> - L16. ONE switch serves both. On = gym mates see the name, the profile and the workouts, in Feed and in Ranking.
> - L17. Only a member with the switch on sees others, in Feed and in Ranking.
> - L18. The switch comes first, with one short plain summary. No long explanation. (Goes with L13.)
> - L20. (31 Dec 08:30, replaces "Ranking stays as a tab" in L15 and the order of L9) "I would like the feed to be the first tab.
>   Actually, I wonder if ranking can be part of feed so that we have not too many tabs, because then we will have shop and then we
>   will have gym, my gym as well. So I would like feed to be the first, shop to be the second if enabled, and my gym to be the
>   third tab"
> - L19. Each row of the ranking has its own place: 3rd, 4th, 5th, never three times "3rd". (F670)
>
> **Decided by MAIN, 31 Dec (how to build it):**
> - N1. (new, 31 Dec 08:30, by L20) Tabs: "Feed", "Shop" (only when the gym sells something), "My gym". No tab "Ranking". The ranking is
>   ONE row at the top of Feed, over the posts, for example "Ranking: you are 1st of 5". A tap opens the whole ranking as its own page
>   with Back (Workouts / Kg lifted, as today). Not a second row of tabs in Feed: the ranking page has tabs of its own already.
>   Switch off = no such row. Opening: the first visit after the update opens Feed; later "My gym" opens while the switch is off,
>   because the plan and the check-in are there; with the switch on, Feed opens. An old link to "Ranking" opens the ranking page.
> - N2. The switch stands at the top of Feed while it is off, and it opens the ranking too. After it is on, it
>   stands in "Gym feed settings" and in "What my gym can see". Draft words: "Share my workouts with my gym" / "Gym mates see
>   your name, profile and workouts. You see theirs." Without the switch: the own number, no other row. member-words checks them.
> - N3. It starts OFF for everybody, also for a member who had one of the two old switches on, because it shares more than they did.
> - N4. Who may turn it on is the same in both tabs: the table "Who sees what" below. Under 18 stays out of both.
> - N5. In the ranking only members with the switch on have a row. "A member" is never a row in the new version. The number
>   "12 people share" stands on the page, so that a short list on the first days is understood.
> - N6. TIME: for others, the ranking counts a workout only from the moment its post shows (10:00, 15:00, 22:00). A number that
>   goes up at 18:40 beside a name would tell who is in the gym right now, and his answer A to question 60 forbids that. The own
>   number goes up at once. A workout that the member keeps to themselves does not count for others.
> - N7. Equal numbers. Workouts: more kg in the same 30 days is higher, then who joined the gym first. Kg: more workouts, then who
>   joined first. `_board_top`, its "me" part and `_mate_top` (0040) must give the SAME order: the app pairs names and profiles by row.
> - N8. A name in the ranking opens the gym mate's page of this plan, not the old page.
> - N9. (new, 31 Dec 08:30) The monthly challenge is a card under "My gym" for every member, with the switch on or off, as his yes of
>   28 Dec 11:05 says (D3.1, the place only). The ranking stays, so the day totals go on as today: the parts of D3.1 and of the
>   gym-tab spec that stop or delete day totals fall away.
> - N10. Packs and price page: no change. The ranking and the challenge stay in Pro as today; the feed is for every gym (question 58 A).
>   So a gym without the ranking shows Feed with the same switch, and no ranking row in it.
> - N11. Old app versions keep their old list, with no error, until the plan says how they end.
>
> **Worked out by the Mobile chat, 31 Dec (how N1 to N11 become true; details in design.md D1.11, D2.4, D2.7, D3):**
> - N1: the row stands only while the switch is on. The number in it comes with the answer of Feed, so there is no second call.
> - N2, words: "Share my workouts with gym mates" in place of "with my gym", because the switch for the trainer stands on the same Settings page and "my gym" also means the staff. The own numbers without the switch stand on the ranking page, which only an old link opens then.
> - N6: the server counts the numbers of others from the posts that show already. Workouts without a post (from before the switch) count from the first day, so that the ranking is not empty then. Private workouts never count.
> - N7: one order function for `_board_top`, its "me" and `_mate_top`. The new ranking sends the person's id in each row, so the new app pairs nothing by row.
> - N9: only the place of the challenge card changes. The day totals and their code stay as they are.
> - N11: a member with the new version stands in the old lists as "A member". 60 days after the release the old list shows the own row only.
> - One more hole closed (N6, found by the critic): the old list goes up at the moment of the save. The same number stands beside the name in the new ranking, so two friends with two phones could find out who trains right now. A person who shares now counts in the old list as in the new ranking. The owner's list in the panel stays as it is.
> - F671 (tab names not visible, 31 Dec 08:17): proven, the page was moved to its end and the tabs moved with it. The tabs now stay in place (D2.7).
>
> **Owed before any build:** the critic's points (review.md, part of 31 Dec); then real cloud pictures of Feed off, Feed on, the
> ranking page (with equal numbers), "My gym" with the challenge, and the three tabs, for his yes.

## Owner summary

**You asked (31 Dec 2026):** keep the ranking, add the social feed, and open both with one simple switch. The tabs are Feed, Shop,
My gym, and the ranking is a part of Feed. Repair the three times "3rd". Before that (28 Dec 2026): workouts of gym mates, only inside one gym with all its branches, nobody
can watch without sharing, a tap on a name opens a profile, no followers, no Compare, routines later.

**My view:** this is better than the first plan. The ranking gets real names, nothing that members know goes away, and one
switch is easier to understand than the two old ones. Two dangers stay: both lists are short on the first days, and a number
that goes up can tell who is in the gym right now. The plan has an answer for both.

**What changes for a member**
- The Gym page has these tabs: "Feed", "Shop" if the gym sells something, and "My gym". Their names stay in place when
  the page moves (on 31 Dec your phone had moved the page to its end, so only the yellow line was left).
- While the switch is off, Feed is one switch: "Share my workouts with gym mates. They see your name, profile and workouts.
  You see theirs." More words are in one closed row. The switch starts OFF for everybody.
- Switch on: each finished workout becomes a post by itself, and your name stands in the ranking. The ranking is one row on
  top of Feed ("Ranking: you are 1st of 5"). A tap opens the whole ranking. Gym mates see both at 10:00,
  15:00 or 22:00, never at the moment you train. Your own number goes up at once.
- Your workouts of the past 30 days count in the ranking from the first day, so the list is not empty when people begin.
- Each row of the ranking has its own place: 3rd, 4th, 5th. With equal workouts, more kg stands higher.
- A tap on a name or photo opens that person's page, which looks like your own Profile. Gym mates can like a workout.
- You can keep one workout to yourself, block a person, report a post, or turn it all off. Off = your posts and your name are gone at once.
- The monthly challenge is a card under "My gym", for every member, with the switch on or off.

**What a member loses (please read):**
- The tab "Ranking" goes. The ranking is one tap further, inside Feed, and only for members with the switch on.
- Rows with "A member" are gone.
- A name that was switched on in the old version is off until the member turns the new switch on.
- The ranking is for people on the gym's list with a running plan (or ended at most 15 days ago), as the feed.

**What changes for the gym's owner**
- A new page "Gym feed" shows how many members share, what they post, and each report. The owner and the desk can remove a
  post. The owner can stop a member, or turn sharing off for the gym.
- "Challenges" with the list "Leaderboard, last 30 days", the packs and the prices stay as they are.
- A ready message helps the owner start it in the gym's own WhatsApp group. It costs nothing.

**What changes for HQ:** each report also comes to "Needs you" with a 24-hour clock, because the app stores hold us, not
the gym, to an answer.

**NOT in this version:** comments, photos inside a post, sharing a post outside the gym, routines on a profile, any
Compare, followers, and the watches (they have no Gym tab).

**Space and money:** one sharing member needs about 72 KB. The feed alone never forces an upgrade below about 5,900
sharing members. The whole app reaches the 80 % mark of the free database at about 1,000 members. See question 2.

## Who sees what
One switch serves both. "Ranking" = one row on top of Feed and the page behind it, only where the gym's pack has a ranking. The gym's challenge is a card under "My gym" for each member of this table who has a gym, as far as they have it today.
| Person | Feed | Ranking | What they can do |
|---|---|---|---|
| Member of no gym | No tab. The Gym tab asks to join a gym, as now | - | Join a gym |
| Joined, membership not verified | Closed page: "Verify your gym membership to see your gym mates" | No row in Feed. An old link opens the page: the same closed card and the own numbers | Verify with WhatsApp |
| Verified, not on the gym's list | Closed page: "Your gym's list does not have your number" | The same | Verify another number, or ask the front desk |
| On the list, plan running or paused, switch off | The switch with one short summary and the count. No names, no posts | No row in Feed. An old link opens the page: the same switch and the own numbers. No place, no other person | Turn the switch on |
| The same, switch on | Posts of gym mates in all branches, newest first | The row "Ranking: you are 1st of 5"; the page with both lists (Workouts, Kg lifted), 10 people each, and the own place | Like, open a profile, report, block, hide own workouts, turn off |
| Plan ended up to 15 days ago | The same as with a running plan | The same | The same |
| Plan ended more than 15 days ago | Closed page with "Renew my plan". Their posts are hidden from others | No row in Feed. Others do not see their row | Renew |
| Member stopped by the gym | A closed page that says so and where to write | No row in Feed. Others do not see their row | Ask the front desk, write to MettleUp |
| Member whom the owner hid from the leaderboard | As any member | Their row is not in the lists of others. They see their own place | - |
| Under 18 in the app | No tab, and nothing is ever sent for it | Nothing of it | - |
| Under 18 by the birthday on the gym's list | Closed page: "Feed is for members aged 18 or older" | No row in Feed. Others do not see their row | Ask the front desk when the birthday is wrong |
| Member with an app from before this version | No Feed | The old tab "Ranking" with the old list as today, for 60 days after the release. A person who shares stands there as "A member" with the numbers that gym mates see | Update |
| Gym owner (panel) | Count, posts with full names, reports, removed posts, stopped members | "Leaderboard, last 30 days" with all members and full names, as today | Remove, put back, stop or allow a member, sharing on or off; hide from the leaderboard |
| Desk (panel) | The same page for the own gym; all branches only for a person who sees the members of all branches today | As today | Remove a post. Not: stop a member, sharing on or off |
| Trainer (panel) | No page | As today | - |
| HQ | Reports of all gyms, with the post that was reported; how many people blocked a person | - | Remove, keep, stop a member |
| Stranger with a gym code or an old key | Nothing: not a count, not a name | Nothing | - |

## Other side
| Who acts | Who must know | What they see | How they are told | How fast |
|---|---|---|---|---|
| A member finishes a workout | Gym mates who share | A new post, and one workout more beside the name in Ranking, both at the same moment | No pop-up. It is there at their next opening or pull | At 10:00, 15:00 or 22:00: the first of the three that is at least 1 hour after the save |
| The same | The member | The own post and the own number | On the page | At once |
| The same | The gym's staff (panel) | The day totals, as today | On the page | At once, as today |
| A member likes a post | The one who posted | The number and the name under the post | One bundled pop-up a day at most, no other mark | 19:00 |
| A member turns the switch off, leaves the gym or deletes the account | Gym mates | The posts, likes, photo and the row in Ranking are gone | Not told | Server: under 5 seconds. Open screens: next refresh, at most 5 minutes |
| A member hides one workout | Gym mates | That post is gone, and the workout does not count in Ranking for them | Not told | The same |
| A member blocks a person | Nobody | Neither sees the other, in Feed and in Ranking | Never told | Under 5 seconds |
| A member reports | The gym's owner and desk, and HQ | A report with the post and the reason, never the reporter's name (HQ sees it) | Bell in the panel, "Needs you" in HQ | Under 60 seconds |
| The gym or HQ removes a post | The one who posted | "Your gym removed this workout from the feed." | A line in Feed | Next opening |
| The gym stops a member | That member | The closed page | A line in Feed, no pop-up | Next opening |
| The owner hides a member from the leaderboard | Gym mates | The row is gone | Not told, as today | Next opening |
| The desk takes a person off the gym's list | That person and gym mates | Closed page; posts and row gone | Not told by the app | Under 60 seconds |
| The owner turns sharing off for the gym | All members | The Feed tab goes, with the ranking in it. The challenge stays under "My gym". Posts are kept 30 days, then deleted | Not told: the owner tells them if he wants | Next opening |

## Questions for the owner
Answered on 28 Dec 2026 ("Yes, all picks"): A, A, A. The texts stand here as he read them. Since 31 Dec 2026 the ranking stays, so the price line of question 1 does not change; every gym still gets the feed.

**1. Which gyms get the Gym feed?** The Gym feed is the new page where members of one gym see each other's workouts. It replaces the leaderboard (the ranking of members). Today our price page sells that leaderboard as
a part of our Pro pack: "A monthly challenge with a leaderboard in the member app". So the Pro line has to change, and you decide who gets the new page.
- **A: every gym, on every pack.** The Pro line becomes "A monthly challenge in the member app". It costs us one selling point of Pro. Each gym gets a reason to bring its members into the app.
- **B: only gyms with the Pro pack.** Pro keeps a stronger selling point. Members of all other gyms lose the leaderboard and get nothing for it, and the page starts in very few gyms.
- **My pick: A.** The page is worth more with more people in it. The monthly challenge stays the reason to buy Pro.

**2. When do we start to pay for our database?** Supabase is the company that keeps the data of all gyms and members. We use its free plan, which holds 500 MB. The paid plan costs 25 dollars a month, about 2,200 rupees at 88 rupees
a dollar. The new Gym feed adds about 72 KB for each member who shares, so the question comes up now.
- **A: at 1,000 active members or at 400 MB, whichever comes first, or on the day Supabase limits us.** Costs nothing until then. Our own HQ page warns at 60 % and at 80 % of the space.
- **B: now, before the Gym feed goes out.** 25 dollars each month from the first day. We get daily backups by Supabase and 8 GB of room.
- **My pick: A.** By our reckoning the feed alone fills the free plan only at about 5,900 sharing members.

**3. When do gym mates see a finished workout, and does it show a time?** In the Gym feed each finished workout becomes a post for the members of the same gym. Your picture from the other app shows "2 hours ago". Everybody in the feed
knows the place, so a post with a time tells who is in the building now and at which hour a woman trains each week.
- **A: a post shows only the day ("Monday, 28 December"), and new posts appear three times a day: at 10:00, 15:00 and 22:00.** Gym mates can guess morning, midday or evening. They never learn the hour. The cost: a workout of 18:00 is seen at 22:00, so the feed feels less live.
- **B: a post appears at once and shows "2 hours ago".** More lively, as in your picture. The cost: any member who shares can follow at which hours a person trains.
- **My pick: A.** We can loosen it later. We cannot take back what somebody has learnt about a person.

## Mentor view
- **Is it the right problem?** Yes. A post is good news for everybody who trained. A ranking pleases those who like to compare, and it
  only means something with names. Together behind one switch they help each other: who comes for one gets the other. That
  this keeps members longer is our judgement, not a proven fact.
- **What I checked against his new wish (31 Dec):** keeping the ranking is right. The price is that it starts empty on the first day,
  because the old switches do not count. We do not turn anybody on by ourselves: the new switch shows more than the old ones did.
- **Where the idea is weak.** (1) A gym with 5 sharing members has about 2 posts on a good day. If the owner does not push
  it in the first two weeks, it stays empty. So the count, the first post and the ready message are part of version 1, not
  extras. (2) "See only if you share" is fair, and it also keeps watchers out. It will cost sign-ups: some members will
  look at the page and say no. That is right for this group. (3) A profile with a photo, a name and a rhythm of training is
  the most private thing one member ever sees of another in this app. It needs report, block and a person who answers.
- **What we do not build:** comments (nobody in a gym of 60 reads them each day), followers, Compare, photos in posts.
- **How it can look too much like others.** A gym mate's page and workout are the app's own Profile and workout pages; the
  gym's colour leads, and the picture of the post is the body with the muscles of that workout lit. There is no row of thumbs, speech bubble and share arrow.
- **What it pushes aside:** the shop loses the first place on the Gym tab. Gyms that sell must read this in the panel's news.
- **Recommendation:** put part 0 live alone and soon (it repairs what members see today). Build parts 1 to 3 in one release, and look at two numbers after 30
  days: how many members of a gym with 20 or more app members share, and how many open Feed in a week. If under 1 in 5
  shares, we change the words of the switch before we add anything.

## Agreed-behaviour lock (his words, 28 Dec 2026)
| # | Agreed | Where it lives |
|---|---|---|
| L1 | "will replace the leaderboard": NOT ANY MORE, replaced by L15 (31 Dec 2026) | - |
| L2 | "limited to a gym across any of their branches. If it's a single branch, then a single branch" | gym-feed spec |
| L3 | "their workouts will be automatically shared if they have it enabled" | gym-feed spec |
| L4 | "when the user goes there for the first time, they can enable it to see other people's workout posts, and when they enable it, they enable it to have their workouts shared as well automatically" | gym-feed spec |
| L5 | "they cannot just view other gym mates workouts but not share theirs" | gym-feed spec |
| L6 | "we will call it the gym feed" | "Gym feed" everywhere; on the tab "Feed" (09:58: "Yeah okay with tab names you suggested") |
| L7 | "Lets not build the followers feature for now... Its specific to a GYM members list" | out of scope; access by the gym's list |
| L8 | "anyone can tap on a users name or dp and see their profile" | gym-mate-profile spec |
| L9 | Tabs in this order: feed, membership, shop if enabled. Names: "Feed", "My gym", "Shop". NOT ANY MORE: the order is that of L20 | gym-tab spec |
| L10 | "We wont build compare" / "Routine can come later" | out of scope |
| L11 | Older (R-862, 3 Dec): no line about a person before report and block exist | both exist in this version, so the line is in |
| L12 | Older (R-133): everyone who hits the challenge's goal wins | the challenge stays as it is |
| L13 | 28 Dec, 17:14, the look (his words stand under this table). The button "Enable workout feed" is a switch since 31 Dec (L18: "a simple toggle"); it stays the first thing on the page, and the details stay folded | gym-feed and gym-mate-profile specs, design D2.4, D1.10 |
| L14 | 28 Dec, 20:28: "Like should be a thumps up in similar position like most apps... not a heart" | design D2.4 (Post, foot) |
| L15 | 31 Dec, 08:19: "I'm thinking to not remove the ranking tab and just add the social feed tab, because I think the ranking tab is good" (its place: L20) | gym-tab spec "The ranking lives in Feed" |
| L16 | "Same toggle should tell them that when they enable it, their name will be visible and their profile will be visible and their workouts will be visible" | gym-feed spec "See and share are one switch"; gym-tab spec "The ranking lives in Feed" |
| L17 | "that's only the way they can see others" | the same, and gym-tab spec "The ranking shows only people who share" |
| L18 | "a simple toggle and a concise plain English summary of what it is" | design D2.4, the switch card |
| L19 | "first, second, third member in the app today, and the fourth and fifth says third only. Yeah, that's a bug" | gym-tab spec "Each row has its own place" |
| L20 | 31 Dec, 08:30: "I would like feed to be the first, shop to be the second if enabled, and my gym to be the third tab" / "I wonder if ranking can be part of feed so that we have not too many tabs" | gym-tab spec "The tabs are Feed, Shop, My gym" |

**His words of 28 Dec 2026, 17:14 (L13), to the first pictures:** "I need the toggle to enable it at the very top as the primary action, and then you hide all the details. [...] maybe give an
expendable option on what the other gym mates see about you, and then like tuck in all the details in there. And then instead of share and see, the button should say enable workout feed, something like that.
So I want the actionable buttons to be in focus and rest information tucked in, and that's our rule. Don't give so much to read." / "We gotta keep things simple. Very simple, intuitive, not too many options.
The feed is simple. Each card has the user's name, what the exercise did. I mean, you have the card correct, but everything above and below, if you're doing too much, no, keep things simple." / "if a user is
visiting your profile, then the page will look exactly the way it looks to you, unless there is some information that we have decided to hide. We are not using bar, we are using line graphs." / "I have asked
you to show me designs with the exact screens that we have in the app, not some design of your imagination. I want to see exactly how it will look in the app."

## The profile, block by block
| Block of the picture | Decision | Reason |
|---|---|---|
| Photo | IN, the member's choice, else initials | He expects it. About 6 KB for each member |
| Name | IN, "Asha R." from the gym's list | The gym knows this person, so nobody can pose as another |
| Workouts, Streak, Records | IN, as on the own Profile | L13. Three totals that the member's phone sends with a post; private workouts are not in them |
| Followers, Following | NOT | L7 |
| Bio | IN, the bio of Profile, through the word filter | L11, L13 |
| Line graph of the last 3 months | IN, the same graph as on the own Profile | L13. Totals of each week, sent with a post |
| Compare | NOT, for good | L10 |
| Routines | LATER: a gym mate sees a routine and copies it | L10. A new thing to share needs its own yes |
| Workouts | IN, the same post as in Feed | |
| Never | Age, body weight, body photos, phone number, notes, hour of a workout, a single workout from before the switch (except the one shown in the preview); the totals and the graph do count them | A person agrees to what comes, not to what was |

## What goes away
Each line was looked up in the code on 28 and 31 Dec 2026.
- **Member app:** the tab "Ranking" (the ranking is a row and a page of Feed now); rows with the name "A member"; the list for a person who does not share; a gym mate's old page
  (`/shop/mate/...`; the new profile takes its place); in Settings the two switches "Show my name on my gym's leaderboard" and
  "Let my gym mates see my workouts" (the one new switch takes their place).
- **What the phone sends:** the name for the old list is always off, and the old copy of shared workouts is deleted once.
- **Papers, help, join screens:** the lines on the leaderboard get the new facts.
- **Old apps:** 60 days after the release is in both stores their list shows the own row only (design D3.6, step 6).

## What stays
- The monthly challenge, for every member, with the switch on or off: the ready ones, the prize days, the winners' list. Its card moves to "My gym", under the membership card.
- The day totals (workouts and kg of each day) that the gym's staff see today, and all that counts with them.
- The panel's page "Challenges" with its leaderboard, "Copy this list" and "Hide from the leaderboard". A hidden member is hidden in the new ranking too. Only three lines of text on it change, so that they say what members see now.
- The packs, the price page and the line "Monthly challenge with a leaderboard".
- "What my gym can see" in Settings, the trainer's summary, busy machines and gym messages, each with its own switch.
- Old entries of What's new keep their words: they are history.

## Impact map
| Touched part | Also used by | Still-works scenario | Test or flow that proves it |
|---|---|---|---|
| Tabs of the Gym tab and their order | Links from pop-ups, What's new, renew, verify and invite pages (9 places) | still works: links into the Gym tab (pop-ups, What's new, renew, verify and invite pages) | gymSections, r505AskPlan, verifiedNote, inviteLanding tests |
| The row of tabs that stays in place | The exercise page and the two lists use the same row of tabs | still works: the other rows of tabs (exercise page, Workouts and Kg lifted) | gymTabsStay test; r985TitlesKeepWholeWords; exercise page flow |
| Place of the challenge card | One card with the lists today; the workout summary reads the same answer | still works: the monthly challenge | leaderboard, boardWords tests; uat-1a-more flow |
| Sending of the day totals | Challenge progress, prize days, the panel's list, old apps | still works: day totals (challenge, prize days, panel, old apps) | leaderboardPush and leaderboardSync tests unchanged but the name; 0037, 0047, 0223 database tests |
| Visits challenge | Its own count by check-ins | still works: a challenge that counts visits | 0091, 0223 database tests |
| Order of the old lists (`_board_top`, its own place, `_mate_top`) | Old apps pair names and profiles by row; the panel's list and "Copy this list" | still works: the old list in old apps (names, profiles, own place) | 0037, 0040, 0225 database tests; new order test |
| "Hide from the leaderboard" in the panel | The old list | still works: a member whom the owner hid | 0037 database test; block "ranking" |
| "What my gym can see" row | Trainer and machine switches, "Ask my trainer" | still works: the page "What my gym can see" (trainer and machine switches, "Ask my trainer") | r551-gym-sees and r910-sees-switches flows |
| Rules for sharing with gym mates | The trainer's summary is built on the same rules | still works: the trainer's summary | mateShare, slowGymStop tests |
| Join screens and their share lines | Joining by link, code, poster, found gym; terms page | still works: joining a gym (link, code, poster, found gym, terms page) | joinSharing, joinQuiet, r1059, termsReask tests; join flows |
| Workout save | Phone, watch and notification finish | still works: saving a workout (phone, watch and notification finish) | save tests; the full workout flow |
| Edit and delete of a workout | Profile menu, history | still works: edit and delete without a feed (Profile menu, history) | feed menu tests |
| Leaving a gym, re-install, two installs that become one | Orders, visits, alerts | still works: leaving and coming back (orders, visits, alerts) | 0151, 0189 database tests; ug1LeaveWithOrders |
| Under-18 deletion, account deletion | Backup, gym records | still works: under-18 and account deletion (backup, gym records) | 0101 database test; under18 tests |
| Deleting old data each night | Each table needs its rule | still works: the nightly clean-up | keep_rules test |
| Test gyms and their size | Counts the shared workouts | still works: size of a try-out gym | 0202 database test |
| Pop-ups to members | Plan, orders, messages | still works: other pop-ups (plan, orders, messages) | 0205 database test; push tests |
| Panel bell and alerts | Join requests, orders, payments | still works: the panel's bell (join requests, orders, payments) | alert inbox tests |
| HQ "Needs you" | Leads, feedback, storage | still works: HQ's list (leads, feedback, storage) | hq tests |
| Challenges page of the panel | Winners, free days, leaderboard, demo gym | still works: the Challenges page (winners, free days, leaderboard, demo gym) | challenges, sheets and challenges-ready-uat unchanged; challengesHinglish and readyChallenges with the three new texts (D3.4) |
| Price page | Website, panel price page | still works: the price page (website, panel price page) | pricesOneSource and plans tests, unchanged |
| Privacy notice, terms, data agreement | Terms version, "terms changed" page, store data forms | still works: the terms page asks once (terms version, store data forms) | legalPages, privacyDeleteWords, termsSheetOnce tests |
| Profile photo | Own Profile, backup of the photo | still works: my own profile photo | profile tests; backup flow |
| Dots for new things | What's new | still works: What's new and its dots | whatsNew tests |
| iPhone and Android | Same code, no native part | still works: both phones (same code, no native part) | both phone runs |
| Watches | No Gym tab | none: the watch only saves a workout, and the phone makes the post | the watch-finish scenario |

## Size and order
More than 30 tasks, so four parts. Parts 1 to 3 reach members in ONE release, because the ranking
and the feed have one switch.
0. **Own places in the present ranking** (Standard lane, server only). F670 for every app version, also the old ones. It needs no
   app release and waits for nothing in this plan: it can go live alone, first.
1. **Server, panel page, HQ** (Full lane). Goes live before the app. Nobody sees a change: nobody shares yet.
2. **Member app: Feed, Ranking, profile, the switch, likes, report, block, tabs that stay in place** (Full lane, Android and iPhone together).
3. **The old parts end: the two old switches, the old page of a gym mate, join words, papers, help, store text** (Standard lane,
   but the papers and the terms version as Full). Same release as part 2.

## Out of scope
Comments; photos in posts; followers; Compare; routines on a profile; a share button on a post; a feed for gyms that do
not use the panel; a trainer's mark on a post; Hindi for the member app; the watches.

## Gate
Lane: Full
Chat: f53e6344-7efc-43bd-8093-a9f1de8f4dfd (chat "Mobile Apps"; MAIN gave it this change on 31 Dec 2026: the plan and the pictures; before it a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217, main MettleUp chat, 28 Dec 2026); 3fd4e820-11e5-4fcb-9b52-4de593ef6f6c, chat "Websites", tasks 1.13 to 1.20 only, by MAIN's order of 31 Dec 2026 20:48
Source: new work
Critic review: done 28 Dec 2026, 29 points, all answered in review.md; second review of the changed plan: done 31 Dec 2026, 16 points, all answered in review.md
Preview: yes: it changes what a member sees and does in the app
Yes to the plan: "Yes, all picks" (28 Dec 2026 11:05), to: build it as the one page says; every gym gets it; pay for the database at about 1,000 active members or 400 MB; only the day, new posts at 10:00, 15:00 and 22:00
Pictures only: "I want to see exactly how it will look in the app" (28 Dec 2026 17:14:54, typed in chat d9120985-f3e5-4682-b7d8-0f0617e270ad): the code stays on a lab/ or try/ branch until his yes to the look; then an owner-yes line stands here with his words
Design board: real cloud pictures of the built screens, 31 Dec 2026 (task 2.5: Feed off and on, the ranking row and page, "My gym" with the challenge, the three tabs, profile, workout, settings, finished workout, closed page)
Owner yes: "And yes, all three, yes, the features that I've already said yes to, yes again. You've like made me crazy with the yeses." (31 Dec 2026 15:07 IST, MAIN chat, his answer to question 110: build the Gym feed like the pictures of 31 Dec). Not a yes to the live steps of the database: those are asked once, for one live evening.
