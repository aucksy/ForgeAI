# Mail to contact@mettleup.fit stands in HQ at once (F601, R-1196, P2)

## Owner summary

**What is wrong:** people write to contact@mettleup.fit. Cloudflare passes each email on to your Gmail. Gmail often says "not now", and then the sender's own
mail server must try again. In the 7 days before 24 Dec 2026, 2 of 2 emails came late, one after 19 hours.

**What we do:** a small program of its own takes each email, writes it down for HQ, and passes it on to Gmail as today.

| Person | Before | After |
|---|---|---|
| Anyone who writes to us | Their email can wait for hours | No change for them. You can read it within a minute |
| You, with HQ open | Nothing | "Answer 1 email to contact@mettleup.fit" in "Needs you", with the sound and the pop-up |
| You, with HQ closed | Nothing, until Gmail takes it | The email of HQ names it. It goes to the same Gmail, so it can be late too |
| You, on the card | - | Who wrote, the subject and the words. "Answer" opens your mail program. Then "Done", "Not real" or "Delete" |

**Who sees what:** only you see these emails, in HQ. Members, gyms and staff see nothing new.
**The other side:** the sender gets your answer from your own mail program, as today. HQ never answers by itself.
**"Sender not proven"** stands on each card where Cloudflare could not prove the sender. Such an email can still ring: many small businesses have no proof set up.
Emails that failed the check, and emails of robots, stand in HQ without a ring.
**Attached files** and very long texts are only in the Gmail copy.
**How long:** 1 year, the same as feedback. Robots: 30 days. "Not real": 30 days after you tap it. The privacy page will say so.
**One more change:** when an owner cannot sign in and asks for a call, the email of HQ no longer waits for the one-an-hour limit.

**My view:** build it, but after more urgent work. Few emails come, but the website names this address for refunds, complaints and deleting data.

**Questions for you:**
1. May I first send four made-up emails from your personal Gmail to a new test address, hq-check@mettleup.fit? Yes: we see what a sender gets when Gmail says "not now", before a
   real email depends on it. No: we cannot go on safely. My pick: yes. The test address goes away after it.
2. When that test is good, may I change the one Cloudflare rule for contact@mettleup.fit, so that emails go through the new program, and send one made-up email there? Yes: emails show in HQ at once.
   No: all stays as today, late emails too. My pick: yes. Changing that one rule back undoes it in a minute.

## Mentor view

- **Right problem?** Yes. Cloudflare keeps no copy: when Gmail refuses, only the sender's server can try again. The wait is out of our hands.
- **How many need it?** Few: 2 emails in 7 days. But these can be refunds, complaints and requests to delete data.
- **Is "Ask MettleUp to call me" enough?** For a locked-out owner yes, and it stays the first way. All others read this address on the website, in the legal pages and in the apps.
- **A second mailbox?** One Cloudflare rule has one target, so two targets need a small program anyway. A second mailbox is a new account and does not ring in HQ.
- **Recommendation:** build this small size. If the live test shows that senders would get "not delivered" (task 5.3), stop and keep today's rule.

## Later (not in this change)

Names of attached files on the card. The phone alert of HQ (R-1238). Sending from HQ. Search and folders. An AI that sorts. Why Gmail refuses.

## Agreed-behaviour lock

- Manager, 24 Dec 2026: at once under "Needs you"; the Gmail copy goes on; a limit against floods; no attached files; a clear time to keep, in the privacy page; the live rule and each
  deploy need the owner's own yes; an own small Worker; headers first, then Gmail, then the text; the way back is one rule.
- F565 (R-1233): the email of HQ holds counts only, at most one an hour, none from 10 pm to 8 am. Kept, except: a request for a call skips the hour (manager, 24 Dec 2026).
- R-1194: "Call 1 person who cannot sign in" stays the first line. Kept.
- 8 Nov 2026: the red number counts only what the owner must do. So robots and failed senders are not counted.

## Roles and surfaces

HQ (the owner), the public website (privacy page, English and Hindi), a new small server program. No change for member, gym owner, staff or trainer screens.
The member app changes only the date of its terms, when the privacy page gets its next date.

## Removed or hidden

Nothing.

## Gate

Lane: Full
Chat: 11d67284-c9be-4198-8f6c-df36abea49a8
Source: my find
Critic review: a fresh critic, 24 Dec 2026, 17 finds (11 block, 6 note), each answered in review.md; a fresh code review the same day, 7 finds, all repaired
No new design: one line and one card in the look of "Asks for a call"; real pictures of the build before the deploy
Preview: no: HQ, a server program and the privacy page only, no change of a screen in the Android app
