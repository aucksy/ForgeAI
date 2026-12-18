"""A called workflow's job never asks for more rights than its caller grants (R-1099 12a A1.1, review find 1).

GitHub refuses a reusable-workflow call when a called job asks a token scope above what the calling job grants, and
the refusal shows only in the first real run. For every workflow, every job with `uses: ./.github/workflows/<x>.yml`:
granted = that job's `permissions:` (else the caller's top-level `permissions:`); for every job of <x>.yml, asked =
its own `permissions:` (else <x>.yml's top-level `permissions:`; neither = asks nothing). Levels none < read < write;
`read-all` / `write-all` set every scope. A caller that sets no permissions at all gets the repository's default
token, which this test cannot read, so it is not judged. Seconds, no network.
"""
import os
import shutil
import tempfile
import unittest

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))

SCOPES = ("actions", "attestations", "checks", "contents", "deployments", "discussions", "id-token", "issues",
          "models", "packages", "pages", "pull-requests", "repository-projects", "security-events", "statuses")
LEVEL = {"none": 0, "read": 1, "write": 2}


def rights(perm):
    """{scope: level number} for a `permissions:` value; None stays None (not set)."""
    if perm is None:
        return None
    if isinstance(perm, str):
        n = {"read-all": 1, "write-all": 2}.get(perm, 0)
        return {s: n for s in SCOPES}
    return {s: LEVEL.get(str((perm or {}).get(s, "none")), 0) for s in SCOPES}


def _load(path):
    with open(path, encoding="utf-8") as f:
        return yaml.safe_load(f) or {}


def problems(wf_dir):
    names = {0: "none", 1: "read", 2: "write"}
    out = []
    for fn in sorted(os.listdir(wf_dir)):
        if not fn.endswith((".yml", ".yaml")):
            continue
        caller = _load(os.path.join(wf_dir, fn))
        for jname, job in (caller.get("jobs") or {}).items():
            uses = (job or {}).get("uses") or ""
            if not uses.startswith("./.github/workflows/"):
                continue
            granted = rights(job.get("permissions", caller.get("permissions")))
            if granted is None:
                continue
            called_name = uses.rsplit("/", 1)[1]
            called = _load(os.path.join(wf_dir, called_name))
            for kname, kjob in (called.get("jobs") or {}).items():
                asked = rights((kjob or {}).get("permissions", called.get("permissions"))) or {}
                for scope in SCOPES:
                    if asked.get(scope, 0) > granted[scope]:
                        out.append(f"{fn} job {jname} -> {called_name} job {kname}: asks {scope}: "
                                   f"{names[asked[scope]]}, granted {names[granted[scope]]}")
    return out


CALLER = """name: Caller
on: push
permissions:
  contents: read
jobs:
  go:
    permissions:
      actions: {level}
      contents: read
    uses: ./.github/workflows/called.yml
"""
CALLED = """name: Called
on: workflow_call
jobs:
  work:
    permissions:
      actions: write
    runs-on: ubuntu-latest
    steps:
      - run: echo hi
"""


class CalledRights(unittest.TestCase):
    def _tmp(self, level):
        d = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, d)
        with open(os.path.join(d, "caller.yml"), "w", encoding="utf-8") as f:
            f.write(CALLER.format(level=level))
        with open(os.path.join(d, "called.yml"), "w", encoding="utf-8") as f:
            f.write(CALLED)
        return d

    def test_read_granted_to_a_write_ask_fails_naming_it(self):
        self.assertEqual(problems(self._tmp("read")),
                         ["caller.yml job go -> called.yml job work: asks actions: write, granted read"])

    def test_write_granted_passes(self):
        self.assertEqual(problems(self._tmp("write")), [])

    def test_write_all_sets_every_scope(self):
        self.assertEqual(rights("write-all")["id-token"], 2)
        self.assertEqual(rights("read-all")["contents"], 1)
        self.assertEqual(rights({})["actions"], 0)

    def test_real_workflows_pass(self):
        self.assertEqual(problems(os.path.join(ROOT, ".github", "workflows")), [])


if __name__ == "__main__":
    unittest.main()
