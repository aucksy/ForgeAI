"""R-716: rebuild the App Store Connect API key (secret ASC_KEY_P8) into a proper PEM file.

Run 46369328989 (ios-key-check.yml) showed the stored secret has no BEGIN/END lines and signs only when it is
wrapped at 64 characters inside them. Any pasted shape is accepted: the body alone, a proper PEM, typed \\n,
quotes, Windows line ends, one line with the markers, stray spaces.

The key is NEVER printed. The job prints only "ok" or the kind of problem.

Use (ios-release.yml): ASC_KEY_P8 in the environment, then
    python3 scripts/ci/asc_key.py "$RUNNER_TEMP/AuthKey_<id>.p8"
"""
import os
import re
import subprocess
import sys

BEGIN = "-----BEGIN PRIVATE KEY-----"
END = "-----END PRIVATE KEY-----"
# Cut by pattern, not by whole lines, so a key pasted on one line with its markers survives.
_MARKER = re.compile(r"-----\s*(?:BEGIN|END)[A-Z ]*-----")
_BASE64 = re.compile(r"[A-Za-z0-9+/=]+")


def pem_from(text):
    """The key text in any pasted shape -> a PEM with 64-character lines. ValueError (no key in it) when empty."""
    t = (text or "").strip()
    if len(t) >= 2 and t[0] == t[-1] and t[0] in "\"'":
        t = t[1:-1]
    t = t.replace("\\r", "").replace("\\n", "\n").replace("\r", "")
    t = _MARKER.sub("\n", t)
    body = re.sub(r"\s+", "", t)
    if not body:
        raise ValueError("the key is empty")
    if not _BASE64.fullmatch(body):
        raise ValueError("the key has characters that are not base64")
    lines = [body[i:i + 64] for i in range(0, len(body), 64)]
    return BEGIN + "\n" + "\n".join(lines) + "\n" + END + "\n"


def main(argv):
    if len(argv) != 2:
        print("use: asc_key.py <output .p8 path> (key in ASC_KEY_P8)")
        return 2
    out = argv[1]
    try:
        pem = pem_from(os.environ.get("ASC_KEY_P8", ""))
    except ValueError as e:
        print(f"::error::App Store key: {e}")
        return 1
    fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(pem)
    # Load it once with openssl; its output is thrown away (it could echo key parts on some errors).
    r = subprocess.run(["openssl", "pkey", "-in", out, "-noout"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if r.returncode != 0:
        os.remove(out)
        print("::error::App Store key: openssl cannot load the rebuilt key (wrong key text in ASC_KEY_P8?)")
        return 1
    print("ok: App Store key rebuilt and loads")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
