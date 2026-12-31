# Gym feed: research (F153, 28 Dec 2026)

**Question:** how do other apps show workouts between people who train, and what of it suits an Indian gym with 5 to 300
members? Findings are in our own words. "(S)" = read only as a search summary, the page itself was not opened.

## What others do

| App | Who sees a workout | What a member can do | What we learn |
|---|---|---|---|
| Hevy | Everybody by default. A private profile asks for follow requests (S) | Keep one workout private on its finish screen, or make private the normal setting; report and block from the person's menu; see and undo blocks in settings (S) | Hide-one-workout belongs on the finish screen. Report and block belong on the person, not only on the post. Public by default is the wrong start for a gym |
| Strava | Followers or everybody, by setting | In 2020 its "Flyby" view (who was near you, and when) went from on to off for everybody, after women reported being followed (S) | The danger is not the weight lifted. It is place plus time. A gym feed has the place built in, so the time must be handled with care |
| SugarWOD (CrossFit gyms) | The members of the gym, on the day's shared board | One-tap "fist bump", comments, photos (S). No page found on how a member hides | The one-tap cheer is the part people use most. Coaches who cheer keep it alive |
| Wodify (CrossFit gyms) | The gym's members, on the result board | Likes and comments are an add-on. A gym's admin cannot remove another person's comment; a report goes to Wodify's own support (S) | A gym must be able to take a post down itself, and the app maker must see each report too |
| Trainerize (coaches) | Groups made by the coach | A shared board with single comments (S) | A board needs somebody who writes. A feed that fills itself from workouts does not |

## What helps people train
- A study of a workplace fitness app found that seeing a cheer raised the activity of the week by about 5 %, and that the
  effect was gone after about 10 months (S). So: likes are worth building, and they are not a long-term answer alone.
- A study of about 1,300 adults, mostly women, linked encouragement from others with more exercise. It shows a link, not
  a cause (S).
- A 2025 study at UCL of posts about fitness apps found much shame about "not doing enough" (S). A list with places 1 to
  10 makes that worse for most members; a list of workouts with a like does not rank anybody.
- No study was found that tests a leaderboard against a feed in a gym. That the feed is better for the members who are
  not the strongest is our judgement, not a proven fact.

## Good and bad for a small Indian gym
**Good:** the people already know each other; the feed fills itself, nobody has to write; it uses the one thing other
workout apps do not have, a list of members that the gym itself keeps.

**Bad, and what we do about it:**
1. **Too few people.** With 5 members who train 3 times a week, an open feed has about 2 posts a day if all share, and
   none if one shares. So: show how many share before the switch, start with the member's own newest workout, and give
   the gym's owner a ready message to send to the gym's own WhatsApp group.
2. **Everybody knows where you are.** A post with an hour tells who is in the gym now, and after two weeks it tells the
   habit. So: show the day, not the hour, and let the post appear one hour after the workout is saved.
3. **It cannot be anonymous.** In a small gym a first name is enough. So: off by default, a preview with the real name,
   photo and workout before the switch, and everything gone at once when it is switched off.
4. **Quarrels stay in the building.** So: block is silent, a report never names the reporter to the other person, and the
   gym's owner is not the only one who reads it.
5. **Comments** would need somebody who reads them each day. A gym of 60 members has nobody for that. Likes only.

## What the stores and the law ask for
- **Apple 1.2** (opened 28 Dec 2026): a filter before something is posted; a way to report, with an answer in good time;
  a way to block a person; published contact details. No number of hours is given. Developers write that reviewers asked
  for an answer within 24 hours and for terms that forbid abuse (S), so we plan for 24 hours.
- **Apple 4.3** (opened 28 Dec 2026): an app must be clearly different from the many in its group. A feed that looks like
  another app's feed hurts; a feed that only exists inside a real gym, behind the gym's own member list, helps.
- **Google Play** (opened 28 Dec 2026): when only a known group sees the content, reporting of content and of people is a
  must; blocking is asked for one-to-one features. The terms must be accepted before the first post. We build both.
- **India, DPDP Act and Rules:** the rules were published in November 2025; the parts on notice and consent bind from May
  2027 (S). They ask for a notice in plain words that stands alone, and for a way back that is as easy as the way in. We
  build it so now: one page, one switch, the same switch turns it off.

## Decisions taken from this
Off by default. See and share go together. Only members on the gym's own list. Likes, no comments. Day, not hour. Hide one
workout from the finish screen. Report and block on each post and each profile. The gym's owner and MettleUp both see each
report. Our own look: the gym's colour and logo lead, the post is built around the muscles trained, not around a list.

## Sources
Hevy: [social guide](https://help.hevyapp.com/hc/en-us/articles/35688036014231-Hevy-App-Social-Guide-Connect-Follow-and-Share-Your-Workouts),
[user profiles](https://www.hevyapp.com/features/user-profiles/).
Strava: [Flyby switched off by default](https://cyclingweekly.com/news/latest-news/strava-removes-automatic-flybys-after-safety-concerns-472797),
[a reader who was followed home](https://totalwomenscycling.com/news/reader-story-followed-home-with-strava-flybys).
SugarWOD: [the social version](https://www.sugarwod.com/2017/06/the-new-more-social-sugarwod-has-arrived/),
[App Store page](https://apps.apple.com/us/app/id665516348).
Wodify: [comments and likes](https://help.wodify.com/hc/en-us/articles/208738608-Manage-Comments-and-Likes-on-Leaderboard).
Trainerize: [a coach's request about the board](https://ideas.abcfitness.com/forums/167887-coach-trainer-abc-trainerize/suggestions/50508876--we-need-threaded-conversations-on-the-community).
Studies: [cheers in a fitness app](https://carlsonschool-d8.prd.umn.edu/sites/carlsonschool.umn.edu/files/2023-02/nudge.pdf),
[online exercise communities](https://news.flinders.edu.au/blog/2020/08/19/social-connection-boosts-fitness-app-appeal/),
[UCL 2025](https://www.ucl.ac.uk/news/2025/oct/emotional-strain-fitness-and-calorie-counting-apps-revealed).
Rules: [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/),
[Google Play, user content](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en),
[DPDP Rules 2025, government summary](https://pib.gov.in/PressReleasePage.aspx?PRID=2190655).
