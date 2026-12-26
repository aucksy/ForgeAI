"""One ordered fix queue across every source of open work (R-668).

Owner, 29 Nov 2026 (R-666): "Yes, build the queue". Before this, each free helper slot was picked by judgment from
several lists, which is how an S1 audit family (D-01) waited while lower items ran.

Reads (never typed by hand):
  docs/system-map/FIX-PLAN.json   audit families (worst S1..S4, cause, surface) and batches (wave order)
  docs/system-map/FAMILIES.json   each family's finding ids (to match cards by finding)
  docs/OWNER-OBSERVATIONS.md      the owner's own finds (O-xx)
  docs/OWNER-INBOX.md             Feature backlog rows: Planned + "[Fix]" = broken today; other rows give O-rows a title
  docs/changes/*.json             No Gaps cards: which item is in progress, waiting or done
Writes:
  docs/system-map/FIX-QUEUE.md and FIX-QUEUE.json   every open item, ranked
  docs/OWNER-INBOX.md   only the lines between START and END at the top of "## Claude's tasks" (top --top rows)

Order (tiers, never mixed):
  1 S1 audit families, in FIX-PLAN wave order.
  2 His finds broken today: Planned backlog rows marked [Fix] (with their O ids). Regressions, then money, then
    data, then the rest; then by screen; then by F number.
  3 One screen at a time: his other open finds about the member app's screens (areas Workout, Watch, Sign-in,
    Splash) and open cards that match no source item. Screens: active workout, watch, finish, sign-in, start,
    gym tab, profile. Inside a screen: Doing, Waiting, To do; then by id.
  4 S2 audit families, in FIX-PLAN wave order.
  5 Other work in progress (open cards that match no source item and are off the member screens), his features
    (his other open finds), his ideas, then polish (S3, then S4 families, in wave order).
  His Planned backlog rows without [Fix] are features he keeps in the backlog; they are not queued (brief, R-668).

Cards: a card covers an item when its title or findings name the item's O/F id, its title or family text names the
family id, or its findings overlap the family's finding ids. A done card closes an item only when it names it or
holds all of the family's findings, and no open card covers it. Active card = Doing, waiting card = Waiting.
A card that covers nothing and touches ["none"] (audit tooling) is listed as unplaced, not ranked.

"Waits for your yes" (owner's hard rule, 29 Nov 2026: every UI/UX change goes through him first): set for each of
his features and ideas, and for any item whose text has a design word (button, layout, words, tap, colour, target,
suggestion, prompt...) or has no plumbing word either (unsure = set). A screen showing a false fact or lost data,
server, money and privacy plumbing, tests and CI are not UI/UX by his rule, so words that only say something is on
a screen (screen, shows, line, status) do not set it on their own. Families are judged on cause + guard.

Re-rank (R-706, 30 Nov 2026). Owner's priority: 1) the Android phone app, 2) the watch app, 3) problems members
rarely meet, last; the iPhone app is due mid-December 2026. The tiers above still name where an item came from,
but the ORDER is now worked out from three derived fields (short tables below, never typed per item):
  surface     phone / watch / admin (gym panel and HQ) / server / web
  likelihood  how many members meet it and how often, from the path it sits on (LIKELIHOOD table): every workout
              (start, log a set, rest, finish; on the admin app: the desk, dues and money), weekly, setup (once per
              member), cannot tell, rare (only under an odd condition: largest text, a failed read, the phone
              sideways, old data, midnight...), behind the scenes (tests, CI, releases, records: no member sees it)
  iphone      shared (the fix is in shared React Native code: the iPhone gets it free), redo (Android-only code:
              Health Connect, notifications, keyboard, back button, Wear OS, Kotlin), check (shared code that may
              behave differently on an iPhone); from the files the fix touches (the audit's file list, or its
              cards' file boundary) and docs/ios/PARITY.yaml, else from its words
Order: section 1 problems members meet (phone, then watch, then admin, server, web; inside each by likelihood, then
harm: S1, his [Fix] finds, S2, his other finds, S3, S4); section 2 rare problems (same surface order); section 3
behind the scenes; section 4 his features and ideas. S1 keeps the top of its surface (danger beats frequency).
Small fixes (S4, light lane, or words/colour/label only) on one screen ride together after the first of them.
In progress = an active card covers the whole item; waiting = a waiting card. Neither is offered as next.
R-981 (owner, 11 Dec 2026): a card's raw status "waiting" also meant parked or built-and-waiting-for-the-release, so
each waiting or done card's real place is worked out (card_where): waits for him only with a "waits_for_him" line on
the card; Live or Waiting for release from git, the Play versions (docs/release/store-truth.json), the panel and HQ
deploy tags and docs/release/live-db.json; partly built = in progress; no code and no question = parked (to fix).
Closed items carry "where": live or release.
Also writes docs/system-map/IPHONE-CHECKLIST.md (every redo and check item).

Usage: python scripts/audit/fix_queue.py [--root DIR] [--top 15] [--date YYYY-MM-DD] [--no-inbox]
"""
import argparse
import datetime
import glob
import json
import os
import re
import subprocess
import sys

PLAN = os.path.join("docs", "system-map", "FIX-PLAN.json")
FAMILIES = os.path.join("docs", "system-map", "FAMILIES.json")
OBSERVATIONS = os.path.join("docs", "OWNER-OBSERVATIONS.md")
INBOX = os.path.join("docs", "OWNER-INBOX.md")
CARDS = os.path.join("docs", "changes")
OUT_MD = os.path.join("docs", "system-map", "FIX-QUEUE.md")
OUT_JSON = os.path.join("docs", "system-map", "FIX-QUEUE.json")
OUT_IPHONE = os.path.join("docs", "system-map", "IPHONE-CHECKLIST.md")
PARITY = os.path.join("docs", "ios", "PARITY.yaml")

START = "<!-- fix-queue:start -->"
END = "<!-- fix-queue:end -->"

TIER_NAMES = {
    1: "Most dangerous audit problems (S1)",
    2: "Your finds, broken today",
    3: "Your other finds, screen by screen",
    4: "Serious audit problems (S2)",
    5: "Other work, features, ideas, then smaller audit problems",
}
GROUP_ORDER = {"work": 0, "feature": 1, "idea": 2, "polish": 3}
GROUP_NAME = {"work": "other work in progress", "feature": "feature", "idea": "idea",
              "polish": "smaller audit problem"}
STATUS_ORDER = {"Doing": 0, "Waiting": 1, "To do": 2}
INBOX_STATUS = {"Doing": "Doing", "Waiting": "Blocked", "To do": "To do"}
# R-981 (owner, 11 Dec 2026: "What does it mean that it waits for me?"): a card's raw status "waiting" was also used
# to park cards and for "built, waits for the release", so it no longer reads as "waits for you". Each card's real
# state ("where") is worked out from git, the live versions and the card's gates (card_where below).
CARD_STATUS = {"active": "in progress", "waiting": "waits for your answer", "done": "done", "skipped": "skipped",
               "live": "live", "release": "built, waits for the release", "building": "partly built",
               "you": "waits for your answer", "none": "parked, not started"}
SURFACE_NAME = {"phone": "Member app", "panel": "Admin app", "server": "Server", "hq": "HQ dashboard",
                "watch": "Watch", "web": "Website"}
UI_TOUCHES = {"screen", "words", "numbers", "workout_flow"}  # a card's touches that mean people see the change

# (key, name, pattern). Checked in this order to name an item's screen; SCREEN_RANK is the tier-3 order.
SCREENS = (
    ("admin", "Admin app", r"\badmin\b"),
    ("finish", "Finish screen", r"finish screen|workout complete"),
    ("watch", "Watch workout", r"\bwatch\b"),
    ("active", "Active workout", r"active workout|exercise|\bsets?\b|\breps?\b|rest time|suggestion|drop set|"
                                 r"warm-up|\bkg\b|'i'|target"),
    ("signin", "Sign-in", r"sign-in|sign in|sign-up|sign up|whatsapp|first name|verif"),
    ("start", "Start screen", r"splash|at launch|\blogo"),
    ("gym", "Gym tab", r"gym message|shop order|gym tab|membership"),
    ("profile", "Profile and progress", r"\bprofile\b|\bprogress\b|\bcharts?\b"),
)
SCREEN_NAME = {k: n for k, n, _ in SCREENS}
SCREEN_NAME["other"] = "Other"
SCREEN_RANK = {k: i for i, k in enumerate(("active", "watch", "finish", "signin", "start", "gym", "profile", "admin",
                                           "other"))}
MEMBER_SCREENS = {"active", "watch", "finish", "signin", "start", "gym", "profile"}
AREA_SCREEN = {"workout": "active", "watch": "watch", "sign-in": "signin", "splash": "start", "admin": "admin"}
MEMBER_AREAS = {"workout", "watch", "sign-in", "splash"}

# Design words: the item changes how something looks, reads or is used. Always flagged.
UI_RE = re.compile(
    r"\b(buttons?|taps?|tapp\w*|press\w*|words?|wording|labels?|renam\w*|layout|looks?|colou?rs?|icons?|box|"
    r"boxes|chips?|menus?|sheets?|pop-?ups?|banners?|badges?|tours?|splash|logos?|pictures?|photos?|design\w*|"
    r"steps?|prompts?|tabs?|suggest\w*|targets?|advice|tick|timers?|animation|dial|scroll\w*|drag\w*|"
    r"text|explain\w*|questions?|asks?|asking|reminders?|notifications?)\b", re.I)
# Words that only say something is on a screen (screen, shows, line, row, card, message, status) are deliberately
# NOT design words: a screen showing a false fact or lost data is a plumbing fix by the owner's rule. Such text is
# flagged only when it has no plumbing word either (cannot tell = flagged).
NONUI_RE = re.compile(
    r"\b(server|database|tables?|backups?|restore|erase|delet\w*|tests?|ci|workflows?|crash\w*|privacy|payments?|"
    r"money|stored|stores?|sync\w*|releases?|released|logs?|keys?|tokens?|identity|data|jobs?|limits?|"
    r"quota|heartbeat|outage|alarm|polls?|requests?|migrations?)\b", re.I)

T2_CLASSES = (  # tier 2 inside order: what hurts most first
    ("regression", re.compile(r"regression|repeat bug|\(again\)", re.I)),
    ("money", re.compile(r"\bmoney\b|\bpaid\b|payment|\bprice|\bdues\b|refund", re.I)),
    ("data", re.compile(r"\bsync|\blost\b|\bloses?\b|deleted|not saved|missing|\bdata\b", re.I)),
)

FAMILY_ID_RE = re.compile(r"\b(?![OR]-)[A-Z]-\d{2,3}\b")  # audit family ids; O-xx are his finds, R-xxx cards
OWNER_ID_RE = re.compile(r"\b(O-\d+|F\d+)\b")
FIX_ROW_RE = re.compile(r"^F(\d+)\s+(.+)$")

# ---- R-706: surface, screen, likelihood, iPhone -------------------------------------------------------------------

SURFACES = ("phone", "watch", "admin", "server", "web")
SURFACE_RANK = {s: i for i, s in enumerate(SURFACES)}
SURFACE_TITLE = {"phone": "Phone app", "watch": "Watch app", "admin": "Admin app and HQ", "server": "Server",
                 "web": "Website and store listing"}
PLAN_SURFACE = {"phone": "phone", "watch": "watch", "panel": "admin", "hq": "admin", "server": "server", "web": "web"}
WEB_WORDS = re.compile(r"play listing|store listing|promo video|\bwebsite\b|web page", re.I)
ADMIN_WORDS = re.compile(r"\bHQ\b|\badmin\b|\bpanel\b|\bdesk\b", re.I)
SERVER_WORDS = re.compile(r"\bserver\b|\bdatabase\b|\bresearch\b", re.I)

# The likelihood table: (band, name, who meets it, words). Checked top to bottom; the first band whose words match
# decides. rare is checked first on purpose: a problem on the workout path that shows only with the largest text is
# still rare. "behind" is matched on the item's first clause only (what it is about, not what it leads to).
LIKELIHOOD = (
    ("rare", "Rare", "a few members, now and then (an odd setting or moment)",
     r"larg\w* text|big(?:ger)? (?:text|font)|\bfonts?\b|font scale|screen readers?|read (?:out|aloud)|spoken (?:name|date)|"
     r"keyboard focus|focus ring|contrast|by colou?r|sideways|narrow (?:window|phone)|landscape|tablet|offline|"
     r"no internet|without internet|weak line|lost answer|stalled|time limit|slow|"
     r"cannot (?:read|save)|double taps?|(?:press\w*|tap\w*|order|run) (?:it |them )?twice|twice in a row|"
     r"too-big|impossible (?:numbers?|values?)|full (?:device|store|storage)|size budget|midnight|month-end|festival|"
     r"a year later|without a year|no year|old data|older (?:phones?|versions?|app)|newer or older|their versions|"
     r"restart\w*|part-way|mid-way|off-wrist|seconds before|under-18|minors|formula|hindi digits|hinglish|"
     r"two or more branches|more than one gym|do not disturb|battery settings|silent mode|\boem\b|time ?zone|clock"),
    ("behind", "Behind the scenes", "no member directly (tests, releases, records)",
     r"\btest(?:s|ed)?\b(?! or live| message| payment)|\bCI\b|workflows?|nothing simulates|crash report\w*|release checks|releases are recorded|before release|cloud (?:build|run)|"
     r"change files|backlog|feature (?:list|map)|planning notes|set-up notes|dead-code|licen[cs]e|register of|"
     r"usage events|one person's accounts|security holes|written journeys|sales demo|log rows|nothing checks|"
     r"never decided|written down|launch checklist|live features|copied by hand into several files"),
    ("every", "Every workout", "every member, every workout (admin: every desk shift)",
     r"active workout|live workout|workout screen|watch workout|exercise card|set (?:row|box|table|card|entry)|"
     r"\b(?:warm-up|drop|working|next|each|completed|typed) sets?\b|\breps?\b|\bkg\b|"
     r"rest (?:time|timer|button|bar|alarm|alerts?|countdown|screen)|suggestion|target box|target numbers?|'i'|"
     r"running total|weight-lifted|drag\w* an exercise|\btick(?:s|ed|ing)?\b|\beffort\b|\brpe\b|heart rate|finish screen|"
     r"workout complete|keeps counting|screen dims|\bdim\b|\bcrown\b|kg lifted|replace an exercise|"
     r"swap\w* an exercise|past numbers"),
    ("weekly", "Weekly", "most members, about once a week",
     r"history|progress|charts?|strength score|muscles ready|body map|weigh-in|personal records?|\bPRs?\b|streak|\bshar(?:e|es|ing)\b|"
     r"what's new|messages?|\bnews\b|shop|orders?|reminders?|notifications?|pop-?ups?|alerts?|badges?|routines?|"
     r"gym plan|workout plans?|backups?|sync\w*|photos?|undo|gym tab|profile|leaderboard|offers?|refresh\w*|"
     r"search\w*|exports?|import\w*|calendar|week\w*|payments?|money|paying|\bpays?\b|\bbell\b"),
    ("setup", "Setup", "every member, once (sign-in, first run, account)",
     r"sign-?in|sign in|sign-?up|sign up|\bjoin\w*|first name|last name|verif\w*|whatsapp|splash|launch|\blogo|"
     r"install\w*|\bpair\w*|onboarding|tours?\b|welcome|consent|terms|privacy|notice|\bage\b|\bpin\b|erase|restore|"
     r"delete (?:my |their )?account|start over|\bplus\b|free month|trial|update prompt|invite\w*|\bqr\b|"
     r"new member|new owner|set-?up|identity|password"),
)
LIKELIHOOD_RE = {band: re.compile(words, re.I) for band, _, _, words in LIKELIHOOD}
# The admin app's every-day path (the desk shift): only for admin items, so a phone item that mentions desk staff
# is not counted as every workout.
ADMIN_EVERY_RE = re.compile(r"\bdesk\b|\bcheck-?ins?\b|\bdues\b|receipts?|\bcash\b|\bbell\b|\bdoor\b|entry-machine|"
                            r"\bfees?\b|payments?|\bpaid\b|today's", re.I)
# A failure or refusal is an odd moment when it is what the item is about ("When a read fails, ..."), not when it is
# what the item leads to ("..., so the first sign is a failure"): these words count in the head only.
RARE_HEAD_RE = re.compile(r"\bfail\w*|refus\w*", re.I)
BEHIND_LEAD = 30  # a behind-the-scenes word this early in the head names what the item is about
BAND_NAME = {band: name for band, name, _, _ in LIKELIHOOD}
BAND_WHO = {band: who for band, _, who, _ in LIKELIHOOD}
BAND_NAME["unclear"], BAND_WHO["unclear"] = "Cannot tell", "unclear from its words; placed after setup"
BAND_RANK = {b: i for i, b in enumerate(("every", "weekly", "setup", "unclear", "rare", "behind"))}
SECTIONS = {0: "Problems members meet", 1: "Rare problems (an odd setting or moment)",
            2: "Behind the scenes (no member sees it directly)", 3: "Your features and ideas (not problems)"}
HARM_NAME = {0: "S1 (most dangerous)", 1: "your find, broken today", 2: "S2 (serious)", 3: "your find",
             4: "S3 (smaller)", 5: "S4 (smallest)", 6: "feature", 7: "idea"}

# Screens: (key, name, surface, words, file paths). The item's own words decide first (its title, or a family's
# first clause, then the whole text); else most of its app files; else the surface's last row (the catch-all).
SCREEN_RULES = (
    ("routines", "Routines and plans", "phone", r"\broutines?\b|gym plan|imported routine|plan builder|rest picker",
     r"src/app/(?:routines|plan|programs|library)/|src/plan/|src/tracker/plans/"),
    ("active", "Active workout", "phone",
     r"active workout|live workout|workout screen|exercise card|set (?:row|box|table|card)|"
     r"\b(?:warm-up|drop|working|next|each|completed) sets?\b|\breps?\b|\bkg\b|rest (?:time|timer|button|bar)|"
     r"suggestion|target box|'i'|running total|weight-lifted|drag\w* an exercise|forgotten-workout|exercise",
     r"src/app/session/|src/tracker/components/(?:Set|Rest|Exercise|Live|Elapsed|Target|Suggest|Warm|Drop|Effort)|"
     r"src/tracker/(?:services/(?:suggest|liveTotal|rest|session)|engine/)"),
    ("finish", "Finish screen", "phone", r"finish screen|workout complete|after a weak day|finish sheet",
     r"(?:Finish|Complete|Summary)\w*\.tsx$"),
    ("signin", "Sign-in and joining", "phone",
     r"sign-?in|sign in|sign-?up|sign up|whatsapp|first name|last name|verif|join code|\bjoin|consent|under-18|"
     r"\bage\b|terms|\bPIN\b|invite|new member",
     r"src/onboarding/|src/app/j/|/auth"),
    ("start", "Start screen", "phone", r"splash|at launch|launch screen|\blogo", r"Splash"),
    ("gym", "Gym tab and shop", "phone",
     r"gym messages?|\bshop\b|orders?\b|gym tab|membership|gym mates|gym offer|leads?\b|\bUPI\b|\bnews\b",
     r"src/shop/|src/app/shop/|src/components/chat/"),
    ("profile", "Profile, history and progress", "phone",
     r"\bprofile\b|progress|charts?|strength score|muscles ready|body map|weigh-in|history|before and after|"
     r"photos?|calendar|\brecords?\b",
     r"src/components/(?:analytics|charts)/|src/app/(?:progress|photos|measures|measurements|report)/|"
     r"src/tracker/share/"),
    ("plus", "Plus and the coach", "phone", r"\bplus\b|free plan|free month|free-plan|subscription|\bcoach\b",
     r"src/ai/|forge-billing"),
    ("settings", "Settings, backup and erase", "phone",
     r"erase|restore|backups?|back up|exports?|settings?|switch(?:es)?\b|delete my account|start over|\bdemo\b|"
     r"spreadsheet",
     r"src/app/settings/|src/components/settings/|src/backup/|src/cloud/"),
    ("alerts", "Notifications and pop-ups", "phone",
     r"notifications?|reminders?|\balerts?\b|pop-?ups?|badges?|channels?|\btray\b|what's new|undo bars?",
     r"src/tracker/phone/reminders|forge-rest|Alert\w*\.tsx?$"),
    ("many", "Across the app", "phone", r"$^", r"$^"),
    ("watch-link", "Watch and phone link", "watch",
     r"\bsync\w*|\blink\b|copies|copy of|versions?|hand-off|reach (?:the )?phone|update prompt", r"$^"),
    ("watch", "Watch workout", "watch", r"$^", r"$^"),
    ("hq", "HQ dashboard", "admin", r"\bHQ\b", r"^apps/hq/|^deploy/hq/"),
    ("admin-ai", "Admin: assistant and AI", "admin", r"\bAI\b|assistant|credits?|spoken request", r"assist|aiMatch"),
    ("admin-money", "Admin: money and dues", "admin",
     r"money|\bdues\b|payments?|receipts?|\bcash\b|\bGST\b|refund|\bfee\b|\bpaid\b|prices?|\bUPI\b|\bpay\b",
     r"/pay\w*\.|Money|money|receipt"),
    ("admin-desk", "Admin: desk and check-in", "admin",
     r"\bdesk\b|check-?in|door|entry-machine|machines?\b|pass visits?|visits?\b|booking|classes", r"desk|door|entry"),
    ("admin-messages", "Admin: messages and alerts", "admin",
     r"messages?|\bbell\b|alerts?|pop-?ups?|\bsends?\b|whatsapp|reminders?|notifications?", r"push|alert|bell"),
    ("admin-members", "Admin: members and gym", "admin",
     r"members?\b|import|excel|branch|staff|stopped coming|pause|status changes", r"member|branch"),
    ("admin", "Admin app", "admin", r"$^", r"$^"),
    ("server", "Server", "server", r"$^", r"$^"),
    ("web", "Website and store listing", "web", r"$^", r"$^"),
)
SCREEN_TEXT_RE = {k: re.compile(t, re.I) for k, _, _, t, _ in SCREEN_RULES}
SCREEN_PATH_RE = {k: re.compile(p) for k, _, _, _, p in SCREEN_RULES}
NEW_SCREEN_NAME = {k: n for k, n, _, _, _ in SCREEN_RULES}
APP_PATH_RE = re.compile(r"^(?:apps|packages|supabase|deploy)/")
TEST_PATH_RE = re.compile(r"(?:^|/)(?:test|tests|e2e|qa|__tests__)/|\.test\.|\.spec\.|^\.github/|^scripts/|^docs/")

# The iPhone table. redo: Android-only code; check: shared code that may behave differently on an iPhone.
REDO_PATH_RE = re.compile(r"^apps/mobile/android/|^apps/mobile/modules/[^/]+/android/|\.(?:kt|kts|java|gradle)$|"
                          r"AndroidManifest\.xml$|(?:^|/)wear/|^\.github/workflows/(?:play|release-apk|wear)")
REDO_WORDS_RE = re.compile(
    r"health connect|wear os|\bwatch\b|back button|back-button|keyboard|notifications?|reminders?|\bpush\b|"
    r"channels?\b|lock screen|\bandroid\b|kotlin|google play|play (?:store|billing|rules|console|listing)|widgets?|"
    r"edge-to-edge|navigation bar|do not disturb|battery settings|\boem\b", re.I)
CHECK_WORDS_RE = re.compile(
    r"larg\w* text|big(?:ger)? (?:text|font)|\bfonts?\b|screen readers?|spoken|read out|sideways|phone turns|"
    r"turn(?:ing)? the phone|rotat\w*|narrow|scroll\w*|drag\w*|gesture|swipe|haptic|sounds?\b|background|closed-app|"
    r"app (?:is|being) closed|permissions?|\bshar(?:e|es|ing)\b|backups?|\bdrive\b|restore|photos?|camera|"
    r"purchase|\bplus\b|subscription|time ?zone|midnight|deep links?|invite links?|verified links?|safe area|"
    r"status bar|splash|launch|google sign|apple|icloud|iphone|\bios\b|update (?:check|prompt|path)|install\w*",
    re.I)
IPHONE_WORDS_RE = re.compile(r"iphone|apple|\bios\b", re.I)
SMALL_RE = re.compile(r"\b(?:words?|wording|labels?|colou?rs?|spacing|text|says|reads|lines?|'i'|icons?|names?|"
                      r"plural|caption|repeated)\b", re.I)


def waits_for_yes(text):
    """True when the item changes what a person sees, reads or does, or when the text cannot tell (safer).
    A design word always flags; otherwise a plumbing word (server, data, test, crash...) clears it."""
    return bool(UI_RE.search(text or "")) or not NONUI_RE.search(text or "")


def natural(key):
    m = re.match(r"([A-Za-z]+)-?(\d+)", key or "")
    return (m.group(1), int(m.group(2)), key) if m else (key or "", 0, key or "")


def screen_of(*texts, area=""):
    """The screen an item is about: the first text (its title) decides before the longer ones; his area column is
    the fallback when no text names a screen."""
    for text in texts:
        for key, _, pat in SCREENS:
            if re.search(pat, text or "", re.I):
                return key
    return AREA_SCREEN.get((area or "").strip().lower(), "other")


def clip(text, limit=120):
    text = re.sub(r"\s+", " ", (text or "").strip())
    if len(text) <= limit:
        return text
    cut = text[:limit - 3].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "..."


def plain_title(cause):
    """A family's title: its cause, whole when it fits one glance (the harm often sits in the second half);
    a long cause is cut at its first ', so' / ', because' / ';' clause, then its brackets go."""
    s = re.sub(r"\s+", " ", (cause or "").strip()).rstrip(". ")
    if len(s) > 150:
        for sep in (", so ", ", because ", "; ", " because ", ": "):
            i = s.find(sep)
            if i > 40:
                s = s[:i]
                break
    if len(s) > 150:
        s = re.sub(r"\s*\([^)]*\)", "", s)
    s = clip(s, 150)
    return s if s.endswith("...") else s + "."


def cell(text):
    return re.sub(r"\s+", " ", str(text or "")).replace("|", "/").strip()


def read_text(path):
    with open(path, encoding="utf-8", newline="") as f:
        return f.read()


def table_rows(text, first_cell_re):
    out = []
    for line in text.replace("\r\n", "\n").split("\n"):
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if cells and re.match(first_cell_re, cells[0]):
            out.append(cells)
    return out


def load_backlog(inbox_text):
    t = inbox_text.replace("\r\n", "\n")
    i = t.find("\n## Feature backlog")
    if i < 0:
        return []
    j = t.find("\n## ", i + 5)
    sec = t[i:j if j > 0 else len(t)]
    rows = []
    for cells in table_rows(sec, r"F\d+\s"):
        if len(cells) < 3:
            continue
        m = FIX_ROW_RE.match(cells[0])
        details, how = cells[2], (cells[3] if len(cells) > 3 else "")
        rows.append({"id": "F" + m.group(1), "num": int(m.group(1)), "title": m.group(2).strip(),
                     "status": cells[1], "details": details, "how": how,
                     "fix": "[Fix]" in details, "olinks": re.findall(r"\bO-\d+\b", details + " " + how)})
    return rows


def load_observations(text):
    rows = []
    for cells in table_rows(text, r"O-\d+$"):
        if len(cells) < 4:
            continue
        status = cells[3]
        if re.match(r"(done|built|not mettleup|not doing)", status, re.I):
            kind = "closed"
        elif re.match(r"idea", status, re.I):
            kind = "idea"
        else:
            kind = "open"
        rows.append({"id": cells[0], "area": cells[1], "text": cells[2], "status": status, "kind": kind,
                     "flinks": re.findall(r"\bF\d+\b", cells[2] + " " + status)})
    return rows


def load_cards(root):
    cards = []
    for path in sorted(glob.glob(os.path.join(root, CARDS, "*.json"))):
        if os.path.basename(path).startswith("_"):
            continue
        try:
            with open(path, encoding="utf-8") as f:
                c = json.load(f)
        except (OSError, ValueError):
            continue
        if not isinstance(c, dict) or not c.get("id"):
            continue
        findings = [str(x) for x in (c.get("findings") or [])]
        named_text = str(c.get("title") or "") + " " + " ".join(findings)
        family = str(c.get("family") or "")
        # The family text names audit families only when it starts with one ("D-01 ...", "C-01 (...) + A-02 ...");
        # a family text that mentions an id in passing ("which is how D-01 slipped") names nothing.
        fam_named = family if FAMILY_ID_RE.match(family.strip()) else ""
        # R-790: many cards list the audit families they hold in "sub_families"; those name the family too.
        fam_named += " " + " ".join(str(x) for x in (c.get("sub_families") or []))
        files = [re.split(r" \(", str(f), 1)[0].strip() for f in (c.get("file_boundary") or [])]
        src_finds, src_fams = plan_source(root, findings)
        cards.append({"id": c["id"], "status": str(c.get("status") or "").lower(), "title": str(c.get("title") or ""),
                      "family": family, "touches": c.get("touches"), "lane": str(c.get("lane") or ""),
                      "files": [f for f in files if f],
                      "gates": c.get("gates") if isinstance(c.get("gates"), dict) else None,
                      "waits_for_him": str(c.get("waits_for_him") or "").strip(),
                      "findings": set(findings), "plan_finds": src_finds, "part_families": src_fams,
                      "owner_ids": set(OWNER_ID_RE.findall(named_text)),
                      "family_ids": set(FAMILY_ID_RE.findall(named_text + " " + fam_named))})
    return cards


CHANGE_RE = re.compile(r"openspec/changes/([a-z0-9][a-z0-9-]*)")
FINDING_RE = re.compile(r"\bFN-[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*-\d+\b(?! in part)")


def plan_source(root, findings):
    """26 Dec 2026: since the OpenSpec reset a card names its plan (openspec/changes/<name>), and only the plan's
    "Source:" line names the audit finds it repairs. Returns (find ids, audit group ids) of those lines. A group id
    there means a part of the group, never the whole group: only the card itself can close a group."""
    finds, fams = set(), set()
    for name in {m for f in findings for m in CHANGE_RE.findall(f)}:
        paths = [os.path.join(root, "openspec", "changes", name, "proposal.md")]
        paths += glob.glob(os.path.join(root, "openspec", "changes", "archive", "????-??-??-" + name, "proposal.md"))
        for p in paths:
            for line in read_text(p).splitlines() if os.path.exists(p) else ():
                if re.match(r"\s*(?:- )?Source:", line):
                    finds |= set(FINDING_RE.findall(line))
                    fams |= set(FAMILY_ID_RE.findall(line))
    return finds, fams


LIVE_DB = os.path.join("docs", "release", "live-db.json")
WAITS_FOR_HIM = os.path.join("docs", "release", "waits-for-him.json")
STORE_TRUTH = os.path.join("docs", "release", "store-truth.json")
PART_NAME = {"phone": "phone app", "watch": "watch app", "panel": "admin panel", "hq": "HQ", "db": "gym database"}
MIGRATION_RE = re.compile(r"^supabase/migrations/(\d{4})")
FUNCTION_RE = re.compile(r"^supabase/functions/([^/]+)/")


def part_of(path):
    """Which live thing a file ships in: phone, watch, panel, hq, db, or main (live once on main: scripts, CI,
    tests, tools, the iPhone folder (no App Store release yet), docs)."""
    p = path.replace("\\", "/")
    if p.startswith("apps/mobile/android/wear/"):
        return "watch"
    if p.startswith("apps/mobile/ios/"):
        return "main"
    if p.startswith(("apps/mobile/", "packages/")):
        return "phone"
    if p.startswith(("apps/dashboard/", "deploy/panel/")):
        return "panel"
    if p.startswith(("apps/hq/", "deploy/hq/")):
        return "hq"
    if MIGRATION_RE.match(p) or FUNCTION_RE.match(p):
        return "db"
    return "main"


def _git(root, *args, wait=120):
    try:
        r = subprocess.run(["git", "-C", root] + list(args), capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=wait)
        return r.stdout if r.returncode == 0 else ""
    except (OSError, subprocess.SubprocessError):
        return ""


def live_refs(root):
    """{part: (ref name, set of commits it holds)} for what members and gyms really run: the phone and watch versions
    Google Play serves (docs/release/store-truth.json), the newest admin panel and HQ deploy tags. A part whose ref
    is missing (no tags in a shallow copy) is absent, so nothing in it counts as Live."""
    refs = {}
    try:
        with open(os.path.join(root, STORE_TRUTH), encoding="utf-8") as f:
            truth = json.load(f)
    except (OSError, ValueError):
        truth = {}
    # The public Play page shows no version number any more, so the store read cannot prove a newer one. A backlog row
    # moved by hand after a look at Google Play ("Published in vX", store_truth.py HAND_MOVE) proves it too, up to the
    # newest version that Play's production holds.
    num = lambda v: tuple(int(x) for x in str(v or "0").split("."))  # noqa: E731
    rows = re.findall(r"\| Live \| Published in v?(\d+\.\d+\.\d+)", read_text(os.path.join(root, INBOX)))
    seen = [v for v in rows if num(v) <= num(truth.get("phone_production_completed"))]
    phone = max(seen + [str(truth.get("phone_live") or "0")], key=num)
    if phone != "0":
        refs["phone"] = "v" + phone
    if truth.get("wear_production"):
        refs["watch"] = "v" + str(truth["wear_production"])
    for part, pat in (("panel", "deploy-panel-*"), ("hq", "deploy-hq-*")):
        tags = _git(root, "tag", "--list", pat, "--sort=-creatordate").split()
        if tags:
            refs[part] = tags[0]
    out = {}
    for part, ref in refs.items():
        held = set(_git(root, "rev-list", ref).split())
        if held:
            out[part] = (ref, held)
    return out


def live_db(root):
    try:
        with open(os.path.join(root, LIVE_DB), encoding="utf-8") as f:
            d = json.load(f)
        migs = set(d.get("migrations") or {})
        upto, nope = str(d.get("live_up_to") or ""), set(d.get("not_live_known") or {})
        if upto.isdigit():  # old files the live database was proved to hold, minus the ones found missing
            migs |= {"%04d" % n for n in range(1, int(upto) + 1)} - nope
        return migs - nope, set(d.get("functions") or {})
    except (OSError, ValueError):
        return set(), set()


def card_commits(root):
    """card id -> [(commit, [files outside docs/])] for every commit on HEAD whose message names the card. Reverts
    are left out (a revert names the card too)."""
    # 26 Dec 2026: on a busy laptop this read takes over 2 minutes. It gave up without a word, and every fix then
    # counted as "not live" (24 Dec: 9 live). It now has 15 minutes, and a read that fails stops the count.
    log = _git(root, "log", "--format=\x01%H\x02%s\x02%b\x02", "--name-only", "HEAD", "--", ".", ":(exclude)docs",
               wait=900)
    if not log and _git(root, "rev-parse", "--verify", "HEAD"):
        raise SystemExit("fix queue: git gave no list of commits, so no fix can be proven live. Nothing was written; "
                         "run it again when the laptop is less busy.")
    out = {}
    for chunk in log.split("\x01")[1:]:
        parts = chunk.split("\x02")
        if len(parts) < 4 or parts[1].startswith("Revert"):
            continue
        files = [f.strip() for f in parts[3].splitlines() if f.strip()]
        for cid in set(re.findall(r"\bR-\d+\b", parts[1] + " " + parts[2])):
            out.setdefault(cid, []).append((parts[0], files))
    return out


def _gate_done(card, prefix):
    g = card.get("gates")
    if g is None:
        return None
    return any(k.startswith(prefix) and isinstance(v, dict) and v.get("done") is True for k, v in g.items())


def built_and_proven(card):
    """26 Dec 2026: a card that is still marked active, with its build, proof and review gates (G4, G5, G6) all done,
    is finished work: only its live step or its paper is open. It counted as "being fixed" before."""
    return card["status"] == "active" and all(_gate_done(card, g) for g in ("G4", "G5", "G6"))


def card_where(root, cards):
    """R-981. card id -> (where, why) for every waiting or done card, and every active card that is built and proven:
      you       the card holds "waits_for_him" (his open question or a yes he has not given, quoted)
      live      built, and every code commit is inside what members and gyms run (phone/watch version on Play,
                panel/HQ deploy tag, database change listed in docs/release/live-db.json); code that only touches
                scripts, CI, tests or docs is live on main
      release   built and proven (G4-G6 done; a done card counts as proven), but some code is not live yet, or no
                commit names the card while its files include app, panel, HQ or database code (cannot prove Live)
      building  some app/panel/HQ/database code is on main but the build or its proof is not finished
      none      no code yet and no question for him: parked, not started"""
    refs = live_refs(root)
    migs, fns = live_db(root)
    commits = card_commits(root)
    out = {}
    for c in cards:
        st = c["status"]
        if st not in ("waiting", "done") and not built_and_proven(c):
            continue
        if c.get("waits_for_him") and st == "waiting":
            out[c["id"]] = ("you", c["waits_for_him"])
            continue
        built = st == "done" or _gate_done(c, "G4")
        proven = st == "done" or (_gate_done(c, "G5") and _gate_done(c, "G6"))
        cs = commits.get(c["id"], [])
        if built is None:  # an old card without gates: its code on main is the build
            built = proven = bool(cs)
        deploy_parts, not_live = set(), set()
        for h, files in cs:
            for f in files:
                part = part_of(f)
                if part == "main":
                    continue
                deploy_parts.add(part)
                if part == "db":
                    m, fn = MIGRATION_RE.match(f), FUNCTION_RE.match(f)
                    if (m and m.group(1) not in migs) or (fn and fn.group(1) not in fns):
                        not_live.add((m.group(1) if m else fn.group(1)) + " (database change)")
                elif part not in refs or h not in refs[part][1]:
                    not_live.add(PART_NAME[part])
        if not built:
            if deploy_parts:
                out[c["id"]] = ("building", "some code is on main, the build is not finished")
            else:
                out[c["id"]] = ("none", "no code yet")
            continue
        if not cs and any(part_of(f) != "main" for f in c["files"]):
            out[c["id"]] = ("release" if proven else "building",
                            "no commit names the card, so it cannot be proven live")
        elif not not_live:
            where = ", ".join(sorted(PART_NAME[p] + " " + refs[p][0] for p in deploy_parts if p in refs))
            out[c["id"]] = ("live", "live: " + (where or "tooling on main") +
                            (", database changes applied" if "db" in deploy_parts else ""))
        elif proven:
            out[c["id"]] = ("release", "not live yet: " + ", ".join(sorted(not_live)))
        else:
            out[c["id"]] = ("building", "built, proof not finished; not live yet: " + ", ".join(sorted(not_live)))
    return out


def touches_of(card):
    return [str(x).strip().lower() for x in (card.get("touches") or [])]


def wave_order(plan):
    order = {}
    for bi, b in enumerate(plan.get("batches") or []):
        for pi, fid in enumerate(b.get("families") or []):
            order.setdefault(fid, (b.get("wave") or 999, bi, pi))
    return order


def family_members(root):
    path = os.path.join(root, FAMILIES)
    if not os.path.exists(path):
        return {}
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    out = {}
    for m in data.get("masters") or []:
        for s in m.get("sub_families") or []:
            out[s["id"]] = set(s.get("members") or [])
    return out


def new_item(key, kind, title, sources, flag_text, tier, group="", screen="other", order=(), match=None, head=None):
    return {"key": key, "kind": kind, "title": title, "sources": list(dict.fromkeys(sources)), "flag_text": flag_text,
            "tier": tier, "group": group, "screen": screen, "order": order, "cards": [], "status": "To do",
            "match": flag_text if match is None else match, "head": title if head is None else head, "files": []}


def parse_parity(root):
    """{repo path: feature id} for every shared file PARITY.yaml lists under a feature the iPhone has not done."""
    path = os.path.join(root, PARITY)
    if not os.path.exists(path):
        return {}
    out = {}
    for block in re.split(r"\n\s*- id:\s*", read_text(path).replace("\r\n", "\n"))[1:]:
        fid = block.split()[0] if block.split() else "?"
        ios = re.search(r"\n\s*ios:\s*(\S+)", block)
        m = re.search(r"\bfiles:\s*\[([^\]]*)\]", block)
        if not m or (ios and ios.group(1) == "done"):
            continue
        for f in m.group(1).split(","):
            f = f.strip().strip("'\"")
            if f:
                out["apps/mobile/" + f] = fid
    return out


def first_clause(text):
    """What an item is about: its text up to the first ', so' / ', because' / ';' / ':' (not what it leads to)."""
    s = re.sub(r"\s+", " ", text or "").strip()
    cuts = [s.find(sep) for sep in (", so ", ", because ", "; ", " because ", ": ", ", which ")]
    cuts = [i for i in cuts if i > 20]
    return s[:min(cuts)] if cuts else s


def bare(text):
    """Text without its brackets: a list of states or a side note in brackets is not what the item is about."""
    prev = None
    while prev != text:
        prev, text = text, re.sub(r"\([^()]*\)", " ", text or "")
    return re.sub(r"\s+", " ", text).strip()


def likelihood_of(text, surface, head="", screen=""):
    """(band, the words that decided). The LIKELIHOOD table, first match wins, with these refinements: 'rare' words
    are looked for with brackets removed (a list of states or examples in brackets is not the odd condition), and
    failure words only in the head; 'behind' is looked for in the head only (what it is about, not what it leads
    to); an item whose head opens with a behind-the-scenes subject ("Phone tests never...") is behind even when a
    rare word follows; the admin app's desk words count as every day only on the admin app; and on the sign-in and
    start screens the setup words come before the weekly ones."""
    head = bare(head or first_clause(text))
    lead = LIKELIHOOD_RE["behind"].search(head)
    if lead and lead.start() < BEHIND_LEAD:
        return "behind", lead.group(0)
    m = LIKELIHOOD_RE["rare"].search(bare(text)) or RARE_HEAD_RE.search(head)
    if m:
        return "rare", m.group(0)
    if lead:
        return "behind", lead.group(0)
    # The every-workout words are the member's workout path; the admin app's every-day path is the desk shift.
    every = ADMIN_EVERY_RE if surface == "admin" else LIKELIHOOD_RE["every"]
    m = every.search(text or "")
    if m:
        return "every", m.group(0)
    for band in ("setup", "weekly") if screen in ("signin", "start") else ("weekly", "setup"):
        m = LIKELIHOOD_RE[band].search(text or "")
        if m:
            return band, m.group(0)
    if surface == "watch":
        return "every", "the watch is worn for the workout"
    return "unclear", ""


def surface_of(kind, raw_surface, title, text, old_screen):
    if kind == "family":
        return PLAN_SURFACE.get(raw_surface, "server")
    if WEB_WORDS.search(title or ""):
        return "web"
    if old_screen == "watch":
        return "watch"
    if old_screen == "admin":
        return "admin"
    if old_screen in MEMBER_SCREENS:
        return "phone"
    if re.search(r"member app", text or "", re.I):
        return "phone"
    # A find whose title names a member-app screen (and no admin or server word) is on the phone, even when its
    # details mention the server ("Shop: Place order spins ... on a server older than 0020").
    if not ADMIN_WORDS.search(title or "") and not SERVER_WORDS.search(title or "") and any(
            SCREEN_TEXT_RE[k].search(title or "") for k, _, surf, _, _ in SCREEN_RULES if surf == "phone"):
        return "phone"
    if ADMIN_WORDS.search(text or ""):
        return "admin"
    if SERVER_WORDS.search(text or ""):
        return "server"
    return "phone"


def app_files(files, surface=""):
    out = [f for f in files if APP_PATH_RE.match(f) and not TEST_PATH_RE.search(f)]
    if surface in ("phone", "watch"):
        out = [f for f in out if f.startswith(("apps/mobile/", "packages/"))]
    elif surface == "admin":
        out = [f for f in out if not f.startswith("apps/mobile/")]
    return out


def screen_rule_of(surface, texts, files, raw_surface=""):
    """The screen key: the first text that names a screen of this surface (brackets removed), else the screen most
    of its app files sit on (half or more), else the surface's catch-all row (phone: across the app)."""
    rules = [r[0] for r in SCREEN_RULES if r[2] == surface]
    if surface == "admin" and raw_surface == "hq":
        return "hq"
    # The table runs from specific rows to broad ones, so the first row that matches wins; a list in brackets is a
    # side note ("Progress maths ... (join date ...)" is about progress, not sign-in), so brackets are removed first.
    for t in texts:
        t = bare(t)
        for key in rules:
            if SCREEN_TEXT_RE[key].search(t):
                return key
    code = app_files(files, surface)
    if code:
        votes = {}
        for f in code:
            k = next((key for key in rules if SCREEN_PATH_RE[key].search(f)), None)
            if k:
                votes[k] = votes.get(k, 0) + 1
        if votes:
            best = max(votes, key=lambda k: (votes[k], -rules.index(k)))
            if votes[best] * 2 >= len(code):
                return best
    return rules[-1]


def iphone_of(surface, text, files, parity):
    """(shared | redo | check, why). Files decide first (they are what the fix really touches), then words."""
    if surface == "watch":
        return "redo", "Wear OS watch app: the Apple Watch needs its own version"
    if surface != "phone":
        m = IPHONE_WORDS_RE.search(text or "")
        return ("check", "names " + m.group(0)) if m else ("shared", "not phone code: both phones get it")
    code = app_files(files, "phone")
    android = [f for f in code if REDO_PATH_RE.search(f)]
    # Android-only files decide when they are a real share of the fix (a third or more); a long shared fix that
    # also touches one Android file is a check, not a redo.
    if android and len(android) * 3 >= len(code):
        return "redo", "touches Android-only " + android[0]
    m = None if code else REDO_WORDS_RE.search(text or "")
    if m:
        return "redo", "Android-only: " + m.group(0)
    if android:
        return "check", "mostly shared, but also touches Android-only " + android[0]
    f = next((f for f in code if f in parity), None)
    if f:
        return "check", "touches " + f + " (switches on Android: " + parity[f] + ")"
    m = CHECK_WORDS_RE.search(text or "")
    if m:
        return "check", "may differ on iPhone: " + m.group(0)
    return "shared", "shared phone code: the iPhone gets the fix too"


def harm_of(it):
    if it["kind"] == "family":
        return {"S1": 0, "S2": 2, "S3": 4}.get(it.get("severity", ""), 5)
    if it["kind"] == "fix":
        return 1
    return {"feature": 6, "idea": 7}.get(it["group"], 3)


def small_of(it):
    if it["kind"] == "family":
        return it.get("severity") == "S4" or it.get("lane") == "light"
    if it["group"] in ("feature", "idea"):
        return False
    if it["kind"] == "card":
        return it.get("lane") == "light"
    return bool(SMALL_RE.search(it["title"] or ""))


def build_queue(root, where=None):
    with open(os.path.join(root, PLAN), encoding="utf-8") as f:
        plan = json.load(f)
    members = family_members(root)
    waves = wave_order(plan)
    parity = parse_parity(root)
    inbox_text = read_text(os.path.join(root, INBOX))
    backlog = load_backlog(inbox_text)
    by_f = {r["id"]: r for r in backlog}
    obs = load_observations(read_text(os.path.join(root, OBSERVATIONS)))
    cards = load_cards(root)
    # R-981: a waiting card's real state decides what it means. Live or built-and-proven = done (it closes what it
    # names, as Live or Waiting for release); partly built = in progress; his open question = waits for him; no code
    # and no question = parked (its item stays to fix).
    try:  # cards whose own file cannot take a waits_for_him line
        with open(os.path.join(root, WAITS_FOR_HIM), encoding="utf-8") as f:
            extra = json.load(f).get("cards") or {}
    except (OSError, ValueError):
        extra = {}
    for c in cards:
        if not c.get("waits_for_him") and extra.get(c["id"]):
            c["waits_for_him"] = str(extra[c["id"]])
    wh = card_where(root, cards) if where is None else where
    for c in cards:
        w, why = wh.get(c["id"], ("", ""))
        c["where"], c["where_why"], c["raw_status"] = w, why, c["status"]
        if c["status"] == "waiting" or (c["status"] == "active" and w in ("live", "release")):
            c["status"] = {"you": "waiting", "live": "done", "release": "done", "building": "active",
                           "none": "parked"}.get(w, "waiting")
    items = {}

    # Audit families: S1 -> tier 1, S2 -> tier 4, the rest -> polish.
    for g in plan.get("groups") or plan.get("full") or []:
        worst = str(g.get("worst") or "")
        tier, group = {"S1": (1, ""), "S2": (4, "")}.get(worst, (5, "polish"))
        cause = str(g.get("cause") or "")
        it = new_item(g["id"], "family", plain_title(cause), [g["id"]], cause + " " + str(g.get("guard") or ""),
                      tier, group, screen=str(g.get("surface") or "other"),
                      order=({"S3": 0, "S4": 1}.get(worst, 2),) + waves.get(g["id"], (999, 0, 0)),
                      match=cause, head=first_clause(cause))
        it["severity"], it["members"] = worst, members.get(g["id"], set())
        it["lane"], it["raw_surface"] = str(g.get("lane") or ""), str(g.get("surface") or "")
        it["files"] = [str(x) for x in (g.get("files") or [])]
        items[it["key"]] = it

    # His finds broken today: Planned + [Fix].
    for r in backlog:
        if r["fix"] and r["status"].lower() == "planned":
            text = " ".join((r["title"], r["details"], r["how"]))
            cls = next((i for i, (_, rx) in enumerate(T2_CLASSES) if rx.search(text)), len(T2_CLASSES))
            scr = screen_of(r["title"], r["details"])
            it = new_item(r["id"], "fix", r["title"], [r["id"]] + r["olinks"], text, 2, screen=scr,
                          order=(cls, SCREEN_RANK.get(scr, 99), r["num"]), match=r["title"] + " " + r["details"])
            items[it["key"]] = it
    fix_keys = {k for k, it in items.items() if it["kind"] == "fix"}

    # His observations: join the [Fix] rows they belong to; else one item per backlog row (or per O-row).
    closed = []
    for o in obs:
        cands = [r["id"] for r in backlog if o["id"] in r["olinks"]] + o["flinks"]
        cands = list(dict.fromkeys(c for c in cands if c in by_f))
        if o["kind"] == "closed":
            closed.append({"key": o["id"], "why": "his list says: " + o["status"],
                           "where": "release" if re.match(r"built", o["status"], re.I) else "live"})
            continue
        fixes = [c for c in cands if c in fix_keys]
        if fixes:
            for c in fixes:
                items[c]["sources"] = list(dict.fromkeys(items[c]["sources"] + [o["id"]]))
                items[c]["flag_text"] += " " + o["text"]
                items[c]["match"] += " " + o["text"]
            continue
        open_rows = [c for c in cands if by_f[c]["status"].lower() not in ("live", "not doing", "done")]
        row = by_f[open_rows[0]] if open_rows else None
        key = row["id"] if row else o["id"]
        if key in items:
            items[key]["sources"] = list(dict.fromkeys(items[key]["sources"] + [o["id"]]))
            items[key]["flag_text"] += " " + o["text"]
            items[key]["match"] += " " + o["text"]
            continue
        title = row["title"] if row else clip(re.split(r"(?<=\.)\s", o["text"])[0], 120)
        text = o["text"] + (" " + row["title"] + " " + row["how"] if row else "")
        scr = screen_of(row["title"] if row else "", o["text"], area=o["area"])
        if o["kind"] == "idea":
            tier, group = 5, "idea"
        elif o["area"].strip().lower() in MEMBER_AREAS:
            tier, group = 3, ""
            if scr not in MEMBER_SCREENS:
                scr = AREA_SCREEN.get(o["area"].strip().lower(), "active")
        else:
            tier, group = 5, "feature"
        sources = ([row["id"]] if row else []) + [o["id"]]
        items[key] = new_item(key, "owner", title, sources, text, tier, group, screen=scr,
                              match=title + " " + o["text"])

    # Cards: attach, close, or stand alone.
    unplaced = []
    for c in cards:
        hit = False
        for it in items.values():
            if it["kind"] == "family":
                named = it["key"] in c["family_ids"]
                overlap = bool(it["members"] & c["findings"])
                full = bool(it["members"]) and it["members"] <= c["findings"] | c["plan_finds"]
                by_plan = full or it["key"] in c["part_families"] or bool(it["members"] & c["plan_finds"])
            else:
                named = bool(set(it["sources"]) & c["owner_ids"])
                overlap = full = by_plan = False
            if named or overlap or by_plan:
                # A card that only its plan's "Source:" line ties to a group still counts as a fix of its own.
                hit = hit or named or overlap or full
                it["cards"].append({"id": c["id"], "status": c["status"], "closes": c["status"] == "done" and
                                    (named or full), "part": not (named or full), "touches": touches_of(c),
                                    "files": c["files"], "where": c["where"], "why": c["where_why"]})
        if hit or c["status"] in ("done", "skipped"):
            # R-981: a done card that matches no source item is a fix on its own (it stood on the list as its own
            # item while open): it counts as closed, Live or Waiting for release, instead of vanishing.
            if not hit and c["status"] == "done" and touches_of(c) != ["none"] and not (
                    c["files"] and not any(APP_PATH_RE.match(f) for f in c["files"])):
                closed.append({"key": c["id"], "why": "card " + c["id"] + " (" + c["where_why"] + "): " +
                               clip(c["title"], 120), "where": c["where"]})
            continue
        tooling = bool(c["files"]) and not any(APP_PATH_RE.match(f) for f in c["files"])
        if touches_of(c) == ["none"] or tooling:
            unplaced.append({"key": c["id"], "title": clip(c["title"], 160),
                             "why": "a card that matches no source item and changes no app code (touches none, or "
                                    "its files are all scripts and docs): audit or tool work, not a fix"})
            continue
        scr = screen_of(c["title"], c["family"])
        member = scr in MEMBER_SCREENS
        it = new_item(c["id"], "card", clip(c["title"], 120), [c["id"]], c["title"] + " " + c["family"],
                      3 if member else 5, "" if member else "work", screen=scr, match=c["title"])
        it["lane"] = c["lane"]
        it["cards"].append({"id": c["id"], "status": c["status"], "closes": False, "part": False,
                            "touches": touches_of(c), "files": c["files"], "where": c["where"],
                            "why": c["where_why"]})
        items[it["key"]] = it

    open_items = []
    for it in items.values():
        sts = {x["status"] for x in it["cards"]}
        # 26 Dec 2026: a card that names the whole group and is not started yet holds the rest of it: not finished.
        rest = any(x["status"] == "parked" and not x["part"] for x in it["cards"])
        if any(x["closes"] for x in it["cards"]) and not sts & {"active", "waiting"} and not rest:
            shut = [x for x in it["cards"] if x["closes"]]
            live = all(x["where"] == "live" for x in shut)
            closed.append({"key": it["key"], "why": "closed by card " + ", ".join(
                x["id"] + (" (" + x["why"] + ")" if x["why"] else "") for x in shut),
                "where": "live" if live else "release"})
            continue
        # Doing / Waiting only when a card covers the whole item; a card holding some of a family's findings is
        # shown as "part" and the family stays To do, so a free helper can still take the rest.
        whole = {x["status"] for x in it["cards"] if not x["part"]}
        it["status"] = "Doing" if "active" in whole else "Waiting" if "waiting" in whole else "To do"
        if it["kind"] != "family":
            it["files"] = list(dict.fromkeys(f for x in it["cards"] for f in x["files"]))
        derive(it, parity)
        open_items.append(it)

    open_items.sort(key=rank_key)
    open_items = batch_small(open_items)
    out = []
    nxt = 0
    for rank, it in enumerate(open_items, 1):
        state = STATE_NAME[it["status"]]
        if it["status"] == "To do":
            nxt += 1
        out.append({"rank": rank, "next": nxt if it["status"] == "To do" else None,
                    "section": it["section"], "section_name": SECTIONS[it["section"]],
                    "surface": it["surface"], "surface_name": SURFACE_TITLE[it["surface"]],
                    "screen": it["screen_key"], "screen_name": NEW_SCREEN_NAME[it["screen_key"]],
                    "likelihood": it["band"], "likelihood_name": BAND_NAME[it["band"]],
                    "likelihood_who": BAND_WHO[it["band"]], "likelihood_why": it["band_why"],
                    "harm": "a change card already open" if it["kind"] == "card" else HARM_NAME[it["harm"]],
                    "small": it["small"],
                    "iphone": it["iphone"], "iphone_why": it["iphone_why"],
                    "state": state, "tier": it["tier"], "tier_name": TIER_NAMES[it["tier"]], "group": it["group"],
                    "key": it["key"], "kind": it["kind"], "title": it["title"], "sources": it["sources"],
                    "severity": it.get("severity", ""),
                    "cards": [{"id": x["id"], "status": x["status"], "part": x["part"], "where": x["where"]}
                              for x in it["cards"]],
                    "status": it["status"],
                    # Some of its problems are repaired by a finished card; the rest is still open.
                    "part_done": any(x["status"] == "done" for x in it["cards"]),
                    # Kept from R-668 as a plain fact ("changes what people see"); no lane waits for his yes any
                    # more (owner, 29 Nov 2026), so nothing is held back by it.
                    "waits_for_yes": (it["kind"] == "owner" and it["group"] in ("feature", "idea"))
                    or any(x["status"] in ("active", "waiting") and not x["part"] and set(x["touches"]) & UI_TOUCHES
                           for x in it["cards"])
                    or waits_for_yes(it["flag_text"])})
    counts = {"open": len(out), "closed": len(closed), "unplaced": len(unplaced),
              "to_fix": sum(1 for x in out if x["status"] == "To do"),
              "in_progress": sum(1 for x in out if x["status"] == "Doing"),
              "waiting": sum(1 for x in out if x["status"] == "Waiting"),
              "waits_for_yes": sum(1 for x in out if x["waits_for_yes"]),
              "closed_live": sum(1 for x in closed if x.get("where") == "live"),
              "closed_release": sum(1 for x in closed if x.get("where") == "release"),
              "sections": {}, "likelihood": {}, "iphone": {k: 0 for k in IPHONE_TAGS}}
    for x in out:
        sec = counts["sections"].setdefault(str(x["section"]), {"name": x["section_name"], "items": 0,
                                                                 "surfaces": {s: 0 for s in SURFACES}})
        sec["items"] += 1
        sec["surfaces"][x["surface"]] += 1
        counts["likelihood"][x["likelihood"]] = counts["likelihood"].get(x["likelihood"], 0) + 1
        counts["iphone"][x["iphone"]] += 1
    counts["sections"] = dict(sorted(counts["sections"].items()))
    closed.sort(key=lambda x: natural(x["key"]))
    return {"items": out, "closed": closed, "unplaced": unplaced, "counts": counts}


IPHONE_TAGS = ("shared", "redo", "check")
STATE_NAME = {"Doing": "in progress", "Waiting": "waits for you", "To do": "to fix"}


def derive(it, parity):
    """Fill surface, screen, likelihood band, harm, section, small and the iPhone tag on one open item."""
    text, head = it["match"], first_clause(it["head"])
    it["surface"] = surface_of(it["kind"], it.get("raw_surface", ""), it["title"], text, it["screen"])
    it["screen_key"] = screen_rule_of(it["surface"], (head, text), it["files"], it.get("raw_surface", ""))
    it["band"], it["band_why"] = likelihood_of(text, it["surface"], head, it["screen_key"])
    it["harm"] = harm_of(it)
    if it["group"] in ("feature", "idea"):
        it["section"] = 3
    elif it["harm"] == 0:
        it["section"] = 0  # S1: danger beats frequency
    else:
        it["section"] = {"behind": 2, "rare": 1}.get(it["band"], 0)
    it["small"] = small_of(it)
    it["iphone"], it["iphone_why"] = iphone_of(it["surface"], text + " " + it["title"], it["files"], parity)


def rank_key(it):
    band = 0 if it["harm"] == 0 else BAND_RANK[it["band"]]
    return (it["section"], SURFACE_RANK[it["surface"]], band, it["harm"], it["order"], natural(it["key"]))


CATCH_ALL = {"many", "admin", "server", "web"}  # not one screen: small items there are not one pass


def batch_small(items):
    """When a small item to fix is placed, the later small items to fix on the same screen (same section, surface
    and how-often band) move up right behind it, so one pass on a screen clears them together. Catch-all rows
    ("across the app") are not one screen and never batch."""
    out, used = [], set()
    for i, it in enumerate(items):
        if i in used:
            continue
        used.add(i)
        out.append(it)
        if not (it["small"] and it["status"] == "To do"):
            continue
        for j in range(i + 1, len(items)):
            o = items[j]
            if j not in used and o["small"] and o["status"] == "To do" and \
                    it["screen_key"] not in CATCH_ALL and o.get("band") == it.get("band") and \
                    (o["section"], o["surface"], o["screen_key"]) == (it["section"], it["surface"], it["screen_key"]):
                used.add(j)
                out.append(o)
    return out


def card_text(it):
    return ", ".join(c["id"] + " (" + CARD_STATUS.get(c.get("where") or c["status"], c["status"]) +
                     (", covers part of it" if c["part"] else "") + ")" for c in it["cards"])


def how_often(x):
    why = x["likelihood_why"]
    return x["likelihood_name"] + (" (" + why + ")" if why else "")


def iphone_text(x):
    return {"shared": "Shared", "redo": "Redo", "check": "Check"}[x["iphone"]]


def state_text(x):
    return x["state"] + (" " + card_text(x) if x["cards"] and x["status"] != "To do" else "")


def screen_groups(rows):
    """[(surface, screen name, rows)] in queue order: surfaces in their order, screens by their first rank."""
    out = []
    for s in SURFACES:
        names = []
        for x in rows:
            if x["surface"] == s and x["screen_name"] not in names:
                names.append(x["screen_name"])
        for n in names:
            out.append((s, n, [x for x in rows if x["surface"] == s and x["screen_name"] == n]))
    return out


def render_md(q, date, top=15):
    c = q["counts"]
    lines = ["# Fix queue", "",
             "Made %s by a script (scripts/audit/fix_queue.py, R-668 and R-706); never edit by hand, run the script "
             "again. Claude takes the top item marked \"to fix\" whenever a helper is free." % date, "",
             "How it is ordered (30 Nov 2026): the Android phone app first, then the watch, then the admin "
             "app and HQ, the server and the website. Inside each, by how many members meet the problem and how "
             "often: every workout (start, log a set, rest, finish), then weekly (history, messages, shop, "
             "reminders, backup), then setup (sign-in, first run), then the ones whose words do not say. Then how "
             "much it hurts: the most dangerous audit problems (S1), your finds broken today, serious audit "
             "problems (S2), your other finds, then the smaller ones (S3, S4). S1 problems stay at the top of their "
             "part (phone, watch, admin and so on) however often members meet them. Rare problems (only with the largest text, a failed read, the phone "
             "sideways, old data, midnight and so on) come after every problem members meet; behind-the-scenes "
             "work (tests, releases, records) after those; your features and ideas last. Small fixes on one screen "
             "(words, a label, a colour) sit together, so one pass clears them.", "",
             "How often and the iPhone tag are worked out by the script from short tables (the words of the problem "
             "and the files its fix touches), never typed per item. iPhone: Shared = the fix is in code both phones "
             "run; Redo = Android-only code (Health Connect, Android notifications, keyboard, back button, the Wear "
             "OS watch), the iPhone needs its own version; Check = shared code that may behave differently on an "
             "iPhone, so test it there. The iPhone list is IPHONE-CHECKLIST.md next to this page.", "",
             "Open items: %d (%d to fix, %d in progress, %d waiting for your answer). Closed: %d (%d live, %d built "
             "and waiting for the release or a live step). Not placed: %d." %
             (c["open"], c["to_fix"], c["in_progress"], c["waiting"], c["closed"], c["closed_live"],
              c["closed_release"], c["unplaced"]), "",
             "| Section | Items | " + " | ".join(SURFACE_TITLE[s] for s in SURFACES) + " |",
             "|---|---|" + "---|" * len(SURFACES)]
    for k, v in c["sections"].items():
        lines.append("| %s | %d | %s |" % (v["name"], v["items"], " | ".join(str(v["surfaces"][s]) for s in SURFACES)))
    lines += ["", "iPhone: %d shared, %d redo, %d check." % (c["iphone"]["shared"], c["iphone"]["redo"],
                                                            c["iphone"]["check"])]
    nxt = [x for x in q["items"] if x["next"]][:top]
    lines += ["", "## Next %d to fix" % len(nxt), "",
              "| Next | # | What | Where | How often | Hurts | iPhone |", "|---|---|---|---|---|---|---|"]
    for x in nxt:
        lines.append("| %d | %d | %s | %s | %s | %s | %s |" % (
            x["next"], x["rank"], cell(x["title"]), cell(x["surface_name"] + ": " + x["screen_name"]),
            cell(how_often(x)), cell(x["harm"]), iphone_text(x)))
    for sec, name in SECTIONS.items():
        rows = [x for x in q["items"] if x["section"] == sec]
        lines += ["", "## %d. %s (%d)" % (sec + 1, name, len(rows))]
        if not rows:
            lines += ["", "Nothing open."]
            continue
        cur = None
        for s, scr, grp in screen_groups(rows):
            if s != cur:
                lines += ["", "### %s" % SURFACE_TITLE[s]]
                cur = s
            lines += ["", "**%s** (%d)" % (scr, len(grp)), "",
                      "| # | What | How often | Hurts | State | iPhone | Sources |", "|---|---|---|---|---|---|---|"]
            for x in grp:
                lines.append("| %d | %s%s | %s | %s | %s | %s | %s |" % (
                    x["rank"], cell(x["title"]), " (small)" if x["small"] else "", cell(how_often(x)),
                    cell(x["harm"]), cell(state_text(x)), iphone_text(x), cell(", ".join(x["sources"]))))
    lines += ["", "## Closed (%d)" % len(q["closed"]), ""]
    lines += ["- %s: %s%s" % (x["key"], "waiting for release; " if x.get("where") == "release" else "",
                               cell(x["why"])) for x in q["closed"]] or ["None."]
    lines += ["", "## Not placed (%d)" % len(q["unplaced"]), ""]
    lines += ["- %s %s: %s" % (x["key"], cell(x["title"]), cell(x["why"])) for x in q["unplaced"]] or ["None."]
    return "\n".join(lines) + "\n"


def render_iphone(q, date):
    c = q["counts"]["iphone"]
    lines = ["# iPhone checklist", "",
             "Made %s by scripts/audit/fix_queue.py (R-706); never edit by hand. Target: the iPhone app ready by "
             "mid-December 2026." % date, "",
             "Every open item in the fix queue gets one iPhone tag. Shared: the fix is in code both phones run, so "
             "the iPhone gets it free. Redo: the fix is in Android-only code (Health Connect, Android "
             "notifications, the keyboard, the back button, the Wear OS watch, Kotlin), so the iPhone needs its "
             "own version. Check: shared code that may behave differently on an iPhone (big text, sideways, "
             "scrolling, sounds, the app in the background, permissions, sharing, backup, purchases, dates, links, "
             "the launch screen), so test it on an iPhone. The tag comes from the files the fix touches (and "
             "the iPhone parity list of shared files that switch on Android), else from its words.", "",
             "Open items: %d shared, %d redo, %d check. This page lists the redo and check items, in queue order." %
             (c["shared"], c["redo"], c["check"])]
    for tag, name in (("redo", "Redo on iPhone"), ("check", "Check on an iPhone")):
        rows = [x for x in q["items"] if x["iphone"] == tag]
        lines += ["", "## %s (%d)" % (name, len(rows))]
        cur = None
        for s, scr, grp in screen_groups(rows):
            if s != cur:
                lines += ["", "### %s" % SURFACE_TITLE[s]]
                cur = s
            lines += ["", "**%s** (%d)" % (scr, len(grp)), "", "| # | What | Why | State | Sources |",
                      "|---|---|---|---|---|"]
            for x in grp:
                lines.append("| %d | %s | %s | %s | %s |" % (x["rank"], cell(x["title"]), cell(x["iphone_why"]),
                                                            cell(x["state"]), cell(", ".join(x["sources"]))))
    return "\n".join(lines) + "\n"


TASKS_HEAD_RE = re.compile(r"^## Claude's tasks[^\r\n]*\r?\n", re.M)


def tasks_section(text):
    """(start, end) of the Claude's tasks section in the raw text: from its heading to the line '---'."""
    m = TASKS_HEAD_RE.search(text)
    if not m:
        return None
    e = re.compile(r"^---[ \t]*\r?$", re.M).search(text, m.end())
    return m.start(), (e.start() if e else len(text))


def update_inbox(text, q, top, date, tids):
    """Write the top rows between START and END; return (new text, tids). Nothing outside the markers changes."""
    sec = tasks_section(text)
    if not sec:
        raise SystemExit("fix_queue: no '## Claude's tasks' section in the inbox")
    eol = "\r\n" if "\r\n" in text else "\n"
    s, e = sec
    body = text[s:e]
    a, b = body.find(START), body.find(END)
    has_block = a >= 0 and b > a
    if not has_block and (a >= 0 or b >= 0):
        raise SystemExit("fix_queue: only one fix-queue marker (or the end before the start) in '## Claude's tasks';"
                         " put back both marker lines or remove both, then run again")
    outside = body[:a] + body[b + len(END):] if has_block else body
    used = {int(n) for n in re.findall(r"^\|\s*T(\d+)\s", outside, re.M)}
    nxt = max(used | set(tids.values()) | {0}) + 1
    shown = [x for x in q["items"] if x["status"] == "To do"][:top]
    rows = []
    for x in shown:
        n = tids.get(x["key"])
        if n is None or n in used:
            n, nxt = nxt, nxt + 1
            tids[x["key"]] = n
        details = "Next %d. %s: %s. How often: %s. Hurts: %s. iPhone: %s." % (
            x["next"], x["surface_name"], x["screen_name"], x["likelihood_name"].lower(), x["harm"],
            "shared, the iPhone gets this fix too" if x["iphone"] == "shared" else
            iphone_text(x).lower() + " (" + x["iphone_why"] + ")")
        if x["cards"]:
            details += " Change card " + card_text(x) + "."
        details += " From: " + ", ".join(x["sources"]) + "."
        rows.append("| T%d %s | %s | %s |" % (n, cell(x["title"]), INBOX_STATUS[x["status"]], cell(details)))
    block = eol.join([START,
                      "**Fix queue: the next %d to fix of %d open items** (%d more are in progress or waiting; "
                      "worked out %s from the audit's fix plan, your list of finds, your backlog rows marked [Fix] "
                      "and the change cards; the full list is the Fix queue page, and the iPhone list is the "
                      "iPhone checklist page next to it). Order: the phone app first, then the watch, then the admin app, "
                      "server and website; inside each, the problems members meet every workout first, then weekly, "
                      "then at setup; rare problems, behind-the-scenes work and your features come after. Claude "
                      "takes the top row." % (len(shown), q["counts"]["open"],
                                              q["counts"]["in_progress"] + q["counts"]["waiting"], date),
                      "",
                      "| Task | Status | Details |",
                      "|---|---|---|"] + rows + [END])
    if has_block:
        new_body = body[:a] + block + body[b + len(END):]
    else:
        m = re.compile(r"^\| Task \|", re.M).search(body)
        at = m.start() if m else TASKS_HEAD_RE.match(body).end()
        new_body = body[:at] + block + eol + eol + body[at:]
    return text[:s] + new_body + text[e:], tids


def write_file(path, content):
    with open(path, "w", encoding="utf-8", newline="") as f:
        f.write(content)


def with_history(old, q, date):
    """One line a day (his words, 26 Dec 2026: "I want to see how fast we were"): found and finished so far, all items
    and audit groups. The line of today is written again at each run; old lines stay as they are."""
    def n(xs, fam):
        return sum(1 for x in xs if not fam or re.match(r"^[A-D]-\d+$", x["key"]))
    done = [x for x in q["closed"] if "not mettleup" not in str(x.get("why") or "").lower()]  # the page leaves these out
    row = {"at": date, "found": len(q["items"]) + len(done), "finished": len(done),
           "groups": n(q["items"], True) + n(done, True), "groups_finished": n(done, True)}
    return [r for r in old or [] if str(r.get("at") or "")[:10] != date[:10] or r.get("keep")] + [row]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
    ap.add_argument("--top", type=int, default=15)
    ap.add_argument("--date", default=datetime.date.today().isoformat())
    ap.add_argument("--no-inbox", action="store_true")
    args = ap.parse_args(argv)
    root = args.root
    q = build_queue(root)
    tids, old = {}, []
    jpath = os.path.join(root, OUT_JSON)
    if os.path.exists(jpath):
        try:
            with open(jpath, encoding="utf-8") as f:
                was = json.load(f)
            tids, old = {str(k): int(v) for k, v in (was.get("tids") or {}).items()}, was.get("history") or []
        except (OSError, ValueError):
            tids = {}
    if not args.no_inbox:
        ipath = os.path.join(root, INBOX)
        text = read_text(ipath)
        new, tids = update_inbox(text, q, args.top, args.date, tids)
        if new != text:
            write_file(ipath, new)
    data = {"made": args.date, "made_by": "scripts/audit/fix_queue.py (R-668, R-706)", "counts": q["counts"],
            "items": q["items"], "closed": q["closed"], "unplaced": q["unplaced"], "tids": tids,
            "history": with_history(old, q, args.date)}
    write_file(jpath, json.dumps(data, indent=1, ensure_ascii=False) + "\n")
    write_file(os.path.join(root, OUT_MD), render_md(q, args.date, args.top))
    write_file(os.path.join(root, OUT_IPHONE), render_iphone(q, args.date))
    c = q["counts"]
    print("fix queue: %d open (%d to fix, %d in progress, %d waiting), %d closed, %d not placed" %
          (c["open"], c["to_fix"], c["in_progress"], c["waiting"], c["closed"], c["unplaced"]))
    for k, v in c["sections"].items():
        print("  %s: %d (%s)" % (v["name"], v["items"], ", ".join("%s %d" % (s, n) for s, n in v["surfaces"].items())))
    print("  iphone: %d shared, %d redo, %d check" % (c["iphone"]["shared"], c["iphone"]["redo"], c["iphone"]["check"]))
    return 0


if __name__ == "__main__":
    sys.exit(main())
