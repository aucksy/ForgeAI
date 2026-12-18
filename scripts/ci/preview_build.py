"""F408: helpers for .github/workflows/preview.yml, the "MettleUp Preview" test app. Standard library only.

  name <branch or name>     -> mettleup-preview-<slug>.apk   (preview/onb-fix -> mettleup-preview-onb-fix.apk)
  code <run number>         -> 100000000 + run number         (always rises, so a newer build installs over an older one)
  vname <version> <run>     -> <version>-preview.<run>        (Android App info only; the app's own version is app.json)
  mark <app.json>           sets expo.extra.preview = true    (in the runner only; never committed)
  badging <aapt2 output>    exit 1 unless package com.mettleup.app.preview and label "MettleUp Preview"
  cert <apksigner output>   exit 1 unless every signer is the preview key PREVIEW_SHA256 (never the release key)
  config <app.config json>  exit 1 unless the bundled app config holds extra.preview = true
  stale <release json>      ids of files on the pre-release not updated for 60 days, one per line
  link <repo> <file>        the public download link
"""
import datetime
import json
import re
import sys

BASE_CODE = 100_000_000
PACKAGE = "com.mettleup.app.preview"
LABEL = "MettleUp Preview"
DEBUG_SHA256 = "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"
# The certificate every preview APK must carry: design D4 (lower-case hex, no colons). "Preview key: test key" ->
# the same value as DEBUG_SHA256.
PREVIEW_SHA256 = "05e8882b5bfddf32352ef64eab0be4c23d62709dc875a37a3af3f8c36671cb6a"
STALE_DAYS = 60


def asset_name(ref_name):
    name = ref_name[len("preview/"):] if ref_name.startswith("preview/") else ref_name
    slug = re.sub(r"[^a-z0-9-]+", "-", name.lower()).strip("-")[:40].strip("-")
    if not slug:
        raise ValueError(f"no usable name in {ref_name!r}")
    return f"mettleup-preview-{slug}.apk"


def version_code(run_number):
    n = int(run_number)
    if n < 1:
        raise ValueError(f"run number must be 1 or more, got {run_number!r}")
    return BASE_CODE + n


def version_name(version, run_number):
    if not re.fullmatch(r"\d+\.\d+\.\d+", version or ""):
        raise ValueError(f"app.json version must look like 1.2.3, got {version!r}")
    return f"{version}-preview.{version_code(run_number) - BASE_CODE}"


def mark(app_json_text):
    data = json.loads(app_json_text)
    data["expo"].setdefault("extra", {})["preview"] = True
    return json.dumps(data, indent=2, ensure_ascii=False) + "\n"


def badging_errors(text):
    errors = []
    m = re.search(r"^package: name='([^']+)'", text, re.M)
    if not m or m.group(1) != PACKAGE:
        errors.append(f"package is {m.group(1) if m else 'missing'}, expected {PACKAGE}")
    m = re.search(r"^application-label:'([^']*)'", text, re.M)
    if not m or m.group(1) != LABEL:
        errors.append(f"label is {m.group(1) if m else 'missing'}, expected {LABEL}")
    return errors


def cert_errors(text):
    found = [h.lower() for h in re.findall(r"certificate SHA-256 digest: ([0-9a-fA-F]{64})", text)]
    if not found:
        return ["no SHA-256 certificate digest in the apksigner output"]
    wrong = [h for h in found if h != PREVIEW_SHA256]
    return [f"signed with {h}, expected the preview key {PREVIEW_SHA256}" for h in wrong]


def config_errors(config):
    cfg = config.get("expo", config) if isinstance(config, dict) else {}
    extra = cfg.get("extra") if isinstance(cfg, dict) else None
    if not isinstance(extra, dict) or extra.get("preview") is not True:
        return ["the bundled app config has no extra.preview = true (the mark step did not reach the build)"]
    return []


def stale_ids(release, now):
    out = []
    for a in release.get("assets", []):
        when = datetime.datetime.fromisoformat(str(a.get("updated_at", "")).replace("Z", "+00:00"))
        if (now - when).days >= STALE_DAYS:
            out.append(a["id"])
    return out


def link(repo, asset):
    return f"https://github.com/{repo}/releases/download/preview/{asset}"


def main(argv):
    cmd, args = argv[1], argv[2:]
    if cmd == "name":
        print(asset_name(args[0]))
    elif cmd == "code":
        print(version_code(args[0]))
    elif cmd == "vname":
        print(version_name(args[0], args[1]))
    elif cmd == "mark":
        with open(args[0], encoding="utf-8") as f:
            text = mark(f.read())
        with open(args[0], "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
        print("MettleUp Preview: app.json marked (this runner only)")
    elif cmd in ("badging", "cert", "config"):
        with open(args[0], encoding="utf-8") as f:
            text = f.read()
        if cmd == "badging":
            errors = badging_errors(text)
        elif cmd == "cert":
            errors = cert_errors(text)
        else:
            errors = config_errors(json.loads(text))
        for e in errors:
            print(f"::error::MettleUp Preview check: {e}")
        if errors:
            return 1
        print(f"MettleUp Preview check ({cmd}): ok")
    elif cmd == "stale":
        with open(args[0], encoding="utf-8") as f:
            release = json.load(f)
        for i in stale_ids(release, datetime.datetime.now(datetime.timezone.utc)):
            print(i)
    elif cmd == "link":
        print(link(args[0], args[1]))
    else:
        print(f"unknown command {cmd}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
