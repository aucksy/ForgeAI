# Gym feed: answers for the store forms (R-1402)

For the app version that brings Feed (design D3.5 of `openspec/changes/gym-feed`). The MAIN chat fills these in before that
version goes to the stores. Every answer that is not named here stays as it is in `docs/ios/APP-STORE-LISTING.md` and
`docs/launch/PLAY-DATA-SAFETY-2026-11-03.md`.

What is true: the feed is off until the member turns on "Share my workouts with gym mates". Only members of the same gym
who share too see it, and the gym's team sees the posts. The photo is used only if the member says so.

## Google Play: Data safety

| Data | Collected | Shared with other members | Required or optional | Why |
|---|---|---|---|---|
| Photos (a small profile photo) | Yes | Yes, by the member's choice | Optional | App functionality |
| Name | Yes | Yes, by the member's choice | Optional for the feed | App functionality |
| Fitness info (workouts, Profile numbers) | Yes | Yes, by the member's choice | Optional for the feed | App functionality |

Deletion: posts 90 days; all of it when the member turns sharing off, leaves the gym or deletes the account. Reports: 180 days.

## Google Play: content rating form

| Question | Answer |
|---|---|
| Users can interact | Yes (likes, inside one gym; no chat between members) |
| Users share content | Yes (workouts, name, bio and photo, inside one gym, by choice) |

## Apple: App Privacy

| Data type | Collected | Linked to the user | Tracking | Purpose |
|---|---|---|---|---|
| User Content > Photos or Videos | Yes (the small profile photo, by choice) | Yes | No | App Functionality |
| Contact Info > Name | Yes | Yes | No | App Functionality |
| Health & Fitness > Fitness | Yes | Yes | No | App Functionality |

## Apple: age questions

| Question | Answer |
|---|---|
| User-generated content | Yes |
| Filter | Yes: our server refuses bad words in what members share |
| Report | Yes: "Report this post" and "Report this person"; answered within 24 hours |
| Block | Yes: "Block" and the name |
| Contact | Yes: "Write to MettleUp" in the app, and contact@mettleup.fit |

The terms say that there is no tolerance for abusive content or abusive members (`docs/legal/terms.body.html`, section 7).
