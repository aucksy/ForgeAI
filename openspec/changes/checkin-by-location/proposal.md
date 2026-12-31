# Check-in by location when a workout starts, first part (F221; panel and member app together)

## Serious, read first: Google may refuse the automatic look
From 27 January 2027 Google wants a form from every Android app that asks for exact location. The form must say why a tap by the member is not enough. Our look comes by itself at the start of a workout, and Google's pages do not say if a gym visit is allowed. Proven: the rule and its date (Google's own pages, read 24 Dec 2026). Not known: Google's answer for us.
**What the plan does (his words 25 Dec 18:37, main 18:40):** we build now, for the release after the coming one, and file the form with the text in design.md. When Google refuses, Android gets one tap "I'm at the gym" (if-he-picks-b.md, last part); the database, the panel and the iPhone stay as built.

## Privacy first
| Question | Answer in this plan |
|---|---|
| When is location asked? | Only for a member whose own gym has set its spot, and only after a workout has started. Never at sign-up, never for a person without a gym. |
| When is it read? | At the start of a workout, for at most 12 seconds, and at most once more 10 minutes later. Only while the app is open in front of the member. Never in the background. |
| What leaves the phone? | Only after the member saves the workout: "This member, at this gym, so many minutes ago". **The member's position never leaves the phone**: the phone compares it with the gym's spot itself. |
| What does the gym see? | A visit with the tag "Location" and its time. No map, no distance. When the member is not at the gym, the gym sees nothing. |
| What stays on the phone? | The gym's spot, and the time and result of the newest look. Never the member's position. It is not in logs, crash reports or the backup. |
| Under 18 | MettleUp is only for 18 and over (privacy notice, part 9). A phone whose age says under 18 is never asked and never looks. |
| Two people on one phone | Only the person who joined the gym is ever counted. |
| How to stop it | The phone's own settings: Settings, Apps, MettleUp, Location. There is no switch in the app (his answer of 27 Dec). The QR poster always works. |
| Papers | The privacy notice (English and Hindi) gets a new paragraph, live before the app release. The store forms: my pick is to say "location: collected, optional", because the time and the place of the visit leave the phone. Both answers and their cost are in design.md. |

## Owner summary
**You asked:** "We have to make this change" (17 Dec 2026). Location is the main way; the app must convince members to allow it; the QR poster is only a backup.

**My view:** good idea, and right after the launch. Start small.
1. A poster needs an action each time, and people forget it. A visit that counts by itself gives clean attendance and an honest "Losing the habit" list.
2. The phone does the comparing, so we never hold anybody's position. That is safer for you and easier to agree to.
3. A phone can be fooled, so a place alone is not enough: the member must also save the workout. And the owner sees how many days came by location before free days are given.

**What changes in this first part**
- **Owner:** Settings gets a card "Check-in by location". Standing in the gym, tap "Use this spot", or paste two numbers from Google Maps. The card asks "Is this your gym?" and later shows how many visits came in by location in 7 days. A spot that is set, moved or turned off reaches the members' phones up to 12 hours later. After "Turn off" our server takes no new visit by location, from that moment.
- **Member (changed on 27 Dec, his answer 34):** the Gym tab has no "Check in" any more in such a gym. At the first workout start after the phone has the spot (up to 12 hours later), one small sheet with one button "Continue" says why, then the phone asks. Then, when the member works out at the gym **and saves the workout**, the visit is saved too. The summary page says "You're checked in at Iron Temple." A workout that is thrown away gives no visit. When the phone said no, or could not find the place, the summary page offers the QR scan, once a day.
- **Front desk:** the visit is on the Visits page after the member saved the workout, with the tag "Location" and the time the member was seen at the gym. The desk can still tap "Check in" for that member, also with no internet; then it becomes a desk visit.
- **Free days:** a visit by location counts for the workout offer like a QR visit. A challenge that counts visits is built but not live today; when it goes live, visits by location count there too. Beside "Give" the owner reads "5 of 12 days are by location only." An offer that gives the days by itself waits for one tap when such days are in it. An offer that counts only desk check-ins stays so.
- **The cost of that:** a member who saves no workout (a class, a walk) has the desk, or the QR poster with the phone's camera. What's new says it.
- **One thing goes away, by his own words:** the row "Check in" in the Gym tab, only for members whose gym checks in by location. The QR poster (with the phone's camera), the desk check-in and entry machines work as today. A gym without a spot keeps the row.

### Later parts (not in this change)
1. Gyms with more than one branch. Two branches can lie 200 metres apart, and a visit could land at the wrong one. Their owners read one sentence on the card; nothing else changes for them.
2. Pass members (Cult, Fitpass).
3. A second question by itself, 30 days after a member said no. (The summary page has "Allow location" at any time.)
4. Reading the spot out of a Google Maps link. For now the owner pastes the two numbers.
5. The reminder at the member's usual time (your words of 18 Nov).

### Who sees what
| Who | Sees | Can do |
|---|---|---|
| Owner, no spot yet | The card with "Use this spot" | Set the spot |
| Owner, spot set | "Members check in by location at <gym>", the day, the visits of 7 days, a Google Maps link | Turn off, set again |
| Owner with more than one branch | The card with one sentence: for gyms with one branch for now | Nothing new |
| Front desk | The tag "Location" on a visit; "In by location" beside the member; no card | Check in at the desk, undo a visit |
| Member, linked and verified, 18+, not asked yet | The sheet after the first workout start; no "Check in" in the Gym tab | Continue |
| Member who allowed it | One line on the summary page after the save; no "Check in" in the Gym tab | Stop it in the phone's settings |
| Member in an offer that counts only the desk | The same, plus "For your workout offer, check in at the desk." | Go to the desk |
| Owner or desk, a member earned free days | "{n} of the {total} workouts were checked in by location only." beside "Give" | Give, or not |
| Member who allowed it one time only | The sheet one more time at the next workout, after that the offer on the summary page | Continue; "Scan QR"; "Allow location" |
| Member who said no, has location off, or shares only a rough location | After a saved workout, once a day: "At the gym? Scan the QR to check in." | "Scan QR"; "Allow location" or "Open settings" |
| Member with no gym, not verified, or whose gym has no spot | Nothing new | As today |
| Pass member, or a member of a gym with branches | Nothing new | Desk or QR, as today |

### Other side
| Action | Who must know | What their screen shows | How told | How fast |
|---|---|---|---|---|
| Owner saves the spot | Linked members | The sheet | In the app | At the first workout start after the phone has read the spot, at most 12 hours later |
| Owner turns it off | Linked members | No more visits; "Check in" is back in the Gym tab | In the app | The server refuses at once; "Check in" is back at the first refused visit, or when the phone reads the spot again, at most 12 hours later |
| Member saves a workout done at the gym | Owner and desk | The visit, tag "Location", with the time the member was seen at the gym | Visits page; no alert, like the QR | 60 seconds after the save (target; the same as a QR visit) |
| A member earns free days with days by location | Owner and desk | "Ready for reward" and the line with the number | The offer list, as today | At the next open of the list |
| Same, plan ended | Member and desk | Member: "Your visit is saved. Your gym membership is not active today. Please see the desk." | A line in the app, once a day | 15 seconds |
| Desk undoes the visit | Member | "Days at the gym this month" goes down | At the next open of the Gym tab | As today |

### His answers (25 Dec 2026, 18:37, main chat) and what they decide
His words: "So for a visit to count, they have to be able to save a workout ... a visit is count when they work out at the gym and log their workouts, and our system will automatically detect where they are ... How near they should be, I'm not sure, you decide. How often does the app look? I'm not sure, you decide. How much do we build first? Yeah, only gyms with one branch. ... So, prioritize this build for the next release, not this one, but the next one."
1. **What counts:** at the gym's spot during the workout, AND the workout is saved. It is a real visit, also for the workout offer and challenges (main, 18:40).
2. **How near:** 150 metres, up to 250 when the phone is unsure (main).
3. **How often:** at the start and once more after 10 minutes, only while the app is open (main).
4. **How much first:** gyms with one branch.

**Decided by Admin, 25 Dec (he does not want these questions):**
- The time of the visit is the time the phone was seen at the gym, not the time of the save.
- An offer that gives free days by itself waits for one tap when some of its days are by location only. Why: free days are money, and a phone can be fooled. The desk already knows this list ("Ready for reward").
- Challenges that count visits are not live (database file 0091), so this change does not touch them. The rule for them stands in design.md D2.
- A visit stays when the member deletes the saved workout later. The desk can undo a visit.

**Pictures that he sees before the member app part lands** (a new sheet is a new screen): the sheet on Android and iPhone, the line and the QR offer on the summary page, the Gym tab with no "Check in", the owner's card, the tag, and the line beside "Give". The walk at a gym door comes with the test version of the app, not before the build.

## Mentor view
- **Right problem?** Yes. Attendance feeds "Losing the habit" and the owner's numbers. The poster needs an action each time; people forget.
- **Do most users need it?** Only members linked to a gym on MettleUp. Everybody else must never see a location question, or the store pages and trust suffer for nothing.
- **Simpler way?** The poster (live). A Wi-Fi name needs the same permission. Bluetooth needs hardware. One tap "I'm at the gym" is the way out when Google says no.
- **What not to build now:** the five later parts, background checks (a store review, a battery cost, a bad look), a map in the panel, a distance setting for each gym, and a live "who is in the gym now".
- **Risks:** Google's form (top of this page); a false visit from a home next door; a phone that lies (Android tells the app, an iPhone does not); fewer yes answers if we ask at the wrong moment. So: ask after the workout has started, never before it; count only a saved workout; and show the owner the number before free days are given.
- **Recommendation:** build in 3 steps: database, panel, app. File Google's form as soon as the page is open for us.

## Agreed-behaviour lock
| His words or decision | When | Becomes |
|---|---|---|
| "We have to make this change" | 17 Dec 2026, R-1080 #17 | The whole change |
| The gym sets its location in the admin panel | 17 Dec 2026 | Requirement "The owner sets the gym's spot" |
| "my preference is that somehow we have to convince them to do the location thing" | 17 Dec 2026, #105 | Requirement "The app asks once, with the reasons" |
| "we do not give them any kind of option in the gym tab to check in. We completely remove that." | 27 Dec 2026 08:52, answer 34 | Requirement "No check-in option in the Gym tab" |
| "The very first time when they start workout, we give them a pop-up to enable location ... some reason that benefits them ... a small explainer pop-up, and then Android's default allow location thingy" | 27 Dec 2026 08:52, answer 34 | Requirement "The app asks once, with the reasons" |
| "if the user denies the location, we have to tell them that to take part in challenges by the gym, they will have to manually check in." | 27 Dec 2026 09:16, answer 34 | Scenario "the member said no, and the gym has a challenge that counts visits" |
| "ensure that this pop-up is not clashing with any other pop-up. So it's gonna be seamless and minimalistic." | 27 Dec 2026 08:52, answer 34 | Scenario "another pop-up is open" |
| "QR can be a backup in that case if you're not able to, detect the location" | 17 Dec 2026, #105 | Requirement "The QR poster is the backup" |
| Reasons to give: fair challenges, their visits counted, nobody else uses their membership | 17 Dec 2026, #105 | Only "their visits counted" is on the sheet. The two others are not true for a phone that can be fooled |
| Challenges use these visits | Row F221, and main 25 Dec 18:40 | Requirement "A visit by location is a real visit" |
| "they have to be able to save a workout" | 25 Dec 2026, 18:37 | Requirement "A saved workout at the gym counts as a visit" |
| The first time a member starts a workout; only while the app is in use; about 150 m; no background; fake-location apps do not count | Row F221 | Scenarios with these names. Fake location is noticed on Android only: an iPhone does not tell the app |
| Once for each start | Row F221 | Changed by main, 25 Dec 18:40: a second look after 10 minutes |
| The reminder at the usual time is a later step | 17 Dec 2026 | Later parts |
| Picture-only branches may be built before the final yes ("5A") | 24 Dec 2026 09:19 | Not needed any more: he said build |

## Out of scope
- The five later parts; check-out; background location; a map in the panel; changes to entry machines; the watch (a workout cannot be started on it).
- **A fault that is live today, with its own tracker row:** in a gym whose workout offer counts only desk check-ins, a member who scans the QR first can no longer be checked in by the desk that day ("Already in"), so that day never counts for the free days. This change does not repair it and does not make it worse.

## What goes away
The row "Check in" in the Gym tab, only for a member whose gym checks in by location. His words, 27 Dec 2026 08:52: "So we do not give them any kind of option in the gym tab to check in. We completely remove that." The row "Check-in by location" with its switch and the line in the workout were never in a public version; they are taken out of this build. Nothing else is removed or hidden.

## Size and order
Middle. Step 1 database (small) -> step 2 panel (small to middle) -> step 3 app on Android and iPhone (middle to large). An old app and a gym without a spot behave as today. The app release waits for the live privacy notice and for Google's form.

## Gate
- Lane: Full (member data, a new permission, visits)
- Chat: 11d67284-c9be-4198-8f6c-df36abea49a8, ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work
- Owner answers: 25 Dec 2026 18:37, all four (above).
- His build yes, used after the pictures: "prioritize this build for the next release, not this one, but the next one" (25 Dec 2026, 18:37 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Owner yes: "So first of all, about the location-based attendance, I'm not explaining anything to the user. For them to be able to mark their check-in when they're working out in the gym is required, is mandatory. So we do not give them any kind of option in the gym tab to check in. We completely remove that. The very first time when they start workout, we give them a pop-up to enable location, because simply we give them some reason that benefits them. Something like I don't know, you suggest what we tell them. So a small explainer pop-up, and then Android's default allow location thingy, and ensure that this pop-up is not clashing with any other pop-up. So it's gonna be seamless and minimalistic." (27 Dec 2026 08:52 IST, question 34, after the pictures of the first build, chat d9120985-f3e5-4682-b7d8-0f0617e270ad)
- Pictures only: "1A 2wait 3A 4A 5A" (24 Dec 2026 09:19, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
- Owner yes to the pictures of the new look (question 40, answer A: it goes into version 0.88.0): "Yeah sure" (27 Dec 2026, 14:48:06 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217). It is no yes for a release.
- No new design: he saw the 17 real pictures of the first build (Android run 52007357587 on lab/r1208-design, 27 Dec 2026) and gave this change in his own words. It takes away the row, the switch, the line in the workout and the second button; the QR offer moves from the workout to the summary page with its old words. The new pictures (task 3.18) go to him before the release.
- Critic review: first read NOT READY (review.md, 20 finds), second read NOT READY (review-2.md, 18 finds); all repaired on paper, 24 Dec 2026. Changed on 25 Dec after his answers; the third fresh read (19 finds, NOT READY) is in review-3.md; each find is answered there and repaired in the plan. 27 Dec, after his answer 34: the fourth fresh read (20 finds, NOT READY) is in review-4.md, all answered and repaired the same morning.
- Preview: yes: it changes what a member sees and does in the Android app
- Needs his own yes later: the live database step by name, the panel deploy, the app release
