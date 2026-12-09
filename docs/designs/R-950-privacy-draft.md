# R-950 join photo: privacy notice and gym data agreement lines

**DRAFT for the owner's yes.** Nothing here is live. `docs/legal/privacy*.body.html` and
`docs/legal/data-agreement.body.html` are NOT changed until he says yes. Until then the join photo
stays "not deployed" (supabase 0148 is not applied; `data-flows.json` row `join-photo`).

What the code does (so the words match it):
- A person may add a photo of their face on a gym's join-online page. It is never required; "Skip" is always there.
- The page makes it a small square JPEG (about 320 x 320 pixels) on the phone. Only that copy is sent.
- It goes with the join request to that gym only. Only that gym's owner and staff see it, on the request in
  Enquiries, beside the name.
- It has no web address and is never on the gym's web page.
- MettleUp deletes it 30 days after it was sent, joined or not (nightly keep-rules job). The staff screen stops
  showing it at 30 days too. It is also deleted if the gym is deleted.

## 1. Privacy notice (privacy.body.html), section 2 "Your gym is in charge of"

Add one item after the gym's records item:

**English**

> **A photo on a gym's join page (only if you add one):** if you want, you can add a clear photo of your face on a
> gym's join page. Only that gym's staff see it, with your request, to recognise you when you come in. It is never on
> the gym's web page and has no web address. MettleUp deletes it 30 days after you send it, whether or not you join.

**Hindi (privacy-hi.body.html)**

> **जिम के जॉइन पेज पर फ़ोटो (सिर्फ़ अगर आप जोड़ें):** आप चाहें, तो किसी जिम के जॉइन पेज पर अपने चेहरे की साफ़ फ़ोटो
> जोड़ सकते हैं। यह फ़ोटो सिर्फ़ उसी जिम का स्टाफ़ आपकी रिक्वेस्ट के साथ देखता है, ताकि आपके आने पर वे आपको पहचान सकें।
> यह जिम के वेब पेज पर कभी नहीं दिखती और इसका कोई वेब पता नहीं होता। आप जॉइन करें या न करें, MettleUp इसे भेजने के
> 30 दिन बाद मिटा देता है।

**Keep-times table (same file, "How long we keep it")**: one row,
"Join photo | 30 days after you send it, whether or not you join" /
"जॉइन फ़ोटो | भेजने के 30 दिन बाद, आप जॉइन करें या न करें".

**"What changed" line** (at the bottom, the day it goes live): "Section 2 now says that you can add a photo of your
face on a gym's join page, who sees it, and that we delete it after 30 days."

## 2. Gym data agreement (data-agreement.body.html)

Section 1 list, after "member photos": add "**photos people add on your join page**".

Section "Your duties", after "Take a member's photo only with their agreement.":

> A photo someone adds on your join page is only for recognising them at your desk. Do not copy it anywhere else. We
> delete it 30 days after they send it; if they join, take a member photo at the desk with their agreement if you
> want to keep one.

## 3. What the owner decides

1. Yes to the English and Hindi lines above (or changes).
2. Then: put them in the four legal files, set the `join-photo` row in `docs/legal/data-flows.json` to its live
   value with the notice sections, apply supabase 0148, and deploy the panel Worker. In that order: the notice goes
   live before the first photo can be sent.
