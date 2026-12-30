"""Try-out: install the Preview APK, open it as a new member and take pictures. Exit 1 when it closes by itself."""
import os
import re
import subprocess
import sys
import time

PKG = "com.mettleup.app.preview"
os.makedirs("out", exist_ok=True)


def adb(*a, binary=False):
    r = subprocess.run(["adb", *a], capture_output=True, timeout=240)
    return r.stdout if binary else (r.stdout + r.stderr).decode("utf-8", "replace")


def look(name):
    with open(f"out/{name}.png", "wb") as f:
        f.write(adb("exec-out", "screencap", "-p", binary=True))
    adb("shell", "uiautomator", "dump", "/sdcard/w.xml")
    x = adb("shell", "cat", "/sdcard/w.xml")
    with open(f"out/{name}.xml", "w", encoding="utf-8") as f:
        f.write(x)
    words = [w for w in re.findall(r'(?:text|content-desc)="([^"]+)"', x)]
    print(name, "|", " / ".join(dict.fromkeys(words))[:900], flush=True)
    return x


def tap(x, word):
    for node in re.findall(r"<node [^>]+>", x):
        if re.search(r'(?:text|content-desc)="[^"]*' + re.escape(word), node):
            b = [int(n) for n in re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', node).groups()]
            adb("shell", "input", "tap", str((b[0] + b[2]) // 2), str((b[1] + b[3]) // 2))
            print("tap", word, b, flush=True)
            return True
    print("NOT FOUND:", word, flush=True)
    return False


print("cpu:", adb("shell", "getprop", "ro.product.cpu.abilist").strip())
adb("shell", "settings", "put", "global", "hide_error_dialogs", "1")
time.sleep(60)  # the launcher of a fresh cloud phone needs a minute; its own "isn't responding" hid the app
print(adb("install", "-r", sys.argv[1]).strip()[-300:])
# The app holds only real-phone (arm64) parts and reads them from inside the APK by the name of the FIRST chip of the
# phone, here x86_64: "couldn't find DSO to load: libreactnative.so" (run 52752055299). Put the arm64 parts beside the
# app, where it looks first. The APK itself stays as it is.
import tempfile
import zipfile
print(adb("root").strip())
time.sleep(5)
base = adb("shell", "pm", "path", PKG).strip().split("package:")[-1].rsplit("/", 1)[0]
with tempfile.TemporaryDirectory() as t, zipfile.ZipFile(sys.argv[1]) as z:
    for n in [n for n in z.namelist() if n.startswith("lib/arm64-v8a/")]:
        z.extract(n, t)
    adb("shell", "mkdir", "-p", f"{base}/lib/arm64")
    print(adb("push", f"{t}/lib/arm64-v8a/.", f"{base}/lib/arm64/").strip()[-200:])
adb("shell", "chmod", "-R", "755", f"{base}/lib")
adb("shell", "restorecon", "-R", f"{base}/lib")
adb("logcat", "-c")
adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")
x = ""
for _ in range(12):
    time.sleep(10)
    x = look("1-first-page")
    if "Google" in x:
        break
    if "Wait" in x and "responding" in x:
        tap(x, "Wait")
tap(x, "18 or older")
time.sleep(3)
x = look("2-ticked")
tap(x, "Continue with Google")
time.sleep(12)
look("3-google")
alive = adb("shell", "pidof", PKG).strip()
log = adb("logcat", "-d", "-v", "brief")
with open("out/log.txt", "w", encoding="utf-8") as f:
    f.write(log[-400000:])
crash = adb("logcat", "-d", "-b", "crash", "-v", "brief")
with open("out/crash.txt", "w", encoding="utf-8") as f:
    f.write(crash)
print("CRASH TEXT:\n" + "\n".join("crash> " + ln[:260] for ln in crash.splitlines()[:40]))
bad = [ln for ln in log.splitlines() if "FATAL EXCEPTION" in ln or f"Process: {PKG}" in ln]
print("alive:", alive or "NO", "| crash lines:", bad[:5])
sys.exit(0 if alive and not bad and "Google" in x else 1)
