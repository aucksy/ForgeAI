# Design: help-videos-in-panel

All paths are under apps/dashboard unless named. The tables "Who sees what", "Other side" and "Impact map" stand in proposal.md and hold for the design too.

## D1. Where the data comes from

- Source of truth: `GET /api/videos` of the Worker that also serves the panel (Websites builds it). Answer: `{"join":"","workout":""}`. Each value is "" or one YouTube link. No sign-in; we send nothing.
- New PURE file `src/crm/logic/helpVideos.ts`:
  - `HELP_VIDEOS_URL = '/api/videos'`.
  - `interface HelpVideo { key: 'join' | 'workout'; url: string; hindi: string; line: string; message: string }`.
  - `helpVideosFrom(body: unknown): HelpVideo[]`: takes `join` first, then `workout`; keeps only a value that passes `videoUrlOk` of `./trainerVideos`. Anything else (null, a list, a number, a missing key, "") gives no row. It never throws.
  - `loadHelpVideos(fetchFn: typeof fetch = fetch): Promise<HelpVideo[] | null>`: `null` = no answer (no internet, not 200, not JSON); then `console.warn('[help] the videos were not loaded', e)`. An answer without links gives `[]`.
  - `videoShareHref(v: HelpVideo): string` = `whatsAppHref(v.message + '\n' + v.url)` of `src/crm/shop/invite.ts` (no number: WhatsApp asks who gets it).
- The page asks once when it opens. When there was no answer, it asks again when the browser says "online". A card that shows stays when a later ask fails. That second ask serves a gym kept in one browser: for an online gym the whole page goes away without internet, as today, and asks anew when it comes back. No timer, no copy in the browser: without internet neither YouTube nor WhatsApp helps.
- No loading text: the card is extra help. It comes in under the box, so the message box does not move.

## D2. The words (final)

| Key | Panel English | Panel Hinglish |
| --- | --- | --- |
| Title | Hindi videos for new members | Naye members ke liye Hindi videos |
| Line | Watch a video yourself, or send it to a member who needs help. | Video khud dekho, ya us member ko bhejo jise madad chahiye. |
| Title, one video | Hindi video for new members | Naye members ke liye Hindi video |
| Line, one video | Watch the video yourself, or send it to a member who needs help. | Video khud dekho, ya us member ko bhejo jise madad chahiye. |
| join, big line (the same in both) | ऐप में जिम कैसे जॉइन करें | ऐप में जिम कैसे जॉइन करें |
| join, small line | How to join the gym in the app | App mein gym kaise join karein |
| workout, big line (the same in both) | ऐप में पहला वर्कआउट कैसे शुरू करें | ऐप में पहला वर्कआउट कैसे शुरू करें |
| workout, small line | How to start the first workout | Pehla workout kaise shuru karein |
| Button 1 | Watch on YouTube | YouTube par dekho |
| Button 2 | Send to a member on WhatsApp | Member ko WhatsApp par bhejo |

WhatsApp message (always Hindi, because the video is in Hindi), then a new line, then the link:
- join: `MettleUp ऐप में अपना जिम कैसे जॉइन करें? इस हिंदी वीडियो में देखें:`
- workout: `MettleUp ऐप में पहला वर्कआउट कैसे शुरू करें? इस हिंदी वीडियो में देखें:`

What's new, waiting entry `pending-hindi-videos`: `Help and feedback now has short Hindi videos for new members. Watch one yourself, or send it to a member on WhatsApp.` Button: "Open Help and feedback" → /feedback. If only the joining video is ready on that day: `Help and feedback now has a short Hindi video that shows new members how to join the gym in the app. Watch it yourself, or send it to a member on WhatsApp.`

Names for a screen reader: "Watch on YouTube: How to join the gym in the app" and "Send to a member on WhatsApp: How to join the gym in the app" (the same for the workout), in the panel's language.

## D3. The card

- New file `src/crm/ui/HelpVideosCard.tsx`; `Feedback.tsx` shows `<HelpVideosCard />` after the first Card and before `YourQuestions`. For every role.
- `<section data-testid="help-videos" aria-labelledby="help-videos-title" style={{ marginTop: space.lg }}>` around a `<Card>` (Card itself drops a test name); h2 with that id, in the look of "Your questions" (display font, 18). Then the line (15, inkSecondary).
- One block per video: top border as in "Your questions", padding space.md. Big line: `lang="hi"`, 16, weight 700, ink. Small line: 14, inkSecondary. Then the two links: one under the other at full width on a phone, side by side on a computer (grid, auto-fit, at least 230 wide), gap space.sm.
- Both buttons are `<a target="_blank" rel="noopener noreferrer">`, at least 44 high, round border (`borderStrong`), text 14 bold ink. "Watch ..." has a play sign and "Send ..." the WhatsApp drawing (`Icon`, 18). No second filled button: "Send" of the message box stays the one main button.
- Test names: `help-video-watch-join`, `help-video-send-join`, `help-video-watch-workout`, `help-video-send-workout`.
- Android and iPhone: the same web page. On a phone the link opens the YouTube or WhatsApp app when it is there, else the browser.

## D4. States

| State | What shows |
| --- | --- |
| Both links | Two rows |
| One link | One row |
| No link, a link that is not YouTube, 404, 500, a page instead of JSON | No card, no empty space, no error text |
| Online gym, no internet | The page says "Help and feedback needs the internet", as today; when the internet is back, the page and the card come |
| Gym kept in one browser, no internet at first | The page without the card; the card comes when the internet is back |
| Gym kept in one browser, internet goes away while the card shows | The card stays; YouTube or WhatsApp says that there is no internet |
