# R-914 slice 2: the privacy-notice line (DRAFT, needs the owner's yes; NOT in the live notice)

Why: migration 0151 keeps one new item, a link between a member's MettleUp sign-in and their entry on one gym's
member list (table gym_member_signins), so a reinstall joins up with the old entry by itself (owner's pick
10 Dec 2026: "A: phone or sign-in"). The notice must say so before 0151 goes live.

Where: docs/legal/privacy.body.html and privacy-hi.body.html, section "B. If you join a gym", as a new paragraph
right after the one that starts "You join with your gym's code or invite link" (Hindi: "आप अपने जिम के कोड या
इनवाइट लिंक से जुड़ते हैं").

## English
If you reinstall the app, use a new phone, or clear the app's data, and then join the same gym again, we match you
to your existing entry on that gym's member list. We do this when your first name is the same and you either check
the same mobile number with one WhatsApp message or sign in to the same MettleUp account. This keeps your first join
date, and your gym does not see you twice or get a message that you reinstalled the app. To match you through your
MettleUp account, we keep a link between that account and your entry on the gym's member list. Your gym never sees
this link. We delete it when you leave that gym or delete your MettleUp account.

## Hindi
अगर आप ऐप दोबारा इंस्टॉल करते हैं, नया फोन इस्तेमाल करते हैं, या ऐप का डेटा मिटा देते हैं, और फिर उसी जिम से
दोबारा जुड़ते हैं, तो हम आपको उस जिम की मेंबर-सूची में आपकी पहले वाली एंट्री से मिला देते हैं। ऐसा हम तब करते हैं जब
आपका पहला नाम वही हो, और आप या तो एक WhatsApp संदेश से वही मोबाइल नंबर जाँचें, या उसी MettleUp खाते से साइन इन
हों। इससे आपके जुड़ने की पहली तारीख़ बनी रहती है, और आपका जिम आपको दो बार नहीं देखता, न ही उसे यह संदेश जाता है कि
आपने ऐप दोबारा इंस्टॉल किया। MettleUp खाते से मिलाने के लिए, हम उस खाते और जिम की मेंबर-सूची में आपकी एंट्री के
बीच एक लिंक रखते हैं। आपका जिम यह लिंक कभी नहीं देखता। जब आप वह जिम छोड़ते हैं या अपना MettleUp खाता डिलीट करते
हैं, तो हम इसे मिटा देते हैं।

## Facts checked against 0151
- Match = same first name AND (same checked number OR same MettleUp sign-in): `_member_join_up`, `_member_reuse`.
- First join date kept; no second entry; the "joined" bell line for the new install is deleted: `_member_join_into`.
- Link kept only when signed in (not anonymous): `_member_signin`, `_member_signin_keep`.
- Never returned by any function; table closed to the app and the panel (RLS on, all grants revoked).
- Deleted on leaving for any reason (trigger gym_members_signin_goes), with the account (cascade from auth.users:
  app delete, web delete, under-18 delete), and by the under-18 delete by the member's key.
- Not promised: that it always works (a different first name, or no checked number and no sign-in, still shows the
  gym two entries; slice 1's "Possible duplicate" covers that).

## Words process (member-words)
Step 0: the best privacy notices (Google, WhatsApp) say what is kept, why, who sees it and when it goes, in that
order; this line follows that. No dead end (a notice paragraph). Gemini (gemini-4-argon) changes kept: "reinstall
the app" and "clear the app's data" named, "your existing entry on that gym's member list" (the same words as the
paragraph before), the "no message to your gym" fact, and the wording that it needs the same first name (no promise
that it always works). Split Gemini's 55-word first sentence into two. Hindi written to the notice's existing
Hindi words (मेंबर-सूची, एंट्री, खाता, साइन इन).

## Go-live steps (same step as applying 0151, after his yes)
1. Paste both paragraphs into the two notice files; add the change-log line ("10 Dec 2026: how a reinstall joins
   up with your old gym entry").
2. docs/legal/data-flows.json, row gym-membership-link: add "the link between your MettleUp sign-in and your entry
   (only to join up a reinstall; deleted on leaving or account delete)" to "what", and keep its notice sections.
3. My view on re-ticking: the link gives the gym nothing new, so a notice-version bump (everyone ticks again) is not
   needed; the next routine bump carries it.
