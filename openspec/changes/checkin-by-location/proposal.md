# Check-in by location when a workout starts, first part (F221; panel and member app together)

## Serious, read first: Google may refuse the automatic look
From 27 January 2027 Google wants a form from every Android app that asks for exact location. The form must say why a tap by the member is not enough. Our look comes by itself at the start of a workout, and Google's pages do not say if a gym visit is allowed. Proven: the rule and its date (Google's own pages, read 24 Dec 2026). Not known: Google's answer for us.
**What the plan does:** the form is read before anything is built. When Google refuses, the member taps "I'm at the gym" on the workout screen and the phone looks then. Most of the work stays, but it needs one tap, so your yes is asked again. The iPhone has no such rule.

## Privacy first
| Question | Answer in this plan |
|---|---|
| When is location asked? | Only for a member whose own gym has set its spot, and only after a workout has started. Never at sign-up, never for a person without a gym. |
| When is it read? | At the start of a workout, for at most 12 seconds, and at most once more 10 minutes later. Only while the app is open in front of the member. Never in the background. |
| What leaves the phone? | "This member, at this gym, so many minutes ago". **The member's position never leaves the phone**: the phone compares it with the gym's spot itself. |
| What does the gym see? | A visit with the tag "Location" and its time. No map, no distance. When the member is not at the gym, the gym sees nothing. |
| What stays on the phone? | The gym's spot, and the time and result of the newest try. Never the member's position. It is not in logs, crash reports or the backup. |
| Under 18 | MettleUp is only for 18 and over (privacy notice, part 9). A phone whose age says under 18 is never asked and never looks. |
| Two people on one phone | Only the person who joined the gym is ever counted. |
| How to stop it | A switch in the Gym tab, or the phone's own settings. The QR poster always works. |
| Papers | The privacy notice (English and Hindi) gets a new paragraph, live before the app release. The store forms: my pick is to say "location: collected, optional", because the time and the place of the visit leave the phone. Both answers and their cost are in design.md. |

## Owner summary
**You asked:** "We have to make this change" (17 Dec 2026). Location is the main way; the app must convince members to allow it; the QR poster is only a backup.

**My view:** good idea, and right after the launch. Start small.
1. A poster needs an action each time, and people forget it. A visit that counts by itself gives clean attendance and an honest "Losing the habit" list.
2. The phone does the comparing, so we never hold anybody's position. That is safer for you and easier to agree to.
3. It is a comfort, not a proof: a person can fool a phone. So it counts for attendance only, and for nothing that can give free days or money.

**What changes in this first part**
- **Owner:** Settings gets a card "Check-in by location". Standing in the gym, tap "Use this spot", or paste two numbers from Google Maps. The card asks "Is this your gym?" and later shows how many visits came in by location in 7 days.
- **Member:** at the first workout start after that, one sheet explains why and asks. Then a workout started at the gym is saved as a visit, with one short line: "You're checked in at Iron Temple."
- **Front desk:** the visit is on the Visits page by itself, with the tag "Location". The desk can still tap "Check in" for that member, also with no internet; then it becomes a desk visit.
- **Free days:** a visit by location does not count for the workout offer and not for challenges. A member who is in one reads: "For your workout offer and challenges, scan the QR or check in at the desk."
- **Nothing is removed.** The QR poster, the desk check-in and entry machines work as today.

### Later parts (not in this change)
1. Gyms with more than one branch. Two branches can lie 200 metres apart, and a visit could land at the wrong one. Their owners read one sentence on the card; nothing else changes for them.
2. Pass members (Cult, Fitpass).
3. A second question, 30 days after a member said no.
4. Reading the spot out of a Google Maps link. For now the owner pastes the two numbers.
5. The reminder at the member's usual time (your words of 18 Nov).

### Who sees what
| Who | Sees | Can do |
|---|---|---|
| Owner, no spot yet | The card with "Use this spot" | Set the spot |
| Owner, spot set | "Members check in by location at <gym>", the day, the visits of 7 days, a Google Maps link | Turn off, set again |
| Owner with more than one branch | The card with one sentence: for gyms with one branch for now | Nothing new |
| Front desk | The tag "Location" on a visit; "In by location" beside the member; no card | Check in at the desk, undo a visit |
| Member, linked and verified, 18+, not asked yet | The sheet after the first workout start | Continue; on Android also Not now |
| Member who allowed it | One line when the visit is saved; a row in the Gym tab | Switch it off |
| Member with a workout offer or a visit challenge | The same, plus the free-days line | Scan the poster, or go to the desk |
| Member who allowed it one time only | The row "Your phone allowed this one time only." | Set up again |
| Member who said no, or shares only a rough location | The row with the reason | Open settings, scan the poster |
| Member with no gym, not verified, or whose gym has no spot | Nothing new | As today |
| Pass member, or a member of a gym with branches | Nothing new | Desk or QR, as today |

### Other side
| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Owner saves the spot | Linked members | The sheet | In the app | At the next workout start |
| Owner turns it off | Linked members | No more visits; the row goes away | In the app | The server refuses at once; the row goes at the next workout start or when the app asks the gym |
| Member starts a workout at the gym | Owner and desk | The visit, tag "Location" | Visits page; no alert, like the QR | 60 seconds (target; the same as a QR visit) |
| Same, plan ended | Member and desk | Member: "Your visit is saved. Your gym membership is not active today. Please see the desk." | A line in the app, once a day | 15 seconds |
| Desk undoes the visit | Member | "Days at the gym this month" goes down | At the next open of the Gym tab | As today |

### Questions for you (4; each one stands alone, my pick first)
1. **May a visit by location earn free days?** Free days are your gyms' money. They come from two places in MettleUp: the workout offer (train 12 times in 30 days, get free days) and a challenge that counts visits. Today the desk or the QR poster must check the member in. This change brings a visit that needs no action, so the rule must be clear before we build.
   - **A (my pick): no, it counts for attendance only.** The member still scans the poster or goes to the desk for free days, and the app says so. A phone can be fooled, and a member next door can train at home. Size: already in this plan, 1 small task and parts of 3 others.
   - **B: yes, and the owner sees it.** Beside "Give" the owner reads "5 of 12 by location" and decides. Easier for members. Cost: the owner must look each time, and a tired owner gives free days for workouts at home. Size: about 4 more tasks (2 database, 2 panel), and the parts of A go out.
2. **How near is "at the gym"?** The phone measures how far it is from the spot that the owner saved. Inside a building phones are often wrong by 20 to 100 metres, so the limit has to forgive that.
   - **A (my pick): 150 metres, and up to 250 metres when the phone says that it is unsure.** The saved spot itself may be 50 metres off, so the real limit can reach about 300 metres. Two costs. A member who lives next door and trains at home is saved as a visit; the desk sees the tag "Location" and can undo it. And that member never shows under "Losing the habit", so nobody calls them when they stop coming.
   - **B: 75 metres, up to 175 when unsure, about 225 at most.** Fewer wrong visits, so "Losing the habit" is more honest. Cost: more real visits are missed, and those members must scan the poster.
3. **Should the app look one time, or a second time 10 minutes later?** A member can start the workout in the changing room or on the way, or the phone finds no place in the first seconds.
   - **A (my pick): a second look 10 minutes later, only while the app is open.** Cost: a little battery, and the phone shows its location sign for up to 12 seconds more.
   - **B: one look.** Simpler. Cost: those members are not counted and must scan the poster. It also looks a little better in Google's form.
4. **Start with a small first part, or build everything at once?** The full idea also has gyms with branches, pass members, a second question after 30 days, Google Maps links and a reminder.
   - **A (my pick): the small part first: gyms with one branch, their own members.** We learn how exact phones are in real gyms, and what Google says, before we build more. Size: 42 tasks and about 85 files. The Admin chat builds the database and the panel (18 tasks); the Mobile chat builds the app for Android and iPhone (13 tasks); 11 tasks are pictures, proof and going live. Cost: members of gyms with branches wait.
   - **B: everything at once.** Size, my estimate: about 14 more tasks and 25 more files, for the same two chats. Cost: it comes later, and all of it waits for Google's answer.

**Pictures that need your yes before the real build** (made on a picture branch after your 4 answers, by your "5A" of 24 Dec): the sheet on Android and on iPhone, the "You're checked in" line, the "could not find" line, the row in the Gym tab in its 9 states, the owner's card in Settings, and the tag "Location" on the Visits page. With the same build you do one short walk at a real gym door, about 5 minutes.

## Mentor view
- **Right problem?** Yes. Attendance feeds "Losing the habit" and the owner's numbers. The poster needs an action each time; people forget.
- **Do most users need it?** Only members linked to a gym on MettleUp. Everybody else must never see a location question, or the store pages and trust suffer for nothing.
- **Simpler way?** The poster (live). A Wi-Fi name needs the same permission. Bluetooth needs hardware. One tap "I'm at the gym" is the way out when Google says no.
- **What not to build now:** the five later parts, background checks (a store review, a battery cost, a bad look), a map in the panel, a distance setting for each gym, and a live "who is in the gym now".
- **Risks:** Google's form (top of this page); a false visit from a home next door; a phone that lies (Android tells the app, an iPhone does not); fewer yes answers if we ask at the wrong moment. So: ask after the workout has started, never before it, and let no free day depend on it.
- **Recommendation:** answer the 4 questions, read Google's form, then pictures and the walk, then build in 3 steps: database, panel, app.

## Agreed-behaviour lock
| His words or decision | When | Becomes |
|---|---|---|
| "We have to make this change" | 17 Dec 2026, R-1080 #17 | The whole change |
| The gym sets its location in the admin panel | 17 Dec 2026 | Requirement "The owner sets the gym's spot" |
| "my preference is that somehow we have to convince them to do the location thing" | 17 Dec 2026, #105 | Requirement "The app asks once, with the reasons" |
| "QR can be a backup in that case if you're not able to, detect the location" | 17 Dec 2026, #105 | Requirement "The QR poster is the backup" |
| Reasons to give: fair challenges, their visits counted, nobody else uses their membership | 17 Dec 2026, #105 | Only "their visits counted" is on the sheet. "Nobody else uses it" is not true for this feature. "Fair challenges" comes back when he picks B in question 1 |
| Challenges use these visits | Row F221 | **Open: question 1 asks him again**, because a challenge gives free days. My pick is no |
| The first time a member starts a workout; only while the app is in use; about 150 m; no background; fake-location apps do not count | Row F221 | Scenarios with these names. Fake location is noticed on Android only: an iPhone does not tell the app |
| Once for each start | Row F221 | Question 3 asks him for a second look |
| The reminder at the usual time is a later step | 17 Dec 2026 | Later parts |
| Picture-only branches may be built before the final yes ("5A") | 24 Dec 2026 09:19 | Section 0 in tasks.md |

## Out of scope
- The five later parts; check-out; background location; a map in the panel; changes to entry machines; the watch (a workout cannot be started on it).
- **A fault that is live today, with its own tracker row:** in a gym whose workout offer counts only desk check-ins, a member who scans the QR first can no longer be checked in by the desk that day ("Already in"), so that day never counts for the free days. This change does not repair it and does not make it worse.

## Nothing goes away
No screen, button, line or number is removed or hidden. One sentence on the offer card gets clearer words.

## Size and order
Middle. Section 0 pictures and walk -> step 1 database (small) -> step 2 panel (small to middle) -> step 3 app on Android and iPhone (middle to large). An old app and a gym without a spot behave as today. The app release waits for the live privacy notice and for Google's form.

## Gate
- Lane: Full (member data, a new permission, visits)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
- Source: new work
- Owner answers: open. The 4 questions above. After them section 0 may start.
- Owner yes: open. It comes after the pictures and the walk.
- Design board: open. Real pictures of the panel card first (task 0.2), then the phone pictures of section 0.
- Pictures only: "5A" (24 Dec 2026 09:19)
- Critic review: first read NOT READY (review.md, 20 finds), second read NOT READY (review-2.md, 18 finds); all repaired on paper, 24 Dec 2026. A third fresh read (goldfish-critic and goldfish-promises) comes before section 0.
- Preview: yes: it changes what a member sees and does in the Android app
- Needs his own yes later: the live database step by name, the panel deploy, the app release
