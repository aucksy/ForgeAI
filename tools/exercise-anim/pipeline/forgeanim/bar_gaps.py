"""Distances round a free bar that leads the hands (25 Dec 2026). Plain numpy: bar_check.py uses it in Blender, the pose
kit uses the same lines without Blender. All in metres; + = free, - = cut in. The bar lies along world X, `c` = its middle."""
import numpy as np


def shaft(P, c, r):
    return np.hypot(P[:, 1] - c[1], P[:, 2] - c[2]) - r


def drum(P, c, x0, x1, r):
    """a plate on both ends: a cylinder round the bar from x0 to x1 off the middle"""
    a = np.maximum(x0 - np.abs(P[:, 0] - c[0]), np.abs(P[:, 0] - c[0]) - x1); d = shaft(P, c, r)
    return np.where((a > 0) & (d > 0), np.hypot(a, d), np.maximum(a, d))


def box(P, M, size):
    q = np.abs((P - M[:3, 3]) @ M[:3, :3]) - np.asarray(size, float) / 2
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(1), 0)


def bar_points(c, p):
    """points on the bar's axis (shaft and sleeves) and on both faces of the plates; (points, radius to take off)"""
    s = p.get("shaft", 1.31) / 2; e = s + 0.03 + p.get("sleeve", 0.42); t = p.get("plate_t", 0.045); o = []
    ax = np.arange(-e, e + .001, .01); o.append((np.column_stack([ax, 0 * ax, 0 * ax]) + c, np.where(np.abs(ax) < s, p.get("shaft_r", 0.014), 0.025)))
    a = np.radians(np.arange(0, 360, 4)); x = s + 0.035
    for r in p.get("plates", (0.225,)):
        for q in np.linspace(r * .15, r, 9):
            for sx in (-1, 1):
                for x_ in (x, x + t / 2, x + t):
                    o.append((np.column_stack([np.full(len(a), sx * x_), q * np.cos(a), q * np.sin(a)]) + c, np.zeros(len(a))))
        x += t + 0.003
    return np.concatenate([q for q, _ in o]), np.concatenate([r for _, r in o])


def plate_span(p):
    x0 = p.get("shaft", 1.31) / 2 + 0.035; n = len(p.get("plates", (0.225,)))
    return x0, x0 + n * p.get("plate_t", 0.045) + (n - 1) * 0.003, max(p.get("plates", (0.225,)))


def frame(P, part, fingers, c, bar, pads, solids):
    """One frame. part = {"trunk", "head", "hand", "arm", "leg"} -> masks (arm = upper arm and forearm; "hips", "back" = the points that lie on the pad), fingers = {name: indices},
    pads = [(matrix, size)] the body lies on, solids = [(name, matrix, size)] of the bench and rack."""
    c = np.asarray(c, float); d = shaft(P, c, bar.get("shaft_r", 0.014)); d = np.where(np.abs(P[:, 0]) < bar.get("shaft", 1.31) / 2, d, 9.)
    x0, x1, pr = plate_span(bar); pl = drum(P, c, x0, x1, pr); r = {}
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(d[part[k]].min())
    f = {k: float(d[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(d[part["hand"]].min()), min(f.values()))
    r["plate_body"] = float(min(pl[m].min() for k, m in part.items()))
    if pads:
        on = np.min([box(P, M, s) for M, s in pads], 0)
        r["pad_hips"] = float(on[part["hips"]].min()); r["pad_back"] = float(on[part["back"]].min()); r["pad_head"] = float(on[part["head"]].min())
        r["pad_arm"] = float(min(on[part["arm"]].min(), on[part["hand"]].min()))
    q, rr = bar_points(c, bar); worst = (9., "")
    for nm, M, s in solids:
        g = float((box(q, M, s) - rr).min()); worst = min(worst, (g, nm))
    r["bar_rack"], r["rack_part"] = worst
    return r
