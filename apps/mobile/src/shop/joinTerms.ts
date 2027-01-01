/**
 * Launch plan D5/D6 (21 Oct 2026, owner R-45: 18+ for the trial): before a member joins a gym they
 * tick one box: 18 or older, and they agree to MettleUp's terms and privacy notice. PURE: the words and
 * the links, shared by the invite-link screen's join and (D7, owner 10 Nov 2026, "all as recommended")
 * "Continue with Google" on the welcome screen and in Settings → Backup and restore, so all of them ask
 * the same thing in the same words.
 *
 * 10 Nov 2026 (privacy audit row 43): the pages moved to mettleup.fit (deploy/panel/hosts.js serves
 * /privacy.html and /terms.html there; the old forgeai.aakashpahuja.in address still serves them too).
 */
export const LEGAL_BASE = 'https://mettleup.fit';
export const PRIVACY_URL = `${LEGAL_BASE}/privacy.html`;
export const TERMS_URL = `${LEGAL_BASE}/terms.html`;

export const AGREE_LABEL = "I'm 18 or older, and I agree to MettleUp's terms and privacy notice";
// member-words (10 Nov 2026, fresh-reader check): say where the box is; name both documents, as the box does.
export const AGREE_NEEDED = 'Please tick the box to confirm you are 18 or older and agree to the terms and privacy notice.';

/** Join may go ahead only with the box ticked. */
export function agreementWords(agreed: boolean): string | null {
  return agreed ? null : AGREE_NEEDED;
}

// ---------------------------------------------------------------- D7: the tick at Google sign-in

/**
 * The terms the tick agrees to (the day the owner approved them). Raise it only when the terms or the
 * privacy notice change so much that every member must tick again; an older record then asks once more.
 */
// R-630 slice B (29 Nov 2026): raised to the new privacy notice (its "Last updated" date; a test ties the two), so
// every member with a gym or an account is asked once more (shop/termsReask.ts).
// R-917 (owner, 5 Dec 2026): the notice's 5 Dec lines (gym verify signs in, join features start on, profile photo in
// Android's backup). 4 Dec was never released, so members still tick only once.
// R-914 (owner, 11 Dec 2026 ~10:00 IST: "Yes, go live"): the notice date moves to 11 Dec with the reinstall line.
// R-861 (owner, 12 Dec 2026: "Do it, I approve the wording"): the AI privacy lines, notice dated 12 Dec.
// R-1057/R-1058 (S16, 15 Dec 2026; legal words are Claude's call, owner rule 4 Dec 2026): sign-in required, Apple
// on iPhone, the tick on the sign-in screen, the wider Find my gym; notice dated 15 Dec.
// R-1082 1b desk-adds-missing-member (owner yes 18 Dec 2026; panel live 21 Dec, owner yes "Yes do it"; legal words are
// Claude's call): "Ask the desk to add me" sends the member's name and verified number to the gym, the join photo stays
// as the member photo, plus 1a's TestFlight lines; notice dated 21 Dec, the panel deploy day (tasks.md 3.7).
// R-1139 (a crash report can wait on the phone) and F444 (iphone-gym-alerts): one notice of 28 Dec 2026, one tick for both.
// The notices of 25 and 26 Dec before it ask nobody to tick (F378). Its day is the day of the panel deploy (version-088-joins, task 5.1).
export const TERMS_AGREED_VERSION = '2026-12-28';

/**
 * R-1402 (gym-feed, D3.5): the papers that a member agrees to at the switch "Share my workouts with gym mates", kept by the
 * server with the yes. Sharing is a choice, so only members who turn it on are asked, there, and nobody gets the page
 * "We've updated our terms" for it. The day is the day of the notice that first tells of the feed (docs/legal).
 */
export const FEED_TERMS_VERSION = '2027-01-03';

/**
 * The `meta` key that remembers the tick on this phone. In `meta` on purpose: "Erase all data" and
 * "Load demo data" wipe it with everything else, so a phone started over asks again.
 */
export const AGREED_KEY = 'terms_agreed';

/** What is kept when the box is ticked: which terms, and when (ms). PURE. */
export function agreementRecord(nowMs: number, version: string = TERMS_AGREED_VERSION): string {
  return JSON.stringify({ v: version, at: nowMs });
}

/** Did this phone already tick the box for these terms? Anything unreadable counts as no. PURE. */
export function agreementKept(raw: string | null | undefined, version: string = TERMS_AGREED_VERSION): boolean {
  if (!raw) return false;
  try {
    const r: unknown = JSON.parse(raw);
    if (r == null || typeof r !== 'object') return false;
    const o = r as { v?: unknown; at?: unknown };
    return o.v === version && typeof o.at === 'number' && Number.isFinite(o.at);
  } catch {
    return false;
  }
}

/**
 * May Google's sign-in start? Yes when the box was ticked before on this phone (`kept`) or is ticked
 * now; otherwise the line to show under the button (the same line as the gym join's). PURE.
 */
export function signInAgreementWords(i: { kept: boolean; ticked: boolean }): string | null {
  return i.kept || i.ticked ? null : AGREE_NEEDED;
}
