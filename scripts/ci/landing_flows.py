#!/usr/bin/env python3
"""R-1099 landing-screen check (19 Dec 2026; part of the R-895 gate, flows_to_check.py --gate).

5346e6704 (R-1103 #1) made every way out of sign-up land on the Workout tab instead of the Gym tab
(router.replace('/shop') -> '/workout' in app/_layout.tsx, onboarding/connectGym.ts, shop/InviteScreen.tsx). Phone
flows that, right after sign-in, waited for the Gym tab's words without tapping the Gym tab ("^My gym$" in
uat-rel-r917-found.yaml) then went red in the cloud: 5 faulty reds on 19 Dec (TF-155, TF-168 and others).

This check, run when a push changes where the app sends a member (a tab route such as '/shop' in a router.replace /
router.push / <Redirect href> / return line under apps/mobile/src/, removed more often than added = the OLD tab):
  1. reads every top-level flow (apps/mobile/qa, .maestro/ios) with its sub-flows filled in, in order;
  2. learns each tab's words from the real flows: what a flow waits for straight after tapping that tab (or opening
     its link), kept only when no flow waits for it straight after tapping another tab;
  3. flags a flow that, after the app starts (launchApp) or a sign-in / onboarding step (EXIT_TAPS, a join link),
     waits for an OLD tab's word before any tab is tapped: it relies on the landing this push moved.
Escape: a line "# still right because: <reason>" in the flow that holds the wait or in a flow that runs it.
PURE apart from reading the flow files; no git (flows_to_check.py passes the changed lines in).
"""
from __future__ import annotations

import re
from pathlib import Path

# The tab routes (apps/mobile/src/app/(tabs)/*.tsx) and the bar's words (lib/appTabs.ts) are read from the repo.
TAB_DIR = Path("apps") / "mobile" / "src" / "app" / "(tabs)"
TABS_TS = Path("apps") / "mobile" / "src" / "lib" / "appTabs.ts"
APP_SRC = "apps/mobile/src/"

# A line that sends the member somewhere (comments are already blanked by the caller).
NAV_LINE = re.compile(r"router\.(?:replace|push|navigate|dismissTo)\b|<Redirect\b|\bhref\b|^\s*return\b")

# The sign-in / onboarding steps after which the app picks the screen (read from the real flows and their buttons'
# testIDs, 19 Dec 2026: uat-rel-r1023-a-join.yaml, uat-rel-r1023-b-none.yaml, uat-rel-night-d-comeback.yaml,
# ios-gate-qr.yaml; JoinQuiet.tsx, VerifyMembership.tsx). A tap on one of these, a join link, or an
# app start begins the stretch where the flow is on whatever screen the app landed on.
EXIT_TAPS = ("Continue with Google", "Start training", "Skip for now", "Verify later", "Join and verify with WhatsApp",
             "id:sign-first-google", "id:join-quiet-go", "id:join-quiet-later", "id:verify-membership-skip",
             "id:verify-membership-later")
JOIN_LINK = re.compile(r"^[a-z]+://j/")
JOIN_SCREEN = re.compile(r"^id:(?:join-quiet|sign-first|verify-membership)\b|^\^?Sign in to join ")

MIN_FLOWS = 2  # a tab's word: waited for straight after opening that tab in at least this many top-level flows
ESCAPE = re.compile(r"^[ \t]*#[ \t]*still right because:[ \t]*\S", re.M | re.I)


# ------------------------------------------------------------------ the app side

def tab_routes(root: Path) -> list[str]:
    d = root / TAB_DIR
    return sorted(p.stem for p in d.glob("*.tsx") if not p.stem.startswith("_")) if d.is_dir() else []


def tab_titles(root: Path) -> dict[str, str]:
    """route -> the word on the tab bar ("shop" -> "Gym")."""
    p = root / TABS_TS
    text = p.read_text(encoding="utf-8") if p.is_file() else ""
    return {r: t for r, t in re.findall(r"route:\s*'(\w+)',\s*title:\s*'([^']+)'", text)}


def tab_literals(text: str, routes: list[str], nav_only: bool = True) -> list[str]:
    """Every tab route a code line names ('/shop', "/(tabs)/workout", `/shop?x=1`), once per mention; nav_only = only
    on a line that sends the member somewhere (NAV_LINE)."""
    if not routes:
        return []
    lit = re.compile(r"['\"`]/(?:\(tabs\)/)?(" + "|".join(map(re.escape, routes)) + r")(?=['\"`?])")
    out = []
    for line in text.split("\n"):
        if (NAV_LINE.search(line) or not nav_only) and not line.lstrip().startswith(("//", "*", "/*")):
            out += lit.findall(line)
    return out


def old_landing_tabs(sides: dict[str, tuple[str, str]], routes: list[str]) -> dict[str, list[str]]:
    """OLD tab -> the app files that moved a landing away from it. sides = path -> (removed lines, added lines).
    A tab is OLD when this push removed a navigation line to it AND names it on fewer code lines than before (over
    the whole push). Counting every code line keeps a refactor that moves the route into a variable from counting
    as a move (e93a2b6a8: router.replace(found ? '/shop' : next) -> const to = found ? '/shop' : next)."""
    removed: dict[str, int] = {}
    added: dict[str, int] = {}
    where: dict[str, list[str]] = {}
    for path, (minus, plus) in sorted(sides.items()):
        if not path.startswith(APP_SRC) or re.search(r"\.test\.[jt]sx?$", path):
            continue
        for r in tab_literals(minus, routes):
            if path not in where.setdefault(r, []):
                where[r].append(path)
        for r in tab_literals(minus, routes, nav_only=False):
            removed[r] = removed.get(r, 0) + 1
        for r in tab_literals(plus, routes, nav_only=False):
            added[r] = added.get(r, 0) + 1
    return {r: where[r] for r in sorted(where) if removed.get(r, 0) > added.get(r, 0)}


# ------------------------------------------------------------------ the flow side

# Steps that can move the app to another screen (besides taps, links and launchApp). Everything else (inputText,
# hideKeyboard, takeScreenshot, a "must not show" wait...) leaves the screen where it is.
ACTIONS = {"back", "pressKey", "swipe", "stopApp", "killApp", "clearState", "clearKeychain", "scroll"}


class Step:
    """One flattened step. kind: wait | tap | link | launch | action | other (no move) | branch (a "when" seam). chain = the files it came through (root first)."""
    __slots__ = ("kind", "raw", "text", "cond", "chain")

    def __init__(self, kind, raw="", text="", cond=False, chain=()):
        self.kind, self.raw, self.text, self.cond, self.chain = kind, raw, text, cond, chain

    def keys(self) -> set[str]:
        """The word as the flow means it (caller's values filled in) and as written; never a bare "${FIND}"."""
        return {k for k in (self.raw, self.text) if k and not re.fullmatch(r"\$\{\w+\}", k)}


def _expand(s: str, env: dict) -> str:
    return re.sub(r"\$\{(\w+)\}", lambda m: str(env[m.group(1)]) if m.group(1) in env else m.group(0), s)


def _target(v) -> str:
    """The selector of a tapOn / assertVisible / visible / element value: its text, or "id:<id>"; "" for a point."""
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        if isinstance(v.get("text"), str):
            return v["text"]
        if isinstance(v.get("id"), str):
            return "id:" + v["id"]
    return ""


def _optional(v) -> bool:
    return isinstance(v, dict) and v.get("optional") is True


class Flows:
    """Every flow file under the given folders, parsed once."""

    def __init__(self, dirs: list[Path], load):
        self.load = load  # path -> list of yaml documents (raises on a bad file)
        self.files: dict[str, Path] = {}
        self.dirs = [d for d in dirs if d.is_dir()]
        for d in self.dirs:
            for p in sorted(d.glob("*.yaml")):
                self.files.setdefault(str(p), p)
        self._text: dict[str, str] = {}

    def text(self, p: Path) -> str:
        k = str(p)
        if k not in self._text:
            self._text[k] = p.read_text(encoding="utf-8", errors="replace")
        return self._text[k]

    def resolve(self, name: str, near: Path) -> Path | None:
        p = (near.parent / name)
        return p if p.is_file() else None

    def commands(self, p: Path) -> list:
        try:
            docs = self.load(p)
        except Exception:  # quiet: an unparsable flow is the CI parse step's job
            return []
        for d in docs:
            if isinstance(d, list):
                return d
        return []

    def called(self) -> set[str]:
        """Every flow file another flow runs."""
        out = set()
        for p in self.files.values():
            for m in re.finditer(r"(?:file:|runFlow:)\s*['\"]?([A-Za-z0-9_./-]+\.yaml)", self.text(p)):
                q = self.resolve(m.group(1), p)
                if q is not None and q != p:
                    out.add(str(q))
        return out

    def roots(self) -> list[Path]:
        called = self.called()
        return [p for k, p in sorted(self.files.items()) if k not in called and p.name != "scrollable-screens.yaml"]

    def flatten(self, p: Path, env: dict | None = None, cond=False, chain=(), depth=0) -> list[Step]:
        env = env or {}
        chain = chain + (p,)
        out: list[Step] = []
        self._walk(self.commands(p), p, env, cond, chain, depth, out)
        return out

    def _walk(self, cmds, p, env, cond, chain, depth, out):
        for c in cmds if isinstance(cmds, list) else []:
            if isinstance(c, str):
                out.append(Step("launch" if c == "launchApp" else "action" if c in ACTIONS else "other", cond=cond,
                                chain=chain))
                continue
            if not isinstance(c, dict):
                continue
            for k, v in c.items():
                self._one(k, v, p, env, cond, chain, depth, out)

    def _wait(self, v, env, cond, chain, out, opt=False):
        t = _target(v)
        if t and not opt:
            out.append(Step("wait", t, _expand(t, env), cond, chain))

    def _one(self, k, v, p, env, cond, chain, depth, out):
        if k == "launchApp":
            # stopApp: false brings the running app to the front on the screen it was on: no new landing.
            resume = isinstance(v, dict) and v.get("stopApp") is False and not v.get("clearState")
            out.append(Step("other" if resume else "launch", cond=cond, chain=chain))
        elif k in ("tapOn", "longPressOn", "doubleTapOn"):
            t = _target(v)
            # A tap waits for its target too (Maestro looks for it first); a point tap has no target.
            out.append(Step("tap", t, _expand(t, env), cond or _optional(v), chain))
        elif k == "openLink":
            link = v if isinstance(v, str) else (v.get("link") if isinstance(v, dict) else "")
            link = link if isinstance(link, str) else ""
            out.append(Step("link", link, _expand(link, env), cond, chain))
        elif k == "assertVisible":
            self._wait(v, env, cond, chain, out, _optional(v))
        elif k == "extendedWaitUntil" and isinstance(v, dict) and "visible" in v:
            self._wait(v["visible"], env, cond, chain, out, _optional(v))
        elif k == "scrollUntilVisible" and isinstance(v, dict):
            self._wait(v.get("element"), env, cond, chain, out, _optional(v))
        elif k == "runFlow":
            if isinstance(v, str):
                v = {"file": v}
            if not isinstance(v, dict):
                return
            # "when: visible/notVisible" depends on the screen (may not run); "when: true: ${FIND == 'found'}" or a
            # platform picks a branch by the caller's settings, so it runs for that caller (uat-rel-r1023-a-join.yaml).
            when = v.get("when")
            c2 = cond or (isinstance(when, dict) and bool({"visible", "notVisible"} & set(when)))
            e2 = {**env, **{a: _expand(str(b), env) for a, b in (v.get("env") or {}).items()}}
            if when is not None:  # branches of one caller (found / none) are read one after another: mark the seams
                out.append(Step("branch", cond=cond, chain=chain))
            if isinstance(v.get("file"), str) and depth < 8:
                q = self.resolve(v["file"], p)
                if q is not None and q not in chain:
                    out += self.flatten(q, e2, c2, chain, depth + 1)
            if isinstance(v.get("commands"), list):
                self._walk(v["commands"], p, e2, c2, chain, depth, out)
            if when is not None:
                out.append(Step("branch", cond=cond, chain=chain))
        elif k in ("repeat", "retry") and isinstance(v, dict):
            if isinstance(v.get("commands"), list):
                self._walk(v["commands"], p, env, cond or k == "repeat" and "while" in v, chain, depth, out)
            if k == "retry" and isinstance(v.get("file"), str) and depth < 8:
                q = self.resolve(v["file"], p)
                if q is not None and q not in chain:
                    out += self.flatten(q, env, cond, chain, depth + 1)
        elif k == "pressKey":
            out.append(Step("action", str(v), str(v), cond, chain))
        else:
            out.append(Step("action" if k in ACTIONS else "other", cond=cond, chain=chain))


def _plain(t: str) -> str:
    return t.strip().lstrip("^").rstrip("$")


def tab_tapped(step: Step, titles: dict[str, str]) -> str | None:
    """The tab route a step opens: a tap on its bar word, or its link (mettleup://shop); else None."""
    if step.kind == "tap":
        for r, title in titles.items():
            for t in step.keys():
                if t.startswith("id:"):
                    continue
                try:
                    if t == title or re.fullmatch(t, title):
                        return r
                except re.error:
                    continue
    if step.kind == "link":
        m = re.match(r"^[a-z]+://(?:\(tabs\)/)?(\w+)/?(?:\?.*)?$", step.text or step.raw)
        if m and m.group(1) in titles:
            return m.group(1)
    return None


def is_exit(step: Step) -> bool:
    """A sign-in / onboarding step after which the app picks the screen, or an app start."""
    if step.cond:
        return False
    if step.kind == "launch":
        return True
    if step.kind == "tap":
        return any(_plain(t) in EXIT_TAPS for t in step.keys())
    if step.kind == "link":
        return bool(JOIN_LINK.match(step.text or step.raw))
    return False


def tab_markers(flat: dict[str, list[Step]], titles: dict[str, str]) -> dict[str, set[str]]:
    """route -> the words the real flows wait for straight after opening that tab (before their next action), kept
    only when no flow waits for them straight after opening another tab, at least MIN_FLOWS top-level flows wait
    for them there (one flow's pop-up or test row is not the tab's word), and never a tab-bar word itself."""
    seen: dict[str, dict[str, set[str]]] = {}  # route -> word -> the flows that wait for it there
    for name, steps in flat.items():
        cur = None
        for s in steps:
            r = tab_tapped(s, titles) if not s.cond else None
            if r:
                cur = r
                continue
            if s.cond:
                continue
            if s.kind == "wait" and cur:
                for w in s.keys():
                    seen.setdefault(cur, {}).setdefault(w, set()).add(name)
            elif s.kind in ("tap", "link", "launch", "action", "branch"):
                cur = None
    bar = {t for title in titles.values() for t in (title, f"^{title}$")}
    out = {}
    for r, words in seen.items():
        others = set().union(*(set(w) for q, w in seen.items() if q != r))
        out[r] = {w for w, by in words.items() if len(by) >= MIN_FLOWS and w not in others and w not in bar}
    return out


def landing_waits(steps: list[Step], old: set[str], markers: dict[str, set[str]], titles: dict[str, str]):
    """(step, tab) for each wait on an OLD tab's word whose last move before it was an app start or a sign-in /
    onboarding step (is_exit): the flow is on whatever screen the app landed on. Any other tap, link or move in
    between (the member opened something) or a tab opened ends that stretch until the next app start or sign-in."""
    landed = False
    on_join = False  # the last thing the flow waited for is on a sign-in / join screen
    out = []
    for s in steps:
        if s.cond:
            if tab_tapped(s, titles):
                landed = False  # a conditional tab tap: after it the flow may be on that tab
            continue
        if s.kind in ("wait", "tap") and landed:
            alts = set().union(*(alternatives(k) for k in s.keys()))
            # "Start empty workout|^Join your gym$" passes on either tab: it does not rely on the landing.
            if not any(alts & w for r, w in markers.items() if r not in old):
                for r in sorted(old):
                    if alts & markers.get(r, set()):
                        out.append((s, r))
                        break
        if s.kind == "wait":
            on_join = any(JOIN_SCREEN.match(k) for k in s.keys())
        if s.kind in ("tap", "link", "launch", "action"):
            # Back on the join screen is "Verify later" (uat-1a-signup.yaml step 5, TF-168).
            back = s.kind == "action" and s.raw.lower() == "back" and on_join
            landed = (is_exit(s) or back) and not tab_tapped(s, titles)
    return out


def alternatives(word: str) -> set[str]:
    """A wait and, for a plain "A|B" pattern (no groups), each side: "^Join ${TGYM}$|^Join your gym$"."""
    if "|" in word and "(" not in word and not word.startswith("id:"):
        return {word, *word.split("|")}
    return {word}


def check(root: Path, dirs: list[Path], sides: dict[str, tuple[str, str]], load, routes=None, titles=None) -> list[str]:
    """The problems (one line per flow file holding such a wait); empty when the push moved no landing.
    routes / titles: the repo's own (tab_routes, tab_titles) unless a test passes them."""
    routes = tab_routes(root) if routes is None else routes
    old = old_landing_tabs(sides, routes)
    if not old:
        return []
    titles = tab_titles(root) if titles is None else titles
    fl = Flows(dirs, load)
    flat = {str(p): fl.flatten(p) for p in fl.roots()}
    markers = tab_markers(flat, titles)
    hits: dict[Path, dict] = {}
    for rk, steps in flat.items():
        for s, tab in landing_waits(steps, set(old), markers, titles):
            if any(ESCAPE.search(fl.text(c)) for c in s.chain):
                continue
            # The flow that WRITES the word (a shared step such as sub-see.yaml only gets it as ${FIND}).
            written = s.text[3:] if s.text.startswith("id:") else s.text
            holder = next((c for c in reversed(s.chain) if written and written in fl.text(c)), s.chain[-1])
            h = hits.setdefault(holder, {"words": [], "tab": tab, "roots": set()})
            w = s.text or s.raw
            if w not in h["words"]:
                h["words"].append(w)
            if s.chain[0] != holder:
                h["roots"].add(s.chain[0].name)
    lines = []
    for holder, h in sorted(hits.items(), key=lambda x: x[0].name):
        tab = h["tab"]
        title = titles.get(tab, tab)
        via = f" (run by {', '.join(sorted(h['roots'])[:3])})" if h["roots"] else ""
        words = ", ".join(f'"{w}"' for w in h["words"][:3])
        lines.append(f"{holder.name}{via} waits for {words}, a {title} tab word, right after the app starts or the "
                     f"member signs in, without tapping the {title} tab first; this push moved where the app lands "
                     f"away from the {title} tab ({', '.join(old[tab][:3])}). Tap the tab first, or add the line "
                     f"\"# still right because: <reason>\" to the flow")
    return lines
