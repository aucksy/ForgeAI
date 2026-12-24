#!/usr/bin/env python3
"""Proof, before a release is published, that phones with the PREVIOUS release take the new APK as
an in-place update and keep their data (release-apk.yml job `update-proof`; docs/RELEASE-SIGNING.md).

Subcommands:
  fetch  --dest PATH            download the previous published release's APK (the same release the
                                release checks compare against); writes found/tag to $GITHUB_OUTPUT.
                                On a tag, no earlier release is a failure: the proof never passes unrun
  static --old OLD --new NEW    read both APKs' signing blocks: Android 7-8 (v2) must see the SAME
                                key in both; reports what Android 9+ (v3) see
  device --old OLD --new NEW --out DIR [--old-flows DIR]
                                on a running emulator (adb and maestro on PATH): install OLD, launch
                                it, save a real workout on its screens, write a marker into its data,
                                `adb install -r` NEW, then require: install succeeded, same
                                firstInstallTime, the new versionName, the marker survived, the
                                package's signature moved to the new key with the old key in its past
                                signatures (dumpsys), the app RUNNING, and the same workout on the new
                                version's screens (R-1099, faster-release-check D12).

R-1099 (23 Dec 2026): up to 0.86.0 "the app is not running" was only a warning, and neither version ever ran here:
the published APK holds ARM libraries only, and React Native's loader (SoLoader) looks inside the APK for the
emulator's own kind (x86_64), so both versions stopped at start-up ("couldn't find DSO to load: libreactnative.so").
A real phone is ARM and never meets this. unpack_libs() puts the APK's own ARM libraries into the app's library
folder on the emulator (where Android itself puts them for an app that asks for it); the APK is not changed.

Exit 0 = proven, 1 = not. No secrets are used or needed: everything here is public.
"""
import argparse
import os
import posixpath
import re
import shutil
import struct
import subprocess
import sys
import tempfile
import time
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import release_checks as rc  # noqa: E402

# The phone app's package; cmd_device reads it from the new APK (MettleUp, R-105: com.mettleup.app).
PKG = "com.mettleup.app"
APK_SIG_BLOCK_MAGIC = b"APK Sig Block 42"
V2_ID, V3_ID, V31_ID = 0x7109871A, 0xF05368C0, 0x1B93AD61

# The phone's name for an APK library folder (installed library folder: .../lib/<this>).
ISA = {"arm64-v8a": "arm64", "armeabi-v7a": "arm", "x86_64": "x86_64", "x86": "x86"}
QA_DIR = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "mobile", "qa"))
SAVE_FLOW, READ_FLOW = "update-proof-save.yaml", "update-proof-read.yaml"
# F597: the exercise library's look, for ONE release: the first one with library version 3 (task 9.3 removes it all).
LIBRARY_FLOW = "update-proof-library.yaml"
CATALOG = os.path.join("..", "src", "tracker", "catalog", "exerciseCatalog.ts")  # seen from a qa folder
FLOW_LIMIT_S = 900  # one Maestro flow; ARM code is translated here, so the app is slower than on a phone

results = []


def report(check, level, text):
    results.append((check, level, text))
    prefix = {"FAIL": "::error::", "WARN": "::warning::"}.get(level, "")
    print(f"{prefix}[{check}] {level}: {text}", flush=True)


# ---------------------------------------------------------------- APK signing block (pure)

def _u32(b, o):
    return struct.unpack_from("<I", b, o)[0]


def _lp(b, o):
    n = _u32(b, o)
    if o + 4 + n > len(b):
        raise ValueError("length-prefixed field runs past its parent")
    return b[o + 4:o + 4 + n], o + 4 + n


def _lp_seq(b):
    items, o = [], 0
    while o < len(b):
        item, o = _lp(b, o)
        items.append(item)
    return items


def signing_block_pairs(data):
    """{block id: value bytes} of the APK Signing Block (empty when the APK has none)."""
    eocd = data.rfind(b"PK\x05\x06", max(0, len(data) - 65557))
    if eocd < 0:
        raise ValueError("not a zip: no end-of-central-directory record")
    cd = _u32(data, eocd + 16)
    if cd < 32 or data[cd - 16:cd] != APK_SIG_BLOCK_MAGIC:
        return {}
    size = struct.unpack_from("<Q", data, cd - 24)[0]
    start = cd - size - 8
    if start < 0 or struct.unpack_from("<Q", data, start)[0] != size:
        raise ValueError("APK Signing Block sizes disagree")
    pairs, o, end = {}, start + 8, cd - 24
    while o < end:
        n = struct.unpack_from("<Q", data, o)[0]
        pid = _u32(data, o + 8)
        pairs[pid] = data[o + 12:o + 8 + n]
        o += 8 + n
    return pairs


def signers(data):
    """[(scheme, min_sdk, max_sdk, first certificate DER)] for the v2, v3 and v3.1 blocks."""
    out = []
    pairs = signing_block_pairs(data)
    for pid, scheme in ((V2_ID, "v2"), (V3_ID, "v3"), (V31_ID, "v3.1")):
        if pid not in pairs:
            continue
        seq, _ = _lp(pairs[pid], 0)
        for signer in _lp_seq(seq):
            signed, o = _lp(signer, 0)
            lo, hi = (_u32(signer, o), _u32(signer, o + 4)) if scheme != "v2" else (0, 0x7FFFFFFF)
            _digests, so = _lp(signed, 0)
            certs, _ = _lp(signed, so)
            out.append((scheme, lo, hi, _lp_seq(certs)[0]))
    return out


def cert_for(data, sdk):
    """The certificate a phone running API `sdk` checks: v3.1 (API 33+), then v3 (API 28+) for that
    API, then v2 (API 24-27 read only v1/v2)."""
    sig = signers(data)
    for scheme, first_api in (("v3.1", 33), ("v3", 28)):
        if sdk < first_api:
            continue
        for s, lo, hi, cert in sig:
            if s == scheme and lo <= sdk <= hi:
                return scheme, cert
    for s, _lo, _hi, cert in sig:
        if s == "v2":
            return "v2", cert
    return None, None


def java_hash_hex(der):
    """android.content.pm.Signature.hashCode() (= Arrays.hashCode(cert DER)) as dumpsys prints it."""
    h = 1
    for b in der:
        h = (31 * h + (b - 256 if b > 127 else b)) & 0xFFFFFFFF
    return format(h, "x")


def sha256_hex(der):
    import hashlib
    return hashlib.sha256(der).hexdigest()


# ---------------------------------------------------------------- dumpsys (pure)

def parse_dumpsys(text):
    """Fields of `dumpsys package <pkg>` that the proof compares."""
    vn = re.search(r"\bversionName=(\S+)", text)
    vc = re.search(r"\bversionCode=(\d+)", text)
    sig = re.search(r"signatures=PackageSignatures\{\S+ version:(\d+), signatures:\[([^\]]*)\], past signatures:\[([^\]]*)\]", text)
    past = []
    if sig and sig.group(3).strip():
        past = [p.strip().split(" ")[0] for p in sig.group(3).split(",") if p.strip()]
    return {
        "versionName": vn.group(1) if vn else None,
        "versionCode": int(vc.group(1)) if vc else None,
        "firstInstallTime": re.findall(r"\bfirstInstallTime=([^\n\r]+?)\s*$", text, re.M),
        "sigVersion": int(sig.group(1)) if sig else None,
        "signatures": [x.strip() for x in sig.group(2).split(",") if x.strip()] if sig else [],
        "pastSignatures": past,
    }


# ---------------------------------------------------------------- the app runs, the workout is there (pure)

def libs_to_unpack(phone_abis, apk_abis):
    """The APK library folder the emulator must have unpacked, or None when its own kind is in the APK. PURE."""
    if not apk_abis or not phone_abis or phone_abis[0] in apk_abis:
        return None
    return next((a for a in phone_abis if a in apk_abis), None)


def crash_line(crash_log, pkg):
    """The first line that says why `pkg` crashed (`logcat -b crash`), or None. PURE."""
    lines = [re.sub(r"^.*? E AndroidRuntime: ?", "", ln).rstrip() for ln in (crash_log or "").splitlines()]
    for i, ln in enumerate(lines):
        if ln.startswith(f"Process: {pkg},"):
            return next((x.strip() for x in lines[i + 1:] if x.strip()), "it crashed")
    if re.search(rf">>> {re.escape(pkg)} <<<", crash_log or ""):
        return "a native crash (tombstone)"
    return None


def judge_old(running, crash, saved):
    """[(check, level, text)] for the previous release: without a saved workout nothing can be proved. PURE."""
    out = []
    if running and not crash:
        out.append(("launch-old", "PASS", "previous release is running after launch"))
    else:
        out.append(("launch-old", "FAIL", "the previous release does not run on this test phone, so its update cannot be proved"
                                          f"{': ' + crash if crash else ''}. This says nothing about the new version"))
    if saved:
        out.append(("workout-old", "PASS", "a workout was saved in the previous release (Barbell Bench Press 62.5 kg x 8)"))
    else:
        out.append(("workout-old", "FAIL", "the test could not save a workout in the previous release, so its update cannot "
                                           "be proved (see save-*.log and the pictures). This says nothing about the new version"))
    return out


def judge_new(running, crash, shown):
    """[(check, level, text)] for the updated app: it must run, and show the saved workout (shown None = none was
    saved, which judge_old has already failed). PURE."""
    out = []
    if running and not crash:
        out.append(("launch-new", "PASS", "updated app is running after launch"))
    else:
        out.append(("launch-new", "FAIL", "the app is NOT RUNNING after the update"
                                          f"{': ' + crash if crash else ' (see logcat.txt)'}"))
    if shown is None:
        return out
    if shown:
        out.append(("workout", "PASS", "the workout saved in the previous release is on the updated app's screens"))
    else:
        out.append(("workout", "FAIL", "the workout saved in the previous release is NOT SHOWN after the update "
                                       "(see read-*.log and the pictures)"))
    return out


def library_version(path):
    """The number of CATALOG_VERSION in an exerciseCatalog.ts; None when it cannot be read."""
    try:
        with open(path, encoding="utf-8") as f:
            m = re.search(r"^export const CATALOG_VERSION\s*(?::\s*number\s*)?=\s*(\d+)\s*;", f.read(), re.M)
    except (OSError, UnicodeDecodeError):
        return None
    return int(m.group(1)) if m else None


def judge_library(old, new, shown):
    """F597: did the update put the new exercises into the member's list? old, new = library versions; shown = what
    LIBRARY_FLOW saw, None when it did not run because the saved workout was not shown (red already). PURE."""
    if old is None or new is None:
        return ("library", "FAIL", "the library version could not be read")
    if (old, new) != (2, 3):
        return ("library", "INFO", "no library update in this release")
    if shown is None:
        return ("library", "INFO", "not looked at: the check of the saved workout did not pass")
    if shown:
        return ("library", "PASS", "the new exercises are there after the update")
    return ("library", "FAIL", "the new exercises are NOT THERE after the update (see library-*.log and the pictures)")


def old_flow_dir(old_qa, new_qa, dest):
    """The folder the save flow runs from: the previous release's own copy of the phone-test flows (its screens, its
    words), plus our two flows when that release has none yet. This checkout's folder when there is no old copy."""
    if not old_qa or not os.path.isdir(old_qa):
        return new_qa
    shutil.copytree(old_qa, dest, dirs_exist_ok=True)
    for name in (SAVE_FLOW, READ_FLOW):
        if not os.path.exists(os.path.join(dest, name)):
            shutil.copy(os.path.join(new_qa, name), os.path.join(dest, name))
    return dest


# ---------------------------------------------------------------- subcommands

def find_previous(tag, on_tag, tries=4):
    """The release before `tag`. A failed read, or on a tag an empty answer, is tried again; the last error is raised."""
    for left in range(tries - 1, -1, -1):
        try:
            prev = rc.previous_release(tag)
            if prev or not on_tag or not left:
                return prev
            print("GitHub's releases list names no earlier release; trying again", flush=True)
        except Exception as e:  # noqa: BLE001 - whatever went wrong, the list was not read
            if not left:
                raise
            print(f"the releases list could not be read ({e}); trying again", flush=True)
        time.sleep(15)


def cmd_fetch(a):
    tag = os.environ.get("GITHUB_REF_NAME", "")
    on_tag = os.environ.get("GITHUB_REF", "").startswith("refs/tags/")
    try:
        prev = find_previous(tag, on_tag)
    except Exception as e:  # noqa: BLE001 - no list = no proof, never "nothing to prove"
        print(f"::error::The published releases could not be read, so the update cannot be proved: {e}")
        return 1
    found, ptag = "false", ""
    if not prev and on_tag:
        print("::error::No earlier published release was found, so the update cannot be proved. MettleUp has earlier "
              "releases: GitHub's list was empty or incomplete. Start this run again.")
        return 1
    if not prev:
        print("::notice::No earlier published release: nothing to update from, so there is nothing to prove.")
    else:
        ptag = prev["tag_name"]
        asset = rc.phone_apk_asset(prev.get("assets", []))
        if not asset:
            print(f"::error::Release {ptag} has no .apk asset to update from.")
            return 1
        rc.download(asset["browser_download_url"], a.dest)
        print(f"Previous release {ptag}: {asset['name']} ({os.path.getsize(a.dest) / 1e6:.1f} MB) -> {a.dest}")
        found = "true"
    out = os.environ.get("GITHUB_OUTPUT")
    if out:
        with open(out, "a", encoding="utf-8") as f:
            f.write(f"found={found}\ntag={ptag}\n")
    return 0


def other_app(old_apk, new_apk, title):
    """MettleUp (R-105, 24 Oct 2026): the Play ID changed from com.forgeai.app to com.mettleup.app.
    A previous release under another package is a DIFFERENT app on the phone: this build installs next
    to it and never updates it, so there is nothing to prove in place. True (and reported) then; the
    proof runs again from the first release under the new ID on."""
    old_pkg, new_pkg = rc.badging(old_apk)["package"], rc.badging(new_apk)["package"]
    if old_pkg == new_pkg:
        return False
    report("other-app", "INFO", f"the previous release is {old_pkg}, this build is {new_pkg}: a different app "
                                "on the phone (a new Play ID), so no in-place update to prove")
    rc.results[:] = results
    rc.write_summary(title)
    return True


def cmd_static(a):
    if other_app(a.old, a.new, "Update proof: signatures (static)"):
        return 0
    old, new = open(a.old, "rb").read(), open(a.new, "rb").read()
    for name, data in (("previous", old), ("new", new)):
        for s, lo, hi, cert in signers(data):
            print(f"{name} APK {s} signer (API {lo}..{hi}): SHA-256 {sha256_hex(cert)}")
    _, old_v2 = cert_for(old, 27)
    _, new_v2 = cert_for(new, 27)
    if old_v2 is None or new_v2 is None:
        report("android-7-8", "FAIL", "an APK has no v2/v3 signer readable by Android 7-8")
    elif old_v2 == new_v2:
        report("android-7-8", "PASS", f"Android 7-8 see the same key in both APKs ({sha256_hex(new_v2)}): a normal update")
    else:
        report("android-7-8", "FAIL", f"Android 7-8 see {sha256_hex(old_v2)} installed but {sha256_hex(new_v2)} in the "
                                      "new APK: they would refuse the update")
    scheme, new_v3 = cert_for(new, 34)
    _, old_v3 = cert_for(old, 34)
    if new_v3 is not None and old_v3 is not None:
        same = "the same key as before" if new_v3 == old_v3 else "a NEW key (needs the lineage; the emulator proves it)"
        report("android-9+", "INFO", f"Android 9+ read the {scheme} signer {sha256_hex(new_v3)}: {same}")
    rc.results[:] = results
    rc.write_summary("Update proof: signatures (static)")
    return 1 if any(r[1] == "FAIL" for r in results) else 0


def adb(*args, timeout=600, check=False):
    p = subprocess.run(["adb", *args], capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    out = (p.stdout or "") + (p.stderr or "")
    if check and p.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {out.strip()[-800:]}")
    return p.returncode, out


def dumpsys():
    return adb("shell", "dumpsys", "package", PKG)[1]


def unpack_libs(apk):
    """Emulator only (see the top of this file): the installed app's library folder gets the APK's own ARM libraries.
    True when nothing is needed or every library is in place."""
    phone = [a for a in adb("shell", "getprop", "ro.product.cpu.abilist")[1].strip().split(",") if a]
    with zipfile.ZipFile(apk) as z:
        names = [n for n in z.namelist() if re.fullmatch(r"lib/[^/]+/[^/]+\.so", n)]
        abi = libs_to_unpack(phone, {n.split("/")[1] for n in names})
        if not abi:
            return True
        base = next((ln[len("package:"):].strip() for ln in adb("shell", "pm", "path", PKG)[1].splitlines()
                     if ln.startswith("package:") and ln.strip().endswith("/base.apk")), None)
        if not base:
            report("libraries", "WARN", "the installed APK's place could not be read")
            return False
        dest = posixpath.join(posixpath.dirname(base), "lib", ISA[abi])
        with tempfile.TemporaryDirectory() as tmp:
            files = []
            for n in names:
                if n.split("/")[1] == abi:
                    files.append(os.path.join(tmp, n.split("/")[2]))
                    with z.open(n) as src, open(files[-1], "wb") as out:
                        shutil.copyfileobj(src, out)
            adb("shell", "mkdir", "-p", dest)
            code, said = adb("push", *files, dest + "/")
    adb("shell", f"chown -R system:system {dest} && chmod 755 {dest} {dest}/* && restorecon -RF {dest}")
    there = [x for x in adb("shell", "ls", dest)[1].split() if x.endswith(".so")]
    ok = code == 0 and len(there) >= len(files)
    report("libraries", "INFO" if ok else "WARN", f"{len(there)} of {len(files)} {abi} libraries of the APK unpacked for this emulator"
                                                  + ("" if ok else f": {said.strip()[-300:]}"))
    return ok


def offline():
    """No internet for the whole proof: the published app opens without an account only then, and a test phone sends
    nothing to the live server."""
    adb("shell", "cmd", "connectivity", "airplane-mode", "enable")
    adb("shell", "svc", "wifi", "disable")
    adb("shell", "svc", "data", "disable")


def crashed():
    return crash_line(adb("logcat", "-b", "crash", "-d", timeout=120)[1], PKG)


def alive():
    code, pid = adb("shell", "pidof", PKG)
    return code == 0 and pid.strip() != ""


def flow(name, folder, out_dir, label, before_retry=None):
    """Runs one Maestro flow, a second time when it fails (a slow cloud phone; a workout that is gone fails both)."""
    for n in (1, 2):
        shots = os.path.abspath(os.path.join(out_dir, f"{label}-{n}"))
        os.makedirs(shots, exist_ok=True)
        try:
            p = subprocess.run(["maestro", "test", "--test-output-dir", shots, os.path.join(os.path.abspath(folder), name)],
                               cwd=shots, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=FLOW_LIMIT_S)
            code, said = p.returncode, (p.stdout or "") + (p.stderr or "")
        except subprocess.TimeoutExpired as e:
            code, said = 124, f"{e.stdout or ''}\nstopped after {FLOW_LIMIT_S} s"
        except FileNotFoundError:
            code, said = 127, "maestro is not installed on this machine"
        with open(os.path.join(out_dir, f"{label}-{n}.log"), "w", encoding="utf-8") as f:
            f.write(said)
        print(f"--- {name}, try {n}: {'passed' if code == 0 else 'failed'}\n" + "\n".join(said.splitlines()[-25:]), flush=True)
        adb("shell", "screencap", "-p", f"/sdcard/{label}-{n}.png")
        adb("pull", f"/sdcard/{label}-{n}.png", os.path.join(out_dir, f"{label}-{n}-end.png"))
        if code == 0:
            if n == 2:
                report(label, "WARN", f"{name} passed only on its second try")
            return True
        if n == 1 and before_retry:
            before_retry()
    return False


def launch(out_dir, label):
    adb("shell", "monkey", "-p", PKG, "-c", "android.intent.category.LAUNCHER", "1")
    time.sleep(25)
    running = alive()
    adb("shell", "screencap", "-p", f"/sdcard/{label}.png")
    adb("pull", f"/sdcard/{label}.png", os.path.join(out_dir, f"{label}.png"))
    return running


def cmd_device(a):
    os.makedirs(a.out, exist_ok=True)
    global PKG
    if other_app(a.old, a.new, "Update proof: previous release -> this build on an emulator"):
        return 0
    old_bytes, new_bytes = open(a.old, "rb").read(), open(a.new, "rb").read()
    new_info = rc.badging(a.new)
    PKG = new_info["package"]
    sdk = int(adb("shell", "getprop", "ro.build.version.sdk")[1].strip() or 0)
    abis = adb("shell", "getprop", "ro.product.cpu.abilist")[1].strip()
    print(f"Emulator API {sdk}, ABIs {abis}")
    _, old_cert = cert_for(old_bytes, sdk)
    _, new_cert = cert_for(new_bytes, sdk)
    old_hash = java_hash_hex(old_cert) if old_cert else None
    new_hash = java_hash_hex(new_cert) if new_cert else None

    have_root = adb("root")[0] == 0
    if have_root:
        adb("wait-for-device", timeout=120)
        time.sleep(3)
    offline()
    adb("uninstall", PKG)
    code, out = adb("install", a.old)
    if "Success" not in out:
        report("install-old", "FAIL", f"the previous release would not install on this emulator: {out.strip()[-500:]}"
                                      + (" (no ABI the APK ships: the emulator needs ARM translation)" if "ABI" in out else ""))
        return finish(a.out)
    before = parse_dumpsys(dumpsys())
    report("install-old", "PASS", f"previous release installed: versionName {before['versionName']} "
                                  f"versionCode {before['versionCode']}, firstInstallTime {before['firstInstallTime']}")
    unpack_libs(a.old)
    # "Alarms & reminders" is off on a fresh install and the first rest asks for it: this member said yes.
    adb("shell", "appops", "set", PKG, "SCHEDULE_EXACT_ALARM", "allow")
    adb("logcat", "-b", "crash", "-c")
    ran, why = launch(a.out, "1-previous-release"), crashed()
    saved = False
    if ran and not why:
        flows = old_flow_dir(a.old_flows, QA_DIR, os.path.join(tempfile.mkdtemp(), "qa"))
        saved = flow(SAVE_FLOW, flows, a.out, "save", before_retry=lambda: adb("shell", "pm", "clear", PKG))
    for r in judge_old(ran, why, saved):
        report(*r)

    # A marker in the app's private data (google_apis images allow adb root; release builds forbid run-as).
    token = f"forgeai-update-proof-{int(time.time())}"
    marker = f"/data/data/{PKG}/files/update-proof-marker"
    have_marker = False
    if have_root:
        adb("shell", f"mkdir -p /data/data/{PKG}/files && echo {token} > {marker}")
        have_marker = adb("shell", "cat", marker)[1].strip() == token
    if have_marker:
        report("data", "INFO", f"wrote a marker into the app's private data ({marker})")
    else:
        report("data", "WARN", "could not write a marker into the app's data (no adb root); firstInstallTime is the proof")
    data_before = adb("shell", f"ls -R /data/data/{PKG}")[1]
    adb("shell", "am", "force-stop", PKG)

    if old_hash and before["signatures"]:
        if before["signatures"] == [old_hash]:
            report("signature", "INFO", f"installed signature {old_hash} = the previous APK's certificate (hash method confirmed)")
        else:
            report("signature", "WARN", f"installed signature {before['signatures']} != computed {old_hash}: "
                                        "the hash comparison below is unconfirmed")

    code, out = adb("install", "-r", a.new)
    with open(os.path.join(a.out, "install-r.txt"), "w", encoding="utf-8") as f:
        f.write(out)
    if "Success" not in out:
        why = " - the signing keys do not match: every installed copy would refuse this release" \
            if "UPDATE_INCOMPATIBLE" in out else ""
        report("update", "FAIL", f"adb install -r of the new APK failed: {out.strip()[-500:]}{why}")
        return finish(a.out)
    report("update", "PASS", "adb install -r of the new APK succeeded (an in-place update)")

    after_text = dumpsys()
    with open(os.path.join(a.out, "dumpsys-after.txt"), "w", encoding="utf-8") as f:
        f.write(after_text)
    after = parse_dumpsys(after_text)
    if after["firstInstallTime"] and after["firstInstallTime"] == before["firstInstallTime"]:
        report("same-install", "PASS", f"firstInstallTime unchanged ({after['firstInstallTime'][0]}): updated, not reinstalled")
    else:
        report("same-install", "FAIL", f"firstInstallTime changed: {before['firstInstallTime']} -> {after['firstInstallTime']}")
    if after["versionName"] == new_info["versionName"] and after["versionCode"] == new_info["versionCode"]:
        report("version", "PASS", f"now versionName {after['versionName']} versionCode {after['versionCode']}")
    else:
        report("version", "FAIL", f"installed versionName {after['versionName']} versionCode {after['versionCode']}, "
                                  f"expected {new_info['versionName']} {new_info['versionCode']}")
    if have_marker:
        kept = adb("shell", "cat", marker)[1].strip() == token
        report("data", "PASS" if kept else "FAIL", "the marker in the app's data " + ("survived the update" if kept else "is GONE"))
    data_after = adb("shell", f"ls -R /data/data/{PKG}")[1]
    with open(os.path.join(a.out, "data-files.txt"), "w", encoding="utf-8") as f:
        f.write("BEFORE\n" + data_before + "\n\nAFTER\n" + data_after)

    rotated = old_cert is not None and new_cert is not None and old_cert != new_cert
    if rotated:
        sig_ok = after["signatures"] == [new_hash] and old_hash in after["pastSignatures"]
        detail = (f"signature version {after['sigVersion']}, signatures {after['signatures']} (new key {new_hash}), "
                  f"past signatures {after['pastSignatures']} (old key {old_hash})")
        if sig_ok:
            report("new-key", "PASS", "the phone now holds the app under the NEW key, with the old key in its history: " + detail)
        elif after["signatures"] and after["signatures"] != before["signatures"] and after["pastSignatures"]:
            report("new-key", "WARN", "the signature moved and has a history, but the hashes do not match the computed ones: " + detail)
        else:
            report("new-key", "FAIL", "the phone did not move the app to the new key: " + detail)
    else:
        report("new-key", "INFO", f"no key change for API {sdk} in this build (debug-signed): signatures {after['signatures']}")

    if a.wipe:  # update-proof-try.yml only: the saved workout is gone, so the proof below must go red
        adb("shell", "pm", "clear", PKG)
    unpack_libs(a.new)
    adb("logcat", "-b", "crash", "-c")
    ran, why = launch(a.out, "2-new-release"), crashed()
    shown = False if saved else None  # nothing saved: already red above, and there is nothing to look for
    if saved and ran and not why:
        shown = flow(READ_FLOW, QA_DIR, a.out, "read")
        ran, why = alive(), crashed()
    old_lib = library_version(os.path.join(a.old_flows, CATALOG)) if a.old_flows else None
    new_lib = library_version(os.path.join(QA_DIR, CATALOG))
    has_new = None
    if shown and (old_lib, new_lib) == (2, 3):
        has_new = flow(LIBRARY_FLOW, QA_DIR, a.out, "library")
        ran, why = alive(), crashed()
    for r in judge_new(ran, why, shown):
        report(*r)
    report(*judge_library(old_lib, new_lib, has_new))
    return finish(a.out)


def finish(out_dir):
    code, log = adb("logcat", "-d", timeout=120)
    with open(os.path.join(out_dir, "logcat.txt"), "w", encoding="utf-8") as f:
        f.write(log)
    with open(os.path.join(out_dir, "verdict.txt"), "w", encoding="utf-8") as f:
        f.write("".join(f"{c} {lvl}: {text}\n" for c, lvl, text in results))
    rc.results[:] = results
    rc.write_summary("Update proof: previous release -> this build on an emulator")
    failed = [r for r in results if r[1] == "FAIL"]
    if failed:
        print(f"::error::{len(failed)} update-proof check(s) failed; the release is not published.", flush=True)
        return 1
    return 0


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("fetch")
    f.add_argument("--dest", required=True)
    s = sub.add_parser("static")
    s.add_argument("--old", required=True)
    s.add_argument("--new", required=True)
    d = sub.add_parser("device")
    d.add_argument("--old", required=True)
    d.add_argument("--new", required=True)
    d.add_argument("--out", required=True)
    d.add_argument("--old-flows", default="", help="the previous release's own apps/mobile/qa folder")
    d.add_argument("--wipe", action="store_true", help="try-out only: empty the app after the update (must go red)")
    a = ap.parse_args()
    return {"fetch": cmd_fetch, "static": cmd_static, "device": cmd_device}[a.cmd](a)


if __name__ == "__main__":
    sys.exit(main())
