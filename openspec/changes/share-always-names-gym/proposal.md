# share-always-names-gym: a share picture always shows the member's gym (F589)

## Owner summary

**Your words (F589, 23 Dec 2026, 22:39 IST):** "When user shares their workout or anything to the social media, we have a toggle for them to be able to remove the gym name. That option gotta go because it's the gym that is paying us and not the members, and the gym is paying for their app usage too. So this toggle gotta go, but it can go later."

**My view:** yes. It is small and safe. One thing to know: a public picture with a gym name tells where a person trains. The line under the button says so ("The picture shows your gym."), and nothing goes out until the member taps "Share picture".

| Who | Sees after | Can do |
|---|---|---|
| Member in a gym | the gym's logo and name on each share picture (workout, before and after, month report, year in review); no "Your gym" choice any more | choose Size and Background, share |
| Member that the gym removed | no gym name from the moment the app knows it (before: up to the next app start) | share as a member with no gym |
| Member in a gym who chose "Hide" before | the gym's logo and name again | the same |
| Member with no gym | no gym name, as today | the same |
| Gym owner, staff, HQ | no change in the panel | nothing new |

**Questions for you:** none.

## Mentor view

- Right problem: yes. The gym pays, and each shared picture is a free advert for it.
- Simplest way: take the choice away and stop reading the old answer. No new words, no new screen.
- Risk: a member who does not want to show the place can no longer hide it. They can still choose not to share, and the note says what is on the picture.

## What changes

Member app, Android and iPhone: the one share sheet (`ShareSheet.tsx`) behind each share picture: a workout, before and after, the month picture of Profile, the month report and the year in review.

Goes away for users: the choice "Your gym: Show / Hide" on the share sheet.

Out of scope: the watch (it has no share picture); sharing a routine as text (it never names the gym).

## Agreed-behaviour lock

| # | Agreed | Where | Requirement |
|---|---|---|---|
| L1 | "That option gotta go because it's the gym that is paying us and not the members, and the gym is paying for their app usage too." | his note, 23 Dec 2026, 22:39 IST | The gym is always on the picture |
| L2 | A member with no gym sees no gym name, as today | tracker F589 | No gym, no name |

## Other side

| Act | The other side sees |
|---|---|
| A member shares a picture | Nothing in the panel, as today. The picture leaves the phone only through the phone's own share menu |

## Gate

- Lane: Standard
- Chat: ad838a12-23d2-4f33-8d21-6577c3d257a3
- Source: new work, his wish F589
- Critic review: done 24 Dec 2026 by a fresh goldfish-critic: 8 findings, all answered in review.md
- Preview: no: one choice goes away, no new layout
- No new design: a row is removed from a present sheet
- Owner yes: "That option gotta go because it's the gym that is paying us and not the members, and the gym is paying for their app usage too." (23 Dec 2026, 22:39 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
