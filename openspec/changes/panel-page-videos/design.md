# Design

## D1. One place, not 45 pages
`PageHeader` (`apps/dashboard/src/crm/ui/kit.tsx`) draws the title of every page. It already takes a mark from `PageMarkContext`. A second context, `PageHelpContext` (ReactNode, default null), is drawn right after the mark, outside the h1, so the name of the page stays the name of the page. A new `PageVideosProvider` (`apps/dashboard/src/crm/ui/PageVideos.tsx`) stands in `CrmApp.tsx` around `AppShell`, inside `NewDotsProvider`. It knows the path, the role and the links, and gives the button or null. The list (a `Sheet`) is drawn by the provider, once, not by the title bar.

## D2. The look
- Round button: 32 px circle, `accentSoft` fill, 1 px accent border, a plain filled triangle (16 px) in the accent colour. The touch area is 44 x 44.
- Computer of 1280 px or wider: a pill of the same colours, 32 px high, triangle + "Help videos", 13 px, weight 700. From 861 to 1279 px: the round button, because the title bar needs the room for its own buttons. Touch area 44 high.
- The touch area must not make the title bar higher: the button has a vertical margin of -8 px. So nothing moves when the button comes. One exception, accepted: on the page of ONE member with a long name on a phone, the name may take a second line. It happens at most once for each opening of the panel, because the answer is known after that.
- On Today (phone) the date stays at the right end of the same line.
- The AI Assistant page draws its own title (`AssistantHome.tsx`), so it takes the same context itself; its side panel does not. At 360 px its credits then stand on the next line (seen in the picture, accepted: the text stays large and clear).
- Name for screen readers: "Help videos" (one video: "Help video"); `aria-haspopup="dialog"`. It stands right after the title, so it needs no page name.
- No badge with a number, no movement, no dot of its own. The dot of a new feature stays left of it.

## D3. The list
`Sheet` with the title "Help videos for this page" (full height on a phone, a card on a computer, as every other list). Inside, in this order:
1. The line "The videos are in Hindi and open on YouTube."
2. One row for each video. The WHOLE row is one link (`target="_blank" rel="noopener noreferrer"`), at least 64 px high: triangle in a circle; the Hindi title (`lang="hi"`, 16 px, 700); the small line in the language of the panel (14 px); the length at the right ("2:33").
3. The line "Video not opening? Your Wi-Fi may block YouTube. Try mobile data."
4. The link "See all help videos" -> `/feedback/videos`. It closes the list, and Help and feedback opens AT its card, with the videos open. On Help and feedback itself the link is not shown.
One video also opens the list: the person sees what it is and how long it is before YouTube opens.
A tap on a video leaves the list open, so the person comes back to the same place. Another page, Escape and the cross close it, and the focus goes back to the button (the `Sheet` does that).

## D4. Where the links live, and the shape
New file `deploy/panel/panelVideos.js`. ONE ENTRY = ONE VIDEO, and it holds everything that people read about it, so a new video never needs a change in the panel's own code:
`{ key, pages: ['/members', ...], owner: false, hindi, line, hinglish, secs, url }`
- `pages[0]` is its home in the list of all videos. A pattern is an exact path, or `/members/:id`.
- `owner: true` = work that only the owner may do.
- `url: ''` or a bad link = the entry is left out.
Address: `GET /api/panel-videos` -> `{ "videos": [...] }`, no sign-in, `Cache-Control: no-store`, `X-Robots-Tag: noindex`, `X-Content-Type-Options: nosniff`, no CORS header (only the panel asks). GET and HEAD only, else 405.
`/api/videos` does not change by one letter: the member app on phones reads it.

## D5. How the panel asks
`apps/dashboard/src/crm/logic/pageVideos.ts` (pure rules + the ask):
- Asks when the panel opens. Asks again at a page change when the last answer is an hour old, or when there was no answer yet. Asks at once when the internet is back. There is NO timer, so the count of `test/crm/requestBudget.test.ts` (10 an hour from Today) stays as it is, and a panel that nobody uses asks nothing.
- Gives up after 20 seconds (nothing waits for it). `cache: 'no-store'`.
- No answer, an error, or a page instead of JSON: what was known stays; nothing known = no button. Nobody sees an error, and no page waits for it.
- Never asks in the demo gym (`useDemo`), and never on the sign-in page.
- Each entry is read with care: a wrong link (`videoUrlOk`), no title, or a wrong page list = that entry is left out, the others stay.
- `pageKey(path)` turns an address into its page. The same screen has many addresses:

| Address | Page |
| --- | --- |
| `/`, `/request/<id>` | `/` |
| `/members`, `/members/new`, `/members/f/<tile>`, `/members/find/<name>` | `/members` |
| `/members/app`, `/members/app/find/<name>` | `/members/app` |
| `/members/import` | `/members/import` |
| `/members/<id>` | `/members/:id` |
| `/money`, `/money/dues`, `/money/paid/...`, every other tab | `/money` |
| `/attendance`, `/attendance/risk` | `/attendance` |
| `/attendance/qr` | `/attendance/qr` |
| `/enquiries`, `/enquiries/new`, `/enquiries/find/<name>` | `/enquiries` |
| `/messages`, `/messages/<kind>` | `/messages` |
| `/messages/reminders`, `/messages/offer` | each its own |
| `/settings`, `/settings/app`, `/settings/data` (tabs of Settings) | `/settings` |
| `/settings/<part>` | `/settings/<part>` |
| all others | the first part of the address |

- `videosFor(path, role, videos)`: nothing when `canOpen(role, path)` is false; else the videos with `pageKey(path)` in `pages`, and (`!owner` or the role is owner), in file order.
- `/members/new` opens the form "Add member" at once, and the form covers the title. The form gets no button in this change: its video is one tap away after the form is closed. (A button inside a form could lose typed words.)
- Nothing is written on the device.

## D6. A new link, later
| Way | New link needs | Cost to build | Verdict |
| --- | --- | --- | --- |
| A. One entry in `panelVideos.js` | one line and a small panel deploy | none | **PICK** |
| B. A small table in our web database + a form in HQ | nothing, he types it in HQ | about a day, a live change of the database, a new form with its own checks | not now |
| C. A setting in the Cloudflare page | a click there | small | No: each deploy wipes it (`wrangler.jsonc` says so) |
| D. A YouTube playlist for each page | nothing | small | No: we could not show titles, lengths or who may do the job |
Why A: 10 videos are up, and 16 are still to come (YouTube takes 10 new ones a day from us). Two or three small deploys bring them all, and the panel has a deploy nearly every evening. After that, links change a few times a year. The answer of the server has the shape that B would give, so B can come later without a change in the panel.

## D7. Unlisted
Unlisted means: not in the search of YouTube and not on our channel, but everybody with the link can watch. Our code is public on GitHub, so a person who reads our code can find the links. This is the same for the two member videos today. The videos show only a made-up gym, so there is no harm. They must never hold anything secret. The plan, the tests and the pictures use made-up links.

The link holds nothing about the gym or the person, and YouTube is not told which page they came from (`noreferrer`). MettleUp keeps nothing about a tap. `docs/legal/data-flows.json` has its line.

## D8. Slow net, YouTube blocked, no internet
| State | What the person sees |
| --- | --- |
| Slow net | The page opens as always. The button comes when the answer comes, up to 20 seconds later; if not, the next page change asks again |
| No internet when the panel opened | No button. It comes when the internet is back |
| Internet lost later | The button stays. The list says first: "You are offline. Connect to the internet to watch a video." |
| YouTube blocked | We cannot know it. The new tab shows the error of the browser. The line under the list says what to do |
| A video was deleted on YouTube | YouTube says so. We take the entry out |

## D9. "Help and feedback"
Under the card "Hindi videos for new members" comes a card "Help videos for the admin app". It shows one line and the button "Show all {n} videos". A tap opens the rows under it. With 3 videos or fewer the rows show at once, with no button. Each video stands once, under its first page. Only videos that this person may see. No video = no card.
The name over each group is in the card's own list, drawn through `t()`, because the menu's names live inside `Routes`: `/` Today, `/members` Members, `/members/:id` One member's page ("Ek member ka page"), `/attendance` Visits, `/money` Money, `/enquiries` Enquiries, `/plans` Plans, `/messages` Messages & offers, `/messages/reminders` Automatic reminders, `/messages/offer` Workout offer, `/expenses` Expenses. Build, 1 Jan 2027: all other pages that have a film got their menu name too (`PAGE_NAMES` in `logic/pageVideos.ts`), and `/members/import` stands under Members. A page that is not in this list: the group "More" ("Aur"). Words that are in `hinglish.ts` already keep their Hinglish.

## D10. Words (English | Hinglish)
| Place | English | Hinglish |
| --- | --- | --- |
| Button | Help videos | Help videos |
| List title | Help videos for this page | Is page ke help videos |
| Line 1 | The videos are in Hindi and open on YouTube. | Videos Hindi mein hain aur YouTube par khulte hain. |
| No internet | You are offline. Connect to the internet to watch a video. | Internet nahi hai. Video dekhne ke liye internet on karo. |
| Does not open | Video not opening? Your Wi-Fi may block YouTube. Try mobile data. | Video nahi khul raha? Ho sakta hai aapka Wi-Fi YouTube block karta hai. Mobile data try karo. |
| One video: button, title, line 1 | Help video / Help video for this page / The video is in Hindi and opens on YouTube. | Help video / Is page ka help video / Video Hindi mein hai aur YouTube par khulta hai. |
| Link | See all help videos | Saare help videos dekho |
| Card title | Help videos for the admin app | Admin app ke help videos |
| Card line | Short Hindi videos show you how to use the pages. | Chhote Hindi videos dikhate hain ki pages kaise use karein. |
| Card button | Show all {n} videos / Hide the videos | Saare {n} videos dikhao / Videos hide karo |
| Row, screen reader | Watch on YouTube: {line} | YouTube par dekho: {line} |
| Each video | `line` in `deploy/panel/panelVideos.js` | `hinglish` in the same file |
| What's new | New: many pages now have a short Hindi help video. Tap the play button beside the page title. All the videos are also in Help and feedback. | (What's new is in English only) |
The Hindi titles stand in D11.
A fresh reader read all 45 items on 1 Jan 2027: 30 good, 15 repaired (shop, bell, money, plans, enquiries, friend, pass, invite, reminders, look, paymettleup, the line about Wi-Fi, "hide", the news line, the help article).

## D11. The first videos and their pages
`deploy/panel/panelVideos.js` is the one list: 36 films, each with its pages, title, lines, length and "owner only". On 1 January 10 of them are on YouTube; the other 26 stand in the file with an empty link, so they are not in the answer. A new link = one address in that file. The links come from Marketing's list `D:/Apps/MettleUp-Reels/admin-tut/YOUTUBE.md`, by key.
Owner only: to freeze, to cancel, to change a plan, to send to all, to change reminders, to start an offer, expenses, growth, set up, timings, logo, staff sign-in, settings, pay MettleUp and the AI Assistant are the owner's work. money: the desk sees only Dues, so it gets the dues video. friend: the desk adds the friend and only the owner gives the days; the desk sees it.

## Impact map
| Touched part | Also used by | Still-works scenario | Proof |
| --- | --- | --- | --- |
| `PageHeader` | about 45 pages | still works: a page title with its buttons | whole set of browser tests; pictures of Today and Members before and after |
| `PageMarkContext` | dots of new features | still works: the dot of a new feature | the tests of the dots, one picture with both |
| `/api/videos` | member app, join page, Help and feedback | still works: the two member videos | `deploy/panel/helpVideos.test.mjs`, `help-videos-uat.spec.mjs`, not changed |
| Help and feedback | message box, questions | still works: asking for help | `feedback.spec.mjs`, not changed |
| Demo gym | the lock (`lockdown.ts`) | still works: the demo asks our server for nothing | no line "[demo] a request was refused" for this address, and no button (a count of calls would always be 0, because the lock stops them first) |
| The count of requests | `requestBudget.test.ts` | still works: a quiet panel | that test, not changed: no new timer |
| Pretend server of the browser tests | every browser test | no button unless a test sets videos | whole run |
| Hinglish list, What's new | every page | each key stands once | their guard tests |
| Help articles | the help pages | the article "Watch how a page works" | `helpArticles` tests |

## Source of truth
The links: `deploy/panel/panelVideos.js`. The panel keeps them only in memory.
