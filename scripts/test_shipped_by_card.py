"""R-949: python scripts/test_shipped_by_card.py (plain asserts, no git needed)."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shipped_by_card as s

rows = {
    "F243": "| F243 Watch: heart rate | Planned | Your ask (O-40). |",
    "F246": "| F246 Watch: the tick | Planned | Your list (O-02). |",
    "F999": "| F999 Not built | Planned | nothing. |",
    "F324": "| F324 QR | Planned | Your report. |",
}
cards = {"R-636": {"F243", "O-40"}, "R-674": {"O-02"}, "R-800": {"F999"}, "R-917": {"F324"}}
rel = {"R-636": "v0.81.0", "R-674": "v0.81.0", "R-800": None, "R-917": "v0.82.0"}.get

hits = s.find(rows, cards=cards, rel=rel, ok={})
assert ("F243", "R-636", "v0.81.0") in hits, hits
assert ("F246", "R-674", "v0.81.0") in hits, hits  # matched through the row's O id
assert not [h for h in hits if h[0] == "F999"], hits  # card not released: stays open, no warning

hits = s.find(rows, cards=cards, rel=rel, ok={"F324 R-917": "checked 9 Dec: cause found, not fixed"})
assert not [h for h in hits if h[0] == "F324"], hits  # a checked pair is quiet

assert s.ids_in("F226 (F226a fixed), O-02 and O 5") == {"F226", "O-02"}
assert s.open_backlog_rows("| F1 a | Planned | x |\n| F2 b | Live | y |\n| F3 c | Waiting for you | z |") .keys() == {"F1", "F3"}
print("ok")
