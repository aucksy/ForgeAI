# Resume note: R-1054 restore screen side session (14 Dec 2026)

Chat: 58d3dd49-aaff-402e-a8e9-9bb321c99f7e (side session of the "MettleUp Audit Fix Manager").
Stopped for a laptop restart. Nothing is left uncommitted. main = f97e44ae7 when stopped.

## Done (pushed to main)
- R-1054 part A (gym link on a new phone) and part B (Android reinstall shows "Welcome back" restore screen first).
- 423d81809 and a1b0a8de4: fixed main CI that my part B push turned red (scroll lint, r917Build pin, install_mark
  backup list, iPhone parity, KeyboardRoom count, GymIconOfferHost guard, bubble room list). Main CI 49248260097 green.
- 1c96c5143: dark-mode pass of the restore flow (qa/uat-rel-r1054-restore-dark.yaml, run in part u942).
- f97e44ae7: G5 code-review fixes: the phone step survives a redraw, opens on a sign-in that finished while away,
  and Android Back goes back to "Welcome back" (picture rel-r1054-b-03b-phone-step).
- Hard rule saved: D:\Brain\How I Like Things\mettleup-google-first-then-phone-one-account.md
  (Google is never refused or hidden; phone is verified next with WhatsApp; both join one account; guidance is never red).

## Runs not yet read (were in progress at the stop)
- main CI 49259387388 (on f97e44ae7)
- phone part u942 49258478644 (dark pass, on 1c96c5143)
- phone part u942 49259462108 (dark + Back proof, on f97e44ae7)
Next: `gh run view <id> --repo aucksy/ForgeAI`, download pictures rel-r1054-b-dark-* and rel-r1054-b-03b, read them,
then write G5 evidence on docs/changes/R-1054.json (code review findings, pictures, feel_findings: the red Google line,
the "Signing in makes a MettleUp account" footnote on a "Welcome back" screen, the big empty gap on picture 01).

## Waiting on Aakash
1. Red Google line on the restore screen (src/onboarding/restoreGate.ts restoreGoogleNote, shown via InlineError).
   - A (recommended): build the email+phone account join first. Google always works, then a WhatsApp phone step,
     then the server moves the phone account's workouts into the Google account. Full lane. Part B's release waits.
     NOTE found 14 Dec: the approved onboarding prototype (https://claude.ai/artifact/WbAp9WdZUZLZuVCBKPsfan,
     build yes 9 Dec) already draws a "recover" path: "Lost access to your old account? Use your phone number" ->
     one WhatsApp message -> one question -> "Pick your new sign-in" (Google) -> "Your phone number stays your second
     way back in". Check whether this covers his ask before drawing a new board.
   - B: ship part B now with the line grey and softer words; join later. Breaks his rule.
   No account-merge code exists today (searched linkPhone, merge_accounts, linkIdentity).
2. R-1054 release yes (quote date and time before any tag). Only after: terms answer below, A/B answer, light+dark pictures.
3. R-1055 (no exits on "Become a member" and contact-desk journeys): plan written, card "waiting" (25-card limit full).
   His 3 choices (recommended yes to all): Android Back on the not-on-list card moves her on; Continue goes through the
   2 setup questions then the Gym tab; join page gets "Back to MettleUp". Unknown: did his test happen in onboarding
   or inside the app? SERIOUS finds already told: possible double payment (second "Become a member" tap opens a new
   join form); privacy notice line about payment test mode may be wrong.
4. WhatsApp profile logo + trust line on the verify screen: offered, no answer.

## Terms screen vs approved design (manager asks of 14 Dec; half done)
Two approved designs exist:
- R-908 board https://claude.ai/artifact/PrceXXGstz6nuWrwqdGCqx (5 Dec, "Prepare this for next release", "Yes to both",
  "Yes, approve"): "We've updated our terms" sheet = title + one line, "Optional features" 3 switches with Learn more,
  "I'm 18 or older and agree to the Terms and Privacy notice" (links INSIDE the sentence) + Learn more, Continue.
  App: src/app/terms-changed.tsx matches it. Known differences: a back arrow (kept on purpose, not on the board;
  card R-908 line 25 says owner yes needed), "What changed" list text is the later owner-approved true lines.
- Onboarding prototype (scenario D, build yes 9 Dec): sign-in screen tick = box + "I'm 18 or older, and I agree to
  MettleUp's terms and privacy notice", then a row with "Terms" and "Privacy notice" links (no Learn more).
  App: shop/JoinAgreement.tsx, used by SignFirst, RestoreSignIn (restore screen + phone step), WelcomeGoogle,
  WelcomePhone, Settings AccountCard and BackupCard. Words match the prototype (straight apostrophes only).
Finding so far: the reinstall path shows the JoinAgreement shape (picture rel-r1054-b-01-restore.png, run 49228600088).
It matches the 9 Dec prototype but NOT the R-908 shape he likely means. The two approved designs disagree.
When the "We've updated our terms" sheet shows (shop/termsReask.ts reaskNeeded): in a gym or signed in, AND the
phone's kept tick is not the current version, AND NOT (signed in, account version current, not in a gym).
The tick (terms_agreed) is NOT in the Android backup, so a restore asks again on the sign-in screen; ticking there
saves the current version, so the sheet normally does not show right after a reinstall.
Still to do: get a current picture of the "We've updated our terms" sheet in light and dark (flow
qa/uat-rel-r630-b-terms-sheet.yaml or ios-r908-terms.yaml), ask which screen he saw (a screenshot helps), show
approved vs current side by side. Options for him: (1) keep the 9 Dec sign-in shape; (2) use the R-908 shape
(links inside the sentence + Learn more) everywhere the tick shows: a design change, needs his yes on a board first.
Build nothing on it before his yes.

## Other open items
- VerifyNow SMS: DROPPED (about Rs 3,000 a month). After GST, Meta authentication OTP (Rs 0.136 each) is the main way.
  Never handle his VerifyNow password (its API key is his password in base64).
- WhatsApp 1-tick/2-tick test: the original "WhatsApp verification" problem was a Meta outage, now fixed. GST block
  remains (handled in the gst-registration chat). A fresh 1-tick/2-tick delivery test after GST is not done yet.
- Delete-account page: it says "uninstall the app" in a way that is false. Needs its own card.
- Later card: check whether an old phone-number member who taps Google on a new phone gets an empty account (suspected).
- R-1054 G6/G7, escape note on R-1011 (pushed without reading main CI).
- R-1054 review B items not fixed: gym brand animation can show over the restore screen; one blank frame at start;
  a sessionStore read error counts as "not signed in"; a cold gym invite link on a restored phone is not proven.
