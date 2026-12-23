#!/usr/bin/env python3
"""R-1173 (F378): the heart rate and the steps on the watch's rest screen, read from a screen's tree.

  python3 watch_vital.py <tree> <bpm|steps>   -> "x y<TAB>words" of the text right above that name

The rest screen writes "128" over "bpm" and "6,420" over "steps". Nothing is printed when the name is not there. Used by
watch_feel.sh. It is its own file, and not a command of apps/mobile/qa/feel_facts.py, because a change of that shared
phone tool starts the whole set of phone tests.
"""
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "apps", "mobile", "qa"))
import feel_facts  # noqa: E402


def above(views, word):
    """PURE. The view with words that stands on the view that says [word]; None = no such name, or nothing stands there.

    Its MIDDLE is above the name, and it reaches the name: on a real watch the box of the number is higher than its digits
    and lies 7 px over the name (first cloud round, 24 Dec 2026: a rule on its lower edge took "Previous workout ...").
    """
    views = [v for v in views if v["text"].strip()]
    name = next((v for v in views if v["text"].strip() == word), None)
    if name is None:
        return None
    left, top, right, low = name["box"]
    reach = (low - top) // 2  # half the name's height: a number that stands on its name has no larger gap
    over = [v for v in views if v is not name and v["box"][1] + v["box"][3] < 2 * top and v["box"][3] >= top - reach
            and v["box"][0] < right and v["box"][2] > left]
    return max(over, key=lambda v: v["box"][1] + v["box"][3]) if over else None


if __name__ == "__main__":
    found = above(feel_facts.read(sys.argv[1]), sys.argv[2])
    if found:
        x1, y1, x2, y2 = found["box"]
        print("%d %d\t%s" % ((x1 + x2) // 2, (y1 + y2) // 2, found["text"].strip()))
