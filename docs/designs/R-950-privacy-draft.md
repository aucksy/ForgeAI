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

## 4. Not on the list: the checked number, the front desk, the join link (app slice, 10 Dec 2026)

What the code does (supabase 0147, 0150; the app's not-on-list card and Gym tab):
- After the app checks a number with one WhatsApp message and the gym's list does not have it, the checked number is
  kept for up to 30 days (adults only), only to link the person to the gym by itself once the desk adds it or the
  desk accepts their join request. Nobody sees it. An under-18's number is not kept.
- To limit how often the gym's phone number is shown, a scrambled copy (SHA-256) of the number is kept for 2 days.
- "Become a member" opens the join page with a one-use link that works for 15 minutes; its record is deleted after
  1 day.
- "Contact the front desk" opens WhatsApp with a ready message (the person's name and number). They choose whether to
  send it; it goes from their WhatsApp to the gym, never through MettleUp.

**English** (privacy.body.html, section 2, after the join photo item):

> **If your number is not on your gym's list:** when you check your number in the app and your gym's list does not
> have it, we keep that checked number for up to 30 days. We use it only to link you to your gym by itself once the
> front desk adds it, or once they accept your request to join. Nobody sees it. If you are under 18, we do not keep it.
> If you tap "Contact the front desk", WhatsApp opens with a message that has your name and number. You choose whether
> to send it, and it goes from your WhatsApp straight to the gym.

**Hindi (privacy-hi.body.html)**

> **अगर आपका नंबर आपके जिम की लिस्ट में नहीं है:** जब आप ऐप में अपना नंबर चेक करते हैं और वह आपके जिम की लिस्ट में
> नहीं होता, तो हम वह चेक किया हुआ नंबर ज़्यादा से ज़्यादा 30 दिन तक रखते हैं। हम इसका इस्तेमाल सिर्फ़ इसलिए करते हैं
> कि जब फ़्रंट डेस्क यह नंबर जोड़ दे, या आपकी जॉइन रिक्वेस्ट मान ले, तो आप अपने-आप अपने जिम से जुड़ जाएँ। इसे कोई नहीं
> देखता। अगर आपकी उम्र 18 साल से कम है, तो हम इसे नहीं रखते। अगर आप "Contact the front desk" दबाते हैं, तो WhatsApp
> आपके नाम और नंबर वाले मैसेज के साथ खुलता है। उसे भेजना है या नहीं, यह आप तय करते हैं, और वह आपके WhatsApp से सीधे
> जिम को जाता है।

**Keep-times table rows** (EN / HI):
- "Your checked number, while your gym adds you | Up to 30 days" / "आपका चेक किया हुआ नंबर, जब तक जिम आपको जोड़े | ज़्यादा से ज़्यादा 30 दिन"
- "A scrambled copy of that number, to limit how often the gym's phone number is shown | 2 days" / "उस नंबर की एक बदली हुई कॉपी, ताकि जिम का फ़ोन नंबर बार-बार न दिखे | 2 दिन"
- "The one-use link to your gym's join page | 1 day" / "जिम के जॉइन पेज का एक बार चलने वाला लिंक | 1 दिन"

**"What changed" line:** "Section 2 now says what we keep when your number is not on your gym's list, and how
"Contact the front desk" works."

Owner decides: yes to these lines (or changes). Order of the live steps: these notice lines, then 0147 and 0150 on the
live database, then the app release that shows the card.
