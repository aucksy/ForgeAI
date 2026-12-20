#!/usr/bin/env python3
"""Try-out runs never count (R-1099 12a A4.7, task 4.1).

A run on a lab/ or try/ branch, or a run of qa-tryout.yml ("Try-out (...)"), proves only its own round: no gate counts
it as a release proof, a twin, a build check or a fault. Every gate that reads workflow runs filters them through
`shared()`: phone_gate.api, qa_dispatch twins / would_cancel / already_ran, land verdict / branch_runs. Stdlib only.
"""


def is_tryout(run: dict) -> bool:
    """PURE. True for a try-out run: branch lab/... or try/..., workflow qa-tryout.yml, or a "Try-out" title."""
    branch = run.get("head_branch") or ""
    return (branch.startswith(("lab/", "try/"))
            or (run.get("path") or "").endswith("/qa-tryout.yml")
            or (run.get("display_title") or "").startswith("Try-out"))


def shared(runs: list) -> list:
    """PURE. The runs that are not try-outs, in their order."""
    return [r for r in runs if not is_tryout(r)]
