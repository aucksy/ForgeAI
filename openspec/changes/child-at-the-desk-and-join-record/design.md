# Design

## A. The box

A1. `apps/dashboard/src/crm/logic/guardian.ts` (new file, PURE):
  - `isUnder18(dob, today)`: true up to the day before the 18th birthday (born 29 Feb: 1 March in a year without that day). Empty, wrong or future date: false.
  - `guardianState({ dob, old, name, today, by })`, where `old` is null for a new member, or `{ dob, guardian }`. It returns `{ show, required, value }`:

| Case | show | required | value |
|---|---|---|---|
| New member, not under 18 or no date | no | no | null |
| New member, under 18, name typed | yes | yes | `{ name, on: today, by }` |
| New member, under 18, box empty | yes | yes | null, and the save stops |
| Edit, under 18 before and now, name not changed | yes | no | the old value, also when the date moved to another date under 18 |
| Edit, under 18 before and now, new name typed | yes | no | `{ name, on: today, by }` |
| Edit, under 18 before and now, box emptied | yes | no | null, and the calm line is back |
| Edit, under 18 now, but before no date or an adult date | yes | yes | an old yes with the same name stays as it is; else as for a new member |
| Edit, the same date, now 18 by age | no | no | the old value stays: it is the proof for the time before |
| Edit, the date was changed and the person is now 18 or over | no | no | the old value stays when the new date is under 18 on the day of the old yes (`old.guardian.on`); else null |
| Edit, the date was emptied | no | no | the old value stays |

  - The name is trimmed. It needs two letters or more (`\p{L}`, any script); else it counts as empty and shows the same error. The box takes 80 characters at most.
  - `guardianPatch(opened, nowState)`: on an edit, when the kept yes is the one the form opened with, or neither the name nor the birth date changed since the form opened, the save sends NO `guardian` key (also when an old form changes only the birth date). So a second desk with an old open form, or a late offline edit, never wipes a yes (`MemberFormSheet.tsx:340` sends the patch, `data/local.ts:392` merges it).
A2. The rule does NOT go into `validateMember` and not into `addMember`: both also run for the Excel import and for edits, and a stop there stops a whole import. `MemberFormSheet.save()` works out the guardian error BEFORE the `if (!result.ok || passMissing)` return (line 288), and adds it to the same list of errors, so all wrong boxes are marked at once.
A3. `apps/dashboard/src/crm/types.ts`: `Member.guardian?: { name: string; on: DateISO; by: string | null } | null`. It is inside the member record like `passCompany`: no database change. `by` = `takerOf(session).name`.
A4. `apps/dashboard/src/crm/ui/forms/MemberFormSheet.tsx`: a `TextField` directly under the row of "Date of birth" (line 684). `TextField` has `error`, `aria-invalid` and `hint` already, so `ui/kit.tsx` does not change.
  - It is hidden when `linked` or `savedMember` is set: that person is on the list, and the typed date is not saved.
  - Error field name `guardian`, added to `MemberFields` in `apps/dashboard/src/crm/logic/members.ts` (lines 164 to 172): `stepOfField` sends it to the last step by itself, and "More details" opens (lines 291 to 295).
  - It works for every way into this form: add, enquiry, "Joined online", a request paid online, edit.
A5. `apps/dashboard/src/crm/logic/importMembers.ts`, `under18InFile(rows, dupMode, today)`: counts each person once: rows with status "add"; and, only when `dupMode === 'fill'`, members on the list whose empty date is filled by this file (`fillBlanksPatch`). With "Skip them" those do not count. A second row of the same person does not count. `ImportMembers.tsx` shows one line above the rows, only when the count is 1 or more. No row is refused.
A6. `apps/dashboard/src/crm/logic/gymExport.ts`: two columns at the end of the fixed ones: "Guardian who agreed", "Guardian agreed on".
A7. `apps/dashboard/src/crm/ui/screens/MemberDetail.tsx` (line 770): under "Date of birth" of a member under 18, a `Detail` with label "Parent or guardian".

### The words of the panel

| Place | English | Hinglish |
|---|---|---|
| Label | Parent or guardian who agreed | Maata-pita ya guardian, jinhone haan kaha |
| Hint, new member | This member is under 18. Ask a parent or guardian, then type their name. | Yeh member 18 saal se kam hai. Maata-pita ya guardian se poochhein, phir unka naam likhein. |
| Hint, old member | This member is under 18. Type the name when a parent or guardian agrees. | Yeh member 18 saal se kam hai. Jab maata-pita ya guardian haan kahein, tab unka naam likhein. |
| Error | Type the name of the parent or guardian who agreed. No parent here? Add this member when a parent or guardian agrees. | Haan kehne wale maata-pita ya guardian ka naam likhein. Abhi yahan koi nahi hai? Unki haan ke baad is member ko jodein. |
| Error, on an edit | Type the name of the parent or guardian who agreed. No parent here? Leave the date of birth as it was for now. | Haan kehne wale maata-pita ya guardian ka naam likhein. Abhi yahan koi nahi hai? Janam taarikh ko abhi pehle jaisa hi rehne dein. |
| Import, 1 | 1 member in this file is under 18. Ask their parent or guardian, then add the name on the member's page. | Is file mein 1 member 18 saal se kam hai. Unke maata-pita ya guardian se poochhein, phir member ke page par naam likhein. |
| Import, more | {n} members in this file are under 18. Ask a parent or guardian of each one, then add the name on the member's page. | Is file mein {n} members 18 saal se kam hain. Har ek ke maata-pita ya guardian se poochhein, phir member ke page par naam likhein. |
| Member page, label | Parent or guardian | Maata-pita ya guardian |
| Member page, yes | {name} agreed on {day} | {name} ne {day} ko haan kaha |
| Member page, empty | Not asked yet. Add the name with "Edit". | Abhi poocha nahi. "Edit" se naam likhein. |

## B. The join record

B1. `supabase/migrations/0194_join_record_12_months.sql`: `_self_join_tidy(p_gym uuid) returns integer`, `security definer set search_path = public`:
  - deletes rows of the gym with `trial = false` and `created_at < now() - interval '365 days'`;
  - for rows with `trial = true` of the same age that still hold a plain number (`phone !~ '^c'`): sets `phone` to the coded number, `enquiry_id = '-'`, and cuts `created_at` to the start of its day in India. Coded number, gym and day stay. When the secret is not set, the row stays as it is until the next night, and nothing fails;
  - returns how many rows it changed (a second run returns 0).
  - `revoke all on function ... from public, anon, authenticated`.
  - `_trial_code(p_gym uuid, p_phone text) returns text` (stable, `security definer set search_path = public, extensions`, same revoke): `'c' || substr(encode(hmac('trial:' || p_gym::text || ':' || p_phone, k, 'sha256'), 'hex'), 1, 40)`, `k` = `secret` from `public.phone_code_settings where id` (as in 0099:42). Null when `k` is null. The gym is in the code, so one number has another code at another gym.
  - The check on the column `phone` (0077:67) is replaced: `phone ~ '^[6-9][0-9]{9}$' or (trial and phone ~ '^c[0-9a-f]{40}$')`. Same constraint name.
  - One line of `self_join_send` (the form with 10 values) is swapped inside the function as it is now, with the method of `0173_gym_day_limits.sql` (exactly one match, or the whole file stops; safe to run twice): `where gym_id = g.gym_id and phone = ph and trial)` becomes `where gym_id = g.gym_id and phone in (ph, public._trial_code(g.gym_id, ph)) and trial)`. With no secret the second value is null, and the plain number still matches.
  - Read by others, no change needed: 0174:71 (a robot gym with a coded row counts as a real gym: the safe side), 0175:317 (a coded row is not found by number: accepted, as below).
  - Rule row: `('gym_self_joins','gym_fn',null,null,'_self_join_tidy','The join record: 12 months.')` with `on conflict (table_name) do update`. Only `hq_keep_rules_run()` calls it, after a good backup.
  - File head: "NOT APPLIED LIVE", "Apply after: 0192", "Test:", "Undo:" (put the rule back to kind `linked`, run the swap backwards, drop the two functions; deleted rows and coded numbers come back only from the nightly backup). It says too: when the secret of `phone_code_settings` changes, the coded trials are forgotten and such a number can get one more trial. This is accepted. It also says: "Remove test member" finds a trial row by its enquiry; after 12 months such a row of a test gym stays. This is accepted: it holds only a number of a test gym.
B2. `supabase/tests/0194_join_record_12_months.sql`: 364 days stays, 366 days goes, a trial row of 366 days stays with a coded number and without its enquiry, no plain number is left in it, a second trial of that number is still refused (TRIAL_USED), another number gets its trial, the same number has another code at another gym, with no secret the row stays and nothing fails, another gym is untouched, the enquiry itself stays, a second run returns 0, the rule names a function that exists, nobody signed in can call it.

## C. The words of the notice

English: `docs/legal/privacy.body.html`. Hindi: `docs/legal/privacy-hi.body.html`. The date at the top stays 21 Dec 2026.

| Id | Place | English | Hindi |
|---|---|---|---|
| C1 | EN:274, HI:274, the whole paragraph | The MettleUp app is only for people aged 18 or over. If we learn that a person who uses the app is under 18, we delete their MettleUp account and the workout numbers the app shared with their gym. Their name and check-ins stay in the gym's records until the gym deletes them. A gym can have members under 18 on its own list. The gym must get a parent's or guardian's yes first. When the desk adds a member with a birth date under 18, MettleUp asks for this yes and keeps the name of the parent or guardian, the day, and who at the desk asked. A parent or guardian can ask the gym, or us at contact@mettleup.fit, to delete the child's details. | MettleUp ऐप सिर्फ़ 18 साल या उससे ज़्यादा उम्र के लोगों के लिए है। अगर हमें पता चले कि ऐप इस्तेमाल करने वाला कोई व्यक्ति 18 साल से कम है, तो हम उसका MettleUp खाता और ऐप से जिम को भेजे गए वर्कआउट के नंबर मिटा देते हैं। उसका नाम और चेक-इन जिम के रिकॉर्ड में रहते हैं, जब तक जिम उन्हें न मिटाए। जिम की अपनी लिस्ट में 18 साल से कम उम्र के मेंबर हो सकते हैं। इसके लिए जिम को पहले माता-पिता या अभिभावक की हाँ लेनी होती है। जब डेस्क 18 साल से कम की जन्मतिथि वाला मेंबर जोड़ता है, तो MettleUp यह हाँ माँगता है और माता-पिता या अभिभावक का नाम, तारीख़, और डेस्क पर किसने पूछा, यह रखता है। माता-पिता या अभिभावक जिम से, या हमसे contact@mettleup.fit पर, बच्चे की जानकारी मिटाने को कह सकते हैं। |
| C2 | EN:229, HI:229 | First cell: "Joining a gym online: the gym's enquiry (name and mobile number) and the join record (number and day). Numbers that started a gym's free trial of MettleUp". Second cell: "The enquiry: as long as the gym keeps it. The join record: 12 months. If the person asked the gym for a free trial, we then keep only a coded form of the number, the gym and the day, while the gym uses MettleUp, so that each number gets one free trial. The code does not show the number. The numbers that started a gym's free trial of MettleUp: only while MettleUp offers free trials." | पहला खाना: "ऑनलाइन जिम से जुड़ना: जिम के पास आई पूछताछ (नाम और मोबाइल नंबर) और जुड़ने का रिकॉर्ड (नंबर और दिन)। वे नंबर जिनसे किसी जिम ने MettleUp का फ़्री ट्रायल शुरू किया"। दूसरा खाना: "पूछताछ: जब तक जिम उसे रखे। जुड़ने का रिकॉर्ड: 12 महीने। अगर व्यक्ति ने जिम से फ़्री ट्रायल माँगा था, तो उसके बाद हम सिर्फ़ नंबर का एक कोड, जिम और दिन रखते हैं, जब तक जिम MettleUp इस्तेमाल करे, ताकि हर नंबर को एक ही फ़्री ट्रायल मिले। उस कोड में नंबर दिखाई नहीं देता। वे नंबर जिनसे किसी जिम ने MettleUp का फ़्री ट्रायल शुरू किया: सिर्फ़ तब तक, जब तक MettleUp फ़्री ट्रायल देता है।" |
| C3 | EN:172, HI:172, at the end | You also tick that you are 18 or older, and that you have no medical condition that stops you exercising or that you will tell the trainer. With the enquiry we keep only the time of each tick and the version of its words, never what your condition is. | आप यह भी टिक करते हैं कि आपकी उम्र 18 साल या उससे ज़्यादा है, और यह कि आपको ऐसी कोई बीमारी नहीं है जो कसरत करने से रोके, या आप ट्रेनर को बता देंगे। हम पूछताछ के साथ सिर्फ़ हर टिक का समय और उसके शब्दों का वर्ज़न रखते हैं, आपकी बीमारी क्या है, यह कभी नहीं। |
| C4 | EN:58 and EN:316; HI:58 (EN:316 is in the EU section, which is only in English) | After "nothing you log goes to our server": "nothing you log goes to our server for a backup. If you joined a gym in that older version, your gym still gets what the table in section 4B shows." | "...तब आपकी लिखी कोई चीज़ बैकअप के लिए हमारे सर्वर पर नहीं आती। अगर आप उस पुराने वर्ज़न में किसी जिम से जुड़े थे, तो आपके जिम को अब भी वह जाता है जो सेक्शन 4B की टेबल में लिखा है।" |
| C5 | EN:58, EN:82, EN:41; the same lines in Hindi | EN:58 "and no copy of your workouts is kept on our server. Your gym's own records are separate (sections 4B and 9)." EN:82 "If you are under 18, this makes no account and saves no workouts on our server." EN:41 "If you are under 18, the app keeps nothing and sends nothing;" | HI:58 "और आपके वर्कआउट की कोई कॉपी हमारे सर्वर पर नहीं रखी जाती। आपके जिम के अपने रिकॉर्ड अलग हैं (सेक्शन 4B और 9)।" HI:82 "अगर आपकी उम्र 18 साल से कम है, तो इससे न खाता बनता है, न आपके वर्कआउट हमारे सर्वर पर सेव होते हैं।" HI:41 "तो ऐप न कुछ रखता है, न कुछ भेजता है;" |
| C6 | EN:84, HI:84; the same condition at EN:304 ("in a way that needs your agreement") | When this notice changes in a way that needs your agreement, the app asks you to tick again. | जब इस सूचना में ऐसा बदलाव होता है जिसके लिए आपकी सहमति चाहिए, तो ऐप आपसे फिर से टिक करने को कहता है। |
| C7 | EN:338 (English only) | The MettleUp app is only for people aged 18 or over, in every country. | none |
| C8 | EN:343, HI:287 | Before a change that affects you, we tell you in the app. The date at the top is the version that you agree to. If we only correct the words, that date stays, and we write the correction here with its own date. | आप पर असर डालने वाले किसी बदलाव से पहले हम आपको ऐप में बताते हैं। ऊपर लिखी तारीख़ उस वर्ज़न की है जिससे आप सहमत होते हैं। अगर हम सिर्फ़ शब्द ठीक करते हैं, तो वह तारीख़ वही रहती है, और हम सुधार को उसकी अपनी तारीख़ के साथ यहाँ लिखते हैं। |
| C9 | A new paragraph after EN:343 and HI:287, before "Last updated" | Corrected on 24 December 2026 (you do not need to agree again): section 9 says how a gym keeps a member under 18; section 6 gives the join record an end of 12 months; section 4 names the ticks on the online join page; section 4A says what an older version of the app still sends to your gym. | 24 दिसंबर 2026 को ठीक किया गया (आपको दोबारा सहमत होने की ज़रूरत नहीं है): सेक्शन 9 बताता है कि जिम 18 साल से कम उम्र के मेंबर को कैसे रखता है; सेक्शन 6 में जुड़ने के रिकॉर्ड की समय-सीमा 12 महीने है; सेक्शन 4 ऑनलाइन जुड़ने वाले पेज के टिक बताता है; सेक्शन 4A बताता है कि ऐप का पुराना वर्ज़न आपके जिम को अब भी क्या भेजता है। |

All of R-1244 waits on its branch `build/child-at-the-desk` until the owner's yes. It lands on the day of the deploy, after 0194 is live (tasks 2.1 to 2.3). So no other panel deploy publishes "12 months" too early. The day in C9 and C10 is that day; task 2.2 writes it.

C10. `docs/legal/data-agreement.body.html`, section 6, a new line after "Only import a member list you are allowed to use.": "Add a member under 18 only with a parent's or guardian's yes that you can prove. The law asks this of every gym. MettleUp keeps the name and the day when you add the member at the desk." At "Last updated": the day, then "What changed: section 6 says in plain words what the law already asks of a gym with members under 18. The version stays 12 Dec 2026, so nobody has to accept again." The old text follows as "Before that, 12 Dec 2026: ...". `TERMS_VERSION` stays.
C11. `docs/legal/data-flows.json`:
  - row `join-online` (924 to 939): `keep_for` "enquiry: as long as the gym keeps it; join record: 12 months, then for a trial only a coded number, gym and day; trial_phones: while MettleUp offers free trials"; `how_deleted` "every night after the backup (0194 _self_join_tidy); with the gym"; `what` adds the time of the two ticks.
  - row `gym-own-records`: `what` adds the name of the parent or guardian who agreed, the day and the staff name, for a member under 18; `notice_section_en` gets "kids", `notice_section_hi` gets "hi-kids".
C12. `docs/legal/terms.body.html` stays: it speaks of the app.

## D. What's new and help

- `whatsNew.ts`, `ADMIN_NEWS`: "Add member: for a birth date under 18, type the name of the parent or guardian who agreed. The member's page shows the name and the day." Hinglish: "Add member: agar janam taarikh 18 saal se kam ki hai, to haan kehne wale maata-pita ya guardian ka naam likhein. Member ke page par naam aur din dikhta hai."
- Help article "How to add a member under 18": "In "Add member", open "More details" and type the date of birth. If they are under 18, ask a parent or guardian, then type the name in "Parent or guardian who agreed". Already on your list? Open their page, tap "Edit"."

## Who sees what

| Who | Sees |
|---|---|
| Desk, trainer with the right to add, owner | the box only for a date under 18; the line on the member's page |
| Owner who imports a list | one line above the rows |
| Member under 18 | nothing; the app still refuses them |
| Parent | the notice says whom to ask |
| Adult member | nothing new; no new tick in the app |
| HQ | the nightly clean-up counts as before |

## Other side

| One side | The other side |
|---|---|
| The desk saves a child with a name | name, day and staff name stand in the member record, on the member's page and in the Excel download |
| The night deletes a join record | the gym's enquiry and its payments stay |

## Impact map

| Journey | Effect | Still works |
|---|---|---|
| An adult is added with no birth date | none, no box | still works: an adult is added with no birth date (`apps/dashboard/e2e/r978-uat.spec.mjs`) |
| An old member under 18 is edited | none, a calm line only | still works: an old member under 18 is edited (`apps/dashboard/test/crm/guardian.test.ts`) |
| A list is imported | none for the rows, one line in the preview | still works: a list is imported (`apps/dashboard/test/crm/importMembers.test.ts`) |
| An offline desk adds a member | none, the record carries one more value | still works: an offline desk adds a member (`apps/dashboard/test/crm/offlineDesk.test.ts`) |
| A person asks for a second free trial | none | still works: a person asks for a second free trial (`supabase/tests/0088_join_trial.sql`) |
| The nightly clean-up | none for the other rules, one more gym function | still works: the nightly clean-up (`supabase/tests/0136_keep_rules.sql`) |
| Members see no new tick | none, the date of the notice stays | still works: members see no new tick (`apps/mobile/test/shop/termsReask.test.ts`) |
| Owners and the agreement (changed 27 Dec 2026) | asked one time: R-1252 put the line about members under 18 into its new version, 2026-12-24 | owners are asked one time (`apps/dashboard/e2e/terms.spec.mjs`, J75) |
