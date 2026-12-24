"""Question P3 of the plan apple-watch-foundation in 30 to 60 minutes, without our app: do a simulated iPhone and a
simulated Apple Watch pass messages to each other on this Mac?

    watch_talk_probe.py <folder with unsigned/ and signed/> <folder for the results>

Each of the two folders holds ProbePhone.app and ProbeWatch.app (scripts/ci/watch-talk-probe). `unsigned` is built as our
own app is built in apple-watch.yml, `signed` with the "run on this Mac" signature. When the unsigned pair is silent, the
signed one is asked on the same two devices, so the answer also tells if the signature is the reason.
It never says red for an answer "no": the job is red only when no answer came at all.

Patience is the point. In the first run (51647418991) the pair compared its lists of apps for 20 minutes after the start;
until then the watch says active=false. The first message came 3 seconds before the probe gave up and wrote "NO".
"""
from __future__ import annotations

import json
import shutil
import sys
import time
from pathlib import Path

import apple_watch_pair as talk

PHONE_ID = "com.mettleup.talkprobe"
WATCH_ID = "com.mettleup.talkprobe.watchkitapp"
ROADS = ("sure", "fast", "list")
LISTEN_S = {"unsigned": 1500, "signed": 900}


def crossed(log: str, other: str) -> list[str]:
    """The roads on which the writer of this log heard the other side."""
    return [road for road in ROADS if f"heard {road} from={other}" in log or
            (road == "sure" and f"heard stored from={other}" in log)]


def answer(phone_log: str, watch_log: str) -> str:
    """YES = the sure road works both ways; PARTLY = something crossed; NO = nothing; NOT KNOWN = an app never ran."""
    if "state " not in phone_log or "state " not in watch_log:
        return "NOT KNOWN"
    to_watch, to_phone = crossed(watch_log, "phone"), crossed(phone_log, "watch")
    if "sure" in to_watch and "sure" in to_phone:
        return "YES"
    return "PARTLY" if to_watch or to_phone else "NO"


class Probe(talk.Mac):
    def __init__(self, apps: Path, out: Path):
        super().__init__(apps, out)
        self.answers: dict[str, str] = {}

    def devices(self) -> None:
        runtimes = json.loads(self.sim("list", "runtimes", "-j"))
        phone = talk.newest(runtimes, "iOS", [r"iPhone \d+( Pro)?$"])
        watch = talk.newest(runtimes, "watchOS", [r"Apple Watch Series \d+"])
        if not phone or not watch:
            raise talk.Unproven("CLOUD: this Mac has no simulator for an iPhone or a watch")
        self.say(f"iPhone {phone}, watch {watch}")
        self.phone = self.sim("create", "Probe iPhone", *phone).strip()
        self.watch = self.sim("create", "Probe Watch", *watch).strip()
        pair = self.sim("pair", self.watch, self.phone).strip()
        self.sim("pair_activate", pair, must=False)
        self.boot_both()

    def logs(self) -> tuple[str, str]:
        texts = []
        for udid, app_id in ((self.phone, PHONE_ID), (self.watch, WATCH_ID)):
            root = self.sim("get_app_container", udid, app_id, "data", limit=60, must=False).strip()
            file = Path(root) / "Documents" / "talk.log" if root else None
            texts.append(file.read_text(encoding="utf-8", errors="replace") if file and file.exists() else "")
        return texts[0], texts[1]

    def ask(self, kind: str) -> str:
        """Both apps on both devices, then the sure road both ways. The watch app starts anew every 2 minutes."""
        self.say(f"--- {kind}")
        phone_app, watch_app = self.app / kind / "ProbePhone.app", self.app / kind / "ProbeWatch.app"
        inside = phone_app / "Watch" / "ProbeWatch.app"
        if not inside.exists():
            shutil.copytree(watch_app, inside, symlinks=True)
        for udid, app_id in ((self.watch, WATCH_ID), (self.phone, PHONE_ID)):
            self.sim("terminate", udid, app_id, must=False)
            self.sim("uninstall", udid, app_id, must=False)
        self.sim("install", self.phone, str(phone_app), limit=600)
        there = self.wait("the iPhone has put the watch app on the watch by itself", talk.PUT_S, lambda: self.sim(
            "get_app_container", self.watch, WATCH_ID, "app", limit=60, must=False).strip(), every=10)
        if not there:
            self.sim("install", self.watch, str(watch_app), limit=600)
            self.say("the watch app is installed by hand")
        self.open_app(self.phone, PHONE_ID)
        self.listen(f"{kind}: the sure road works both ways", LISTEN_S[kind], lambda: answer(*self.logs()) == "YES")
        self.wait(f"{kind}: the fast road works both ways", 30, lambda: all("reply fast" in t for t in self.logs()), every=3)
        phone_log, watch_log = self.logs()
        self.keep(kind, phone_log, watch_log)
        said = answer(phone_log, watch_log)
        self.say(f"{kind}: {said}. iPhone -> watch: {crossed(watch_log, 'phone') or 'nothing'}. "
                 f"Watch -> iPhone: {crossed(phone_log, 'watch') or 'nothing'}.")
        return said

    def listen(self, what: str, limit: float, look):
        """A session that began before the lists were compared can stay silent, so the watch app starts anew."""
        start = time.time()
        while time.time() - start < limit and self.left() > 300:
            self.open_app(self.watch, WATCH_ID)
            if self.wait(what, 120, look, every=5):
                self.say(f"  {what}: YES, {time.time() - start:.0f} s after the start of this question")
                return True
        return False

    def keep(self, tag: str, phone_log: str, watch_log: str) -> None:
        for side, text in (("iphone", phone_log), ("watch", watch_log)):
            (self.out / f"{tag}-{side}.log").write_text(text, encoding="utf-8")
            states = [line for line in text.splitlines() if " state " in line]
            self.say(f"  {side}: first {states[0] if states else 'no line'} | newest {states[-1] if states else 'no line'}")
        self.picture(tag)

    def wakes(self) -> str:
        """P4: the iPhone app is closed. Does a message of the watch open it again?"""
        self.sim("terminate", self.phone, PHONE_ID, must=False)
        before = self.logs()[0].count(" start ")
        woke = self.wait("a message of the watch opens the closed iPhone app", 240,
                         lambda: self.logs()[0].count(" start ") > before, every=3)
        self.keep("closed", *self.logs())
        return "YES" if woke else "NO"

    def comes_back(self) -> str:
        """Part 3 of the talk test needs it: the iPhone goes off and on again. Does the pair talk again?"""
        self.sim("shutdown", self.phone, limit=180, must=False)
        time.sleep(10)
        self.boot_both()
        self.open_app(self.phone, PHONE_ID)
        mark = time.time()

        def new(text: str) -> str:
            return "\n".join(line for line in text.splitlines() if float(line.split(" ", 1)[0]) > mark)

        ok = self.listen("they talk again after the iPhone was off", LISTEN_S["unsigned"],
                         lambda: answer(*(new(t) for t in self.logs())) == "YES")
        self.keep("after-off", *self.logs())
        return "YES" if ok else "NO"


def lines(answers: dict[str, str]) -> list[str]:
    words = {"unsigned": "P3, app without a signature (as ours is built)", "signed": "P3, app with the signature of this Mac",
             "wakes": "P4, a watch message opens the closed iPhone app", "comes back": "they talk again after the iPhone was off"}
    return [f"PROBE {text}: {answers.get(key, 'not asked')}" for key, text in words.items()]


def main(argv: list[str]) -> int:
    apps, out = Path(argv[1]), Path(argv[2])
    probe = Probe(apps, out)
    why = ""
    try:
        probe.devices()
        kind = "unsigned"
        probe.answers[kind] = probe.ask(kind)
        if probe.answers[kind] != "YES":
            kind = "signed"
            probe.answers[kind] = probe.ask(kind)
        if probe.answers[kind] == "YES":
            probe.answers["wakes"] = probe.wakes()
            probe.answers["comes back"] = probe.comes_back()
    except talk.Unproven as e:
        why = str(e)
        probe.say(why)
    finally:
        for stream in probe.streams:
            stream.terminate()
    said = lines(probe.answers) + ([f"STOPPED: {why}"] if why else [])
    (out / "answer.txt").write_text("\n".join(said) + "\n", encoding="utf-8")
    print("\n".join(said), flush=True)
    return 0 if any(v in ("YES", "PARTLY", "NO") for v in (probe.answers.get("unsigned"), probe.answers.get("signed"))) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
