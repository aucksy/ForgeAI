"""F467 (23 Dec 2026; before it R-653, C-01): a test can only make a gym that the server's clean-up knows.

The database deletes a robot test's gym once it is 7 hours old and hides it on HQ until then (0174). It knows one by
the rules in _robot_gym_ids: one of 12 exact names AND only robot phone numbers (and nine more rules). A test that made
a gym with another name or number would leave it on the live server for ever. So, read from the newest migration that
holds _robot_gym_ids:

1. Every place a test makes a gym (demo_start_gym / gym_create_online under apps/mobile/qa and in the workflows) uses a
   known name and a known owner number. A place with no plain name is allowed only in qa_gyms.py and xj_server.py,
   which refuse an unknown name before they call the server.
2. Every quoted "QA ... Gym" there is a known name.
3. The store pictures' "Iron Temple Fitness" gym is renamed to a known name once its pictures are taken.
4. HQ, the marked-gym night job and qa_gyms.py still go by no name pattern (R-653).
Seconds; reads files only, never the server.
"""
import contextlib
import io
import os
import re
import subprocess
import sys
import tempfile
import unittest
import warnings
import urllib.error
from pathlib import Path
from unittest import mock

ROOT = Path(__file__).resolve().parents[2]
QA = ROOT / "apps" / "mobile" / "qa"
FLOWS = ROOT / ".github" / "workflows"
MIGRATIONS = ROOT / "supabase" / "migrations"
sys.path.insert(0, str(QA))
import qa_gyms  # noqa: E402
import uat_gym  # noqa: E402
import xj_server as xj  # noqa: E402

MAKER = re.compile(r"\b(demo_start_gym|gym_create_online)\b")
CALL = re.compile(r"rpc[ (/]|\bcurl\b")
NAME_KEY = {"demo_start_gym": "p_name", "gym_create_online": "p_gym_name"}
QUOTED_NAME = re.compile(r"""(["'])(QA [A-Za-z -]*(?:Gym|GYM)(?: [A-Z])?)\1""")
REFUSES_ITSELF = ("qa_gyms.py", "xj_server.py")
STORE_FILE, STORE_NAME = "run-store-shots.sh", "Iron Temple Fitness"
NOT_A_GYM = {("run-device-qa.sh", "QA Gym")}  # the title of a test push


def newest_with(text):
    return [p for p in sorted(MIGRATIONS.glob("*.sql")) if text in p.read_text(encoding="utf-8")][-1]


def function_body(head):
    sql = newest_with(head).read_text(encoding="utf-8")
    body = sql[sql.index(head):]
    start = body.index("$$")
    return body[start:body.index("$$", start + 2)]


def known():
    """(names, numbers) the database's rules hold."""
    body = function_body("create or replace function public._robot_gym_ids(")
    listed = re.search(r"g\.name in \(([^)]*)\)", body).group(1)
    return set(re.findall(r"'([^']+)'", listed)), set(re.findall(r"'(\d{10})'", body))


def code_lines(name, text):
    """(line number, text) of lines that are not comments or docstring prose."""
    out, in_doc = [], False
    for n, line in enumerate(text.splitlines(), 1):
        quotes = line.count('"""') if name.endswith(".py") else 0
        if quotes:
            if quotes % 2 == 1:
                in_doc = not in_doc
            continue
        if in_doc or line.strip().startswith(("#", "//")):
            continue
        out.append((n, line))
    return out


def makers(name, text):
    """(line number, function, the call's own text) of every place that makes a gym."""
    lines = code_lines(name, text)
    return [(n, MAKER.search(line).group(1), "\n".join(t for _, t in lines[i:i + 4]))
            for i, (n, line) in enumerate(lines) if MAKER.search(line) and CALL.search(line)]


def value_of(key, call):
    hit = re.search(rf'"{key}"\s*:\s*"([^"]*)"', call)
    return hit.group(1) if hit else None


def faults(name, text, names, numbers):
    out = []
    for n, line in code_lines(name, text):
        if MAKER.search(line) and not CALL.search(line) and name not in REFUSES_ITSELF:
            out.append(f"{name}:{n} names a gym maker in a way this check cannot read")
    for n, fn, call in makers(name, text):
        gym = value_of(NAME_KEY[fn], call)
        if gym is None:
            if name not in REFUSES_ITSELF:
                out.append(f"{name}:{n} makes a gym with no plain name here")
        elif gym not in names and (name, gym) != (STORE_FILE, STORE_NAME):
            out.append(f"{name}:{n} makes a gym called '{gym}'")
        phone = value_of("p_phone", call)
        if fn == "gym_create_online" and phone is None and name not in REFUSES_ITSELF:
            out.append(f"{name}:{n} makes a gym with no plain owner number here")
        if phone is not None and phone[-10:] not in numbers:
            out.append(f"{name}:{n} makes a gym with the owner number {phone}")
    for n, line in code_lines(name, text):
        for _, gym in QUOTED_NAME.findall(line):
            if gym not in names and (name, gym) not in NOT_A_GYM:
                out.append(f"{name}:{n} names '{gym}'")
        staff = re.match(r"(OWNER_PHONE|TRAINERS)\s*=(.*)", line)
        for phone in re.findall(r'"\+?(\d{10,12})"', staff.group(2)) if staff else []:
            if phone[-10:] not in numbers:
                out.append(f"{name}:{n} {staff.group(1)} holds {phone}")
    return out


def scanned():
    files = [p for kind in ("*.py", "*.sh", "*.js", "*.mjs") for p in QA.rglob(kind)] + [*FLOWS.glob("*.yml")]
    return [(p.name, p.read_text(encoding="utf-8")) for p in sorted(files)]


def store_gym_is_renamed(text, names):
    lines = [t for _, t in code_lines(STORE_FILE, text)]
    shot = next((i for i, t in enumerate(lines) if re.search(r"\brun_flow store-d\b", t)), None)
    if shot is None:
        return False
    return any("owner_rename_gym" in t and any(f'"{n}"' in " ".join(lines[i:i + 4]) for n in names)
               for i, t in enumerate(lines) if i > shot)


class TestRobotGyms(unittest.TestCase):
    def setUp(self):
        self.names, self.numbers = known()

    def test_the_rules_are_read(self):
        self.assertEqual((len(self.names), len(self.numbers)), (12, 6))

    def test_every_gym_a_test_makes_is_known_to_the_clean_up(self):
        found = [f for name, text in scanned() for f in faults(name, text, self.names, self.numbers)]
        self.assertEqual(found, [], "the clean-up would never delete this gym: add it to _robot_gym_ids (0174) first")

    def test_found_the_known_makers(self):
        # The check above must really look at the places that make gyms (a check that finds nothing proves nothing).
        count = {name: len(makers(name, text)) for name, text in scanned()}
        self.assertGreaterEqual(count["ios.yml"], 8)
        self.assertGreaterEqual(count["run-device-qa.sh"], 3)
        for name in (*REFUSES_ITSELF, STORE_FILE):
            self.assertGreaterEqual(count[name], 1, name)

    def test_unknown_gyms_are_caught(self):
        def bad(name, text):
            return faults(name, text, self.names, self.numbers)
        ok = """g=$(rpc gym_create_online '{"p_gym_name":"QA Help Gym","p_name":"QA Owner","p_phone":"9876500021"}')"""
        self.assertEqual(bad("x.sh", ok), [])
        # Each fault names the file, the line and the name or number.
        line3 = "# one\n\n" + ok
        self.assertEqual(bad("x.sh", line3.replace("QA Help Gym", "Power House")), ["x.sh:3 makes a gym called 'Power House'"])
        self.assertEqual(bad("x.sh", line3.replace("9876500021", "9876599999")),
                         ["x.sh:3 makes a gym with the owner number 9876599999"])
        self.assertIn("x.yml:3 makes a gym called 'QA Brand New Gym'", bad("x.yml", line3.replace("QA Help Gym", "QA Brand New Gym")))
        self.assertEqual(bad("xj_server.py", 'A = 1\nOWNER_PHONE = "+919876599999"'), ["xj_server.py:2 OWNER_PHONE holds 919876599999"])
        self.assertEqual(bad("uat_gym.py", 'A = 1\nTRAINERS = [("Tara Singh", "+919876599999")]'),
                         ["uat_gym.py:2 TRAINERS holds 919876599999"])
        self.assertTrue(bad("x.sh", """g=$(rpc gym_create_online "$body")"""))
        self.assertTrue(bad("x.yml", 'curl "$url/rest/v1/rpc/demo_start_gym" \\\n  -d \'{"p_name":"QA Brand New Gym"}\''))
        self.assertTrue(bad("x.sh", 'fn=gym_create_online'))
        self.assertTrue(bad("other.py", 'g = xj.rpc("demo_start_gym", {"p_name": name})'))
        self.assertTrue(bad("x.sh", 'python3 qa_gyms.py make A shop "QA Brand New Gym"'))

    def test_the_gym_makers_refuse_an_unknown_name(self):
        self.assertEqual(set(xj.ROBOT_GYM_NAMES), self.names)

        def run(call):
            said = io.StringIO()
            with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, {"XJ_STATE_DIR": d}), \
                    mock.patch.object(xj, "rpc", return_value={}) as server, contextlib.redirect_stdout(said):
                code = call()
            return code, server.called, said.getvalue()

        for call in (lambda: xj.main(["new-gym", "A", "QA Second Branch"]),
                     lambda: qa_gyms.main(["make", "A", "shop", "QA Second Branch"])):
            code, called, said = run(call)
            self.assertEqual((code, called), (1, False))
            self.assertIn("NOT A ROBOT GYM NAME: 'QA Second Branch'", said)
        for call in (lambda: xj.main(["new-gym", "A"]),
                     lambda: xj.main(["new-gym", "A", "QA Journey Gym B"]),
                     lambda: qa_gyms.main(["make", "A", "shop", "QA Test Gym"])):
            self.assertTrue(run(call)[1], "a known name must reach the server")

    def test_every_gym_a_run_makes_is_on_its_list(self):
        # One slot used twice (UAT7, then U763) and a shop gym: all three are listed, with when they go.
        codes = iter(["AAAA01", "AAAA02", "AAAA03"])

        def server(fn, args):
            if fn in ("gym_create_online", "demo_start_gym"):
                return {"gymId": "g", "joinCode": next(codes), "sessionKey": "s" * 20, "ownerKey": "o" * 20}
            return {}

        said = io.StringIO()
        with tempfile.TemporaryDirectory() as d, mock.patch.dict(os.environ, {"XJ_STATE_DIR": d}), \
                mock.patch.object(xj, "rpc", side_effect=server), contextlib.redirect_stdout(said):
            for _ in range(2):
                self.assertEqual(uat_gym.main(["setup", "U", "2026-12-24", "4", "Uma Desk", "9876500031"]), 0)
            self.assertEqual(qa_gyms.main(["make", "shop", "shop", "QA Test Gym"]), 0)
            self.assertEqual(qa_gyms.main(["cleanup", d]), 0)
            left = (Path(d) / "qa-gyms-left.txt").read_text(encoding="utf-8")
        self.assertEqual(re.findall(r"^AAAA\d\d", left, re.M), ["AAAA01", "AAAA02", "AAAA03"])
        self.assertIn("once 7 hours old", left)
        self.assertIn("3 gym(s) made by this run (the server deletes them once 7 hours old): AAAA01, AAAA02, AAAA03", said.getvalue())

    @unittest.skipIf(sys.platform == "win32", "bash")
    def test_the_store_script_reads_as_bash(self):
        self.assertEqual(subprocess.run(["bash", "-n", str(QA / STORE_FILE)], capture_output=True, text=True).stderr, "")

    def test_the_store_picture_gym_is_renamed(self):
        text = (QA / STORE_FILE).read_text(encoding="utf-8")
        self.assertIn(STORE_NAME, text)
        self.assertTrue(store_gym_is_renamed(text, self.names))
        self.assertFalse(store_gym_is_renamed(text.replace("owner_rename_gym", "owner_gym"), self.names))

    def test_nothing_else_goes_by_a_gym_name(self):
        hq = (ROOT / "apps" / "hq" / "public" / "logic.js").read_text(encoding="utf-8")
        self.assertNotRegex(hq, r"TEST_NAME|DEMO_NAME|98765000")
        body = function_body("function public.hq_purge_qa_gyms()")
        self.assertNotIn("name like", body.lower())
        self.assertIn("is_test", body)
        self.assertNotIn('startswith("QA ")', (QA / "qa_gyms.py").read_text(encoding="utf-8"))


class ASlowServerIsAskedOnceMore(unittest.TestCase):
    """TF-471 (27 Dec 2026): run 51992190618 was red because the server stopped one save of the test gym for its time
    (57014, nothing saved). The tool now asks one more time, with the same arguments, and says so."""
    SLOW = '{"code":"57014","details":null,"hint":null,"message":"canceling statement due to statement timeout"}'

    def ask(self, *answers):
        """rpc() against these answers (text = an error 500 with it, None = the answer 7). (result or error, sent, said)."""
        sent, left = [], list(answers)

        def urlopen(req, timeout):
            sent.append(req.data)
            text = left.pop(0)
            if text is None:
                return io.BytesIO(b"7")
            raise urllib.error.HTTPError(req.full_url, 500, "no", {}, io.BytesIO(text.encode("utf-8")))

        said = io.StringIO()
        with mock.patch.object(xj.urllib.request, "urlopen", urlopen), mock.patch.object(xj.time, "sleep"), \
                contextlib.redirect_stderr(said), warnings.catch_warnings():
            # Python 3.14 can say "Implicitly cleaning up <HTTPError>" here at any moment: not a line of xj.rpc.
            warnings.simplefilter("ignore", ResourceWarning)
            try:
                got = xj.rpc("crm_push", {"p_push_id": "one"})
            except RuntimeError as e:
                got = str(e)
        return got, sent, said.getvalue()

    def test_stopped_once_then_saved(self):
        got, sent, said = self.ask(self.SLOW, None)
        self.assertEqual(got, 7)
        self.assertEqual(sent, [b'{"p_push_id": "one"}'] * 2)
        self.assertIn("SLOW SERVER: crm_push", said)

    def test_stopped_twice_still_fails(self):
        got, sent, _ = self.ask(self.SLOW, self.SLOW)
        self.assertIn("crm_push answered 500", got)
        self.assertEqual(len(sent), 2)

    def test_another_error_fails_at_once(self):
        got, sent, said = self.ask('{"code":"P0001","message":"57014 is not the code here"}')
        self.assertIn("P0001", got)
        self.assertEqual((len(sent), said), (1, ""))


if __name__ == "__main__":
    unittest.main()
