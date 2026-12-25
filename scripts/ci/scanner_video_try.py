#!/usr/bin/env python3
"""R-1334, task 1.8: the Hindi video row of the gym link page in a WebView (the view of many phone scanners) and in Chrome.
Used only by .github/workflows/scanner-video-try.yml. Pictures and screen texts go to scanner-video/."""
import http.server
import json
import pathlib
import re
import subprocess
import sys
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / "scanner-video"
OUT.mkdir(exist_ok=True)
VIDEO = re.search(r"join: '([^']+)'", (ROOT / "deploy/panel/helpVideos.js").read_text(encoding="utf-8")).group(1)
ROW = "वीडियो देखें"
BAD = ("ERR_", "Webpage not available", "This site can")


def page(in_app):
    app = {"device": "android", "play": "https://play.google.com/store/apps/details?id=com.mettleup.app", "appStore": "", "iphone": "", "inApp": in_app}
    boot = (f"<script>window.__APP__={json.dumps(app)};window.__VIDEO__={json.dumps(VIDEO)};"
            'window.__GYM__={"gymName":"Shakti Gym","joinCode":"QA0002"};</script></head>')
    return (ROOT / "apps/dashboard/public/join.html").read_text(encoding="utf-8").replace("</head>", boot, 1).encode()


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        ok = self.path.startswith("/j/")
        self.send_response(200 if ok else 404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(page("view=1" in self.path) if ok else b"")

    def log_message(self, *a):
        pass


def adb(*a, raw=False):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=90)
    return r.stdout if raw else (r.stdout + r.stderr).decode("utf-8", "replace")


def close_box():
    """The cloud phone is slow after its start: "Pixel Launcher isn't responding" can stand over the page. Tap "Wait"."""
    x = adb("exec-out", "cat", "/sdcard/u.xml", raw=True).decode("utf-8", "replace")
    if "isn't responding" in x or "isn&apos;t responding" in x:
        n = next((n for n in re.findall(r"<node[^>]*>", x) if 'text="Wait"' in n), "")
        b = re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n)
        if b:
            a = list(map(int, b.groups()))
            adb("shell", "input", "tap", str((a[0] + a[2]) // 2), str((a[1] + a[3]) // 2))
            time.sleep(4)


def look(name):
    (OUT / f"{name}.png").write_bytes(adb("exec-out", "screencap", "-p", raw=True))
    x = ""
    for _ in range(3):
        adb("shell", "uiautomator", "dump", "/sdcard/u.xml")
        x = adb("exec-out", "cat", "/sdcard/u.xml", raw=True).decode("utf-8", "replace")
        if "<hierarchy" in x:
            break
        time.sleep(3)
    (OUT / f"{name}.xml").write_text(x, encoding="utf-8")
    top = "".join(re.findall(r"(?:ResumedActivity|topResumedActivity)[^\n]*", adb("shell", "dumpsys", "activity", "activities"))[:1])
    print(f"[{name}] {top}\n   texts: {[t for t in re.findall(r'text=\"([^\"]+)\"', x)][:40]}", flush=True)
    return x, top


def find_row(name):
    for i in range(12):
        x, _ = look(f"{name}-page")
        for n in re.findall(r"<node[^>]*>", x):
            if ROW in n:
                a = list(map(int, re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', n).groups()))
                if a[3] > a[1]:
                    return (a[0] + a[2]) // 2, (a[1] + a[3]) // 2
        close_box()
        if i in (4, 7):
            adb("shell", "input", "swipe", "500", "1500", "500", "900", "400")
        time.sleep(5)
    return None


def one(name, start):
    adb("logcat", "-c")
    print(name, "start:", adb("shell", *start).strip(), flush=True)
    time.sleep(12)
    at = find_row(name)
    if not at:
        return f"{name}: the row was not found"
    adb("shell", "input", "tap", str(at[0]), str(at[1]))
    time.sleep(8)
    look(f"{name}-after-8s")
    close_box()
    time.sleep(20)
    x, top = look(f"{name}-after-28s")
    (OUT / f"{name}.log").write_text(adb("logcat", "-d"), encoding="utf-8")
    if any(b in x for b in BAD):
        return f"{name}: an error page"
    if ROW in x:
        return f"{name}: nothing happened, the gym page still stands"
    print(f"{name}: OK", flush=True)
    return ""


threading.Thread(target=http.server.ThreadingHTTPServer(("127.0.0.1", 8000), H).serve_forever, daemon=True).start()
adb("reverse", "tcp:8000", "tcp:8000")
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
time.sleep(60)  # the first minute of a new cloud phone is busy
print(adb("shell", "pm list packages | grep -iE 'webview|chrome|youtube|browser'"), flush=True)
if sys.argv[1] == "webview":
    problems = [one("webview", ["am", "start", "-W", "-n", "org.chromium.webview_shell/.WebViewBrowserActivity", "-a",
                                "android.intent.action.VIEW", "-d", "'http://localhost:8000/j/QA0002?view=1'"])]
else:
    adb("shell", "echo 'chrome --no-first-run --disable-fre --no-default-browser-check' > /data/local/tmp/chrome-command-line")
    adb("shell", "am", "set-debug-app", "--persistent", "com.android.chrome")
    problems = [one("chrome", ["am", "start", "-W", "-a", "android.intent.action.VIEW", "-d", "'http://localhost:8000/j/QA0002'", "com.android.chrome"])]
problems = [p for p in problems if p]
print("RESULT:", problems or "good", flush=True)
raise SystemExit(1 if problems else 0)
