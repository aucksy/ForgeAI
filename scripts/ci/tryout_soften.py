#!/usr/bin/env python3
"""The try-out copy and softener (R-1099 12a A1.3, A1.5, A1.6; tasks 1.7, 1.8, 1.9; F438 reds 2 to 6, TF-031, TF-088).

    python3 scripts/ci/tryout_soften.py --flows "<repo paths, comma or space separated>" --base <sha> --out <dir>
        [--head HEAD] [--manifest qa-out/tryout-manifest.json] [--root <repo>] [--no-link]

Writes a copy of the phone tests under <out> (apps/mobile/qa and .maestro/ios copied; scripts, apps/mobile/app.json
and apps/mobile/src linked to the workspace, because the runner reads them through `$QA_DIR/..`). In the copy only:

- each tried flow's steps are wrapped in an optional block (design A1.5) with labels T1..Tn, so one missed step no
  longer stops the flow; a sub-flow it runs is softened (labels `<file> T<n>`) only when it is new or changed;
- a section starts at a `# section: <name>` line, or at a dash-line header whose first step opens a known screen,
  with `- evalScript: ${output.tw = 0}` right before that step (A1.6); 3 warnings in a row skip the rest of a section;
- the copy's runner gets the tried Android flows (TRYOUT_FLOWS): an untried flow still runs, but its red never stops
  the part and is not judged (task 1.8 (g), decisions (9) and (11) A, 19 Dec 2026).

Git is never touched (spec: "git stays as pushed"). The manifest (every T label with its line, section, text, changed
and container `when:`) goes to --manifest and to <out>/tryout-manifest.json. A runFlow file the copy does not hold
prints `not tried (the softener could not find <path>)` and exits 3.
"""
from __future__ import annotations

import json
import os
import posixpath
import re
import shutil
import subprocess
import sys

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)

COPIED = ("apps/mobile/qa", ".maestro/ios")
LINKED = ("scripts", "apps/mobile/app.json", "apps/mobile/src")
QA = "apps/mobile/qa/"

MARK = re.compile(r"^\s*# section: (.+)$")
HEADER = re.compile(r"^\s*# -{10,} (.+)$")
STARTS = ("launchApp", "openLink", "stopApp")
STRICT = ("evalScript", "runScript")
WHOLE = ("repeat", "retry")
RESET = "- evalScript: ${output.tw = 0}"
COUNT = "- evalScript: ${output.tw = (output.tw || 0) + 1}"


class NotFound(Exception):
    pass


def covered(path: str) -> bool:
    """True when a repo path is inside the copy's layout (copied or linked)."""
    return any(path == p or path.startswith(p + "/") for p in COPIED + LINKED)


# ------------------------------------------------------------------ reading a flow

def _construct(node):
    loader = yaml.SafeLoader("")
    try:
        return loader.construct_object(node, deep=True)
    finally:
        loader.dispose()


def _last_line(node) -> int:
    """0-based last line holding the node's own text."""
    if isinstance(node, yaml.ScalarNode):
        e = node.end_mark
        return e.line - 1 if e.column == 0 and e.line > node.start_mark.line else e.line
    if getattr(node, "flow_style", False):
        return node.end_mark.line
    kids = []
    if isinstance(node, yaml.MappingNode):
        for k, v in node.value:
            kids += [k, v]
    elif isinstance(node, yaml.SequenceNode):
        kids = list(node.value)
    return max([_last_line(k) for k in kids] + [node.start_mark.line])


def _get(node, key):
    if isinstance(node, yaml.MappingNode):
        for k, v in node.value:
            if isinstance(k, yaml.ScalarNode) and k.value == key:
                return v
    return None


def _kind(item) -> tuple[str, object]:
    """('command'|'strict'|'optional'|'container'|'whole'|'file', the step's key node value)."""
    if isinstance(item, yaml.ScalarNode):
        return "command", None
    if not isinstance(item, yaml.MappingNode) or len(item.value) != 1:
        return "command", None
    key, val = item.value[0][0].value, item.value[0][1]
    if key in STRICT:
        return "strict", val
    opt = _get(val, "optional")
    if opt is not None and isinstance(opt, yaml.ScalarNode) and opt.value.lower() == "true":
        return "optional", val
    if key == "runFlow":
        if isinstance(val, yaml.MappingNode) and _get(val, "commands") is not None and _get(val, "file") is None:
            return "container", val
        return "file", val
    if key in WHOLE:
        return "whole", val
    return "command", val


def runflow_files(text: str) -> list[str]:
    """Every runFlow file a flow names (the scalar form and `file:`), in file order."""
    out = []
    try:
        docs = list(yaml.safe_load_all(text))
    except yaml.YAMLError:
        return out

    def walk(x):
        if isinstance(x, dict):
            for k, v in x.items():
                if k == "runFlow" and isinstance(v, str):
                    out.append(v)
                elif k == "runFlow" and isinstance(v, dict) and isinstance(v.get("file"), str):
                    out.append(v["file"])
                walk(v)
        elif isinstance(x, list):
            for v in x:
                walk(v)
    for d in docs[1:]:
        walk(d)
    return out


def header_lines(text: str) -> list[int]:
    return [i + 1 for i, ln in enumerate(text.splitlines()) if HEADER.match(ln)]


def _quote(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


# ------------------------------------------------------------------ softening one flow

def soften_text(text: str, label_prefix: str = "", changed_lines=()) -> tuple[str, list[dict], list[dict]]:
    """PURE. (softened text, steps, sections). steps: one per T label with its 1-based line and end_line, section
    number and name, first 80 characters, changed and the container's `when:`; sections: each split's line and name
    (a leading 'start' section when steps come before the first split)."""
    lines = text.split("\n")
    nodes = list(yaml.compose_all(text))
    if len(nodes) < 2 or not isinstance(nodes[1], yaml.SequenceNode):
        return text, [], []
    items = []  # (item node, container when or None)

    def collect(seq, when):
        for it in seq.value:
            kind, val = _kind(it)
            items.append((it, kind, when))
            if kind == "container":
                w = _get(val, "when")
                collect(_get(val, "commands"), _when(_construct(w)) if w is not None else when)
    collect(nodes[1], None)
    items.sort(key=lambda x: x[0].start_mark.line)

    # sections
    starts = {}  # first step line (0-based) -> (comment line 1-based, name)
    comment_rows = []
    for i, ln in enumerate(lines):
        m = MARK.match(ln)
        if m:
            comment_rows.append((i, m.group(1).strip(), True))
            continue
        m = HEADER.match(ln)
        if m:
            comment_rows.append((i, m.group(1).strip(), False))
    for row, name, is_mark in comment_rows:
        nxt = next((it for it in items if it[0].start_mark.line > row), None)
        if nxt is None:
            continue
        node = nxt[0]
        if not is_mark and not _is_start(node):
            continue
        starts.setdefault(node.start_mark.line, (row + 1, name))

    changed = set(int(n) for n in changed_lines)
    edits = {}  # 0-based first line -> (last line, new lines)
    steps, sections = [], []
    cur = {"n": 1, "name": "start", "line": None, "used": False}
    t = 0
    for node, kind, when in items:
        first = node.start_mark.line
        if first in starts:
            line, name = starts[first]
            if cur["used"]:
                sections.append({"n": cur["n"], "name": cur["name"], "line": cur["line"]})
                cur = {"n": cur["n"] + 1, "name": name, "line": line, "used": False}
            else:
                cur.update(name=name, line=line)
        if kind in ("container",):
            if first in starts:
                edits[first] = (None, [_indent(lines[first], node) + RESET])
            continue
        last = _last_line(node)
        dash = _dash(lines[first], node)
        pre = [" " * dash + RESET] if first in starts else []
        if kind in ("strict", "optional"):
            if pre:
                edits[first] = (None, pre)
            continue
        t += 1
        cur["used"] = True
        head = lines[first][dash + 1:].strip()
        own = _get(node.value[0][1], "label") if isinstance(node, yaml.MappingNode) and node.value else None
        tail = own.value if isinstance(own, yaml.ScalarNode) else head[:40]
        label = f"{label_prefix}T{t} {tail}".replace("${", "$")
        p = " " * dash
        body = [" " * (dash + 6) + lines[first][dash:]] + [(" " * 6 + ln) if ln.strip() else ln
                                                            for ln in lines[first + 1:last + 1]]
        # F438 (21 Dec 2026, uatf194b and uatr401 green while real steps were skipped): the old count went up BEFORE
        # each step and came down only after it, so 4 nested sub-flow steps still running counted as "3 misses in a
        # row" and the 4th level skipped real steps. Now each step has its own done-flag; the miss count changes only
        # AFTER the step: done -> 0, missed or skipped -> +1. A step still running never counts.
        # TF-209: `|| 0`, because a flow with no section mark has no reset before its first step; the count was then
        # undefined and the first step (launchApp) was skipped in 503 of 517 flows.
        key = "s_" + re.sub(r"\W", "_", f"{label_prefix}{t}")
        block = pre + [p + "- evalScript: ${output.%s = 0}" % key, p + "- runFlow:", p + "    when:",
                       p + "      true: ${(output.tw || 0) <= 3}", p + "    label: " + _quote(label), p + "    optional: true",
                       p + "    commands:"] + body + \
            [p + "      - evalScript: ${output.%s = 1}" % key,
             p + "- evalScript: ${output.tw = (1 - output.%s) * ((output.tw || 0) + 1)}" % key]
        edits[first] = (last, block)
        flat = " ".join(x.strip() for x in lines[first:last + 1] if x.strip())
        steps.append({"label": label, "line": first + 1, "end_line": last + 1, "section": cur["n"],
                      "section_name": cur["name"], "text": flat[flat.find("-") + 1:].strip()[:80] if flat.startswith("-")
                      else flat[:80], "changed": any(first + 1 <= n <= last + 1 for n in changed), "when": when})
    if cur["used"] or not sections:
        sections.append({"n": cur["n"], "name": cur["name"], "line": cur["line"]})
    out = list(lines)
    for first in sorted(edits, reverse=True):
        last, block = edits[first]
        if last is None:
            out[first:first] = block
        else:
            out[first:last + 1] = block
    return "\n".join(out), steps, sections


def _when(w):
    """A container's `when:` for the manifest (YAML reads the key `true` as the boolean True)."""
    if isinstance(w, dict):
        return {("true" if k is True else "false" if k is False else str(k)): v for k, v in w.items()}
    return w


def _dash(line: str, node) -> int:
    return line.rfind("-", 0, node.start_mark.column)


def _indent(line: str, node) -> str:
    return " " * _dash(line, node)


def _is_start(node) -> bool:
    kind, val = _kind(node)
    if isinstance(node, yaml.ScalarNode):
        return node.value in STARTS
    if not isinstance(node, yaml.MappingNode) or len(node.value) != 1:
        return False
    key = node.value[0][0].value
    if key in STARTS:
        return True
    if key == "runFlow":
        f = val.value if isinstance(val, yaml.ScalarNode) else getattr(_get(val, "file"), "value", "")
        return posixpath.basename(str(f)) == "sub-back-to-tabs.yaml"
    return False


# ------------------------------------------------------------------ the copy

def _place(src: str, dst: str, link: bool) -> None:
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    if link:
        try:
            os.symlink(src, dst, target_is_directory=os.path.isdir(src))
            return
        except OSError:  # Windows without the symlink right: a copy reads the same
            pass
    if os.path.isdir(src):
        shutil.copytree(src, dst, symlinks=True)
    elif os.path.exists(src):
        shutil.copy2(src, dst)


def patch_runner(text: str, mine: list[str]) -> str:
    """The copy's runner: TRYOUT_FLOWS (the tried Android flows, relative to apps/mobile/qa) and an untried flow's red
    that never sets `status` (task 1.8 (g))."""
    names = " ".join(mine)
    helper = (f'TRYOUT_FLOWS=" {names} "\n'
              "# R-1099 12a (task 1.8 g): in a try-out copy an untried flow still runs (it makes the start state), but\n"
              "# its red never stops the part and is not judged; the branch's own flows are judged.\n"
              'tryout_mine() { case "$TRYOUT_FLOWS" in *" $1 "*) return 0 ;; esac; return 1; }\n')
    anchor = "\nstatus=0\n"
    if anchor not in text:
        raise NotFound("the runner's `status=0` line")
    text = text.replace(anchor, anchor + helper, 1)
    for old, var, ind in (('    > "$OUT/part-$name.log" 2>&1 || {\n      status=1\n', "flow", "      "),
                          ('    > "$OUT/part-$n.log" 2>&1; then\n    status=1\n', "f", "    ")):
        if old not in text:
            raise NotFound("the runner's gate_flow / uat_flow red line")
        first = old.split("\n")[0] + "\n"
        new = (first + f'{ind}if ! tryout_mine "${var}"; then log "try-out: red, not this branch\'s flow: ${var}"; '
               "return 0; fi\n" + old[len(first):])
        text = text.replace(old, new, 1)
    return text


UH_COMMENT = "# UH: a past workout logged from Calendar and saved, edited and saved, deleted (uat-h.yaml).\n"
UH_IF = "if qa_runs uh; then\n"
SAMPLE_LINES = ("gate_flow tryoutgood tryout-samples/good.yaml || true\n"
                "gate_flow tryoutbad tryout-samples/bad.yaml || true\n")


def host_samples(text: str) -> str:
    """Task 1.16 (a): the samples belong to no part; the COPY's runner runs them in part uh, right before
    `if qa_runs uh; then` after the UH comment (only when the lane changed, i.e. the samples are tried)."""
    anchor = UH_COMMENT + UH_IF
    if anchor not in text:
        raise NotFound("the runner's UH comment and `if qa_runs uh; then` line")
    return text.replace(anchor, UH_COMMENT + SAMPLE_LINES + UH_IF, 1)


def build(flows: list[str], changed: list[str], out: str, root: str = ROOT, changed_lines: dict | None = None,
          link: bool = True) -> dict:
    """Write the copy under `out` and return the manifest. Raises NotFound for a runFlow file the copy lacks."""
    changed_lines = changed_lines or {}
    if os.path.exists(out):
        shutil.rmtree(out)
    for rel in COPIED:
        src = os.path.join(root, rel)
        if os.path.isdir(src):
            shutil.copytree(src, os.path.join(out, rel))
    for rel in LINKED:
        src = os.path.join(root, rel)
        if os.path.exists(src):
            _place(src, os.path.join(out, rel), link)
    man = {"tried": list(flows), "flows": {}}
    seen, todo = set(), list(flows)
    while todo:
        path = todo.pop(0)
        if path in seen:
            continue
        seen.add(path)
        full = os.path.join(out, path)
        if not os.path.isfile(full):
            raise NotFound(path)
        with open(full, encoding="utf-8") as f:
            text = f.read()
        for sub in runflow_files(text):
            if "${" in sub:
                continue
            rel = posixpath.normpath(posixpath.join(posixpath.dirname(path), sub))
            if not os.path.isfile(os.path.join(out, rel)):
                raise NotFound(rel)
            todo.append(rel)
        if path in flows or path in changed:
            prefix = "" if path in flows else posixpath.basename(path) + " "
            new, steps, sections = soften_text(text, prefix, changed_lines.get(path, ()))
            with open(full, "w", encoding="utf-8", newline="\n") as f:
                f.write(new)
            man["flows"][path] = {"steps": steps, "sections": sections}
    runner = os.path.join(out, QA, "run-device-qa.sh")
    if os.path.isfile(runner):
        with open(runner, encoding="utf-8") as f:
            text = f.read()
        mine = [p[len(QA):] for p in flows if p.startswith(QA)]
        text = patch_runner(text, mine)
        if any(m.startswith("tryout-samples/") for m in mine):
            text = host_samples(text)
        with open(runner, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)
    with open(os.path.join(out, "tryout-manifest.json"), "w", encoding="utf-8") as f:
        json.dump(man, f, indent=1)
    return man


def _git(root, *args):
    return subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, encoding="utf-8",
                          errors="replace").stdout


def main(argv: list[str]) -> int:
    import tryout_plan as P
    args = argv[1:] if argv and not argv[0].startswith("--") else list(argv)

    def opt(name, default=None):
        return args[args.index(name) + 1] if name in args and args.index(name) + 1 < len(args) else default

    root = opt("--root", ROOT)
    out = opt("--out")
    if not out:
        print("usage: tryout_soften.py --flows <paths> --base <sha> --out <dir>")
        return 2
    flows = [f for f in re.split(r"[,\s]+", opt("--flows", "") or "") if f]
    base, head = opt("--base", ""), opt("--head", "HEAD")
    changed, lines = [], {}
    if base:
        changed = P.new_and_changed(_git(root, "diff", "--name-status", f"{base}..{head}"))
        for p in changed:
            lines[p] = P.hunk_lines(_git(root, "diff", "-U0", f"{base}..{head}", "--", p))
    try:
        man = build(flows, changed, out, root=root, changed_lines=lines, link="--no-link" not in args)
    except NotFound as e:
        print(f"not tried (the softener could not find {e})")
        return 3
    mpath = opt("--manifest", "qa-out/tryout-manifest.json")
    os.makedirs(os.path.dirname(os.path.abspath(mpath)), exist_ok=True)
    with open(mpath, "w", encoding="utf-8") as f:
        json.dump(man, f, indent=1)
    n = sum(len(v["steps"]) for v in man["flows"].values())
    print(f"try-out copy: {len(flows)} tried flows, {len(man['flows'])} softened files, {n} softened steps in {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
