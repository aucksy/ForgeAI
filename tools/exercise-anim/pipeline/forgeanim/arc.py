"""A weight that swings round the elbow (25 Dec 2026, curls). Plain Python: animate.py uses it in Blender, the pose kit
(clips-2026-12-25/tools/curls.py) uses the same lines without Blender. World metres, left-hand values; the right hand is mirrored.

Recipe: pose "lever": {"at": hand centre (a bar: its middle), "pivot": the elbow's place seen from the side, "pole": [...], "palm": deg}
"palm" (dumbbells only): 0 = palm forward / up, 90 = palm in (hammer), 180 = palm back / down (reverse).
"lever": {..., "R": {the same four}} = the right hand does something else (alternating, one arm), also in left-hand values."""
import math


def way(a, b, u):
    """Raises and presses (25 Dec 2026): pose "lever" also has "way" and, for dumbbells, "handle" = the handle's direction toward the thumb.
    "swing" = the hand goes round the shoulder joint ("pivot") on an even arc in space; "line" = straight, with "bow" [x, y, z] = how far
    the middle of the way lies off that line (a bar that goes round the face)."""
    mix = lambda x, y: [p + (q - p) * u for p, q in zip(x, y)]; norm = lambda v: math.sqrt(sum(x * x for x in v))
    o = {"way": a["way"], "pivot": mix(a["pivot"], b["pivot"]), "pole": mix(a["pole"], b["pole"])}
    if a["way"] == "swing":
        p, q = [x - y for x, y in zip(a["at"], a["pivot"])], [x - y for x, y in zip(b["at"], b["pivot"])]; m, n = norm(p), norm(q)
        w = math.acos(max(-1., min(1., sum(x * y for x, y in zip(p, q)) / (m * n)))); f, g = ((math.sin((1 - u) * w) / math.sin(w), math.sin(u * w) / math.sin(w)) if w > 1e-6 else (1 - u, u))
        o["at"] = [c + (m + (n - m) * u) * (x / m * f + y / n * g) for c, x, y in zip(o["pivot"], p, q)]
    else:
        o["at"] = [x + 4 * u * (1 - u) * k for x, k in zip(mix(a["at"], b["at"]), a.get("bow", (0, 0, 0)))]
    if "handle" in a:
        h = mix(a["handle"], b["handle"]); n = norm(h); o["handle"] = [x / n for x in h]
    return o


def swing(a, b, u):
    """between two poses: the angle round the pivot and the distance to it run evenly, not the straight line between the hands"""
    if "way" in a:
        return way(a, b, u)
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
    if "handle" in q:
        return q["handle"]
    y, z = q["at"][1] - q["pivot"][1], q["at"][2] - q["pivot"][2]; n = math.hypot(y, z); a = math.radians(q.get("palm", 0))
    return [math.cos(a), math.sin(a) * z / n, -math.sin(a) * y / n]


def track(rows, u):
    """a smooth line through the knots `rows` (lists of numbers, evenly spread over u = 0..1); it passes through every knot"""
    n = len(rows) - 1; x = max(0., min(1., u)) * n; i = min(int(x), n - 1); f = x - i
    p = lambda j: rows[j] if 0 <= j <= n else [2 * a - b for a, b in zip(rows[0 if j < 0 else n], rows[1 if j < 0 else n - 1])]
    return [.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3) for a, b, c, d in zip(p(i - 1), p(i), p(i + 1), p(i + 2))]


def hinge(h, u):
    """Deadlifts (25 Dec 2026): recipe "hinge": {"knots": [[root y, root z, lean, bar y, bar z], ...], "knee": deg}, pose "hinge": {"u": 0..1}.
    Hips, trunk and bar go through the same knots, so the bar keeps its line close to the legs while the arms stay straight."""
    y, z, lean, by, bz = track(h["knots"], u)
    return {"loc": [0, y, z], "rot": [lean, 0, 0], "at": [0, by, bz], "knee": h["knee"]}


def v_handle(p):
    """The close neutral row handle ("v_handle", 25 Dec 2026, our own shape): two upright grips `grip_x` off the middle, joined in front (-Y) at the
    cable's eye. slant = degrees the top of the grips leans forward; up / low = length above and under the hand's middle (the little finger reaches further). Returns [(point, point, radius, is it a grip)], origin = middle between the grips."""
    g, h, w, r, e = p["grip_x"], p.get("up", .062), p.get("low", .084), p.get("r", .016), p.get("eye", [0, -.15, 0]); a = math.radians(p.get("slant", 0)); o = []
    for s in (1, -1):
        up, lo = [s * g, -h * math.sin(a), h * math.cos(a)], [s * g, w * math.sin(a), -w * math.cos(a)]; f = p.get("ear", .062)
        u2, l2 = [s * g, up[1] - f, up[2]], [s * g, lo[1] - f, lo[2]]
        o += [(up, lo, r, True), (up, u2, .007, False), (lo, l2, .007, False), (u2, e, .007, False), (l2, e, .007, False)]
    return o


def side_grips(p):
    """Two separate fixed handles beside the hips ("side_grips", 25 Dec 2026, leg machines; our own shape), like v_handle: slant = degrees the thumb's end
    leans forward off upright, up / low = length toward the thumb / the little finger, stem = from the little finger's end to the frame (left-hand values)."""
    g, h, w, r, a = p["grip_x"], p.get("up", .062), p.get("low", .084), p.get("r", .016), math.radians(p.get("slant", 0)); o = []
    for s in (1, -1):
        up, lo = [s * g, -h * math.sin(a), h * math.cos(a)], [s * g, w * math.sin(a), -w * math.cos(a)]; t = p.get("stem", [0, 0, -.1])
        o += [(up, lo, r, True), (lo, [lo[0] + s * t[0], lo[1] + t[1], lo[2] + t[2]], .010, False)]
    return o


def grip_line(p, s="L"):
    """direction of the grip toward the thumb of a palm-in hand; a straight bar: along X"""
    if p["type"] not in ("v_handle", "side_grips"):
        return [1., 0., 0.]
    a = math.radians(p.get("slant", 0)); return [0., -math.sin(a), math.cos(a)]


def pulled(c, p, w):
    """length of cable between the handle's eye (handle middle c, prop p) and the wheel point w"""
    return math.sqrt(sum((x + y - z) ** 2 for x, y, z in zip(c, p.get("eye", [0, 0, .05]), w)))


def side(lever, s):
    return lever["R"] if s == "R" and "R" in lever else lever
