# A shared computer keeps no old member list and no last joiner (F555, R-1226)

## Owner summary

| Who | Today | After |
|---|---|---|
| A gym that began in one browser and then went online | The browser keeps the old member list and payments for ever, also after "Sign out" | From now on no copy is kept once the same records are online. Copies from before this change stay in the browser |
| A person who joins on a shared phone or computer | After the join, the tab still holds that person's name, number and gender in its memory. The page does not show them | The tab forgets them when the join is sent, and when the page ends (a member already, a closed gym, a link that does not work). The "done" page and the payment stay |
| An owner whose first gym was never put online, and who signs in to another gym in the same browser | The old records are put aside in this browser | The same: they are put aside, also when there are only enquiries, expenses or workout plans. They are the only copy, so nothing deletes them |

**Cost:** nothing. **Proven:** read in the code. How many gyms have such an old copy: not known; MettleUp had no live gym before 23 Dec 2026.
**It needs your yes for:** one gym panel deploy. No database change, no app release, no HQ deploy.

## Mentor view

Right problem, and small. The privacy notice says that signing out deletes the copy on the device, and here it does not.
The easy fix would delete every old copy. That is wrong: one kind of copy was never sent to the server, and it can hold payments.
My recommendation: delete the copy that is safe online, and keep the only copy.

## Out of scope

- Copies from before this change: they stay in the browser, because one can be the only copy of a gym that was never sent.
- A button "Join another person" for a desk tablet: a new control, so a row of its own (F557).
- A screen that shows the only copy or lets you download it. Nobody asked for it, and new gyms start online.
- The damaged copy that Settings offers for download (it can be the only copy).
- Payments that wait to be sent (R-947): not touched.
- The words of the privacy notice. They are true for each gym that goes online from now on. A copy from before this change stays in its
  browser, because it can be the only copy; the server had no live gym then, so we expect only test gyms.

## Removed or hidden

Nothing that users see.

## Gate

Lane: Full
Chat: a0ba3353-c77b-4dc1-82e6-4af4abebe935
Source: S3 and S4 of websites/check-web-and-data.md; FN-L4-panel-auth-data-03; ORDER.md point 6 for Websites; ANSWERS.md 23 Dec 18:16
Owner yes: "This message is my yes to plan, build and put into the main code every fix for the audit list, the launch problems (F480 to F483), the join problems (F474 to F479), the open data problems, and the other issues in START-HERE.md." (23 Dec 2026, 17:23 IST, chat a7b63c0c-b1e8-4e1f-a053-5ff39e1c7217)
No new design: no screen and no word changes
Preview: no: no change in the Android app
Critic review: done, 23 Dec 2026, 10 finds, each answered in review.md
