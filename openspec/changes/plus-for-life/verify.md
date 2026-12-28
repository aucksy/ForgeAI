# Verify: MettleUp Plus free for life (R-1405)

## Task 5.4: the places that say "free" (files read, 28 Dec 2026)

This is a read of the texts in the repo, not of the live pages. Nothing in them had to change.

| Where | What it says | True with this change |
|---|---|---|
| Google Play text (`branding/mettleup/store/listing-draft.txt`) | "Logging your workouts is free, and there are no ads." MettleUp Plus is not named | Yes |
| Google Play picture words (`branding/mettleup/store/captions.json`) | No "free", no MettleUp Plus | Yes |
| App Store text (`docs/ios/APP-STORE-LISTING.md`), the text of today | No price, no "free", no MettleUp Plus | Yes |
| App Store text for the first build that sells MettleUp Plus (not used yet) | "Everyone else gets a free month with no card, then the free Basic plan." | Yes for all others; read it again when that build comes, because a member with the gift does not go to Basic |
| Website home page | The gym's 3 free months, the app and the watch app free for each member of a gym, free messages, free AI credits | Yes: it speaks about gyms and their members, who get MettleUp Plus free through the gym |
| `get-app.html`, `join.html` | "The free MettleUp app", "A free app to track your workouts" | Yes |
| Terms 3a, privacy notice, help article | Name the gift (tasks 5.1 to 5.3) | Terms and privacy: yes. The terms say when the offer opens, so they may go live before it. The help article: only after the offer is on, so it does not go live with the server part |

What's new and the Play text do not name the offer (D20).
