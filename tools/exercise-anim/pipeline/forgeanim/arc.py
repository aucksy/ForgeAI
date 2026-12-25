"""A weight that swings round the elbow (25 Dec 2026, curls). Plain Python: animate.py uses it in Blender, the pose kit
(clips-2026-12-25/tools/curls.py) uses the same lines without Blender. World metres, left-hand values; the right hand is mirrored.

Recipe: pose "lever": {"at": hand centre (a bar: its middle), "pivot": the elbow's place seen from the side, "pole": [...], "palm": deg}
"palm" (dumbbells only): 0 = palm forward / up, 90 = palm in (hammer), 180 = palm back / down (reverse).
"lever": {..., "R": {the same four}} = the right hand does something else (alternating, one arm), also in left-hand values."""
import math


def swing(a, b, u):
    """between two poses: the angle round the pivot and the distance to it run evenly, not the straight line between the hands"""
    mix = lambda x, y: x + (y - x) * u
    p = [mix(x, y) for x, y in zip(a["pivot"], b["pivot"])]; g = []; r = []
    for q in (a, b):
        f, d = q["pivot"][1] - q["at"][1], q["pivot"][2] - q["at"][2]   # forward and down from the elbow
        g.append(math.atan2(f, d)); r.append(math.hypot(f, d))
    w, k = mix(*g), mix(*r)
    o = {"at": [mix(a["at"][0], b["at"][0]), p[1] - k * math.sin(w), p[2] - k * math.cos(w)], "pivot": p, "pole": [mix(x, y) for x, y in zip(a["pole"], b["pole"])]}
    if "palm" in a:
        o["palm"] = mix(a["palm"], b["palm"])
    return o


def handle(q):
    """direction of a dumbbell's handle, toward the thumb, left hand: square to the line elbow - hand, turned by `palm`"""
    y, z = q["at"][1] - q["pivot"][1], q["at"][2] - q["pivot"][2]; n = math.hypot(y, z); a = math.radians(q.get("palm", 0))
    return [math.cos(a), math.sin(a) * z / n, -math.sin(a) * y / n]


def side(lever, s):
    return lever["R"] if s == "R" and "R" in lever else lever
