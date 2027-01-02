// Help articles for the AI help answers (Help and feedback box, member app and admin app).
// The AI answers ONLY from these, so every step, button name and screen name here was checked against
// the screen code on 4 Nov 2026 (admin app: the English words, the Hinglish comes from t()). Change a
// screen's words: change the article too. Never name a button that is not in the code.
// Member words: never "volume", "PR" or "session". No money promises, prices, dates or future features.
// The help library grows with the app (owner's HARD RULE, R-319 item 10): every screen file is listed
// in one article's `screens`, or in NO_HELP_SCREENS with a reason. Check: node scripts/ci/help_coverage.mjs
// Tests: node --test deploy/panel/helpArticles.test.mjs
// NOT RELEASED YET: an article with `unreleased: '<why>'` explains a screen that is built but switched off. The reason starts
// with 'off: ' (a feature that is switched off), 'app 0.87.0: ' (the app version that brings it) or 'db 0194: ' (the database
// part that brings it). R-1248: the test goes red when app.json reaches that version, or docs/release/live-db.json names
// that part as live, and the line is still there. A "not live yet" reason in NO_HELP_SCREENS starts the same way. It counts
// for the screen check (ALL_HELP_ARTICLES) but stays out of the live help (HELP_ARTICLES: the AI help answers and
// the help library) until its feature is switched on at release; then delete its `unreleased` line in that release.
// SWITCHED: an article with `onlyWhen: '<Worker switch>'` (switches.js) is in the live help only while that switch is
// "live" (helpArticlesFor(env)), so it appears with its feature, with no release. HELP_ARTICLES leaves it out.
// VIDEOS: the article with `onlyVideos` is in the live help only while a Hindi help video is ready (helpVideos.js, R-1334);
// helpArticlesFor writes the links of the ready videos after its text.

import { videosNow } from './helpVideos.js';

export const ALL_HELP_ARTICLES = [
  // ------------------------------------------------------------------ gym owners and front desk
  {
    id: 'today-page',
    who: 'owner',
    title: 'Use the Today page',
    text:
      'Today shows what to do. ' +
      '"Change buttons" sets the quick buttons of your gym. ' +
      // R-1182 (request-done-by-hand 4.1): the last two sentences are true from migration 0182 and the panel deploy after it.
      '"Requests from the app" lists members who asked to pause or renew their plan. Tap Approve or Decline. Each request says if it is a pause or a renewal, and who asks. Approve adds renewal fees to dues, paid at the desk. ' +
      'If you renewed the member on their page, the request closes by itself. If you gave the days of a pause by hand, Approve asks you first. ' +
      '"Stopped coming" lists members who stay away. Tap a closed row, like "Fees to collect", to open it. ' +
      'X removes a "Latest from your members" line. ' +
      '"Share on WhatsApp" sends "Last week at your gym".',
    screens: ['apps/dashboard/src/crm/ui/screens/Today.tsx'],
  },
  {
    // R-1202: its own article, so that it can wait for its deploy without hiding the settings article.
    id: 'admin-app-was-updated',
    who: 'owner',
    title: 'MettleUp was updated while the admin app was open',
    text: 'When we update MettleUp while the admin app is open, a line at the top says so. Save your work, then tap the button in that line.',
  },
  {
    // R-1202: the same, for the gym timings article.
    id: 'gym-timings-not-saved-yet',
    who: 'owner',
    title: 'Gym timings that are not saved yet',
    text: 'Until you save changed gym timings, members still see the old times.',
  },
  {
    // Two short rules in one article (R-1208), because their own pages have no words left: the pause rule (R-1201), and R-1201 part B (check-in-at-the-desk has all of its words).
    id: 'member-on-a-freeze',
    who: 'owner',
    title: 'A member on a freeze, and a pause on a day with no plan',
    text: 'A pause that starts on a day with no plan cannot be approved. A member on a freeze is not in the "Stopped coming" list until the freeze ends.',
  },
  {
    // R-526 (14 Nov 2026): the first steps of a new gym, out of Today into their own page.
    id: 'set-up-your-gym',
    who: 'owner',
    title: 'Set up a new gym (Set up your gym)',
    text:
      '"Set up your gym" lists the first steps for a new gym, like your plans, members and staff. ' +
      'Some steps tick themselves. For the others, tap "Mark done". ' +
      'While steps are left, it is under Today in the menu, with a green ring that fills (on a phone, on More). ' +
      'The step for joining online holds your join link, poster and how people pay. ' +
      'To move it down the menu, tap "Move this page to the bottom of the menu". When every step is done, it moves to "Your gym" at the bottom.',
    // R-950: the phone step (/setup/phone). R-1424: the location step (/setup/location) is told in check-in-by-location.
    screens: ['apps/dashboard/src/crm/ui/screens/LocationStep.tsx', 'apps/dashboard/src/crm/ui/screens/SetupGym.tsx', 'apps/dashboard/src/crm/ui/screens/OnlineJourney.tsx', 'apps/dashboard/src/crm/ui/screens/GymPhoneStep.tsx'],
  },
  {
    id: 'needs-you-alerts',
    who: 'owner',
    title: 'See what is waiting for you (Needs you)',
    text:
      'In the admin app, Today in the menu shows a red number when something waits for you: people who want to join or ask to be added, plan pause or renew requests, and new shop orders. Questions in the menu has its own number. ' +
      // R-1180 (F478, join-answer-fixes 3.6): a line opens its one request. The alert words moved to the next article.
      'At the top of Today, the "Needs you" card lists what waits. A tap on a line opens that person\'s request. If several people wait, it shows their list. ' +
      'For a person who asked the desk, the Add member form opens. Nothing is saved until you save it. ' +
      'The page title in the browser tab also shows the number.',
  },
  {
    // R-1180 (F482, supabase 0175): its own article, because one article holds at most 120 words. The panel deploy that
    // ships it runs right after migration 0175.
    id: 'alerts-when-someone-joins',
    who: 'owner',
    title: 'Alerts when someone joins',
    text:
      'To get a sound and a pop-up when something new arrives, tap "Turn on alerts" on the "Needs you" card at the top of Today and allow notifications. ' +
      'Alerts also come when the admin app is closed. ' +
      'When someone joins your gym in the MettleUp app, you get one alert, even if you chose "Once a day". If their phone number is on your member list, it comes within about 2 minutes. ' +
      'If it is not, the alert waits about 5 minutes, because they may still send you a request. Then you get only the alert for that request. ' +
      'If many people join in one hour, the alerts come together every 10 minutes.',
  },
  {
    // F658 (supabase 0230): ships with the panel deploy, right before 0230.
    id: 'alerts-stopped-coming',
    who: 'owner',
    title: 'Members who stopped coming (alert)',
    text:
      'When one more member stops coming, you get one alert between 10 am and 12 noon. It says how many members, never a name. ' +
      'Tap it to see who, then tap "Message". ' +
      'To change how often it comes, open Settings. Under "Members who stopped coming", pick every day, once a week or never. ' +
      'If your gym has few check-ins that week, or began check-ins less than 2 weeks ago, the alert waits.',
  },
  {
    // R-1200: the open page is quiet too after this tap. R-1315: the first sentence.
    id: 'alerts-on-shared-computer',
    who: 'owner',
    title: 'Alerts on a shared computer',
    text:
      'On a shared computer, alerts start again when the next person from your gym signs in. ' +
      'To make it quiet, open Settings and tap Turn off on this device.',
  },
  {
    // R-604 (owner, 16 Nov 2026, "yes alerts fix"): the bell as each person's to-do list (ui/BellInbox.tsx,
    // logic/alertInbox.ts, supabase 0098). The number: action items not done + news not read yet.
    id: 'bell-to-do-list',
    who: 'owner',
    title: 'The bell: what is waiting for you',
    text:
      'The bell at the top right lists what waits for you. Its number counts messages, questions and requests nobody handled, and unseen news. ' +
      'A message or request stays until someone handles it. News, like a new member or an online payment, stays until you tap it, or for 7 days. ' +
      'Tap a line to open its page. "See request" opens that person\'s request on Today. For a person who asked the desk, the Add member form opens. Nothing is saved until you save it. Tap a line\'s X to hide it. It still waits in its page. ' +
      '"History" keeps the last 7 days. A dot at "What\'s new" means an update. Each person has their own list.',
  },
  {
    // R-1235 (F569): "Pay MettleUp" is live since 7 Nov 2026 (0060) and had no help.
    id: 'pay-mettleup-plan',
    who: 'owner',
    title: 'How to pay MettleUp for your gym plan',
    text:
      'Open Settings, then "Pay MettleUp". 1. Pick your plan. 2. Pay by UPI or bank transfer to the details on that page. ' +
      '3. Send the reference number. The page shows "Waiting for confirmation", and then the date that your plan is paid until. ' +
      'If MettleUp could not confirm it, the page says why, and you can send it again. ' +
      'An extra branch pays half. Open each branch to pay for it.',
    screens: ['apps/dashboard/src/crm/ui/screens/PayMettleUp.tsx'],
  },
  {
    id: 'add-a-member',
    who: 'owner',
    title: 'Add a new member, or find one',
    text:
      'Open the admin app (app.mettleup.fit). ' +
      '1. Tap Members, then "+ Add member". ' +
      '2. Type their mobile number, then their name. ' +
      '3. Pick a plan, or tap "No plan now". On "Payment", type what they paid in "Received now". ' +
      '4. On "Check and save", tap "Change" to fix a part. Batch, email and more are under "More details". ' +
      '5. Tap the bottom button, such as "Add member and take ₹2,000". ' +
      // R-1317: when two people wait with one number, the server goes by the first name (migration 0212).
      'A number on your list asks if it is the same person. For a family with one number, tap "No, this is someone else", and write the first name as in their app. ' +
      'To find someone, type in "Search name or mobile number", or tap "Filter members", such as "Has dues".',
    screens: ['apps/dashboard/src/crm/ui/screens/Members.tsx'],
  },
  {
    // R-1244: words of openspec/changes/child-at-the-desk-and-join-record/design.md, part D.
    id: 'add-a-member-under-18',
    who: 'owner',
    title: 'How to add a member under 18',
    text:
      'In "Add member", open "More details" and type the date of birth. If they are under 18, ask a parent or guardian, then type the name in "Parent or guardian who agreed". ' +
      'Already on your list? Open their page, tap "Edit".',
  },
  {
    id: 'renew-or-take-payment',
    who: 'owner',
    title: 'Renew a membership or collect a payment',
    text:
      'To renew: 1. Open Members and tap the member. 2. Tap "Renew". 3. Pick the plan, type the full or part amount in "Received now", pick "Paid by", then tap "Confirm". ' +
      'A member with no plan shows "Sell membership" instead. ' +
      'To collect dues, open the member, tap "Collect payment", type the "Amount received", pick "Paid by", tap "Save payment". ' +
      'To see who owes money, open Money, then Dues. Never enter a payment twice to test it. ' +
      // R-1183 (offline-money-said 3.1): there is no article of its own on work without internet; this is where the desk looks.
      'If a payment taken without internet could not be saved, the member\'s page, Dues and "Collect payment" say so. The line shows only on the device that took the money. ' +
      // R-1363.
      'On a signed-out phone, the sign-in page says it: the owner signs in there.',
  },
  {
    id: 'online-payments',
    who: 'owner',
    title: 'Let members pay online (UPI QR or a payment link)',
    text:
      'UPI QR: add your gym’s UPI ID in Settings, Gym details. "Collect payment", "Renew" and shop orders then show "Show UPI QR" with the amount. The member scans it with any UPI app. When the money shows, tap "Save payment". ' +
      'Payment link: open Settings, then Payments. Paste the keys of your own Razorpay or Cashfree account and tap "Test and connect". "Collect payment" then shows "Make a payment link", and the receipt is made by itself. ' +
      'The money goes straight to your account; MettleUp takes no fee. "Test mode" means no real money moves yet. ' +
      'If a receipt could not be made, Today shows "Paid online, receipt not made".',
    screens: ['apps/dashboard/src/crm/pay/PaymentsScreen.tsx'],
  },
  {
    id: 'member-page-tools',
    who: 'owner',
    title: 'Other things you can do on a member\'s page',
    text:
      'Open Members and tap a member. On their page you can: ' +
      '1. Tap "Check in" to mark today\'s visit. ' +
      '2. Tap "Freeze / extra days" to add days for a break or a gift. Pick the reason, then tap "Add days" (owner only). ' +
      '3. "Member card" is an ID card with a QR code. ' +
      '4. "Share app link" sends the app link on WhatsApp. ' +
      '5. Under "Body measurements", tap "Add measurements" (weight and tape). ' +
      '6. If they use the app, under "Full workout history" tap "Request workout report", then "Download full history" once their phone sends it. ' +
      '7. Tap "Archive member" when they leave. "Restore member" brings them back.',
    screens: ['apps/dashboard/src/crm/ui/screens/MemberDetail.tsx', 'apps/dashboard/src/crm/ui/screens/MemberMeasurements.tsx'],
  },
  {
    id: 'money-and-receipts',
    who: 'owner',
    title: 'See payments, dues and receipts (Money)',
    text:
      'Open Money. ' +
      '"Collections" lists every payment. Pick the period, or search by receipt number, name or mobile. Tap "View receipt" on a payment, then "Send on WhatsApp" or "Print". The receipt shows the amount paid, what is still due on the plan, the plan name, its dates and the plan total. ' +
      '"Dues" shows "Who has dues" and for how long. Tap "Collect" to take a payment. Money for a plan that has not started shows apart until its first day, or its pay-by day. ' +
      '"Download Excel file" saves the list. ' +
      '"Cancel receipt" undoes a wrong payment and puts the amount back in dues. "Show cancelled receipts" lists them.',
    screens: ['apps/dashboard/src/crm/ui/screens/Money.tsx'],
  },
  {
    // F484 (openspec/changes/receipt-link-on-whatsapp). A short title and no new name in double quotes: HQ's rewrite
    // instructions carry every title and name, and must stay under 9,000 letters (deploy/hq/english.test.mjs).
    id: 'send-a-receipt',
    who: 'owner',
    title: 'Send a receipt',
    text:
      'Open the receipt and tap "Send on WhatsApp". The member gets a private link that opens this receipt on any phone or computer for 90 days. ' +
      'If money is due and your UPI ID is saved, they can pay from there. The link always shows what is paid and due now. ' +
      'If you sent it to a wrong number, correct the number on the member\'s page: the old link stops at once. ' +
      'Send receipts from a computer that only your gym uses, because the link stays in its browser history.',
    screens: ['apps/dashboard/src/crm/ui/screens/Receipt.tsx'],
  },
  {
    // F221 (openspec/changes/checkin-by-location). The names are the words of the card (apps/dashboard/src/crm/logic/checkinSpot.ts).
    id: 'check-in-by-location',
    who: 'owner',
    title: 'How check-in by location works',
    text:
      'A member who saves a workout at your gym is checked in automatically. At the first workout, the newest app asks for location. ' +
      'The Gym tab then has no check-in button. If the app does not find them, it offers a QR poster scan after the workout. ' +
      'Stand inside your gym with your phone. In Settings, under "Check-in by location" (or in "Set up your gym"), tap "Use this spot", then "Yes, save". ' +
      'The visit shows after the save, with a "Location" tag. An offer shows days by location only. ' +
      'A home next door can count: tap "Undo". ' +
      'A new spot reaches phones within 12 hours. It is for gyms with one branch for now. "Turn off" stops it.',
    onlyWhen: 'LOCATION_APP_OUT',
  },
  {
    id: 'check-in-at-the-desk',
    who: 'owner',
    title: 'Check a member in',
    text:
      'At the desk: 1. Tap Visits. 2. Under "Check someone in", type a name or the last 4 mobile digits. 3. Tap "Check in". ' +
      'Or open the member\'s page and tap "Check in". ' +
      'Members check themselves in: 1. In Visits, tap "Check-in QR". 2. Tap "Print poster" or "Download picture" and put it at the door. ' +
      'A member scans it. A phone without the app shows how to get it. The app finds them by the number in Members. ' +
      'App check-ins show in the register with an "App" tag. Two scans a day count once. ' +
      // R-1364.
      'The "Stopped coming" tab lists members who stay away. Days when nobody came, 3 or more in a row, usually do not count.',
    screens: ['apps/dashboard/src/crm/ui/screens/Attendance.tsx', 'apps/dashboard/src/crm/shop/CheckInQrScreen.tsx'],
  },
  {
    id: 'pass-members',
    who: 'owner',
    title: 'FITPASS, cultpass and other pass members',
    text:
      'A pass member pays FITPASS, cultpass or another pass company, not your gym. It pays your gym per visit. ' +
      'To add one: tap Members, then "+ Add member", tick "Comes with a pass" and tap their company (or "+ Other company"). For someone already listed: their page, "Edit", the same box. ' +
      'They have no plan and no dues, and are never on the renewal list. ' +
      'Each visit counts: tap "Pass visit" on their page, or they scan your check-in QR in the MettleUp app. ' +
      'Each month, open Visits, then "Pass visits": visits and people per company, to match the company’s payment. "Download Excel file" saves one line per visit.',
    screens: ['apps/dashboard/src/crm/ui/screens/PassVisits.tsx'],
  },
  {
    id: 'pass-company-change',
    who: 'owner',
    title: 'When a member’s pass company changes',
    text: 'Earlier visits stay with the old company. If it was picked by mistake, the owner ticks "Move" in "Edit". Older days added later are normal visits.',
  },
  {
    id: 'import-members-from-excel',
    who: 'owner',
    title: 'Bring in members from Excel or old gym software',
    text:
      '1. Tap Members, then "Import from Excel". ' +
      '2. Tap "Choose file" and pick a .xlsx, .xls or .csv file. "Download sample file" shows the layout. ' +
      'More sheets? Pick one under "Sheet". ' +
      '3. Under "Which column is which", check the columns. Name and mobile number are needed. ' +
      '4. Under "Check the list", see which rows will be added or have problems, and how much these members owe. If the page asks who has paid, pick the true answer. ' +
      '5. Tap the "Add ... members" button. ' +
      'Aadhaar and PAN numbers are never imported or put in the skipped-rows file. Wrong file? Tap "Undo this import" there.',
    screens: ['apps/dashboard/src/crm/ui/screens/ImportMembers.tsx'],
  },
  {
    id: 'plans-and-prices',
    who: 'owner',
    title: 'Add or change the plans you sell',
    text:
      '1. Open Plans (on a phone, under More). ' +
      '2. Tap "+ Add plan". ' +
      '3. Type the "Plan name", the "Duration" and the "Price (₹)". Add a "Joining fee (₹)" if you charge one. It is charged once, on a member\'s first plan. ' +
      '4. Tap "Save plan". Members see the price of plans for sale in the newest app. ' +
      'With no plans yet, "Use a starter price list" fills in a list you can change. ' +
      'To stop selling a plan, tap "Edit" and set "For sale?" to "Not for sale". ' +
      'A "PT plan" is for personal training, with a number of classes and an optional trainer.',
    screens: ['apps/dashboard/src/crm/ui/screens/Plans.tsx'],
  },
  {
    id: 'send-messages-to-members',
    who: 'owner',
    title: 'Send a message or offer to members',
    text:
      '1. Open "Messages & offers" (on a phone, under More). Only the owner can send from here. ' +
      '2. Under "Pick a message", choose a message and change the words if you want. ' +
      '3. Under "Who gets it", pick the group. ' +
      '4. To send in the app, tap "Send in the app", then "Yes, send". You can pick a day and time. ' +
      '5. For members without the app, tap "WhatsApp one by one". Your WhatsApp opens with the words typed in. ' +
      '"Sent in the app" shows sent and planned messages, with a WhatsApp button until 7 days after they go out. Automatic reminders are under Reminders. App limits: 10 messages a day; offers and events 1 a day, 3 a week.',
    screens: ['apps/dashboard/src/crm/ui/screens/Messages.tsx'],
  },
  {
    // R-1199 (member-told-right): true only with migration 0196 live, which goes before the panel deploy of this text.
    // An article of its own: the one above is near the limit of 120 words.
    id: 'who-was-messaged',
    who: 'owner',
    title: 'See who already messaged a member on WhatsApp',
    text:
      'A line like "Meena opened WhatsApp with “Plan ending” (today, 10:40 am)" shows who did it. ' +
      'It does not prove that the message was sent. ' +
      'From the 3rd message of a day in "Messages & offers", phones stay silent, but "Gym closed" always shows a pop-up.',
  },
  {
    // R-1438 (F687, app-first-messages): the buttons show only when the gym server has file 0242, which goes live after the panel.
    id: 'message-members-in-app',
    who: 'owner',
    unreleased: 'db 0242: the gym server sends these messages in the app from this file on (R-1438)',
    title: 'Message a list of members in the app, or one member',
    text:
      '1. Open Members and pick a list, such as "Has dues". ' +
      '2. Tap "Message all". ' +
      '3. Read the message. Under "Who gets it", tap a row for the names. ' +
      '4. Tap "Send to … in the app". The pop-up never shows a fee amount. ' +
      '5. Tap "WhatsApp the other …" for members the app does not reach. ' +
      'For one member, tap "Message" on their page. ' +
      'The front desk can send these. They do not count in your 10 messages a day, and always show a pop-up. ' +
      'A yellow note says when members already got 2 messages today. ' +
      'Each kind goes to a member once a day. ' +
      'A line like "Meena told them in the app" shows who sent it.',
  },
  {
    id: 'workout-offer-admin',
    who: 'owner',
    title: 'Reward members who train (Workout offer)',
    text:
      'A workout offer gives extra days to members who do a set number of workouts within some days of joining it. ' +
      '1. Open "Messages & offers" (on a phone, under More), then the "Workout offer" tab. ' +
      '2. Under "Start a workout offer", set "Workouts", "Within (days of joining)", "Reward (extra days)" and "Members can join until". ' +
      '3. Pick "Check-ins that count" and "How the days are given". ' +
      '4. Tap "Start offer". Members see it in the MettleUp app at once. ' +
      'The front desk sees "Workout offer" in its menu, to give the days members earned.',
  },
  {
    id: 'enquiries',
    who: 'owner',
    title: 'Keep track of people who asked about joining (Enquiries)',
    text:
      '1. Open Enquiries (on a phone, under More). ' +
      '2. Tap "+ Add enquiry", type the name and mobile number, then tap "Save enquiry". ' +
      'After you tap Call or WhatsApp, pick a day to call again. ' +
      'When they join, tap "Add as member". Not joining? Tap "Not interested". ' +
      'Requests from your join link or the member app have "Decline": pick a reason, add a note only your team sees, then send the kind WhatsApp message. Paid online? Give the money back first. "Reopen" undoes it. ' +
      '"Where enquiries came from" counts where people heard about your gym. ' +
      '"Number not confirmed" means the number was typed in, so check it when you call.',
    screens: ['apps/dashboard/src/crm/ui/screens/Enquiries.tsx'],
  },
  {
    id: 'bring-a-friend-admin',
    who: 'owner',
    title: 'Members bring a friend (free days for each friend who joins)',
    text:
      'Members can send a friend a link from the MettleUp app. The friend leaves a name and number, and it shows in Enquiries with "Referred by" and the member\'s name. ' +
      'To give free days: open Settings, then "Member app". Under "Bring a friend", type the days in "Free days for each friend who joins" and tap "Save free days". Leave it empty to give none. ' +
      'When the friend joins, tap "Add as member". A "Thank" page opens: tap "Give" to add the days to the member\'s plan, or "Not now" to do it later from the enquiry. Only the owner can give them.',
    screens: ['apps/dashboard/src/crm/ui/screens/BringAFriend.tsx'],
  },
  {
    id: 'join-online-admin',
    who: 'owner',
    title: 'New people join online, on a phone or a computer ("Your gym’s join link")',
    text:
      'New people can ask to become members with no app. Open Settings, then "Invite members", and under "Your gym’s join link" tap "Send join link on WhatsApp", copy the link, or download the join poster. ' +
      'They type their name, verify their number with WhatsApp, pick a plan and a start day. They pay at the desk. ' +
      'The request shows on Today under "Joined online". When they come in, tap "Make member": one form opens with their details and plan. Type what they paid and tap "Approve and make member". Or "Call later" or "Decline". Already added by hand? Tap "Close the request".',
  },
  {
    // R-1082 (1b desk-adds-missing-member, F425): the "Members not on your list" card on Today (DeskAskCard.tsx).
    id: 'member-not-on-your-list',
    who: 'owner',
    title: 'A member says their number is not on your list',
    text:
      'A member whose number is not on your list can tap "Ask the desk to add me". ' +
      'Their name and verified number show on Today under "Members not on your list", and the bell tells you. ' +
      '"Add as member" opens the Add member form, filled in. Pick their plan and save. ' +
      'If someone with the same name has another number, the owner may see "Update number on this record". Tap it, then "Change number". ' +
      'If it is on an old record, tap "Open record" and sell a plan there. ' +
      'The member\'s app then shows their membership. ' +
      '"Close as not a member", then "Close request", closes it, and their app says you could not find their membership.',
  },
  {
    id: 'join-pay-online-admin',
    // R-555: shown with its feature (the Worker's JOIN_PAY switch), held off until the owner's payment sweep passes.
    onlyWhen: 'JOIN_PAY',
    who: 'owner',
    title: 'Let new people pay online when they join',
    text:
      'Open Settings, then Payments. With a UPI ID or a payment company added, two switches show: "Take payments in the member app" and "Take payments when people join online". Both start on. ' +
      'People who join with your link can then pay straight to your account. ' +
      'On Today, "Joined online" says "Paid online". Check the details, then tap "Approve and make member". ' +
      'A payment to your UPI ID says "Check your bank before approving". ' +
      'An unfinished payment says "Not paid": they pay at the desk and you tap "Make member". ' +
      '"We could not check"? Look at the payment on their phone first. ' +
      'Member app switch off: they see what they owe, with no Pay button.',
  },
  {
    id: 'ai-assistant',
    who: 'owner',
    title: 'Ask the AI Assistant, or give it a task',
    text:
      'Only the gym owner sees the AI Assistant. Tap "AI Assistant" at the bottom right, or open it from the menu. ' +
      'Type and tap the arrow, or tap the microphone and speak in Hindi or English. ' +
      'Questions, like "Who has not paid?", are free. ' +
      'A task, like a message or a payment, becomes a card. Nothing is sent or saved until you tap its button, which shows the credits it uses. ' +
      'It can also write a workout plan for a member from your gym\'s exercises. Writing it is free. ' +
      'The plan opens in Workout plans for you to change. Saving it uses 3 credits. ' +
      'It cannot write diet plans yet. ' +
      'Your credits show at the top.',
    screens: ['apps/dashboard/src/crm/ui/screens/Assistant.tsx'],
  },
  {
    id: 'plus-lock-admin',
    who: 'owner',
    title: 'Free MettleUp Plus for your members, and when it ends',
    text:
      'While their plan is active, your members get every paid feature of the MettleUp app free: the watch app, older charts, suggested weights, calculators, and more than 4 routines and 7 own exercises. ' +
      'To choose what happens when it ends, open Settings, then "Member app". Under "Free MettleUp Plus for your members", tick or untick "Lock the paid features when a member’s plan ends" and tap "Save". ' +
      'Ticked (the start setting): the features stay 7 more days, then lock until the member renews. Unticked: they stay. ' +
      'Members never lose their workouts or history. On iPhone, every feature stays open. Only the owner sees and changes this.',
    screens: ['apps/dashboard/src/crm/ui/screens/PlusLock.tsx'],
  },
  {
    id: 'expenses-and-profit',
    who: 'owner',
    title: 'Note money going out and see profit (Expenses)',
    text:
      'Expenses is money going out, like rent. The front desk does not see this page. ' +
      '1. Open Expenses (on a phone, under More). ' +
      '2. Tap "+ Add expense". ' +
      '3. Fill in "What for", "Amount" and "Date". A note is optional. ' +
      '4. Tap "Save expense". ' +
      'The page shows what was collected, what went out and the "Profit" for the month, with "By category" below. Use the arrows at the top to see another month.',
    screens: ['apps/dashboard/src/crm/ui/screens/Expenses.tsx'],
  },
  {
    id: 'workout-plans-for-members',
    who: 'owner',
    title: 'Send members a workout plan or a workout of the day',
    text:
      'Workout plans are routines your gym sends to members\' MettleUp app. ' +
      '1. Open Workout plans (on a phone, under More). ' +
      '2. Tap "+ New plan", then "Start from a ready plan" or "Start empty". ' +
      '3. Name the plan. For each day, search under "Add an exercise" and tap the exercise, then set reps and rest. "+ Add day" adds a day. ' +
      '4. Tap "Save plan". ' +
      '5. Tap "Send" and pick the members. Members see it in the app after one check-in at the gym. ' +
      'For one workout for everyone, use "Workout of the day" on the same page: tap "Set today’s workout", then "Save workout".',
    screens: ['apps/dashboard/src/crm/ui/screens/WorkoutPlans.tsx', 'apps/dashboard/src/crm/ui/screens/WorkoutOfTheDay.tsx'],
  },
  {
    id: 'diet-plans-for-members',
    who: 'owner',
    title: 'Send members a diet plan',
    text:
      '1. Open Diet plans (on a phone, under More). ' +
      '2. Tap "+ New plan", then "Start from a sample" or "Start empty". ' +
      '3. Type the "Plan name". Tap "+ Add a meal" for each meal: its time and the food, one per line. Calories, protein and notes are optional. ' +
      '4. Tap "Save plan". ' +
      '5. Tap "Send" and choose who gets it. ' +
      'Members see it in the Gym tab of the MettleUp app, under "Diet plan". "Stop sending" takes a plan back. Changes in 30 minutes go in one pop-up.',
    screens: ['apps/dashboard/src/crm/ui/screens/DietPlans.tsx'],
  },
  {
    id: 'trainers-and-personal-training',
    who: 'owner',
    title: 'Trainer pages and personal-training bookings',
    text:
      'Open Trainers (on a phone, under More). Each person ticked "Trainer" in Staff & sign-in has a card. ' +
      '"Open page" shows their hours and members with classes left. "Edit page" adds a photo, what they teach and their hours. ' +
      'To book: under "Personal training this week", pick the day, tap "Free" next to the time, pick the member and tap "Book". ' +
      'A member needs classes left, and the time must be free. Outside working hours, tap "Book anyway". ' +
      'Tap a booking to cancel it. A booking uses no class. ' +
      'After you book or cancel, a message for the member opens. Tap "Send on WhatsApp", or "Done". Nothing is sent by itself.',
    screens: ['apps/dashboard/src/crm/ui/screens/Trainers.tsx'],
  },
  {
    id: 'my-members-trainers',
    who: 'owner',
    title: 'See your members\' workout progress (Training progress)',
    text:
      'Training progress shows each member who shares workouts, and their trainer. ' +
      '1. Open "Training progress" (on a phone, under More). ' +
      '2. Members who need you come first: "Asked for help", then "No workout for" some days. ' +
      '3. Each card shows workouts per week for 12 weeks. Tap "See full progress" for more. ' +
      '4. Tap "Send: Well done" or "Send: How’s it going?" to write to them in their app (2 a day do not count in your 10). ' +
      'Workouts show only while "Share my workouts with my trainers" is on in the member\'s app.',
    screens: ['apps/dashboard/src/crm/ui/screens/MyMembers.tsx'],
  },
  {
    id: 'answer-member-questions',
    who: 'owner',
    title: 'Answer members\' workout questions (Member questions)',
    text:
      'Members pick "A trainer" in "Message your gym" on the Gym tab. ' +
      'Only the person the member picked sees it; "Any trainer or the owner" questions go to every trainer and the owner. ' +
      '1. Open "Member questions" ("Members ke sawaal" in Hinglish; on a phone, under More). ' +
      '2. "Waiting for your reply" shows the longest wait first. ' +
      '3. Type in "Your reply" and tap "Send reply". ' +
      // F444 (iphone-gym-alerts): iPhones only from that date (tasks.md 5.9 takes the date out); shortened from the design line to fit 120 words.
      'Your reply pops up on their Android phone, and on iPhones with an app update after 12 January 2027, if they turned on "Messages from my gym" and allowed notifications. ' +
      'Only trainers (ticked in Staff & sign-in) and the owner can open Member questions.',
    screens: ['apps/dashboard/src/crm/ui/screens/Questions.tsx'],
  },
  {
    // F220 (15 Nov 2026): "Message your gym" is live (0069, 0087 applied 14 Nov; leads the 0.78.0 What's new). Checked
    // against logic/memberMessages.ts and ui/screens/MemberMessages.tsx; who reads what is the server's rule (0087).
    id: 'answer-member-messages',
    who: 'owner',
    title: 'Read and reply to member messages, feedback and complaints (Member messages)',
    text:
      'Members send a Question, Feedback or a Complaint from "Message your gym" on the Gym tab. ' +
      '1. Open "Member messages" ("Members ke messages" in Hinglish; on a phone, under More). ' +
      '2. Under "Waiting for a reply", type in "Your reply" and tap "Send reply". ' +
      '3. When settled, tap "Mark as done". If the member writes again, it waits for a reply again. ' +
      // F444 (iphone-gym-alerts): iPhones only from that date (tasks.md 5.9 takes the date out); shortened from the design line to fit 120 words.
      'Your reply pops up on their Android phone, and on iPhones with an app update after 12 January 2027, if they turned on "Messages from my gym" and allowed notifications. They can reply. ' +
      'Feedback without a name shows as "A member (name hidden)". You can still reply.',
    screens: ['apps/dashboard/src/crm/ui/screens/MemberMessages.tsx'],
  },
  {
    // F220: who reads each type is the server's rule (_talk_visible: 0069 + 0087, and 0096's recipient, all live).
    // R-600 (16 Nov 2026): the recipient rules (0096, live 15 Nov) and the "To: ..." line (memberMessages.ts talkToLine).
    id: 'member-messages-who-reads',
    who: 'owner',
    title: 'Who reads member questions, feedback and complaints, and how long messages are kept',
    text:
      'Members write from "Message your gym" in the MettleUp app. The owner reads every message. ' +
      'If a member\'s app asks "Who should read it?", a question goes to "Gym owner" or one trainer by name (only that trainer is alerted). ' +
      'Feedback and complaints go to "Gym owner" or "Gym admin" (owner and front desk). Trainers never see feedback or complaints. ' +
      'Each such message says who it went to, like "To: Gym owner". ' +
      'With no "To:" line: The front desk reads questions and feedback. Trainers read only questions. Only the owner reads complaints. ' +
      'Workout questions sent to "A trainer" go to "Member questions". ' +
      'Messages are deleted 180 days after the last one, or when the member leaves.',
  },
  {
    id: 'member-progress-card',
    who: 'owner',
    title: 'See a member\'s workout progress on their page',
    text:
      'Open Members and tap a member. The "Progress" card shows the owner and the member\'s own trainer: ' +
      'their workouts each week, a line of the strength score of each main exercise with its best set, and their recent workouts. The card explains the score. ' +
      'It shows only while the member has "Share my workouts with my trainers" switched on in their app. Body weight, photos and notes are never shared. ' +
      'A line like "No new best in 6 weeks" is only for staff: it suggests a good time to offer personal training. ' +
      'For every workout, use "Full workout history" on the same page.',
  },
  {
    id: 'challenges-and-leaderboard',
    who: 'owner',
    title: 'Run a challenge and see the leaderboard',
    text:
      'Set a goal, and members who reach it can win free days. Only the owner can start or change a challenge. Open Challenges (on a phone, under More) and tap "Turn on". "Change" picks its goal, days or free days. ' +
      'For your own, tap "New challenge", set "What counts", "First day", "How many days" and the goal, and tap "Start challenge". Members see it within 10 minutes. ' +
      'With "Visits", each day at your gym counts once. Gave the free days by hand? Tap "Mark as given". "Copy this list" copies names and results for WhatsApp, not phone numbers. ' +
      '"Kg lifted" counts the weight on the bar, dumbbells or machine. From app version 0.88.0, pull-ups and dips count only added weight.',
    screens: ['apps/dashboard/src/crm/ui/screens/Challenges.tsx'],
  },
  {
    // R-1402: true from 0239 and the panel deploy with the page on.
    id: 'gym-feed-owner',
    who: 'owner',
    title: 'The Gym feed: see and remove what members post',
    text:
      'Members who share see each other’s workouts in the MettleUp app. Each member turns it on under Gym, then Feed. Only members of your gym can see it. ' +
      'Open "Gym feed" (on a phone, under More). To remove a workout, tap the three dots, then "Remove from the feed". You can put it back within 30 days. ' +
      'Reports stand at the top. Please answer each one within 24 hours. MettleUp sees them too. ' +
      'Only the owner can tap "Stop this member", or switch the feed off for everyone. Switched off, the posts are kept for 30 days.',
    screens: ['apps/dashboard/src/crm/ui/screens/GymFeed.tsx'],
  },
  {
    // F673: true from 0236 and 0237 on.
    id: 'challenge-winners-and-free-days',
    who: 'owner',
    title: 'Check the winners of a challenge and give free days',
    text:
      'The list of winners is final at 12 noon on the day after the last day. The owner then gets an alert. Open Challenges. Under "Check the winners", tap "Give 7 free days" or "Skip" for each winner. ' +
      'If that member got days by hand before, the admin app asks you if these were the reward. ' +
      'A member who comes only with a pass (Fitpass, Cult) takes part, but gets no free days. ' +
      'Wrong numbers in a running challenge? Tap "Replace this challenge". The old one ends and the new one starts in one step. ' +
      'A challenge can start up to 21 days back. The workouts since that day count too.',
  },
  {
    id: 'shop-orders-and-products',
    who: 'owner',
    title: 'Handle shop orders and products',
    text:
      'Orders: new orders show up in a few seconds. 1. Get the item ready and tap "Mark ready". The member sees it in the app. 2. When they pay and collect it, tap "Collected (paid)". "Cancel order" puts the items back in stock. ' +
      'By mistake? The owner taps "Mark as not collected" within 7 days. ' +
      'Products: 1. Tap "+ Add product". 2. Type the name, category, price and stock. 3. Tap "Add product". ' +
      '"Hide from app" takes a product off the app without deleting it.',
    screens: ['apps/dashboard/src/crm/shop/ShopScreen.tsx'],
  },
  {
    id: 'invite-poster-and-gym-code',
    who: 'owner',
    title: 'Put up the join poster so members join in the app',
    text:
      '1. Tap the invite button at the bottom right. It opens "Invite members". ' +
      '2. Under "Front-desk QR poster", tap "Print poster", or "Download picture" for a print shop. ' +
      '3. To send the link, tap "Send on WhatsApp" or "Copy link". ' +
      'Members scan the poster, get the MettleUp app, and tap Join. ' +
      'An iPhone gets it from TestFlight, Apple\'s free app; after the install, they scan again. ' +
      'If a member cannot install the app, add them at the desk. ' +
      'Members can also type your gym code (on that page) in the app. ' +
      'To invite one member, open them in Members and tap "Share app link". ' +
      'The check-in poster is in Visits, under "Check-in QR".',
    screens: ['apps/dashboard/src/crm/shop/InviteScreen.tsx'],
  },
  {
    id: 'member-cannot-join',
    who: 'owner',
    title: 'A member cannot join your gym in the app',
    text:
      '1. Check the member app is on: tap More, then "Invite members". If it asks to turn the member app on first, only the owner can do it, with "Turn on the shop". ' +
      '2. Give the member the gym code shown there. It has 6 letters or numbers. "No gym has this code" means it was typed wrong. ' +
      '3. In the app, the member must type their name and tick the box saying they are 18 or older and agree to the terms, then tap "Join gym". ' +
      '4. The phone needs internet. ' +
      'For QR check-in, the member\'s mobile number must be in your Members list. Add or fix it, then they scan again.',
  },
  {
    id: 'gym-settings-admin',
    who: 'owner',
    title: 'Change your gym details and admin settings',
    text:
      'Open Settings (on a phone, under More). ' +
      '"Gym": Language (English or Hinglish), the card to install the admin app, then "Gym details" (name, phone, address, GSTIN, UPI ID) and "Save details". Below it you can add a branch. After its trial it needs its own plan. ' +
      '"Member app": your gym code, and links to branding, gym timings, challenges and busy machines. ' +
      '"Sign-in & data": "Staff & sign-in", "Download a backup" (your main records in Excel), "Your gym’s records" (how much is saved), "Clear offline copy" and "Delete our gym from MettleUp". ' +
      '"MettleUp access", on Help and feedback, lists what MettleUp looked at or changed.',
    screens: ['apps/dashboard/src/crm/ui/screens/Settings.tsx'],
  },
  {
    id: 'gym-timings-and-busy-machines',
    who: 'owner',
    title: 'Set gym timings and busy machines for members',
    text:
      'Gym timings tell members when you are open. 1. Open Gym timings (on a phone, under More). 2. Under "Start from", pick the times closest to yours, then change any day. "Copy Monday to Tue to Sat" saves typing. "+ Add evening time" adds a second time. 3. Add holidays with "+ Add a special day". 4. Tap "Save and show members". ' +
      'Busy machines tells members when a machine is usually busy. Open Settings, tap the "Member app" tab, then "Open busy machines". Switch on "Show busy machines to members", type how many of each you have, then tap "Save". ' +
      'Only the owner can change these.',
    screens: ['apps/dashboard/src/crm/ui/screens/GymTimings.tsx', 'apps/dashboard/src/crm/ui/screens/BusyMachines.tsx'],
  },
  {
    id: 'gym-web-page',
    // F207: in the live help only while gym web pages are open to visitors (GYM_PAGES, switches.js).
    onlyWhen: 'GYM_PAGES',
    who: 'owner',
    title: 'Make your free gym web page',
    text:
      'Your gym has a free page at join.mettleup.fit. Open "Your web page" (on a phone, under More). ' +
      'Check the page address, then add your area, a few lines about your gym, what your gym has, up to 6 photos and your Google Maps link. Fees, timings, logo and address come from their own screens. ' +
      '"See your page" shows it. To publish, tick "Show my page to visitors" and the box saying the fees, photos and words are your own, then tap "Save and publish". ' +
      'Once published, the address stays the same, and "Invite members" shares it as your gym’s one link. Questions from the page show in Enquiries. Only the owner can change the page.',
    screens: ['apps/dashboard/src/crm/ui/screens/WebPage.tsx'],
  },
  {
    id: 'branding-logo-colours',
    who: 'owner',
    title: 'Put your logo and colours in the member app (Branding)',
    text:
      'Only the owner can change it. Each branch has its own look. ' +
      '1. Open Branding (on a phone, under More). ' +
      '2. Tap "Upload logo" and pick your logo picture. ' +
      'If your logo sits on a plain white or coloured box, Branding offers to take the box off. You see both logos first. Pick one and tap "Upload this logo". ' +
      '3. Under "Colour", set "Your brand colour". ' +
      '4. Under "Headings", pick a heading style. ' +
      '5. Tap "Save". ' +
      'To go back, tap "Use MettleUp’s look". ' +
      'If the page says "Turn on the member app first", do that, then come back.',
    screens: ['apps/dashboard/src/crm/brand/BrandingScreen.tsx'],
  },
  {
    id: 'staff-and-sign-in',
    who: 'owner',
    title: 'Let staff sign in, and set your PIN',
    text:
      '1. Open More, then "Staff & sign-in". On a computer: Settings, the "Sign-in & data" tab, then "Staff & sign-in". ' +
      '2. Tap "Add a person". Type the name and mobile number, and pick "What can they do?": Owner or Staff. Staff can add members, collect fees and check people in. ' +
      '3. Tap "Make sign-in code", then "Copy the code" or "Send on WhatsApp". The code works once, for a few minutes. ' +
      'The same code lets you use a new phone. ' +
      '"Set my PIN" lets you sign in with your mobile number and a PIN. "Sign out other devices" signs you out elsewhere. ' +
      'New number or forgotten PIN? See "Change a staff mobile number" and "Forgot your PIN".',
    screens: ['apps/dashboard/src/crm/auth/PeopleScreen.tsx'],
  },
  {
    // R-653: split out of staff-and-sign-in (each article at most 120 words).
    id: 'change-staff-number',
    who: 'owner',
    title: 'Change a staff mobile number',
    text:
      'Open "Staff & sign-in" and tap "Change number" on the person’s row. Type the new number. They are signed out. ' +
      'To sign in again, they need a sign-in code: tap "Make sign-in code" and give it to them. ' +
      'For your own number, the new one starts working when you confirm it with "Forgot your PIN?" on the same phone or computer within 7 days. Until then, your current number still works. ' +
      'You cannot change another owner’s number. They change it themselves.',
  },
  {
    // R-653: split out of staff-and-sign-in (each article at most 120 words).
    id: 'forgot-pin',
    who: 'owner',
    title: 'Forgot your PIN',
    text:
      'On the sign-in screen, tap "Forgot your PIN?" and verify your number with WhatsApp. If your number is in more than one gym, pick the gym. ' +
      'On a phone or computer that is new for your login, the new PIN waits at least 24 hours. To start it now, tap "Yes, let it in" where you or an owner is signed in. ' +
      'It signs you out everywhere else. If you did not ask for it, tap "No, stop it". ' +
      'No WhatsApp, or nobody signed in for 90 days? Ask an owner of your gym for a sign-in code ("Staff & sign-in"). ' +
      'Not signed in anywhere? Tap "Can’t use WhatsApp? Other ways back in", then "Ask MettleUp to call me".',
  },
  {
    id: 'your-growth-report',
    who: 'owner',
    title: 'See if your gym is growing (Your growth)',
    text:
      'Your growth shows the gym month by month since it started on MettleUp. Only the owner sees it. ' +
      '1. Open "Your growth" (on a phone, under More). ' +
      '2. Read the "Summary", then "Month by month". ' +
      '3. To compare with before MettleUp, use "Add old records" to type your old numbers. ' +
      '4. Tap "Print or save as PDF" for a one-page report, or "Share this report". "Download Excel file" saves the numbers.',
  },

  // ------------------------------------------------------------------ members
  {
    id: 'join-your-gym',
    who: 'member',
    title: 'Join your gym in the app',
    text:
      'Sign in with "Continue with Google", or "Continue with Apple" on iPhone. ' +
      '1. Open the Gym tab. ' +
      '2. Tap "Verify with my phone number", "Scan the QR code at your gym" or "Type a gym code". ' +
      '3. Switch off "Additional benefits" if you do not want them. ' +
      '4. Tap "Join and verify with WhatsApp", send the message, then come back. Already verified? Tap the join button. ' +
      'If the app shows "Which gym do you train at?", tap "Scan the QR code at your gym" or "Type a gym code". ' +
      'Left before verifying? Tap "Verify with WhatsApp" in the Gym tab. ' +
      'Is your gym not on MettleUp yet? Tap "Recommend MettleUp to my gym".',
    screens: [
      'apps/mobile/src/app/(tabs)/shop.tsx',
      'apps/mobile/src/app/j/[code].tsx',
      'apps/mobile/src/app/c/[code].tsx',
      'apps/mobile/src/app/scan.tsx',
      'apps/mobile/src/app/connect-gym.tsx',
      'apps/mobile/src/app/verify-gym.tsx',
    ],
  },
  {
    // R-1082 (1b desk-adds-missing-member): F425 "Ask the desk to add me" and F445 the Workout tab after the verify.
    // Not in join-your-gym: that article is at the 120-word cap, and these lines are true from app 0.86.0.
    id: 'verify-or-ask-the-desk',
    who: 'member',
    title: 'After you verify your gym membership, or if your number is not on the list',
    text:
      'After you verify your gym membership, the app opens on the Workout tab. ' +
      'A note at the top says your membership is verified, with "See your membership". ' +
      'If you started from your gym\'s card on the Gym tab, you return there. ' +
      'Joined with the QR code or gym code, but not on the list? Tap "Ask the desk to add me" (newest app). ' +
      'We send your name and verified number to your gym. ' +
      'Until the desk replies, the Gym tab shows your request. Tap "Refresh" to see if the desk added you. ' +
      'Do you have two WhatsApp numbers? Send the message from the number you typed. ' +
      'If you are under 18, talk to the front desk instead.',
  },
  {
    id: 'my-membership',
    who: 'member',
    title: 'See your membership, pause or renew your plan',
    text:
      '1. Open the Gym tab, then "My gym". "My membership" shows your plan, its end date and the days left. ' +
      '2. For a break, tap "Pause my plan". Tap your first day away, then the last day, then "Send to the desk". ' +
      '3. To renew, tap "Renew my plan" and pick a plan. The newest app shows its price. Then tap "Send to the desk". You pay there. ' +
      'The desk confirms it. Changed your mind? Tap "Take back my request". If you do not see these buttons, ask the desk. ' +
      'On the same page, tap the open or closed line for Gym timings, or "Diet plan" for your trainer\'s plan.',
    screens: ['apps/mobile/src/app/shop/hours.tsx', 'apps/mobile/src/app/shop/diet.tsx'],
  },
  {
    id: 'bring-a-friend',
    who: 'member',
    title: 'Invite a friend to your gym',
    text:
      '1. Open the Gym tab, then "My gym". ' +
      '2. Under "Bring a friend", tap "Invite a friend" and pick WhatsApp or another app. ' +
      'Your friend opens the link, leaves a name and number, and the gym calls them. Only the gym sees their number. ' +
      '"Friends who joined" shows how many of your friends became members. If your gym gives free days for this, the card says how many. The gym adds them to your plan. ' +
      'If you do not see the card, your gym has not started it yet.',
  },
  {
    id: 'gym-reminders-and-messages',
    who: 'member',
    title: 'Workout reminders and messages from your gym',
    text:
      'Workout reminders on an Android phone: open Profile, tap Settings, then "Reminders". Switch on "Workout reminders", tap the days you want, and set the "Reminder time". ' +
      'If you joined a gym, the same page has "Reminders from my gym" (like your plan ending) and "Messages from my gym". Switch them off to stop those pop-ups. ' +
      'To read your gym\'s messages, open the Gym tab and tap the bell at the top right. A number on the bell means new messages.',
    screens: ['apps/mobile/src/app/settings/notifications.tsx', 'apps/mobile/src/app/shop/inbox.tsx'],
  },
  {
    // R-1208 (openspec/changes/checkin-by-location, design "Words"). The owner's article about it comes with the panel part.
    id: 'your-gym-visit-and-your-workout',
    who: 'member',
    title: 'Check in at your gym with your workout',
    text:
      'If your gym uses check-in by location, each workout you save at the gym also saves your visit, so "Check in" is gone from the Gym tab. Not logging a workout? Scan the QR poster with your phone\'s camera. ' +
      'No saved workout means no visit. ' +
      'Allow location when the app asks. Your gym sees only that you came, and when. ' +
      'To stop it, take the location away from MettleUp in your phone\'s settings.',
    onlyWhen: 'LOCATION_APP_OUT',
  },
  {
    id: 'gym-shop-order',
    who: 'member',
    title: 'Order from your gym\'s shop',
    text:
      'If your gym has a shop: ' +
      '1. Open the Gym tab, then "Shop". ' +
      '2. Tap a product, pick an option if it asks, then tap "Add to bag". ' +
      '3. Tap the bag at the top right, check it, then tap "Place order". ' +
      '4. You pay at the desk when you collect it. ' +
      'To see your orders, tap "My orders". It shows when an order is ready. To cancel one, tap "Cancel order".',
    screens: ['apps/mobile/src/app/shop/[id].tsx', 'apps/mobile/src/app/shop/bag.tsx', 'apps/mobile/src/app/shop/orders.tsx'],
  },
  {
    // F673: as the owner's article challenge-winners-and-free-days.
    id: 'how-a-gym-challenge-counts',
    who: 'member',
    title: 'How a gym challenge counts your workouts',
    text:
      'If your gym runs a challenge, you see it in the Gym tab, under "Ranking", with your count and the last day. ' +
      'Only workouts that reach your gym before 12 noon on the day after the last day count. So open the app with internet after your last workout. ' +
      'Did you reach the goal? Your gym then checks the winners and gives the reward. ' +
      'New phone? Sign in with the same account, or verify the same mobile number with WhatsApp, and your count stays. ' +
      'If you come with a pass (Fitpass, Cult), you can take part, but the free days are only for members with a gym membership.',
  },
  {
    id: 'gym-privacy-and-leaving',
    who: 'member',
    title: 'What your gym can see, the leaderboard, and leaving a gym',
    text:
      'In Profile, tap Settings, then "Your gym". "What my gym can see" lists what it sees, with these switches: "Show my name on my gym\'s leaderboard" (if off, others see "A member"), ' +
      '"Let my gym mates see my workouts" and "Share my workouts with my trainers". "Leave" leaves the gym. Your workouts stay on this phone. "Gym logo on my home screen" adds the gym\'s icon. ' +
      'The leaderboard is in the Gym tab, under "Ranking". "Kg lifted" counts the weight on the bar, dumbbells or machine. ' +
      'From app version 0.88.0, pull-ups and dips count only added weight. The totals in Profile also count body weight.',
    screens: [
      'apps/mobile/src/app/settings/gym-sees.tsx',
      'apps/mobile/src/app/settings/gym.tsx',
      'apps/mobile/src/app/shop/mate/[id].tsx',
    ],
  },
  {
    // R-1402: the Gym feed. The words of the buttons are those of apps/mobile/src/shop/feed/feedWords.ts.
    id: 'gym-feed-and-ranking',
    who: 'member',
    unreleased: 'app 0.90.0: the Gym feed comes with this app version (R-1402)',
    title: 'Feed and ranking: see what your gym mates train',
    text:
      'Open Gym, then "Feed", and turn on "Share my workouts with gym mates". Gym mates who also share then see your name, photo, profile and workouts, and you see theirs and the ranking. ' +
      'Gym mates see new workouts at 10:00 am, 3:00 pm and 10:00 pm. Your own number in the ranking goes up at once. ' +
      'The three dots on your post have "Hide from the Gym feed". Your workout stays in the app. On a gym mate\'s post, you can report the post or block the person. ' +
      'To stop, turn the switch off in "What my gym can see". ' +
      'Older versions of the app cannot turn this sharing off. Update the app, then turn it off in Settings.',
    screens: [
      'apps/mobile/src/app/shop/feed/index.tsx',
      'apps/mobile/src/app/shop/feed/person/[id].tsx',
      'apps/mobile/src/app/shop/feed/post/[id].tsx',
      'apps/mobile/src/app/shop/feed/ranking.tsx',
      'apps/mobile/src/app/shop/feed/settings.tsx',
      'apps/mobile/src/app/shop/feed/blocked.tsx',
    ],
  },
  {
    // R-630 slice B (29 Nov 2026): the "terms changed" sheet (app/terms-changed.tsx, shop/termsReask.ts). In the
    // released app; a member only asks about it after seeing it. Checked against termsTickRun.ts.
    id: 'terms-changed-ask-again',
    who: 'member',
    title: 'Why the app asks you to agree to the terms again',
    text:
      'If our terms changed since you agreed, and you are in a gym or signed in, the app shows "We\'ve updated our terms" when you open it. ' +
      '1. Tap "Learn more" to read what changed. "Terms" and "Privacy notice" open them in full. ' +
      '2. In a gym, choose your "Optional features". You stay in your gym even if you switch them off. ' +
      '3. Tick "I\'m 18 or older and agree to the Terms and Privacy notice" and tap "Continue". ' +
      'If you go back without agreeing, the app still works, and it asks again next time. ' +
      'Until you agree, the optional features are paused. Your gym still sees your name, check-ins, payments and leaderboard numbers.',
    screens: ['apps/mobile/src/app/terms-changed.tsx'],
  },
  {
    // F220 (15 Nov 2026): live since 0.78.0. Checked against shop/gymTalk.ts, shop/gymMessages.ts and GymTalkScreen.tsx.
    // R-600 (16 Nov 2026): "Who should read it?" (0096, live; the app that asks it is 0.79.0), so both ways are said.
    id: 'message-your-gym',
    who: 'member',
    title: 'Message your gym: a question, feedback or a complaint',
    text:
      'On the Gym tab, tap "Message your gym". ' +
      '1. If asked "Who is it for?", pick "The gym". ' +
      '2. Under "What is it about?", pick Question, Feedback or Complaint. ' +
      'If asked "Who should read it?", a question goes to "Gym owner" or a trainer. Feedback or complaints go to "Gym owner" or "Gym admin" (owner and front desk). Trainers never see feedback or a complaint. ' +
      'If not asked, the owner and front desk read feedback; only the owner reads a complaint. ' +
      '3. Type it and tap "Send message". Feedback can be sent with "Send without my name". ' +
      'Replies show under "Your messages", with "Write back" to answer. For alerts on Android, turn on "Messages from my gym" under Settings, Reminders.',
    screens: ['apps/mobile/src/app/shop/message.tsx'],
  },
  {
    id: 'ask-a-trainer',
    who: 'member',
    title: 'Ask your trainer or gym owner about your workout',
    text:
      'Open the Gym tab, tap "Message your gym", and pick "A trainer" under "Who is it for?". In older apps, tap "Ask about your workout". You need a running plan to ask a trainer. ' +
      '1. Under "Who should answer?" pick a trainer. Your own trainer is picked first. "Any trainer or the owner" sends it to every trainer and the owner. ' +
      '2. Type your question and tap "Send question". ' +
      '3. The reply shows on the same page. For a notification on Android, switch on "Messages from my gym" in Settings, then Reminders. ' +
      'You can have one question waiting at a time. To ask something else first, tap "Take back my question".',
    screens: ['apps/mobile/src/app/shop/ask.tsx'],
  },
  {
    id: 'log-a-workout',
    who: 'member',
    title: 'Log a workout and see your previous numbers',
    text:
      '1. Open the Workout tab. Tap the body parts you want to train, tap "Next", and then tap your exercises. Or tap "Start" on a routine (a saved list of exercises), or "Empty workout". ' +
      '2. Tap "Add exercise" to add more exercises. ' +
      '3. Type the weight and reps for each set, then tap the tick. ' +
      '4. When you are done, tap "Finish workout". If you did not start from a routine, tap "Save as routine and finish" to keep its exercises as a routine too, or "Just finish". ' +
      // R-1088: the F438 steps took this past the 120-word cap; the exercise History tip and the "Previous numbers"
      // setting moved out, as both are already in "exercises-and-your-own" and "more-workout-choices".
      'The PREVIOUS column shows what you did the time before.',
    screens: [
      'apps/mobile/src/app/(tabs)/workout.tsx',
      'apps/mobile/src/app/session/active.tsx',
      'apps/mobile/src/app/session/pick.tsx',
      'apps/mobile/src/app/session/add-exercise.tsx',
      'apps/mobile/src/app/session/finish.tsx',
    ],
  },
  {
    id: 'kg-to-beat-box',
    who: 'member',
    title: 'The kg to beat box on each exercise',
    text:
      'Each exercise has a box above its sets with your previous total (weight times reps) and your target for this workout. ' +
      'A bar shows what you have done, for example "410 kg done · 355 kg to go". ' +
      'When you finish every set and beat or match your previous total, it turns green: "Done 840 kg · Previous 720 kg". ' +
      'When the weight goes up, the target asks for fewer reps, so it can be lower than your previous total. ' +
      'After 6 weeks or more off, the box is hidden for the first workout back. ' +
      'For body-weight moves like push-ups it counts reps instead of kilos. ' +
      'Tap the box to see the suggested weight and why.',
  },
  {
    id: 'routines',
    who: 'member',
    title: 'Make, edit and start a routine',
    text:
      '1. Open the Workout tab and tap "New routine". ' +
      '2. Type a name, tap "Add exercise" and pick exercises. ' +
      '3. For each exercise, set the "Sets", "Rep min" and "Rep max". You can add "Warm-up sets", a rest time, a note, or "Superset with next". ' +
      '4. Changes save as you go. Tap "Start routine" to begin, or go back and use it later. ' +
      'Tap a routine to see it; "Edit routine" changes it. ' +
      'If you follow a plan or start most workouts from a routine, the Up next card shows your next routine. Tap "See exercises" to see them first. ' +
      'The ⋯ menu on a routine can share it, move it to a folder, or delete it.',
    screens: [
      'apps/mobile/src/app/routines/[id].tsx',
      'apps/mobile/src/app/routines/view/[id].tsx',
      'apps/mobile/src/app/routines/add-exercise.tsx',
      'apps/mobile/src/app/routines/first.tsx',
      'apps/mobile/src/app/today.tsx',
    ],
  },
  {
    // F438 part B (R-1088): its own article, because the routines article went over 120 words with it (CI 18 Dec).
    id: 'save-workout-as-routine',
    who: 'member',
    title: 'Save a workout as a routine',
    text:
      'A routine is a saved list of exercises that you can start again in one tap. When you tap "Finish workout" on a workout that did not start from a routine, you may see "Save as routine and finish". Tap it to save the workout and keep its exercises as a routine. Your routines are in "My routines", under "Routines" on the Workout tab.',
  },
  {
    id: 'find-a-plan',
    who: 'member',
    title: 'Find a ready plan or build your own',
    text:
      'If the Workout tab shows "Make my plan", tap it and answer a few quick questions. ' +
      'For more options: 1. Tap "Find a plan" there. ' +
      '2. Tap "Build a plan" and answer the questions. To leave exercises out, tap "Choose exercises to leave out". ' +
      '3. Tap "Build my plan", check it, then tap "Save and follow". ' +
      'Or tap a ready program lower down, then "Follow this plan" or "Add to my routines". ' +
      'A plan you follow decides your Up next workout. ' +
      'To bring in a routine a friend shared, tap "Import a routine file" on the same page.',
    screens: [
      'apps/mobile/src/app/programs/index.tsx',
      'apps/mobile/src/app/programs/[key].tsx',
      'apps/mobile/src/app/plan/make.tsx',
      'apps/mobile/src/app/plan/build.tsx',
      'apps/mobile/src/app/plan/avoid.tsx',
    ],
  },
  {
    id: 'past-workouts',
    who: 'member',
    title: 'Find, edit or share a past workout',
    text:
      'Your past workouts are on the Profile tab, newest first. Tap one to open it. ' +
      'On its page, tap Share for "Share as a picture" or "Share as text". Tap ⋯ for "Save as routine", "Repeat workout", "Rename workout", "Edit workout" or "Delete workout". ' +
      'To find a day: on Profile, tap Calendar. Tap a day to see its workout, or tap the search icon to search by exercise or workout name. ' +
      'Forgot to log one? In Calendar, tap "Log a past workout".',
    screens: ['apps/mobile/src/app/session/[id].tsx', 'apps/mobile/src/app/calendar.tsx', 'apps/mobile/src/app/history.tsx'],
  },
  {
    id: 'progress-and-records',
    who: 'member',
    title: 'See your progress, records and reports',
    text:
      'On the Profile tab, tap a point on the chart, then its date, to see the workouts of that week or month. ' +
      'Below the chart, "Your progress" has Charts, Exercises, Records, Body and Reports. If they do not show, tap it. ' +
      '"Charts" shows your last 7 days, sets per muscle and your main exercises. ' +
      '"Records" has your best weights and reps, newest first. ' +
      '"Body" has body weight, measurements and progress photos. ' +
      '"Reports" has your monthly report and year in review. Its arrows change the month, and you can share it as a picture. ' +
      '"Badges" shows yours and how to earn the rest. Total kg lifted is weight × reps of all sets.',
    screens: [
      'apps/mobile/src/app/(tabs)/progress.tsx',
      'apps/mobile/src/app/stats.tsx',
      'apps/mobile/src/app/records.tsx',
      'apps/mobile/src/app/report/[period].tsx',
      'apps/mobile/src/app/progress/pick-lift.tsx',
      'apps/mobile/src/app/badges.tsx',
    ],
  },
  {
    id: 'exercises-and-your-own',
    who: 'member',
    title: 'Look up an exercise, or make your own',
    text:
      '1. On the Profile tab, open "Your progress" and tap "Exercises". Search, or filter by equipment and muscle. ' +
      '2. Tap an exercise. "Summary" shows the previous time, your best and a chart. "History" shows every time you did it. "How to" shows how to do it. ' +
      'To make your own: on Exercises, tap "Create". Type the name, then tap each row, such as "Main muscle", and pick from the list. Tap "Save exercise" at the bottom. ' +
      'To hide one you never do, open it, open its menu and tap "Hide from my lists". "Hidden exercises", at the bottom of the list, brings it back with "Show".',
    screens: [
      'apps/mobile/src/app/exercises.tsx',
      'apps/mobile/src/app/exercise/[id].tsx',
      'apps/mobile/src/app/library/new.tsx',
      'apps/mobile/src/app/library/hidden.tsx',
    ],
  },
  {
    id: 'body-weight-and-photos',
    who: 'member',
    title: 'Log body weight, measurements and progress photos',
    text:
      '1. On the Profile tab, open "Your progress" and tap "Body". ' +
      '2. Tap "+" at the top right. ' +
      '3. Pick the "Date", type your body weight and any measurements, and add a picture if you like. Blank boxes are skipped. ' +
      '4. Tap "Save". ' +
      'Tap a measure to see its graph. Tap an entry under "History" to fix or delete it. ' +
      'Progress photos: tap "See all", then "Add a photo". "Compare two photos" puts two side by side. Your photos are private.',
    screens: [
      'apps/mobile/src/app/measures/index.tsx',
      'apps/mobile/src/app/measures/add.tsx',
      'apps/mobile/src/app/photos/index.tsx',
      'apps/mobile/src/app/photos/compare.tsx',
    ],
  },
  {
    id: 'plates-and-one-rep-max',
    who: 'member',
    title: 'Plate calculator and 1-rep max',
    text:
      'Set your gym\'s plates once: open Profile, tap Settings, then "Plates and bars". Choose the plates your gym has, use "Add a plate" for one that is missing, and "Another bar" for a different bar. "Back to the standard set" undoes your changes. ' +
      'During a workout, tap ⋯ on an exercise, then "Plate calculator". It shows which plates go on each side. ' +
      'For your 1-rep max, open an exercise\'s page and tap "1-rep max and % calculator". Type a weight and reps to see your estimate, and 95% down to 50% of it.',
    screens: ['apps/mobile/src/app/settings/plates.tsx', 'apps/mobile/src/app/one-rep-max.tsx'],
  },
  {
    id: 'rest-timer-and-sound',
    who: 'member',
    title: 'Rest timer, its sound and alerts',
    text:
      'The rest timer starts when you tick a set. To change one exercise\'s rest, tap the clock time on its card. ' +
      'For everything else: open Profile, tap Settings, then "Rest timer and sounds". ' +
      'There you can set the "Default rest", turn "Workout sounds" on or off, and pick the "Rest-over sound": MettleUp chime, Bell, Double beep or Whistle. ' +
      'If "Rest alerts" says "May be late" or "Silent", tap it to fix it. ' +
      'When MettleUp asks, turn on "Alarms & reminders" so "Rest is over" rings on time, even on a locked phone. ' +
      '"Ring through Do Not Disturb" is also on that page.',
    screens: ['apps/mobile/src/app/settings/rest.tsx'],
  },
  {
    id: 'drop-sets',
    who: 'member',
    title: 'Drop sets',
    text:
      'During a workout, on an exercise with weight and reps, tap ⋯, then "Add drop set". It adds one drop set after your last set of that exercise. ' +
      'When you tick the set just before a drop set, no rest timer starts, so you can go straight on. Under that set the app says "Drop set next · no rest". ' +
      'The rest timer starts as usual after your last drop set. In a superset, the app stays on that exercise for its drop set, then moves on to the next exercise.',
  },
  {
    id: 'more-workout-choices',
    who: 'member',
    title: 'Next weight and previous numbers',
    text:
      'Open Profile, tap Settings, then "More workout choices". ' +
      '"How the app picks your next weight": pick the "Weight step" (Small, Standard or Large) and the "Reps to aim for" (Match my goal, Strength, Muscle or Higher reps). ' +
      '"Previous numbers": "Any workout" or "Same routine". With "Same routine", an exercise that is new to the routine gets its numbers from your other workouts. From app version 0.88.0, this is also so for an exercise not done in the routine for 8 weeks. ' +
      '"Muscle tips": now and then, Up next suggests a few sets for a muscle group you left out.',
    screens: [
      'apps/mobile/src/app/settings/workout-choices.tsx',
      'apps/mobile/src/app/settings/next-weight.tsx',
      'apps/mobile/src/app/settings/last-time.tsx',
      'apps/mobile/src/app/settings/muscle-tips.tsx',
    ],
  },
  {
    id: 'rate-how-hard-rpe',
    who: 'member',
    title: 'RPE: rate how hard a set felt',
    text:
      'RPE means how hard a set felt, from 6 to 10. ' +
      '6 is easy, with 4 or more reps left. 8 means 2 more reps left. 10 means you could not do another rep. ' +
      'To turn it on: open Profile, tap Settings, then "Rate how hard each set felt", and switch it on. Each set then gets an RPE box. ' +
      'During a workout, tap the box and pick a number. The set ticks itself and your rest starts. ' +
      'Your previous RPE shows in the PREVIOUS column.',
    screens: ['apps/mobile/src/app/settings/effort.tsx'],
  },
  {
    id: 'profile-units-weekly-goal',
    who: 'member',
    title: 'Your profile, units and weekly goal',
    text:
      'Open the Profile tab. Tap the pencil to edit your profile: photo, name, bio and a link, plus your mobile number, goal and body details. Changes save as you type. ' +
      'The gear opens Settings. ' +
      'Units: in Settings, tap "Units" and pick "kg, km" or "lb, miles". ' +
      'Weekly goal: in Settings, tap "Weekly goal" and use + and − to set how many workouts a week you aim for. ' +
      'Light or dark (newest app): in Settings, tap "Light or dark" and pick "Same as phone", "Light" or "Dark". "Same as phone" follows your phone. ' +
      'To share this month as a picture, tap the share button on Profile.',
    screens: [
      'apps/mobile/src/app/(tabs)/profile.tsx',
      'apps/mobile/src/app/edit-profile.tsx',
      'apps/mobile/src/app/settings/index.tsx',
      'apps/mobile/src/app/settings/units.tsx',
      'apps/mobile/src/app/settings/look.tsx',
      'apps/mobile/src/app/settings/weekly-goal.tsx',
    ],
  },
  {
    id: 'watch-widgets-health',
    who: 'member',
    title: 'Watch, widgets and health apps',
    text:
      // F378: true with the old and the new rest screen (the old one has "Skip"), so it can go live before the release.
      'Open Profile, Settings, then "Phone and watch". ' +
      '"Your watch": tap "Install on watch", and "Open MettleUp on my watch" for each workout. ' +
      'On the watch, tap a number, turn the crown, then tap "Done". ' +
      'While you rest, it can show your heart rate and steps. Missing? Newer versions have "Turn on". ' +
      'No "Skip" button? Tap the bottom line. ' +
      'Outside a workout, one button turns rest alerts, heart rate or steps on. ' +
      '"Widgets": "Add Next workout" or "Add This week". ' +
      'Gym members: "Add Gym right now" shows how busy it is. ' +
      '"Health apps": Health Connect gets your workouts and gives weight or steps. ' +
      '"Sleep and workouts" shows your sleep after a lighter workout. ' +
      'Not every phone has every row.',
    screens: [
      'apps/mobile/src/app/settings/watch.tsx',
      'apps/mobile/src/app/settings/widgets.tsx',
      'apps/mobile/src/app/settings/health.tsx',
      'apps/mobile/src/app/workout/start.tsx',
    ],
  },
  {
    id: 'bring-in-from-hevy-or-strong',
    who: 'member',
    title: 'Bring in your workouts from Hevy or Strong',
    text:
      '1. In Hevy, go to Settings, then "Export & Backup Data", and export your workouts. In Strong, go to Settings, then "Export Strong Data", and save the .csv file. ' +
      '2. In MettleUp, open Profile, tap Settings, then "Bring in from Hevy or Strong". ' +
      '3. Tap "Hevy" or "Strong", then "Choose Hevy file" or "Choose Strong file". ' +
      '4. Check what is in it, then pick "Merge" to keep your current workouts, or "Replace". ' +
      'Kilograms or pounds are both read. The file is read on your phone and is not uploaded. You can undo right after. ' +
      'Have a Hevy routine link? Tap "Paste a Hevy link".',
    screens: [
      'apps/mobile/src/app/settings/import.tsx',
      'apps/mobile/src/app/import/index.tsx',
      'apps/mobile/src/app/import/routines.tsx',
    ],
  },
  {
    id: 'backup-and-restore',
    who: 'member',
    title: 'Back up and restore your workouts',
    text:
      'When you sign in, MettleUp backs up your workouts, routines and body weight automatically. ' +
      'On a new phone, sign in with the same account, and they come back. ' +
      'If you are signed out, open Profile, tap Settings, then "Backup and restore". Then tap "Continue with Google", or "Continue with Apple" on iPhone. Older phone-number accounts sign in with that number. ' +
      '"Download my data" saves one file with everything. ' +
      '"Restore from a backup": tap "Choose backup file", then "Replace everything on this phone" or "Add to what\'s here". ' +
      'For an old Google Drive backup on Android, tap "Bring back a Google Drive backup", then "Find my Drive backup".',
    screens: [
      'apps/mobile/src/app/settings/backup.tsx',
      'apps/mobile/src/app/settings/save-backup.tsx',
      'apps/mobile/src/app/settings/restore-backup.tsx',
      'apps/mobile/src/app/settings/drive-restore.tsx',
    ],
  },
  {
    id: 'spreadsheet-erase-and-app-info',
    who: 'member',
    title: 'Save a spreadsheet, erase your data, What\'s new and About',
    text:
      'Open Profile, tap Settings. ' +
      '"Save as a spreadsheet": tap "Save my history" or "Save my measurements" to save a spreadsheet file. ' +
      '"Erase or start over": "Erase all data" deletes everything on this phone and starts over. It asks first. Save a backup before you do this. ' +
      '"What\'s new" lists what changed in the last 3 updates. ' +
      '"About" shows the app version and "Credits".',
    screens: [
      'apps/mobile/src/app/settings/export.tsx',
      'apps/mobile/src/app/settings/data.tsx',
      'apps/mobile/src/app/settings/news.tsx',
      'apps/mobile/src/app/settings/about.tsx',
      'apps/mobile/src/app/credits.tsx',
    ],
  },

  {
    id: 'ready-today-and-quick-workout',
    who: 'member',
    unreleased: 'off: R-372, switched off 5 Nov 2026',
    title: 'See which muscles are ready for your next workout, and build a quick workout',
    text:
      'On the Workout tab, the "Muscles ready for your next workout" card names the muscles still resting. Tap it: the body map shows each muscle as Ready (green), Almost ready (amber) or Still resting (red). Tap a muscle to see when it is ready. ' +
      'It uses only the workouts you logged; sleep and soreness are not counted. ' +
      'Tap "Quick workout for the time you have". Pick the time, what to train (the most rested parts are picked for you) and your equipment. The app picks the exercises, with your weights from your previous workouts. Tap "Start this workout".',
    screens: ['apps/mobile/src/app/ready.tsx', 'apps/mobile/src/app/quick.tsx'],
  },
  {
    id: 'ask-an-ai',
    who: 'member',
    title: 'Ask an AI app about your workouts',
    text:
      'Open Profile, tap Settings, then "Ask an AI about your workouts" under Your data. ' +
      'The page shows a short text of your workouts of the last 4 weeks, or since you started: each exercise, your best set and how it is going, with a question at the end. ' +
      'Tap "Share to an AI app" and pick ChatGPT, Gemini or any app on your phone. MettleUp sends nothing itself; you choose where the text goes. Your name, phone number and body weight are left out.',
    screens: ['apps/mobile/src/app/settings/ask-ai.tsx'],
  },
  {
    id: 'find-my-gym-by-number',
    who: 'member',
    title: 'Find your gym with your mobile number',
    text:
      'On the Gym tab, tap "Verify with my phone number". Type the number your gym has, then tap "Verify with WhatsApp". ' +
      'Send the WhatsApp message from that number, then come back. You pay nothing. ' +
      'If your gym has your number, its join screen opens. If several have it, pick yours. ' +
      'If no gym has it, tap "Try another number" or "Recommend MettleUp to my gym". Everything else works without a gym. ' +
      'If the app asks for your first name, type the one your gym has and tap "Verify with WhatsApp" again. ' +
      'If it says "That did not work", use mobile data or wait a few minutes. ' +
      'Or tap "Scan the QR code at your gym" or "Type a gym code".',
    screens: ['apps/mobile/src/app/find-gym.tsx'],
  },
  {
    id: 'mettleup-plus',
    who: 'member',
    title: 'Your plan: Basic and MettleUp Plus',
    text:
      'On iPhone, everything is open: no "Plan" page. On Android phones: Profile, Settings, "Plan". ' +
      'Basic: workouts, history, 4 routines and 7 exercises of your own, rest timer, backup, export, 3 months of charts. Gym or trainer routines never count. ' +
      'Plus adds the watch app, older charts, suggested weight and reps, 1-rep max and plate calculators, unlimited routines and exercises. ' +
      'Your first 30 days are free. If you see the free-for-life offer, finish 4 workouts in the app to get it. Imported or typed-in ones never count. ' +
      'MettleUp gyms give members, owners and desk staff Plus; they can get the offer when that ends. ' +
      'Members: on "Plan", tap "Connect your gym membership" or "Verify my number". ' +
      'Your workouts never lock.',
    screens: ['apps/mobile/src/app/plus.tsx', 'apps/mobile/src/app/plus-for-life.tsx'],
  },
  // ------------------------------------------------------------------ both apps
  {
    id: 'send-feedback',
    who: 'both',
    title: 'Ask a question or send feedback',
    text:
      'Member app: tap the small round button on the edge of any screen, or open Profile, tap Settings, then "Help and feedback". ' +
      'Type, or tap Speak and talk in Hindi or English, then tap Send. ' +
      'To hide the round button, turn off "Show the feedback button on every screen" there. ' +
      'Admin app: tap More, then "Help and feedback". ' +
      'A question may get an answer at once. ' +
      'Owners: "MettleUp access", lower on that page, lets MettleUp support read your records for one hour, and lists each time they looked or changed something. In an emergency, MettleUp can open them itself for up to one hour, only to read them. The bell tells you at once.',
    screens: ['apps/mobile/src/app/settings/feedback.tsx', 'apps/dashboard/src/crm/ui/screens/Feedback.tsx'],
  },
  {
    id: 'watch-in-hindi',
    // R-1334: only while a video is ready; helpArticlesFor adds the links (helpVideos.js).
    onlyVideos: true,
    who: 'both',
    title: 'Help videos in Hindi (हिंदी वीडियो)',
    text: 'Short videos in Hindi on YouTube show how to use the MettleUp app.',
  },
  {
    // F685: the button beside a page title (apps/dashboard/src/crm/ui/PageVideos.tsx) and the card of all videos.
    id: 'watch-how-a-page-works',
    who: 'owner',
    title: 'Watch a Hindi video about a page',
    text:
      'Many admin app pages have a short Hindi video. ' +
      'Tap the play button beside the page title, then tap a video. It opens on YouTube. ' +
      '"Help and feedback" has all the videos. ' +
      'If YouTube does not open, your Wi-Fi may block it. Try mobile data.',
  },
  {
    id: 'replies-from-the-team',
    who: 'both',
    title: 'Get a reply from the MettleUp team',
    text:
      'When the quick answer did not help, or there was none, the MettleUp team replies. ' +
      'Member app: a red dot with a number shows on the small round button at the edge of the screen. Tap it to read the reply. ' +
      'You see your question, then "Quick answer" (the automatic answer), then each "Reply from the MettleUp team" in order, marked New until you read it. ' +
      'They are also in Profile → Settings → "Help and feedback", under "Your questions". ' +
      'Admin app: a dot on the bell tells you when we reply. See More → "Help and feedback", on every device. Each login has its own list.',
  },
];

/**
 * Screens no help answer can be about, each with its reason (scripts/ci/help_coverage.mjs). A new
 * screen goes into an article's `screens` first; it lands here only when there is truly nothing a
 * member or a gym could ask about it.
 */
/**
 * The live help with every switch off: every article except the ones marked `unreleased`, `onlyWhen` or `onlyVideos`. The AI help
 * and the help library read helpArticlesFor(env), which adds the switched articles whose switch is on.
 */
export const HELP_ARTICLES = ALL_HELP_ARTICLES.filter((a) => !a.unreleased && !a.onlyWhen && !a.onlyVideos);

/** The help videos that are ready, each with its link, as one text. PURE. */
function videoLines({ join, workout }) {
  return [
    join && `How to join your gym in the app (जिम कैसे जॉइन करें): ${join}`,
    workout && `How to do your first workout and make a routine (पहला वर्कआउट कैसे करें): ${workout}`,
  ].filter(Boolean).join('\n');
}

/**
 * The live help for this Worker: HELP_ARTICLES plus each `onlyWhen` article whose switch is "live", plus the article of the
 * Hindi help videos while one is ready. PURE.
 */
export function helpArticlesFor(env, videos = videosNow()) {
  const lines = videoLines(videos);
  return ALL_HELP_ARTICLES.filter((a) => !a.unreleased && (!a.onlyWhen || (Boolean(env) && env[a.onlyWhen] === 'live')) && (!a.onlyVideos || lines))
    .map((a) => (a.onlyVideos ? { ...a, text: `${a.text}\n${lines}` } : a));
}

export const NO_HELP_SCREENS = {
  'apps/dashboard/src/crm/ui/screens/MettleUpReceipt.tsx': 'off: online payment to MettleUp is switched off (BILLING_ONLINE_ON), so no MettleUp receipt opens. Its help goes in the Pay MettleUp article when that is switched on.',
  'apps/dashboard/src/crm/ui/screens/EntryMachines.tsx': 'off: F103 entry machines, no gate is connected yet; the screen says so itself. Its help article is written when the first gate is.',
  'apps/mobile/src/app/_layout.tsx': 'The app frame around every screen; nothing to tap.',
  'apps/mobile/src/app/(tabs)/_layout.tsx': 'The bottom tab bar frame; each tab has its own article.',
  'apps/mobile/src/app/+not-found.tsx': 'Shown only for a broken link; it sends the member back into the app.',
  'apps/mobile/src/app/+native-intent.tsx': 'Not a screen: picks which link a shortcut or widget opens; nothing to see or tap.',
  'apps/mobile/src/app/index.tsx': 'Redirect: opens the Workout tab.',
  'apps/mobile/src/app/qa-watch.tsx': 'Redirect: a test-build link that fakes a missing or paired watch for the watch card pictures (R-1099 F446); goes straight back.',
  'apps/mobile/src/app/qa-update.tsx': 'Redirect: a test-build link for the update screen pictures; opens the Workout tab.',
  'apps/mobile/src/app/qa-sleep.tsx': 'Redirect: a test-build link for the sleep line pictures (R-344); goes straight back.',
  'apps/mobile/src/app/qa-draft.tsx': 'Redirect: a test-build link that makes the next reads of the running workout fail, for the "Your earlier workout is saved" pictures (R-1132); goes straight back.',
  'apps/mobile/src/app/qa-look.tsx': 'Redirect: a test-build link for the gym colour pictures on the light and dark looks; goes straight back.',
  'apps/mobile/src/app/qa-dots.tsx': 'Redirect: a test-build link for the new-feature dot pictures (F198); goes straight back.',
  'apps/mobile/src/app/qa-backup.tsx': 'Redirect: a test-build link that marks the sign-in as lost for the Home backup card pictures (R-942); goes straight back.',
  'apps/mobile/src/app/qa-plan.tsx': 'Redirect: a test-build link that switches MettleUp Plus on for one phone test (R-461); goes straight back.',
  'apps/mobile/src/app/qa-gymadded.tsx': 'Redirect: a test-build link that gives "A gym added you" a made-up answer for one phone test (F239); goes straight back.',
  'apps/mobile/src/app/qa-google.tsx': 'Redirect: a test-build link that gives the first screen\'s "Continue with Google" a made-up answer for one phone test (R-1011); goes straight back.',
  'apps/mobile/src/app/qa-signin.tsx': 'Redirect: a test-build link that switches "Continue with your phone number" on for one phone test (F203); goes straight back.',
  'apps/mobile/src/app/qa-help.tsx': 'Redirect: a test-build link that adds a made-up answered question for the reply pictures (R-452); goes straight back.',
  'apps/mobile/src/app/qa-videos.tsx': 'Redirect: a test-build link that sets made-up links for the Hindi help videos (R-1334); goes straight back.',
  'apps/mobile/src/app/qa-push.tsx': 'Redirect: a test-build link that makes the gym message channels for the cloud pop-up check (R-501); goes straight back.',
  'apps/mobile/src/app/qa-gym-note.tsx': 'Redirect: a test-build link that gives a phone test a made-up plan change, gym message and trainer reply (R-1136); goes straight back.',
  'apps/mobile/src/app/qa-fail.tsx':'Redirect: a test-build link that makes one named read fail on purpose for the "Couldn\'t load" pictures (R-634); goes straight back.',
  'apps/mobile/src/app/analytics.tsx': 'Redirect: an old link that opens Charts.',
  'apps/mobile/src/app/bodyweight.tsx': 'Redirect: an old link that opens Body.',
  'apps/mobile/src/app/library/index.tsx': 'Redirect: an old link that opens Exercises.',
  'apps/mobile/src/app/measurements/index.tsx': 'Redirect: an old link that opens Body.',
  'apps/mobile/src/app/measurements/log.tsx': 'Redirect: an old link that opens the Body form.',
  'apps/mobile/src/app/routines/index.tsx': 'Redirect: opens the Workout tab, where routines live.',
  'apps/mobile/src/app/settings/details.tsx': 'Redirect: an old link that opens Your profile.',
  'apps/mobile/src/app/settings/workouts.tsx': 'Redirect: an old link that opens Settings.',
  'apps/mobile/src/app/(tabs)/coach.tsx': 'The AI coach is switched off in this app (hidden until its phase); members cannot open it.',
  'apps/mobile/src/app/settings/coach.tsx': 'AI coach settings: switched off with the AI coach; the page sends members back to Settings.',
  'apps/mobile/src/app/nutrition.tsx': 'Food logging is switched off in this app; the page sends members to the Workout tab.',
  'apps/mobile/src/app/settings/phone-backup.tsx': 'No row in the app opens it since R-320 (Backup shows only the MettleUp account); kept for the cloud check of Android backup.',
  'apps/dashboard/src/crm/ui/screens/More.tsx': 'The phone menu: a list of links; every page it opens has its own article.',
};
