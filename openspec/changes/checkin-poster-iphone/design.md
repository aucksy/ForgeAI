# Design

A1. `apps/dashboard/public/checkin.html`: on an iPhone or iPad with `window.__APP__.iphone` (the server's one address for iPhones: the App Store once it is set, else the TestFlight link; `deploy/panel/appLink.js`), the card `#getapp` comes first, with the words of that shop, and `#download` goes there. Any other address is refused, by the same test as in join.html.
A2. The card "Check in at the front desk" stays under it, with "The front desk can check you in today."
A3. No address: the page of before ("coming soon").
A4. The gym code stands in step 3: an iPhone gives the app no gym after the install, so the person types it.
A5. The line "Do you have MettleUp already?" under the button: the page shows itself to somebody with the app only inside another app, and there the Camera app is the way in.
A6. The Android button never stands on another phone while the gym is read; a gym server that does not answer in 10 seconds leads to "Try again".
A7. A computer sees the desk line without a word about an iPhone app.

## Who sees what

| Who | Sees |
|---|---|
| Member, iPhone, no app | the steps, the button, the desk |
| Member, iPhone, app installed | the app (Apple opens it for `/c/` links) |
| Member, iPhone, app installed, but the link opened inside another app | this page: the steps; the desk |
| Member, Android | as before |
| Wrong poster, or the gym server does not answer | as before |

## Other side

| One side | The other side |
|---|---|
| The member installs and joins | the desk sees the join request, as from the gym link |
| The member goes to the desk | the desk checks the member in, as before |

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| Android check-in page | none | still works: Android check-in page (`deploy/panel/linkPages.test.mjs`, `apps/dashboard/e2e/r911-uat.spec.mjs`) |
| Gym link and app page | none: the shared PHONE block does not change | still works: gym link on an iPhone (`deploy/panel/linkPages.test.mjs`) |
| Check-in inside the app | none: no app file changes | none: no app file changes |

## Limits

TestFlight takes 10,000 people. The app installed from TestFlight ends after 90 days without an update.
