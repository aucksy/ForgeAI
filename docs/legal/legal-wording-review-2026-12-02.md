# MettleUp legal pages: wording review (2 Dec 2026)

**Not legal advice. This is a checklist for a lawyer.** It judges only the wording and structure of the
pages, not whether the code does what they say (the owner narrowed the job on 2 Dec 2026). Nothing live
was changed. Page lines refer to the files in `apps/dashboard/public/` on `main` today.

Compared with: Strava's privacy policy and terms, and Hevy's privacy policy (read on 2 Dec 2026).
Cult.fit and HealthifyMe pages could not be fetched (404 / 403), so there is no Indian comparison here.

## The verdict in five lines

1. The privacy notice is clearer than Strava's or Hevy's: a summary up top, a table of contents, plain
   short sentences, tables for "who gets what" and "how long". Keep that style.
2. Its weakness is the opposite of most notices: it is too detailed. Exact numbers (400 workouts,
   15 MB, 90-day name rule) will drift and each drift becomes a false promise.
3. The terms miss five clauses every comparable app has: our ownership of the app, "provided as is",
   a member-side liability limit, an indemnity from gyms, and a "general" block (assignment, force
   majeure, whole agreement).
4. Three pages say different things about the same fact (account deletion timing, who has an account,
   which phones the app runs on).
5. The iPhone app is not mentioned anywhere in the legal pages.

## 1. Privacy notice (privacy.html, English)

| Line | Problem | Rule or standard | Severity | Draft replacement (English) |
|---|---|---|---|---|
| 45 | Says the app is "on Android phones and Wear OS watches". The iPhone app is being built (app.json has an iOS section). | Apple 5.1.1(i): the policy must describe the app being reviewed | Must fix before the iPhone release | "MettleUp is a workout app for gym members, on Android phones, iPhones and Wear OS watches." |
| 56-59, 199, 208, 245 | Backup wording is Android-only ("Android settings", "your phone's own Google backup"). An iPhone backs up to iCloud. | Apple 5.1.1; accuracy | Must fix before the iPhone release | Add: "On an iPhone, your phone's own iCloud backup can hold a copy of the app's data, if iCloud backup is on. Apple keeps it for you, not for us. You manage it in iPhone Settings." |
| 15, 332 | "Last updated" is shown, but no "effective from" date. | Common practice (Strava, Hevy show an effective date) | Nice | "Last updated and in effect from: 29 Nov 2026." |
| 47, 257 | Grievance Officer has an email only. No postal address. Indian notices usually give one. | DPDP Rules 2025, contact of the person who answers questions [verify]; IT (SPDI) Rules 2011 r.5(9) name and contact [verify] | Should fix | "Grievance Officer: (name), MettleUp, (business address), Jaipur, Rajasthan, India. Email: contact@mettleup.fit." (See owner question 1.) |
| 63-176 | India section never says on what legal ground each use rests. Section 12 does this for the EU only. | DPDP Act 2023 s.4, s.5, s.7 (consent or "certain legitimate uses") [verify] | Should fix | New short part 4G "Why we are allowed to use it (India)": "We use your data because you agreed (for example, when you sign in, join a gym or turn on a switch), or because Indian law allows it without consent (for example, to follow a court order or keep tax records). You can take back your agreement at any time with the switches in section 4B or by deleting your account." |
| 68, 136, 144, 151, 154 | "Coded form" is our own term. Readers and lawyers expect "hashed" or "encrypted", which mean different things. | Plain, accurate wording | Should fix | Use "a scrambled form (a hash) that cannot be turned back into the number" where it is a hash, and "locked (encrypted)" where it can be unlocked. Define once in section 10. |
| 107, 68, 59 | Exact technical numbers (400 workouts, 12 months, 15 MB, 90-day first-name rule) sit in the main text. Each one becomes a broken promise when the app changes. | Industry practice: describe kinds of data; keep limits in help pages | Nice | Example for line 107: "It also holds your recent workouts since you joined that gym (up to a year): each one's date and name, and each exercise's best set and number of sets." |
| 166 | "the person who runs MettleUp's database ... can read the records directly ... a read of that copy leaves no record" is honest but reads as alarming and names no safeguard. | Common practice: describe access controls | Should fix | "Outside HQ, only MettleUp's founder can reach the database and backups directly. This access is protected by two-step sign-in and used only to run and repair the service. These reads are not logged one by one." |
| 171 | Cookies are covered inside 4F with no heading. Readers look for a "Cookies" heading. | Standard section (Strava s.5) | Nice | Add heading "Cookies and similar": "Our websites use no cookies for tracking or ads. They keep only your language and a few form choices on your device." |
| 178-201 | No "if MettleUp is sold or merged" clause. Strava has one. Without it, passing data to a buyer is unclear. | Common clause; DPDP s.8 duties pass with processing [verify] | Should fix | Add at end of section 5: "If MettleUp is sold, merged or taken over, your data may pass to the new owner. It must keep this notice's promises, and we will tell you in the app before it changes them." |
| 218 | "no time limit is set yet" reads as unfinished. | DPDP s.8(7): erase when the purpose is served [verify] | Must fix | "The join record: 3 years. Free-trial numbers: as long as MettleUp offers free trials, then deleted within 30 days." (Owner to confirm the periods; question 3.) |
| 233 | "As long as tax law requires" with no number. | Clarity | Nice | "8 years, as Indian tax law requires." [verify the period] |
| 264-266 | No line saying no system is perfectly safe. Standard in Strava and Hevy. | Common practice | Nice | Add: "No system is completely safe, so we cannot promise that your data will never be exposed. If it is, we tell you as set out below." |
| 261-262 | Under-18 section does not tell a parent what to do. Hevy does. | DPDP s.9 (children) [verify]; common practice | Should fix | Add: "If you are a parent and think your child under 18 uses MettleUp, write to contact@mettleup.fit. We will delete the child's account and tell their gym." |
| 257 | "complain to the Data Protection Board of India online, through its website" has no link or name of the site. | Clarity | Nice | Link the Board's official site once it is confirmed. [verify the URL] |
| 273, 354 | "is being removed from app stores in the EU and the UK" is a status that will go stale. | Accuracy | Should fix | When done: "MettleUp is no longer offered in app stores in the EU or the UK. This section stays for people who installed it before." |
| 331-361 | The change log is about 30 bullets long and sits inside the notice. Nobody compares versions this way; it hides the one line that matters. | Industry practice: short "changes" clause, history on a separate page | Nice | Keep the newest change list only. Move older history to /privacy-history.html. Section 13 text: "If we change this notice in a way that affects you, we tell you in the app before it takes effect, and ask you to agree again where the law needs it. Older versions: (link)." |
| End of page | No closing "Contact us" section. Readers expect it last. | Standard (Strava s.10, Hevy s.16) | Nice | "14. Contact us: contact@mettleup.fit. Grievance Officer: (name, address). We answer within 30 days." |

**Known upcoming changes (do not edit yet, but the wording will need to move):**
- Card R-823: workout photos will move to MettleUp's own server backup, and Google Drive backup will go.
  Lines 19, 59, 76, 185, 199, 306 ("MettleUp never gets your photos") and the delete page all have to
  change in the same release. Suggested new line for later: "If you turn on photo backup, your progress
  photos are saved with your MettleUp account on our server in India, and deleted with your account."
- Card R-809: the AI coach is off. If any member-facing AI help is off at release, lines 139 and 186
  should say so, or the help-answer AI line should be removed while it is off.

## 2. Hindi notice (privacy.html, lines 364-657)

- The Hindi text matches the English section by section, with the same date (29 Nov 2026) and the same
  change list. No line was found that says something different.
- Line 395 repeats "Android फोन और Wear OS घड़ियों पर". It needs the same iPhone fix as the English.
- Button and menu names stay in English ("Delete my account", "Include photos in my backup"). That is
  right only if the app itself shows them in English. If the app has a Hindi screen, use its Hindi labels.
- Every fix in section 1 above needs its Hindi line in the same change.

## 3. Terms of use (terms.html)

| Line | Problem | Standard | Severity | Draft replacement |
|---|---|---|---|---|
| 46-50 (A5) | "Signing in with Google is optional. If you do not sign in, your workouts are only on your phone." Phone-number sign-in exists since 15 Nov, and the phone's own backup also holds data. | Accuracy; matches privacy notice | Must fix | "Signing in (with your phone number or with Google) is optional. If you do not sign in, we keep no copy of your workouts on our server. They are on your phone, and in your phone's own backup if that is on." |
| 49 | "Keep your phone and your Google account safe." Leaves out the phone-number account. | Accuracy | Should fix | "Keep your phone, your SIM and your Google account safe." |
| Missing (Part A) | No clause saying the app, its designs, exercise art and name belong to MettleUp, and that the member gets a personal licence to use it. | Standard (Strava s.6, s.19) | Must fix | New A3a "The app belongs to us": "MettleUp, its name, logo, exercise pictures and animations belong to us or to those who license them to us. We let you use the app for your own training. You may not copy, sell or reuse them." |
| Missing (Part A) | No "provided as is" line. | Standard (Strava s.21) | Should fix | Add to A11: "We provide the app as it is and as available. As far as the law allows, we make no promise that it suits a particular purpose." |
| 87 (A11) | Liability only excludes "indirect losses". No cap for members. Part B has one. | Standard (Strava s.22 caps at the greater of $50 or 12 months' fees) | Should fix | "As far as the law allows, our total responsibility to you for any claim is limited to ₹1,000, since the app is free for members." (Owner question 4.) |
| Heading A11 | "Our responsibility" is non-standard. Lawyers and readers look for "Limitation of liability". | Convention | Nice | "11. Limits on our responsibility (limitation of liability)" |
| Missing (both parts) | No "General" block: transfer of the agreement (assignment), events outside our control (force majeure), whole agreement, no waiver. | Standard (Strava s.28) | Should fix | "General: We may transfer these terms to a new owner of MettleUp. We are not responsible for delays caused by events outside our control, such as a power cut, internet outage or natural disaster. These terms and the privacy notice are the whole agreement between us. If we do not enforce a term at once, we can still enforce it later." |
| Missing (Part B) | No indemnity: a gym is not asked to cover us if its own misuse of member data, or a plan it sends, causes a claim against MettleUp. | Standard B2B clause (Strava s.24) | Should fix | B12a: "Your gym will cover MettleUp's reasonable costs if a claim is made against us because your gym or its staff broke these terms, the data agreement or the law." |
| Missing (Part B) | No line on taxes (GST) on MettleUp's fees. | Standard for Indian B2B | Nice | "Prices are shown with or without GST as stated on gyms.mettleup.fit. Your gym pays any tax that applies." |
| Missing (Part B) | No confidentiality line for the gym's business information. | Standard B2B | Nice | "We keep your gym's business information private and use it only to run MettleUp for you." |
| Missing (Part A) | No Apple clause, needed if the iPhone app uses these terms instead of Apple's standard licence. | Apple licensed-application terms: a custom licence must cover set points [verify] | Must fix before the iPhone release | "If you use the iPhone app: these terms are between you and MettleUp, not Apple. Apple is not responsible for the app, its support or any claim about it. Apple and its subsidiaries may enforce these terms as third-party beneficiaries." |
| 140 | The change history is one long paragraph at the end. | Readability | Nice | Show the newest change only, with a link to older versions. |
| 74-75 (A10 "Ending") | Does not say what still applies after ending (health, liability, law). | Standard survival clause | Nice | "Sections 4, 11 and 13 still apply after you stop using the app." |

## 4. Account deletion page (delete-account.html)

| Line (text) | Problem | Severity | Draft replacement |
|---|---|---|---|
| "Backup copies: we remove every backup copy of your data within 7 days of deletion." | Clashes with the privacy notice, which says: hidden copy for 7 days, then up to 7 more days in the nightly backup (so up to 14 days). | Must fix | "Backup copies: after the 7-day hidden copy is deleted, our nightly backup can keep it for up to 7 more days. So everything is gone within 14 days." |
| "on Google Play as ..." | iPhone users are not mentioned. Apple needs a way to delete inside the app (5.1.1(v)); the page should name both stores. | Must fix before the iPhone release | "...on Google Play and the App Store as ..." |
| "The workouts on your phone stay. To remove them too, uninstall the app." | The privacy notice tells people to use "Erase all data". Two different instructions. | Should fix | "The workouts on your phone stay. To remove them too, use Erase all data in Settings, or uninstall the app." |
| "If you also run or work at a gym with the same Google account" | Leaves out a phone-number account used as gym staff sign-in. | Should fix | "...with the same Google account or phone number..." |

## 5. App permission texts (apps/mobile/app.json)

| Line | Problem | Rule | Severity | Draft replacement |
|---|---|---|---|---|
| 115, 121, 139 | The microphone text says "only while you record a voice message after you tap Speak ... or the sound of a video". But the speech-recognition plugin also uses the microphone when the member taps a microphone button in a text box. The word "only" makes the text wrong. | Apple 5.1.1(i)-(ii): purpose strings must explain the use fully | Must fix | "MettleUp uses your microphone only when you tap a microphone button: to type by voice in a text box, to record a voice message in Help and feedback, or to record the sound of your own exercise video." |
| 122 | Speech recognition text does not say where the voice goes. On iPhone, Apple's speech service may process it on Apple's servers. | Apple 5.1.1; honest disclosure | Should fix | "MettleUp turns your voice into text with your phone's own speech service, only when you tap a microphone button in a text box. Your phone's maker may process the audio to do this." (Also add a line to the privacy notice, section 4D.) |
| 113-114 | Photo and camera texts mention "a video of your own exercise". The privacy notice never mentions exercise videos. | Consistency | Should fix (privacy notice side) | Add to privacy notice section 3: "Videos of your own exercise are kept on this phone only." (if true) |
| 18 | Clear and specific. | - | OK | - |

Android permission prompts (notifications, exact alarms) show the system's own wording, so there is
nothing to review there. Health Connect permissions are explained in privacy notice 4C, which is good.

## 6. Store data-safety wording (docs/launch/PLAY-DATA-SAFETY-2026-11-03.md)

This is a 3 Nov draft and its wording is now behind the app:
- "Account creation: Yes, with OAuth (Sign in with Google)" leaves out phone-number accounts. Play's form
  allows "username and password / other". Should fix: "Yes: Sign in with Google, or a phone number
  checked by WhatsApp."
- Note A says the trainer summary is "ON by default". Since 29 Nov it is the member's choice when
  joining. Should fix the note; the "shared" answer stays right.
- "Phone number ... Until they leave the gym" leaves out the phone-number account. Should fix.
- There is no matching draft for Apple's App Privacy label. Must exist before the iPhone release.

## 7. Help pages (deploy/panel/helpArticles.js)

- The legal wording found there is short and matches the pages ("tick the box: you are 18 or older and
  agree to the terms"). No problem found.
- "Our terms and privacy notice changed on 29 Nov 2026" (line 637) has a date written by hand. When the
  notice changes again, this line will be wrong. Nice: "Our terms and privacy notice changed. The date
  is at the top of each page."

## 8. Questions for the owner

1. **Postal address on the notices?** Indian notices usually list one next to the Grievance Officer, and
   it is a home address for a sole proprietor.
   My view: add a business address (a co-working or virtual office address in Jaipur is fine). Do not
   put a home address on a public page.
2. **Shorten the privacy notice?** It is the most detailed notice I compared, and every number in it is a
   promise.
   My view: yes, a little. Keep the summary, tables and plain style. Move exact limits and the long change
   history to help pages and a history page. That cuts the risk of saying something untrue by accident.
3. **Retention periods for join records and free-trial numbers?** The notice says "no time limit is set yet".
   My view: 3 years for join records and "while we offer free trials" for trial numbers. A lawyer should
   confirm. Any number is better than none.
4. **Liability cap for members?** Members pay nothing, so a ₹1,000 cap is common practice and fair.
   My view: add it, but keep the existing line that consumer law rights stay. Courts may ignore a cap for
   a free app anyway; it still sets the expectation.
5. **Terms for the iPhone app: our own, or Apple's standard licence?**
   My view: use our own terms and add the short Apple clause in section 3. One set of terms for both
   phones is simpler.
6. **Indemnity from gyms?** Gyms may push back.
   My view: add it, kept narrow (only their own breach). It protects MettleUp if a gym misuses member
   data, which is the biggest real risk in this product.

## Counts

- Must fix: 10 (4 of them only before the iPhone release).
- Should fix: 19.
- Nice: 14.

Citations marked [verify] come from model knowledge and were not checked against a primary source.
A lawyer should check them first, especially DPDP Rules 2025 pinpoints and Apple's licence terms.
