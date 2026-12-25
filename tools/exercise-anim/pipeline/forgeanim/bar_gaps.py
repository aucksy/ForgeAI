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


# ---- a wide pulldown bar on a cable, the athlete seated under it (25 Dec 2026) ----

def capsule(P, a, b, r):
    a, b = np.asarray(a, float), np.asarray(b, float); d = b - a; t = np.clip((P - a) @ d / max(1e-12, d @ d), 0, 1)
    return np.linalg.norm(P - a - t[:, None] * d, axis=1) - r


def cyl(P, M, size):
    """cylinder (radius, length) along its own Y"""
    q = (P - M[:3, 3]) @ M[:3, :3]; a = np.abs(q[:, 1]) - size[1] / 2; d = np.hypot(q[:, 0], q[:, 2]) - size[0]
    return np.where((a > 0) & (d > 0), np.hypot(a, d), np.maximum(a, d))


def lat_line(c, p):
    """the bar's middle line, bent ends too, from the right tip to the left tip"""
    h, o, z = p.get("half", .44), p.get("out", .12), p.get("drop", .09)
    return np.asarray(c, float) + np.array([[-h - o, 0, -z], [-h, 0, 0], [h, 0, 0], [h + o, 0, -z]])


def lat_frame(P, part, fingers, c, bar, eye, wheel, cable_r, things):
    """One frame. eye = height of the cable's lower end over the bar, wheel = its upper end, things = [(name, role, shape,
    matrix, size)] of the fixed machine; role "pad" = the seat, "thigh" = the thigh pad, "" = frame."""
    L = lat_line(c, bar); rad = bar.get("r", .016); d = np.min([capsule(P, a, b, rad) for a, b in zip(L, L[1:])], 0); r = {}
    body = part["trunk"] | part["head"] | part["arm"] | part["leg"] | part["hand"]; seated = part["trunk"] | part["leg"]
    for k in ("trunk", "head", "arm", "leg"):
        r["bar_" + k] = float(d[part[k]].min())
    f = {k: float(d[i].min()) for k, i in fingers.items()}
    r["finger_gap"] = max(f.values()); r["loose"] = max(f, key=f.get); r["finger_in"] = -min(float(d[part["hand"]].min()), min(f.values()))
    lo = np.asarray(c, float) + [0, 0, eye]; w = capsule(P, lo, wheel, cable_r)
    r["cable_head"] = float(w[part["head"]].min()); r["cable_body"] = float(w[body].min()); r["cable_tilt"] = float(np.hypot(*(np.asarray(wheel) - lo)[:2]))
    line = np.concatenate([a + (b - a) * np.linspace(0, 1, 60)[:, None] for a, b in zip(L, L[1:])]); far = (9., ""); near = (9., "")
    for nm, role, shape, M, s in things:
        g = {"box": box, "cyl": cyl}[shape]; near = min(near, (float(g(line, M, s).min()) - rad, nm)); q = g(P, M, s)
        if role == "pad": r["seat"] = float(q[seated].min())
        elif role == "thigh": r["thigh"] = float(q[part["leg"]].min()); r["thigh_trunk"] = float(q[part["trunk"]].min())
        else: far = min(far, (float(q[body].min()), nm))
    r["bar_machine"], r["machine_part"] = near; r["frame_body"], r["frame_part"] = far
    return r


def lat_checks(rows, start, end):
    """(name, value, good) for the whole clip; start, end = the frames of the two poses"""
    mx = lambda k: max(r[k] for r in rows); mn = lambda k: min(r[k] for r in rows); two = lambda k: (round(mn(k), 4), round(mx(k), 4))
    rise = max(abs(r["rise"] - (rows[start]["bar"][2] - r["bar"][2])) for r in rows); t = rows[end]["bar_trunk"]
    return [("bar to the upper chest in pose end (m)", t, -.002 < t < .006), ("bar to the trunk, nearest on any frame (m)", mn("bar_trunk"), mn("bar_trunk") > -.002),
            ("bar to the head, nearest (m)", mn("bar_head"), mn("bar_head") > .05), ("bar to arm and leg, nearest (m)", min(mn("bar_arm"), mn("bar_leg")), min(mn("bar_arm"), mn("bar_leg")) > .005),
            ("bar to the machine, nearest (m)", mn("bar_machine"), mn("bar_machine") > .05), ("hips and thighs to the seat, least / most (m)", two("seat"), -.008 < mn("seat") and mx("seat") < .002),
            ("thighs to the thigh pad, least / most (m)", two("thigh"), -.008 < mn("thigh") and mx("thigh") < .002), ("thigh pad to the trunk, nearest (m)", mn("thigh_trunk"), mn("thigh_trunk") > .03),
            ("cable to the head, nearest (m)", mn("cable_head"), mn("cable_head") > .04), ("cable to the body, nearest (m)", mn("cable_body"), mn("cable_body") > .02),
            ("cable off upright, worst (m)", mx("cable_tilt"), mx("cable_tilt") < .002), ("frame to the body, nearest (m)", mn("frame_body"), mn("frame_body") > .03),
            ("plates rise as much as the bar goes down, worst (m)", rise, rise < .001), ("way of the bar and plates (m)", mx("rise"), mx("rise") > .4)]
