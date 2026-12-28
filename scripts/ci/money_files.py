#!/usr/bin/env python3
"""The code of the money at the desk, named in ONE place (R-1378; owner, 28 Dec 2026, question 53: "Yes to both").

When a land/ branch changes this code, the landing robot (land.py) always runs the desk-and-phone test (qa-journeys.yml,
J1 to J8): the desk sells a plan, and the member's phone must ask for the same amount. A "Phones-skip:" or "Fixes red:"
line in the commit skips the other phone tests, never this one. All of J1 to J8 run: J8 (the money) needs the member of
J4, and J4 needs the phone that joined in J1.

Money code is:
  1. a file in WHOLE: any change counts;
  2. any other file of the desk (DESK) when a changed line holds a sum: this code keeps every sum in paise, and its name
     ends in P (priceP, amountP, dueNowP), or the line says Paise or formatINR. So a shared file (store.tsx) counts only
     when its money changes.
Not here, on purpose: supabase/ (the test talks to the live server, which has no new database step yet; a step has its own
database test), deploy/panel (online payments: switched off, and the test does not run a new Worker), what a gym pays
to MettleUp, the demo gym, the Hindi words, and on the phone the sums of the gym's shop (J8 buys nothing there).

    python scripts/ci/money_files.py BASE HEAD       names the money code between two commits
Self-test: python3 -m unittest discover -s scripts/ci -p 'test_money_files.py'
"""
from __future__ import annotations

import re
import subprocess
import sys

DESK = "apps/dashboard/src/crm/"
APP = "apps/mobile/src/shop/"
# A name that ends in / is a folder. A renamed or removed file fails test_money_files.py, so the list stays true.
WHOLE = tuple(DESK + n for n in (
    "pay/",
    "logic/collections.ts", "logic/feeAsks.ts", "logic/feeDue.ts", "logic/gst.ts", "logic/joinPay.ts",
    "logic/membership.ts", "logic/money.ts", "logic/oldDueWords.ts", "logic/payments.ts", "logic/receiptDoc.ts",
    "logic/receiptRules.ts", "logic/receipts.ts", "logic/renewOffer.ts", "logic/renewPay.ts", "logic/selling.ts",
    "logic/upiPay.ts",
    "ui/FeeDueCard.tsx", "ui/PaymentTag.tsx",
    "ui/forms/CollectPaymentSheet.tsx", "ui/forms/DueDaySheet.tsx", "ui/forms/ExtendMembershipSheet.tsx",
    "ui/forms/SellMembershipSheet.tsx", "ui/forms/VoidPaymentSheet.tsx",
    "ui/screens/Money.tsx", "ui/screens/Plans.tsx",
)) + tuple(APP + n for n in (
    "MembershipCard.tsx", "PayPanel.tsx", "PlanRequestPanel.tsx", "memberPay.ts", "memberPayApi.ts", "membership.ts",
    "money.ts", "planRequest.ts", "renewPay.ts",
))
NOT_DESK = (DESK + "demo/", DESK + "data/demo.ts", DESK + "lang/", DESK + "logic/payMettleUp.ts", DESK + "shop/payMettleUpApi.ts",
            DESK + "ui/screens/PayMettleUp.tsx", DESK + "ui/screens/MettleUpReceipt.tsx", DESK + "shop/billingApi.ts",
            DESK + "logic/billing.ts", DESK + "ui/BillingOnline.tsx")
SUM = re.compile(r"\b[a-z]\w*[a-z]P\b|[Pp]aise|\bformatINR\b")
TEST = re.compile(r"\.(test|spec)\.|/(tests?|__tests__)/|\.md$")


def whole(path: str) -> bool:
    """PURE. Any change in this file is a change of the desk's money."""
    return not TEST.search(path) and any(path == w or w.endswith("/") and path.startswith(w) for w in WHOLE)


def shared(path: str) -> bool:
    """PURE. A desk file where only a changed line with a sum counts."""
    return path.startswith(DESK) and not TEST.search(path) and not path.startswith(NOT_DESK) and not whole(path)


def sum_line(line: str) -> bool:
    """PURE. A code line that holds a sum; a line that is only a remark does not."""
    return not line.strip().startswith(("//", "*", "/*", "{/*")) and bool(SUM.search(line))


def money(paths, lines_of) -> list[str]:
    """The changed files that are money code. lines_of(path) -> the changed lines, added and removed; None = the lines
    cannot be read, and then the file counts."""
    out = []
    for p in sorted(set(paths)):
        if whole(p):
            out.append(p)
        elif shared(p):
            lines = lines_of(p)
            if lines is None or any(sum_line(x) for x in lines):
                out.append(p)
    return out


def changed_lines(base: str, head: str, path: str):
    r = subprocess.run(["git", "diff", "--no-renames", "--no-ext-diff", "--no-color", "-U0", base, head, "--", path],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode:
        return None
    return [x[1:] for x in r.stdout.splitlines() if x[:1] in ("+", "-") and not x.startswith(("+++ ", "--- "))]


def between(base: str, head: str, paths) -> list[str]:
    return money(paths, lambda p: changed_lines(base, head, p))


if __name__ == "__main__":
    names = subprocess.run(["git", "diff", "--no-renames", "--name-only", sys.argv[1], sys.argv[2]], capture_output=True,
                           text=True, check=True).stdout.splitlines()
    print("\n".join(between(sys.argv[1], sys.argv[2], names)) or "no money code")
