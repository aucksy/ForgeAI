# Design

## D1. One place, not 45 pages
`PageHeader` (`apps/dashboard/src/crm/ui/kit.tsx`) draws the title of every page. It already takes a mark from `PageMarkContext`. A second context, `PageHelpContext` (ReactNode, default null), is drawn right after the mark, outside the h1, so the name of the page stays the name of the page. A new `PageVideosProvider` (`apps/dashboard/src/crm/ui/PageVideos.tsx`) stands in `CrmApp.tsx` around `AppShell`, inside `NewDotsProvider`. It knows the path, the role and the links, and gives the button or null. The list (a `Sheet`) is drawn by the provider, once, not by the title bar.

## D2. The look
- Round button: 32 px circle, `accentSoft` fill, 1 px accent border, a plain filled triangle (16 px) in the accent colour. The touch area is 44 x 44.
- Computer wider than 1100 px: a pill of the same colours, 32 px high, triangle + "Help videos", 13 px, weight 700. From 861 to 1100 px: the round button, because the title bar needs the room for its own buttons. Touch area 44 high.
- The touch area must not make the title bar higher: the button has a vertical margin of -8 px. So nothing moves when the button comes. One exception, accepted: on the page of ONE member with a long name on a phone, the name may take a second line. It happens at most once for each opening of the panel, because the answer is known after that.
- On Today (phone) the date stays at the right end of the same line.
- Name for screen readers: "Help videos"; `aria-haspopup="dialog"`. It stands right after the title, so it needs no page name.
- No badge with a number, no movement, no dot of its own. The dot of a new feature stays left of it.

## D3. The list
`Sheet` with the title "Help videos for this page" (full height on a phone, a card on a computer, as every other list). Inside, in this order:
1. The line "The videos are in Hindi and open on YouTube."
2. One row for each video. The WHOLE row is one link (`target="_blank" rel="noopener noreferrer"`), at least 64 px high: triangle in a circle; the Hindi title (`lang="hi"`, 16 px, 700); the small line in the language of the panel (14 px); the length at the right ("2:33").
3. The line "Video not opening? Your Wi-Fi may block YouTube. Try mobile data."
4. The link "See all help videos" -> `/feedback`. It closes the list. On `/feedback` itself it is not shown.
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
The name over each group is in the card's own list, drawn through `t()`, because the menu's names live inside `Routes`: `/` Today, `/members` Members, `/members/:id` One member's page ("Ek member ka page"), `/attendance` Visits, `/money` Money, `/enquiries` Enquiries, `/plans` Plans, `/messages` Messages & offers, `/messages/reminders` Automatic reminders, `/messages/offer` Workout offer, `/expenses` Expenses. A page that is not in this list: the group "More" ("Aur"). Words that are in `hinglish.ts` already keep their Hinglish.

## D10. Words (English | Hinglish)
| Place | English | Hinglish |
| --- | --- | --- |
| Button | Help videos | Help videos |
| List title | Help videos for this page | Is page ke help videos |
| Line 1 | The videos are in Hindi and open on YouTube. | Videos Hindi mein hain aur YouTube par khulte hain. |
| No internet | You are offline. Connect to the internet to watch a video. | Internet nahi hai. Video dekhne ke liye internet on karo. |
| Does not open | Video not opening? Your Wi-Fi may block YouTube. Try mobile data. | Video nahi khul raha? Aapke Wi-Fi par YouTube band ho sakta hai. Mobile data try karo. |
| Link | See all help videos | Saare help videos dekho |
| Card title | Help videos for the admin app | Admin app ke help videos |
| Card line | Short Hindi videos show you how to use the pages. | Chhote Hindi videos dikhate hain ki pages kaise use karein. |
| Card button | Show all {n} videos / Hide the videos | Saare {n} videos dikhao / Videos chhupao |
| Row, screen reader | Watch on YouTube: {line} | YouTube par dekho: {line} |
| addmember | Add a member, give a discount, or take only some of the money now | Naya member jodo, discount do, ya abhi thode paise lo |
| dues | Collect dues and renew a plan | Baaki fees lo aur plan renew karo |
| fixmember | Freeze a plan, or cancel a wrong receipt or plan | Plan freeze karo, ya galat receipt ya plan cancel karo |
| visits | Check members in by name or by QR | Members ka check-in, naam se ya QR se |
| money | See the money that came in, receipts and dues | Aaye hue paise, receipts aur baaki paise dekho |
| enquiries | Add an enquiry as a member | Enquiry wale ko member banao |
| plans | Make a plan and change its price | Plan banao aur uska daam badlo |
| today | What to look at first in the morning | Subah sabse pehle kya dekhein |
| messages | Send one message to all members | Saare members ko ek saath message bhejo |
| reminders | Automatic reminders for plans, dues and birthdays | Plan, baaki paise aur birthday ke automatic reminders |
| workoutoffer | Give free days to members who train often | Zyada aane wale members ko free days do |
| expenses | Write down expenses and see the profit | Kharcha likho aur munaafa dekho |
| What's new | Short Hindi videos show you how to use a page. Tap the play button beside the page title. | Chhote Hindi videos dikhate hain ki page kaise use karein. Page ke naam ke paas play button dabao. |
The Hindi titles stand in D11.
The second style check of these words is OWED. It runs before the live step.

## D11. The first videos and their pages
| key | pages | owner only | length | Hindi title |
| --- | --- | --- | --- | --- |
| today | `/` | no | 1:53 | सुबह जिम खोलकर सबसे पहले क्या देखें? Today पेज |
| addmember | `/members` | no | 2:33 | नया मेंबर कैसे जोड़ें? डिस्काउंट, आधे पैसे, हर केस |
| dues | `/members`, `/members/:id`, `/money` | no | 2:03 | बाकी पैसे कैसे लें, और प्लान कैसे रिन्यू करें? |
| fixmember | `/members/:id`, `/members` | yes | 2:02 | प्लान रोकना, ग़लत रसीद, ग़लत प्लान ठीक करना |
| visits | `/attendance` | no | 1:50 | मेंबर का चेक-इन: नाम से और QR से |
| money | `/money` | yes | 1:39 | जिम में कितने पैसे आए? गल्ला मिलाना, रसीद, बाकी |
| enquiries | `/enquiries` | no | 1:44 | पूछने वाले को मेंबर कैसे बनाएँ? |
| plans | `/plans` | yes | 1:19 | नया प्लान बनाना, और दाम बदलना |
| messages | `/messages` | yes | 1:34 | सारे मेंबर्स को एक साथ मैसेज कैसे भेजें? |
| reminders | `/messages/reminders`, `/messages` | yes | 1:20 | प्लान ख़त्म, पैसे बाकी, जन्मदिन: अपने आप रिमाइंडर |
| workoutoffer | `/messages/offer`, `/messages` | yes | 1:34 | ज़्यादा दिन आओ, मुफ़्त दिन पाओ: Workout offer |
| expenses | `/expenses` | yes | 1:09 | जिम ने इस महीने कितना कमाया? ख़र्चा और मुनाफ़ा |
The links: `D:/Apps/MettleUp-Reels/admin-tut/YOUTUBE.md`, block LINKS, by key (today and expenses go up on 2 January). An entry goes in only when its video is on YouTube. The other 14 videos (member messages, workout plans, diet plans, trainers, personal training, shop, set up, timings, growth, progress, friend, joining online, pass, look) get one entry each later, in the same form. Owner only: to freeze, to cancel, to change a plan, to send to all, to change reminders and to start an offer is the owner's work. money: the desk sees only Dues, so it gets the dues video.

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
