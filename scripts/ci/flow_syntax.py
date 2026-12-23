"""The flow syntax check (R-1099 12a A5.2, TF-014): a phone-test flow that cannot run is found before any phone starts.

    python3 scripts/ci/flow_syntax.py [--engine maestro|python] --files <flow files...>

Two engines, one output:
  maestro  runs `maestro check-syntax <file>` on each file and prints `<file>: <first line of maestro's message>` for
           each failure (used only in the try-out's `checks` job, where the pinned Maestro is installed).
  python   PyYAML only (no Maestro, no Java), used by ci.yml and the pre-push:
           (a) every document parses; a parse error prints `<file>:<line>: <problem>`;
           (b) every step's command (its first key) is in KNOWN_COMMANDS;
           (c) every `runFlow` file resolves relative to the flow's folder.
Both print `syntax check: <n> files, <m> faults` and exit 1 when any file failed, else 0.
"""
import argparse
import os
import subprocess
import sys

import yaml

# Every command the flows on main used on 18 Dec 2026 (all of them run green): the output of the one-liner in
# openspec/changes/new-flow-preflight/tasks.md task 5.2 (b). A real Maestro command a new flow needs is added here
# with a link to its Maestro docs page (https://docs.maestro.dev/api-reference/commands).
# addMedia (puts a picture on the test phone, F443): https://docs.maestro.dev/api-reference/commands/addmedia
KNOWN_COMMANDS = (
    "addMedia", "assertNotVisible", "assertTrue", "assertVisible", "back", "clearState", "copyTextFrom", "doubleTapOn",
    "eraseText", "evalScript", "extendedWaitUntil", "hideKeyboard", "inputText", "launchApp", "longPressOn",
    "openLink", "pressKey", "repeat", "runFlow", "runScript", "scroll", "scrollUntilVisible", "setOrientation",
    "stopApp", "swipe", "takeScreenshot", "tapOn", "waitForAnimationToEnd",
)

# Task 5.1 proved `maestro check-syntax` at the pin 2.14.0 (probe run 50345143065, 18 Dec 2026), so the Maestro
# engine is the default (the pre-push uses it when this laptop has Maestro at the pin); ci.yml always passes
# `--engine python` (review find 10: no Maestro in ci.yml).
DEFAULT_ENGINE = "maestro"
MAESTRO_PIN = "2.14.0"  # the version task 5.1 proved check-syntax on (task 3.5 pins the same)
# Lines Maestro prints on a first run that are not about the file.
MAESTRO_NOISE = ("Welcome to Maestro", "Anonymous analytics")


def _steps(doc):
    """(command name, line, value node) for each step of a flow document (a sequence node)."""
    if not isinstance(doc, yaml.SequenceNode):
        return
    for item in doc.value:
        if isinstance(item, yaml.ScalarNode):
            yield item.value, item.start_mark.line + 1, None
        elif isinstance(item, yaml.MappingNode) and item.value:
            key, val = item.value[0]
            yield key.value, key.start_mark.line + 1, val


def _runflow_file(val):
    """The file a runFlow step names (plain string or `file:`), else None (inline `commands:`)."""
    if isinstance(val, yaml.ScalarNode):
        return val.value
    if isinstance(val, yaml.MappingNode):
        for k, v in val.value:
            if k.value == "file" and isinstance(v, yaml.ScalarNode):
                return v.value
    return None


def check_python(path):
    """Problem lines for one flow file (Python engine)."""
    try:
        with open(path, encoding="utf-8") as f:
            docs = list(yaml.compose_all(f))
    except yaml.MarkedYAMLError as e:
        mark = e.problem_mark or e.context_mark
        line = mark.line + 1 if mark else 0
        return [f"{path}:{line}: {e.problem or e.context}"]
    except (OSError, yaml.YAMLError) as e:
        return [f"{path}:0: {e}"]
    out = []
    folder = os.path.dirname(path)
    for doc in docs:
        for name, line, val in _steps(doc):
            if name not in KNOWN_COMMANDS:
                out.append(f'{path}:{line}: unknown command "{name}" (not used by any flow on main; when it is a '
                           f"real Maestro command, add it to KNOWN_COMMANDS with a link to its Maestro docs page)")
            elif name == "runFlow":
                sub = _runflow_file(val)
                if sub and not os.path.isfile(os.path.join(folder, sub)):
                    out.append(f"{path}:{line}: runFlow file not found: {sub}")
    return out


def check_maestro(path):
    """Problem lines for one flow file (Maestro engine: `maestro check-syntax`)."""
    env = dict(os.environ, MAESTRO_CLI_NO_ANALYTICS="1")
    p = subprocess.run(["maestro", "check-syntax", path], capture_output=True, text=True, encoding="utf-8",
                       errors="replace", env=env)
    if p.returncode == 0:
        return []
    lines = [ln.strip() for ln in (p.stdout + "\n" + p.stderr).splitlines()
             if ln.strip() and not ln.strip().startswith(MAESTRO_NOISE)]
    return [f"{path}: {lines[0] if lines else f'maestro check-syntax exited {p.returncode}'}"]


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--engine", choices=("maestro", "python"), default=DEFAULT_ENGINE)
    ap.add_argument("--files", nargs="*", default=[])
    args = ap.parse_args(argv)
    check = check_maestro if args.engine == "maestro" else check_python
    faults = 0
    for path in args.files:
        problems = check(path)
        for line in problems:
            print(line)
        faults += 1 if problems else 0
    print(f"syntax check: {len(args.files)} files, {faults} faults")
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main())
