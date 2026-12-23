#!/usr/bin/env python3
"""F480 one-time proof: what the gym QR page does on a real (cloud) Android phone. One failed row never stops the others.
Every row: open, picture, browser values, a real tap, picture, and which app is in front with which address."""
import json, os, re, subprocess, sys, time, traceback, urllib.parse, urllib.request
import xml.etree.ElementTree as ET

HERE = os.path.dirname(os.path.abspath(__file__))
API = int(os.environ["API"])
OUT = os.environ["OUT"]
os.makedirs(OUT, exist_ok=True)
BASE = "http://localhost:8080"
CHROME, PLAY = "com.android.chrome", "com.android.vending"
ROWS = []
BUDGET = time.time() + 75 * 60


def sh(cmd, t=40):
    try:
        r = subprocess.run(["adb", "shell", cmd], capture_output=True, timeout=t)
        return (r.stdout + r.stderr).decode("utf-8", "replace")
    except subprocess.TimeoutExpired:
        return "TIMEOUT"


def get(path):
    return urllib.request.urlopen(BASE + path, timeout=10).read().decode()


def events(since):
    return json.loads(get(f"/events?since={int(since)}"))


def now():
    return time.time() * 1000


def shot(name):
    p = os.path.join(OUT, name + ".png")
    try:
        with open(p, "wb") as f:
            subprocess.run(["adb", "exec-out", "screencap", "-p"], stdout=f, timeout=30)
    except Exception as e:
        print("shot failed", name, e)
    return name + ".png"


def dump():
    for _ in range(4):
        out = sh("uiautomator dump /sdcard/u.xml >/dev/null 2>&1; cat /sdcard/u.xml; rm -f /sdcard/u.xml")
        i = out.find("<?xml")
        if i >= 0:
            try:
                root = ET.fromstring(out[i:out.rfind(">") + 1])
            except ET.ParseError:
                continue
            nodes = []
            for n in root.iter("node"):
                b = [int(x) for x in re.findall(r"-?\d+", n.get("bounds", ""))]
                if len(b) == 4 and b[2] > b[0] and b[3] > b[1]:
                    nodes.append(dict(text=n.get("text") or "", desc=n.get("content-desc") or "", id=n.get("resource-id") or "",
                                      cls=n.get("class") or "", checked=n.get("checked"), pkg=n.get("package") or "", b=b))
            nag = [x for x in nodes if re.search(r"isn.t responding|keeps stopping", x["text"])]
            if nag:
                w = [x for x in nodes if x["text"] in ("Wait", "Close app", "OK")]
                if w:
                    print("  system box:", nag[0]["text"])
                    tap(w[0])
                    time.sleep(2)
                    continue
            return nodes
        time.sleep(1)
    return []


def tap(n):
    x, y = ((n["b"][0] + n["b"][2]) // 2, (n["b"][1] + n["b"][3]) // 2) if isinstance(n, dict) else n
    sh(f"input tap {x} {y}")


def find(nodes, pat, field=None):
    fields = [field] if field else ["text", "desc"]
    hits = [n for n in nodes if any(re.search(pat, n[f].strip(), re.I) for f in fields)]
    return min(hits, key=lambda n: (n["b"][2] - n["b"][0]) * (n["b"][3] - n["b"][1])) if hits else None


def wait_find(pat, field=None, t=15):
    end = time.time() + t
    while True:
        n = find(dump(), pat, field)
        if n or time.time() > end:
            return n


def view(url, pkg=CHROME):
    return sh(f"am start -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d '{url}' {('-p ' + pkg) if pkg else ''}")


def scanner(url, mode, ua="own"):
    return sh(f"am start -n qa.scanner/.Main --es mode {mode} --es ua {ua} --es url '{url}'")


def wait_event(since, test, t=15):
    end = time.time() + t
    while time.time() < end:
        for e in events(since):
            if test(e):
                return e
        time.sleep(0.4)
    return None


def loaded(since, path, t=20):
    return wait_event(since, lambda e: e.get("kind") == "load" and path in e.get("href", ""), t)


def front():
    """The app in front, the web address if it is Chrome, and every address in the activity list."""
    d = sh("dumpsys activity activities")
    m = re.search(r"(?:topResumedActivity|mResumedActivity|ResumedActivity)[:=]\s*ActivityRecord\{\S+ \S+ (\S+?)[ }]", d)
    comp = m.group(1) if m else "?"
    intents = [i for i in dict.fromkeys(re.findall(r"Intent \{[^\n]*\}", d)) if re.search(r"vending|market:|play\.google|mettleup|qa\.store", i)]
    return comp, intents, d


def starts():
    a = sh("logcat -d -v time -s ActivityTaskManager:I ActivityManager:I F480:V cr_ExternalNav:V")
    keep = [x[:600] for x in a.splitlines() if re.search(r"START u|F480|ExternalNav", x)]
    b = sh("logcat -b events -d -v time")
    keep += ["EV " + x[:500] for x in b.splitlines() if re.search(r"(wm|am)_create_activity", x)]
    return keep


def verdict(comp, intents, log, bar, nodes):
    pkg = comp.split("/")[0]
    started_play = [x for x in log if "START u" in x and PLAY + "/" in x] or [x for x in log if "create_activity" in x and PLAY + "/" in x]
    if "Resolver" in comp or "Chooser" in comp:
        return "QUESTION (which app?)"
    if pkg == "qa.store":
        return "OTHER STORE APP"
    if pkg == "com.mettleup.app":
        return "METTLEUP (dummy)"
    if pkg == PLAY or (pkg == "com.google.android.gms" and started_play):
        return "PLAY APP"
    if pkg == CHROME:
        if bar and "play.google.com" in bar:
            return "PLAY WEB PAGE in Chrome" + (" (Play app was started before)" if started_play else "")
        return "stays in Chrome: " + str(bar)
    if pkg == "qa.scanner":
        text = " ".join(n["text"] + n["desc"] for n in nodes)
        if re.search(r"ERR_UNKNOWN_URL_SCHEME|Web ?page not available", text):
            return "ERROR PAGE in the scanner"
        fin = [x for x in log if "F480" in x and "finished " in x]
        if fin and "play.google.com" in fin[-1]:
            return "PLAY WEB PAGE in the scanner"
        return "nothing: the scanner still shows the page"
    return "other app: " + comp


def bar_of(nodes):
    n = find(nodes, r"url_bar$|title_url_container$|/title_url", "id") or find(nodes, r"url_bar", "id")
    return n["text"] or n["desc"] if n else None


def after(row, since, wait):
    time.sleep(wait)
    comp, intents, d = front()
    row["shot_after"] = shot(row["name"] + "-2after")
    nodes = dump()
    row["bar"] = bar_of(nodes)
    row["log"] = starts()
    row["front"], row["intents"] = comp, intents[:8]
    row["seen_text"] = [n["text"] or n["desc"] for n in nodes if (n["text"] or n["desc"])][:45]
    row["result"] = verdict(comp, intents, row["log"], row["bar"], nodes)
    ev = events(since)
    row["page_events"] = [{k: e.get(k) for k in ("at", "kind", "on", "link", "to", "ms", "vis", "focus", "path", "answer", "location") if e.get(k) is not None} for e in ev]


def spot_of(button):
    """Where the page says its button is, when the phone's own list does not show it (Chrome 133 sometimes)."""
    seen = [e for e in events(0) if e.get("kind") == "rects" and (e.get("rects") or {}).get(button)]
    boxes = [n for n in dump() if "WebView" in n["cls"] or n["text"] == "Web View"]
    if not seen or not boxes:
        return None
    b = max(boxes, key=lambda n: (n["b"][2] - n["b"][0]) * (n["b"][3] - n["b"][1]))["b"]
    x, y = seen[-1]["rects"][button]
    k = (b[2] - b[0]) / seen[-1]["w"]
    return (int(b[0] + x * k), int(b[1] + y * k))


def tap_page(kind, since, tries=3, button="open"):
    """Tap the page's button and make sure that the page felt the tap."""
    for _ in range(tries):
        if kind == "big":
            tap((W // 2, H // 2))
        else:
            n = wait_find(kind, None, 6) or spot_of(button)
            if not n:
                continue
            tap(n)
        e = wait_event(since, lambda e: e.get("kind") == "tap", 4)
        if e:
            return e
    return None


def ua_of(e):
    return (e or {}).get("vals", {}).get("ua", "")


def run(name, fn):
    row = {"api": API, "name": f"{len(ROWS):02d}-{name}"}
    ROWS.append(row)
    if time.time() > BUDGET:
        row["result"] = "NOT RUN: out of time"
        return row
    print(f"== {row['name']}", flush=True)
    try:
        get("/row?name=" + urllib.parse.quote(row["name"]))
        sh(f"am force-stop {PLAY}; am force-stop qa.store; am force-stop com.mettleup.app; logcat -c; logcat -b events -c")
        fn(row)
    except Exception as e:
        row["result"] = f"ROW FAILED: {e!r}"
        traceback.print_exc()
        shot(row["name"] + "-failed")
    row.setdefault("result", "?")
    print("  ", row["result"], "| front", row.get("front"), "| bar", row.get("bar"), flush=True)
    with open(os.path.join(OUT, "rows.json"), "w") as f:
        json.dump(ROWS, f, indent=1)
    return row


# ---------------------------------------------------------------- Chrome's own menus
def first_run():
    view(BASE + "/nav")
    for i in range(14):
        time.sleep(2)
        nodes = dump()
        if i < 6:
            shot(f"firstrun-{i}")
        n = find(nodes, r"^(use without an account|stay signed out|accept & continue|no,? thanks|no thanks|skip|got it|not now|continue without.*|dismiss)$", "text")
        if n:
            print("  first run: tap", n["text"])
            tap(n)
            continue
        if events(0) and [e for e in events(0) if e.get("kind") == "load"] and find(nodes, r"url_bar$", "id"):
            return True
    return False


def close_boxes():
    for _ in range(3):
        n = find(dump(), r"^(no,? thanks|got it|not now|dismiss)$", "text")
        if not n:
            return
        tap(n)
        time.sleep(1)


def open_menu():
    n = wait_find(r"menu_button$", "id", 10)
    if not n:
        raise RuntimeError("no menu button")
    tap(n)
    time.sleep(1.5)


def menu_item(pat):
    for i in range(4):
        n = find(dump(), pat, "text") or find(dump(), pat, "desc")
        if n:
            return n
        sh(f"input swipe {int(W*.7)} {int(H*.6)} {int(W*.7)} {int(H*.25)} 400")
        time.sleep(1)
    return None


def open_nav(nxt):
    t = now()
    view(f"{BASE}/nav?next={urllib.parse.quote(nxt, safe='')}")
    e = loaded(t, "/nav")
    if not e:
        close_boxes()
        e = loaded(t, "/nav", 10)
    return e


def desktop_tab(nxt, row):
    """A tab in "Desktop site" mode, switched on by Chrome's own menu when it is not on already."""
    e = open_nav(nxt)
    if "Android" not in ua_of(e) and e:
        row["desktop"] = "already on for this site"
        return e
    t = now()
    open_menu()
    row["shot_menu"] = shot(row["name"] + "-0menu")
    n = menu_item(r"^desktop site$")
    if not n:
        raise RuntimeError("no Desktop site line in the menu")
    tap(n)
    e = loaded(t, "/nav")
    row["desktop"] = "switched on by the menu; User-Agent now " + ua_of(e)
    if "Android" in ua_of(e) or not e:
        raise RuntimeError("Desktop site did not change the User-Agent: " + ua_of(e))
    time.sleep(1.5)
    return e


def follow(row, path):
    """Tap the big NEXT link of the /nav page."""
    t = now()
    row["tapped"] = tap_page("big", t)
    return t


# ---------------------------------------------------------------- rows
JOIN_BTN = r"^join in the app"
PLAY_BTN = r"google play$"


def finish_page(row, e, button, wait=7):
    row["vals"] = e.get("vals") if e else None
    time.sleep(2)
    row["shot_before"] = shot(row["name"] + "-1before")
    if not e:
        after(row, 0, 1)
        row["result"] = "page did not load here; " + row["result"]
        return
    row["log_before"] = starts()
    sh("logcat -c; logcat -b events -c")
    t = now()
    row["tap"] = tap_page(button, t)
    if not row["tap"]:
        row["buttons"] = [n["text"] or n["desc"] for n in dump()][:40]
        after(row, t, 1)
        row["result"] = "THE TAP DID NOT REACH THE PAGE; " + row["result"]
        return
    after(row, t, wait)


def button_for(e, app=False):
    return JOIN_BTN if re.search("Android", ua_of(e)) and not app else PLAY_BTN


def chrome_scan(path):
    def f(row):  # like a camera app: a VIEW intent to Chrome
        t = now()
        view(BASE + path)
        e = loaded(t, path, 9)
        if e:
            finish_page(row, e, button_for(e, path == "/app"))
        else:
            row["shot_before"] = None
            after(row, t, 1)
            row["result"] = "no page (302); " + row["result"]
    return f


def chrome_link(path, desk):
    def f(row):  # a tap on a link inside Chrome
        if desk:
            desktop_tab(path, row)
        else:
            open_nav(path)
            time.sleep(1)
        t = follow(row, path)
        e = loaded(t, path, 9)
        if e:
            finish_page(row, e, button_for(e, path == "/app"))
        else:
            after(row, t, 1)
            row["result"] = "no page (302); " + row["result"]
    return f


def scan_page(path, mode, ua):
    def f(row):
        t = now()
        scanner(BASE + path, mode, ua)
        e = loaded(t, path, 20)
        if e:
            finish_page(row, e, button_for(e, path == "/app"))
        else:
            after(row, t, 2)
            row["result"] = "no page (302); " + row["result"]
    return f


def address(a, how, ctx):
    def f(row):
        path = f"/t?a={a}&how={how}"
        if ctx == "chrome":
            t = now()
            view(BASE + path)
            e = loaded(t, "/t?a=" + a, 15)
        elif ctx == "desktop":
            desktop_tab(path, row)
            t = follow(row, path)
            e = loaded(t, "/t?a=" + a, 15)
        else:
            t = now()
            scanner(BASE + path, ctx)
            e = loaded(t, "/t?a=" + a, 20)
        if not e:
            raise RuntimeError("test page did not load")
        time.sleep(1.2)
        sh("logcat -c; logcat -b events -c")
        t = now()
        row["tap"] = tap_page("big", t)
        after(row, t, 6.5)
        if not row["tap"]:
            row["result"] = "THE TAP DID NOT REACH THE PAGE; " + row["result"]
    return f


def global_desktop(row):
    """Chrome > Settings > Site settings > Desktop site: on for every site."""
    open_nav("/nav")
    open_menu()
    n = menu_item(r"^settings$")
    if not n:
        raise RuntimeError("no Settings in the menu")
    tap(n)
    time.sleep(2)
    for pat in (r"^site settings$", r"^desktop site$"):
        n = None
        for _ in range(8):
            n = find(dump(), pat, "text")
            if n:
                break
            sh(f"input swipe {W//2} {int(H*.75)} {W//2} {int(H*.35)} 500")
            time.sleep(1)
        if not n:
            raise RuntimeError("not found in Settings: " + pat)
        tap(n)
        time.sleep(2)
    nodes = dump()
    sw = find(nodes, r"switch_widget|switchWidget", "id") or next((x for x in nodes if "Switch" in x["cls"]), None)
    row["switch_before"] = sw and sw["checked"]
    if sw and sw["checked"] != "true":
        tap(sw)
        time.sleep(1)
    row["shot_after"] = shot(row["name"] + "-2after")
    sh("input keyevent 4; input keyevent 4; input keyevent 4")
    t = now()
    view("http://127.0.0.1:8080/nav")  # another host: no per-site choice of its own
    e = loaded(t, "127.0.0.1", 15)
    row["vals"] = e and e["vals"]
    row["result"] = "User-Agent of a site with no choice of its own: " + ua_of(e)


def code_kept(row):
    """Is the gym's code in what the app in front got?"""
    got = [x for x in row.get("log", []) if re.search(r"START u|create_activity|started ", x) and re.search(r"vending|qa\.store|mettleup", x)]
    got += row.get("intents", []) + [x for x in row.get("seen_text", []) if x.startswith("MettleUp_dummy")]
    return any("QA0002" in x for x in got)


def focus_line(row):
    out = []
    for e in row.get("page_events", []):
        k = e["kind"] if "kind" in e else ""
        if k in ("tap", "at300", "at1500"):
            out.append(f"{k}={'focus' if e.get('focus') else 'NO focus'}")
        elif k in ("blur", "focus", "pagehide") and e.get("ms"):
            out.append(f"{k} {e['ms']}ms")
        elif k == "vis" and e.get("ms"):
            out.append(f"{e['vis']} {e['ms']}ms")
    return ", ".join(out)


NEW_BTN = {"j": (r"^join in the app", "open"), "app": (r"google play$", "play"), "c": (r"^check in with the mettleup app", "open")}


def new_page(where, page, then=None, wait=7):
    """where: normal | desktop | T | <mode> | <mode>pc. then: back | late | download."""
    path = "/app" if page == "app" else f"/{page}/QA0002"

    def f(row):
        t = now()
        if where == "scan":  # as the camera opens it, no tap before
            view(BASE + path)
        elif where == "normal":
            open_nav(path)
            t = follow(row, path)
        elif where == "desktop":
            desktop_tab(path, row)
            t = follow(row, path)
        else:
            scanner(BASE + path, where[0], "pc" if where.endswith("pc") else "own")
        e = loaded(t, path, 15)
        if not e:
            after(row, t, 1)
            row["result"] = "no page (302); " + row["result"]
            return
        row["vals"] = e["vals"]
        time.sleep(1.5)
        row["shot_before"] = shot(row["name"] + "-1before")
        b = wait_find(NEW_BTN[page][0], None, 8)
        row["button"] = round((b["b"][2] - b["b"][0]) / W, 2) if b else None
        print("   button is", row["button"], "of the screen", flush=True)
        sh("logcat -c; logcat -b events -c")
        t = now()
        row["tap"] = tap_page(NEW_BTN[page][0], t, 3, NEW_BTN[page][1])
        after(row, t, wait)
        if not row["tap"]:
            row["result"] = "THE TAP DID NOT REACH THE PAGE; " + row["result"]
            return
        if not then:
            return
        first = {k: row.get(k) for k in ("result", "front", "log", "intents", "seen_text", "page_events")}
        row["first"] = first
        sh("logcat -c; logcat -b events -c")
        t = now()
        if then == "back":
            for _ in range(3):
                sh("input keyevent 4")
                time.sleep(1.5)
                if not re.search(r"vending|gms", front()[0]):
                    break
        else:
            n = wait_find(r"^get it on google play", None, 6)
            if not n:
                raise RuntimeError("no Get it on Google Play on the page")
            tap(n)
        os.replace(os.path.join(OUT, row["shot_after"]), os.path.join(OUT, row["name"] + "-2first.png"))
        after(row, t, 2 if then == "back" else 9)
        row["result"] = f"{first['result']}; then {then}: {row['result']}"
    return f


def plan_size():
    """Part 2: is the page as big as on the phone in "Desktop site"? The normal page is there to compare."""
    run("size-normal-j", new_page("normal", "j"))
    for page in ("j", "app", "c"):
        run(f"size-desktop-{page}", new_page("desktop", page))
    for m in ("Apc", "Ipc"):
        run(f"size-{m}-j", new_page(m, "j"))


def plan2():
    for page in ("j", "app", "c"):
        run(f"new-scan-{page}", new_page("scan", page))
    run("new-normal-j", new_page("normal", "j"))
    run("new-normal-c", new_page("normal", "c"))
    for page in ("j", "app", "c"):
        run(f"new-desktop-{page}", new_page("desktop", page))
    run("new-desktop-j-back", new_page("desktop", "j", "back"))
    run("new-customtab-j", new_page("T", "j"))
    for m in "ABCIJL":
        run(f"new-{m}-j", new_page(m, "j"))
        run(f"new-{m}pc-j", new_page(m + "pc", "j"))
        run(f"new-{m}-c", new_page(m, "c"))
    run("new-A-j-back", new_page("A", "j", "back"))
    for w in ("A", "Apc", "B", "Bpc", "C", "I", "J", "L"):
        run(f"new-{w}-app", new_page(w, "app"))
    run("new-Apc-c", new_page("Apc", "c"))
    run("new-Bpc-c", new_page("Bpc", "c"))
    for m in ("A", "Apc", "B", "Bpc", "C", "I", "J", "L"):
        run(f"new-{m}-c-then-download", new_page(m, "c", "download"))
    print(subprocess.run(["adb", "install", "-r", f"{HERE}/apk/store.apk"], capture_output=True, text=True).stdout)
    run("store2-A-j", new_page("A", "j"))
    run("store2-A-app", new_page("A", "app"))
    run("store2-desktop-j", new_page("desktop", "j"))
    run("store2-desktop-app", new_page("desktop", "app"))
    sh("pm uninstall qa.store")
    print(subprocess.run(["adb", "install", "-r", f"{HERE}/apk/mettleup.apk"], capture_output=True, text=True).stdout)
    for w in ("normal", "desktop", "A", "Apc", "B", "C", "I", "Ipc", "J", "L"):
        for page in ("j", "c"):
            if (w, page) != ("normal", "j"):
                run(f"installed-{w}-{page}", new_page(w, page))
    sh("pm uninstall com.mettleup.app")


def live_scan(row):
    """The live /app address (no gym in it), as the camera opens it."""
    t = now()
    view("https://app.mettleup.fit/app")
    after(row, t, 10)


def plan_scan():
    """Chrome in normal mode, a scan with no tap: does our 302 open the Play app or Play's web page?"""
    for n in (1, 2):
        run(f"scan-j-{n}", chrome_scan("/j/QA0002"))
        run(f"scan-app-{n}", chrome_scan("/app"))
    run("scan-live-app", live_scan)
    for page in ("j", "app"):
        sh(f"am force-stop {CHROME}")  # Chrome was closed before the scan
        run(f"scan-closed-chrome-{page}", chrome_scan("/j/QA0002" if page == "j" else "/app"))
    run("scan-customtab-j", scan_page("/j/QA0002", "T", "own"))
    run("link-tap-j", chrome_link("/j/QA0002", False))


def plan():
    J = "/j/QA0002"
    run("chrome-normal-scan-j", chrome_scan(J))
    run("chrome-normal-link-j", chrome_link(J, False))
    run("chrome-normal-link-app", chrome_link("/app", False))
    run("chrome-desktop-link-j", chrome_link(J, True))
    run("chrome-desktop-scan-j", chrome_scan(J))
    run("chrome-desktop-link-app", chrome_link("/app", True))
    run("customtab-j", scan_page(J, "T", "own"))
    for mode in "ABC":
        for ua in ("own", "pc"):
            run(f"scanner-{mode}-{'computerUA' if ua == 'pc' else 'normalUA'}-j", scan_page(J, mode, ua))
    run("scanner-A-computerUA-app", scan_page("/app", "A", "pc"))
    run("scanner-A-normalUA-app", scan_page("/app", "A", "own"))
    # design.md D3, D5, D9: each address alone
    for ctx in ("A", "B", "C", "chrome"):
        for a in ("mettleup", "intentplay", "market"):
            for how in ("iframe", "main"):
                run(f"addr-{ctx}-{a}-{how}", address(a, how, ctx))
        run(f"addr-{ctx}-joinintent-main", address("joinintent", "main", ctx))
        run(f"addr-{ctx}-playapp-main", address("playapp", "main", ctx))
        run(f"addr-{ctx}-httpsplay-main", address("httpsplay", "main", ctx))
    for a in ("joinintent", "playapp", "intentplay", "market", "httpsplay"):
        run(f"addr-desktop-{a}-main", address(a, "main", "desktop"))
    # a second store app that also answers market://
    print(subprocess.run(["adb", "install", "-r", f"{HERE}/apk/store.apk"], capture_output=True, text=True).stdout)
    for a in ("intentplay", "market"):
        run(f"store2-A-{a}-iframe", address(a, "iframe", "A"))
    run("store2-chrome-playapp-main", address("playapp", "main", "chrome"))
    run("store2-chrome-joinintent-main", address("joinintent", "main", "chrome"))
    sh("pm uninstall qa.store")
    # the MettleUp app on the phone (a dummy with its name)
    print(subprocess.run(["adb", "install", "-r", f"{HERE}/apk/mettleup.apk"], capture_output=True, text=True).stdout)
    for ctx in "ABC":
        run(f"installed-{ctx}-mettleup-iframe", address("mettleup", "iframe", ctx))
    run("installed-chrome-joinintent-main", address("joinintent", "main", "chrome"))
    run("installed-desktop-joinintent-main", address("joinintent", "main", "desktop"))
    sh("pm uninstall com.mettleup.app")
    # "Desktop site" for every site (Settings); play.google.com is then in computer mode too
    if API >= 30:
        g = run("global-desktop-on", global_desktop)
        if not re.search("Android|FAILED", g["result"]):
            run("global-desktop-scan-j", chrome_scan(J))
            run("global-desktop-customtab-j", scan_page(J, "T", "own"))
            run("global-desktop-httpsplay-main", address("httpsplay", "main", "chrome"))
    run("play-link-from-camera", lambda row: (view("https://play.google.com/store/apps/details?id=com.mettleup.app", None), after(row, now(), 6)))


def esc(s):
    return str(s).replace("|", "/").replace("\n", " ")


if __name__ == "__main__":
    size = re.findall(r"(\d+)x(\d+)", sh("wm size"))[-1]
    W, H = int(size[0]), int(size[1])
    info = {"api": API, "size": size, "density": sh("wm density").strip(), "build": sh("getprop ro.build.fingerprint").strip()}
    for p in (CHROME, PLAY, "com.google.android.webview"):
        info[p] = (re.findall(r"versionName=(\S+)", sh(f"dumpsys package {p}")) or ["not there"])[0]
    info["webview"] = sh("dumpsys webviewupdate | grep -i 'current webview'").strip()
    info["who opens play.google.com"] = sh("cmd package resolve-activity --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d 'https://play.google.com/store/apps/details?id=com.mettleup.app'").strip()
    info["applinks vending"] = sh(f"pm get-app-links {PLAY}").strip()[:600] if API >= 31 else ""
    print(json.dumps(info, indent=1), flush=True)
    json.dump(info, open(os.path.join(OUT, "phone.json"), "w"), indent=1)
    sh("settings put global window_animation_scale 0; settings put global transition_animation_scale 0; svc power stayon true; settings put system screen_off_timeout 1800000")
    subprocess.run(["adb", "reverse", "tcp:8080", "tcp:8080"], check=True)
    print(subprocess.run(["adb", "install", "-r", f"{HERE}/apk/scanner.apk"], capture_output=True, text=True).stdout)
    print("first run finished:", first_run(), flush=True)
    close_boxes()
    try:
        {"2": plan2, "scan": plan_scan, "size": plan_size}.get(os.environ.get("ROUND"), plan)()
    except Exception:
        traceback.print_exc()
    lines = [f"## API {API}, Chrome {info[CHROME]}, Play {info[PLAY]}", "", "| Row | What the phone showed | Gym code in the address | Focus | App in front |", "|---|---|---|---|---|"]
    lines += [f"| {r['name']} | {esc(r['result'])} | {'yes' if code_kept(r) else 'no'} | {focus_line(r)} | {esc((r.get('front') or '').split('/')[0])} |" for r in ROWS]
    open(os.path.join(OUT, "table.md"), "w").write("\n".join(lines) + "\n")
    print("\n".join(lines))
    if os.environ.get("ROUND") == "size":
        # The round is red when a button is small, or was not measured.
        bad = [(r["name"], r.get("button")) for r in ROWS if "normal" not in r["name"] and (r.get("button") or 0) < 0.7]
        print("SIZE:", [(r["name"], r.get("button")) for r in ROWS], "| TOO SMALL:", bad, flush=True)
        open(os.path.join(OUT, "size.txt"), "w").write("RED" if bad else "GREEN")
