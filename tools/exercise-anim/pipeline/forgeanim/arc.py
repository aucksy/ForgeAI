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
    if "rope" in a:   # a rope that goes round the shoulder joints or on a line (27 Dec 2026, face pull, front raise): the LEFT hand takes the way, "at" stays on the middle line
        l = lambda q: {**{k: v for k, v in q.items() if k != "rope"}, "at": [q["rope"]["x"], *q["at"][1:]], "handle": q["rope"]["dir"]}; o = way(l(a), l(b), u)
        return {**{k: v for k, v in o.items() if k != "handle"}, "at": [0., *o["at"][1:]], "rope": {"x": o["at"][0], "dir": o["handle"]}}
    if a["way"] == "swing":
        p, q = [x - y for x, y in zip(a["at"], a["pivot"])], [x - y for x, y in zip(b["at"], b["pivot"])]; m, n = norm(p), norm(q)
        w = math.acos(max(-1., min(1., sum(x * y for x, y in zip(p, q)) / (m * n)))); f, g = ((math.sin((1 - u) * w) / math.sin(w), math.sin(u * w) / math.sin(w)) if w > 1e-6 else (1 - u, u))
        o["at"] = [c + (m + (n - m) * u) * (x / m * f + y / n * g) for c, x, y in zip(o["pivot"], p, q)]
    else:
        o["at"] = [x + 4 * u * (1 - u) * k for x, k in zip(mix(a["at"], b["at"]), a.get("bow", (0, 0, 0)))]
    if "tilt" in a:   # one upright dumbbell over both palms (27 Dec 2026): degrees its top end leans forward
        o["tilt"] = a["tilt"] + (b["tilt"] - a["tilt"]) * u
    if "turn" in a:   # the palm turns on the way (26 Dec 2026, Arnold press): level handle, 0 = palm to the body, 90 = palm in, 180 = palm forward
        o["turn"] = a["turn"] + (b["turn"] - a["turn"]) * u; t = math.radians(o["turn"]); o["handle"] = [math.cos(t), math.sin(t), 0.]
    elif "handle" in a:
        h = mix(a["handle"], b["handle"]); n = norm(h); o["handle"] = [x / n for x in h]
    elif "palm" in a:   # only the elbow moves (26 Dec 2026, triceps extensions): "pivot" = the elbow, the handle turns with the forearm, see handle()
        o["palm"] = a["palm"] + (b["palm"] - a["palm"]) * u
    return o


def crossed(q):
    """A hammer curl across the body (26 Dec 2026): pose "lever" also has "cross": {"r": elbow - hand, "ang": degrees from hanging straight down, "turn": degrees
    the forearm points in toward the other side}; the handle stays square to the forearm, thumb on top. "pivot" = the elbow's place in the room"""
    k = q["cross"]; a, t = math.radians(k["ang"]), math.radians(k["turn"]); d = [-math.sin(a) * math.sin(t), -math.sin(a) * math.cos(t), -math.cos(a)]
    return {**q, "at": [p + k["r"] * x for p, x in zip(q["pivot"], d)], "handle": [-math.cos(a) * math.sin(t), -math.cos(a) * math.cos(t), math.sin(a)]}


def swing(a, b, u):
    """between two poses: the angle round the pivot and the distance to it run evenly, not the straight line between the hands"""
    if "way" in a:
        return way(a, b, u)
    mix = lambda x, y: x + (y - x) * u
    p = [mix(x, y) for x, y in zip(a["pivot"], b["pivot"])]; g = []; r = []
    if "cross" in a:   # up first, then more and more across
        x, z = a["cross"], b["cross"]
        return crossed({"pivot": p, "pole": [mix(m, n) for m, n in zip(a["pole"], b["pole"])], "cross": {k: x[k] + (z[k] - x[k]) * (u * u if k == "turn" else u) for k in x}})
    for q in (a, b):
        f, d = q["pivot"][1] - q["at"][1], q["pivot"][2] - q["at"][2]   # forward and down from the elbow
        g.append(math.atan2(f, d)); r.append(math.hypot(f, d))
    w, k = mix(*g), mix(*r)
    o = {"at": [mix(a["at"][0], b["at"][0]), p[1] - k * math.sin(w), p[2] - k * math.cos(w)], "pivot": p, "pole": [mix(x, y) for x, y in zip(a["pole"], b["pole"])]}
    if "palm" in a:
        o["palm"] = mix(a["palm"], b["palm"])
    if "cock" in a:   # wrist curls (27 Dec 2026): "pivot" is the WRIST, the hand turns round it; degrees it is bent back (+) or toward the palm (-)
        o["cock"] = mix(a["cock"], b["cock"])
    if "roll" in a:   # a bent bar rolled in the hands, see lie()
        o["roll"] = mix(a["roll"], b["roll"])
    if "rope" in a:   # a rope (pushdown): the ends go apart late in the way; the elbow (pivot x too) keeps its place although the hands leave their plane
        x, z = a["rope"], b["rope"]; s = u * u; h = x["x"] + (z["x"] - x["x"]) * s; e = lambda q: q["pivot"][0] - q["rope"]["x"]
        k = math.sqrt(mix(math.hypot(r[0], e(a)), math.hypot(r[1], e(b))) ** 2 - (p[0] - h) ** 2)
        o["at"] = [0., p[1] - k * math.sin(w), p[2] - k * math.cos(w)]; o["rope"] = {"x": h, "dir": [m + (n - m) * u for m, n in zip(x["dir"], z["dir"])]}
    return o


def handle(q):
    """direction of a dumbbell's handle, toward the thumb, left hand: square to the line elbow - hand, turned by `palm`"""
    if "handle" in q:
        return q["handle"]
    if "turn" in q:   # a pose taken as it stands (the very top, the last frame): the same turn as in way(); without this the palm flipped there (27 Dec 2026)
        t = math.radians(q["turn"]); return [math.cos(t), math.sin(t), 0.]
    y, z = q["at"][1] - q["pivot"][1], q["at"][2] - q["pivot"][2]; n = math.hypot(y, z); a = math.radians(q.get("palm", 0))
    return [math.cos(a), math.sin(a) * z / n, -math.sin(a) * y / n]


def track(rows, u):
    """a smooth line through the knots `rows` (lists of numbers, evenly spread over u = 0..1); it passes through every knot"""
    n = len(rows) - 1; x = max(0., min(1., u)) * n; i = min(int(x), n - 1); f = x - i
    p = lambda j: rows[j] if 0 <= j <= n else [2 * a - b for a, b in zip(rows[0 if j < 0 else n], rows[1 if j < 0 else n - 1])]
    return [.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3) for a, b, c, d in zip(p(i - 1), p(i), p(i + 1), p(i + 2))]


def flow(f, u):
    """Any body movement (27 Dec 2026: hanging, floor, plank, jump, walk): recipe "flow": {"names": [["root", 6], ["foot.L", 7], ...], "knots": [[all numbers in this order], ...]}, pose "flow": {"u": 0..1}.
    root = place and turn; bone:<name> = its angles; foot.<side> = ankle, turn, toes; knee.<side> = direction from the hip to the knee's side; hand.<side> = middle of the hand, handle, elbow direction
    (LEFT-hand values for both sides, as in "lever"); aim.<side> = palm of a flat hand. All left out things come from the recipe's defaults."""
    v = track(f["knots"], u); o = {}; i = 0
    for n, k in f["names"]:
        o[n] = v[i:i + k]; i += k
    return o


def belly(p):
    """Flow name "belly" (28 Dec 2026, stomach vacuum): how much a skin point of the standing rest body (metres, front = -y) goes along when the belly is drawn in, 0..1.
    1 round the navel, 0 at the waistband, at the ribs, at the sides and at the back."""
    s = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(min(1., max(0., (v - a) / (b - a)))); x, y, z = p
    return s(1.095, 1.170, z) * (1 - s(1.18, 1.31, z)) * (1 - s(.06, .155, abs(x))) * s(.02, .08, -y)   # 0 at the waistband (1.103): the shorts do not move along (29 Dec 2026)


def hinge(h, u):
    """Deadlifts (25 Dec 2026): recipe "hinge": {"knots": [[root y, root z, lean, bar y, bar z], ...], "knee": deg}, pose "hinge": {"u": 0..1}.
    Hips, trunk and bar go through the same knots, so the bar keeps its line close to the legs while the arms stay straight.
    Two dumbbells (26 Dec 2026): each knot has two more numbers, hand x (left hand) and turn: 0 = handles across, palms to the legs; 90 = handles
    front to back, palms facing each other."""
    y, z, lean, by, bz, *w = track(h["knots"], u); o = {"loc": [0, y, z], "rot": [lean, 0, 0], "at": [0, by, bz], "knee": h["knee"]}
    if w:
        o["at"][0] = w[0]; o["handle"] = turned(w[1]) if len(w) < 4 else list(w[1:])   # three numbers = the direction itself (empty hands, 26 Dec 2026)
    if "back" in h:
        o["back"] = back_foot(h["back"], u)
    if "front" in h:   # the left foot steps (lunges)
        o["front"] = back_foot(h["front"], u)
    return o


def back_foot(b, u):
    """A split stance (26 Dec 2026, split squats): the left foot stands in front as recipe "feet" says, the right one behind it as recipe "hinge" "back" says:
    {"pivot": [x, y, z] the point the foot turns about (the ball of the foot, or the instep on a bench), "ankle": [x, y, z] from there to the ankle joint of the flat foot,
    "yaw": deg (minus = toes out), "knots": [[deg the heel is up, m the pivot rises], ...], "toes": share of the heel's angle the toes bend back (1 = they stay flat), "flat": deg at which the toes lie flat (0 = sole down on the floor, 180 = laces down on a bench), "knee": deg the knee points outward}
    A foot that steps (26 Dec 2026, lunges; "back" = the right foot, "front" = the left one in the same form): each knot has a third number, m the pivot stands behind "pivot"
    (minus = in front of it); a negative angle = the toes are up (landing on the heel), then the toes stay in line with the foot."""
    pitch, lift, *move = track(b["knots"], u); p, w = math.radians(pitch), math.radians(b.get("yaw", 0)); x, y, z = b["ankle"]; q = b["pivot"]
    y, z = y * math.cos(p) - z * math.sin(p), y * math.sin(p) + z * math.cos(p)
    return {"at": [q[0] + x * math.cos(w) - y * math.sin(w), q[1] + x * math.sin(w) + y * math.cos(w) + (move[0] if move else 0), q[2] + lift + z], "rot": [pitch, 0, b.get("yaw", 0)], "toes": (b.get("flat", 0) - (max(0., pitch) if move else pitch)) * b.get("toes", 1), "knee": b["knee"]}


def turned(deg):
    """direction of a dumbbell's level handle toward the thumb, left hand, arm hanging: 0 = across (palm to the legs), 90 = front to back (palm in)"""
    a = math.radians(deg); return [-math.cos(a), -math.sin(a), 0.]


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


def v_bar(p):
    """The angled pushdown bar ("v_bar", 25 Dec 2026, our own shape), like v_handle: two grips that fall outward from the middle by `slope` degrees, a knob
    at each outer end, thin necks that meet under the cable's eye. up / low = length toward the thumb (inward) / the little finger."""
    g, h, w, r, a = p["grip_x"], p.get("up", .062), p.get("low", .087), p.get("r", .016), math.radians(p["slope"]); c, n = math.cos(a), math.sin(a); o = []
    for s in (1, -1):
        q = lambda d: [s * (g - d * c), 0., d * n]   # d = way along the grip toward the middle
        o += [(q(h), q(-w), r, True), (q(h), [0., 0., g * n / c], .010, False), (q(-w), q(-w - .012), .021, False)]
    return o + [([0., 0., g * n / c], p["eye"], .010, False)]


ROPE_N = 7   # straight pieces of one side of a rope, from the fist to the eye


def rope(p, q):
    """The pushdown rope ("rope", 25 Dec 2026, our own shape) as it hangs on this frame: the recipe's prop plus grip_x, dir, eye (off the hands' middle) and
    parts. q = the pose's lever: {"at": middle between the hands, "rope": {"x": hand off the middle, "dir": the grip toward the thumb, left hand}}.
    Each side is straight inside the fist, has a knob under the little finger and runs in one soft bend to the eye, which lies on the line to
    the wheel; from fist to eye it is always `length` long: a rope does not stretch. "below": true (26 Dec 2026, low wheel) = the rope leaves the
    fist under the little finger and the knob sits over the thumb; up / low then count from the hand's middle toward the rope / the knob."""
    n = lambda v: math.sqrt(sum(x * x for x in v)); un = lambda v: [x / n(v) for x in v]; x = q["rope"]["x"]; d = un(q["rope"]["dir"]); w = un([a - b for a, b in zip(p["wheel"], q["at"])])
    h, lo, r = p.get("up", .045), p.get("low", .070), p.get("r", .016); k_ = -1 if p.get("below") else 1; on = lambda k: [x * (i == 0) + v * k * k_ for i, v in enumerate(d)]; top = on(h); mid = on(h + p.get("bend", .05))

    def line(t):
        e = [v * t for v in w]; return [[(1 - k) ** 2 * a + 2 * k * (1 - k) * b + k * k * c for a, b, c in zip(top, mid, e)] for k in (i / ROPE_N for i in range(ROPE_N + 1))]
    size = lambda t: sum(n([a - b for a, b in zip(y, z)]) for y, z in zip(line(t), line(t)[1:])); lo_, hi = .02, p["length"] + .2
    for _ in range(40):
        t = (lo_ + hi) / 2; lo_, hi = (t, hi) if size(t) < p["length"] else (lo_, t)
    L = line(t); o = []
    for s in (1, -1):
        m = lambda v: [s * v[0], v[1], v[2]]
        o += [(m(on(-lo)), m(top), r, True)] + [(m(a), m(b), r, False) for a, b in zip(L, L[1:])] + [(m(on(-lo - .022)), m(on(-lo - .023)), .024, False)]   # the knob is a ball
    return {**p, "grip_x": x, "dir": d, "parts": o, "eye": [v * (t + .035) for v in w], "knot": L[-1], "strand": size(t)}


def stirrup(p, at, d, s="L"):
    """One handle for ONE hand on its own cable ("stirrup", 27 Dec 2026, cable flies and raises, our own shape). at, d = hand centre and grip direction toward the
    thumb, p["wheel"] = where the cable meets its wheel, all in left-hand values (a crossed cable: wheel x below 0); s = the side it is drawn for.
    A round grip, from each end a strap that runs beside the fist and then in to the eye; the eye lies on the line hand - wheel on every frame.
    Returns the prop plus parts and eye, off the hand's centre, in the form of rope()."""
    n = lambda v: math.sqrt(sum(x * x for x in v)); un = lambda v: [x / n(v) for x in v]; d = un(d); w = un([a - b for a, b in zip(p["wheel"], at)])
    c = sum(x * y for x, y in zip(d, w)); q = un([y - x * c for x, y in zip(d, w)]); r = p.get("r", .016); h, lo, k, e = p.get("up", .062), p.get("low", .084), p.get("deep", .105), p.get("eye_at", .165); m = 1. if s == "L" else -1.
    on = lambda a, b=0.: [a * x + b * y for x, y in zip(d, q)]; g = lambda v: [m * v[0], v[1], v[2]]; eye = [v * e for v in w]; t = p.get("strap_r", .006); o = [(g(on(-lo)), g(on(h)), r, True)]
    for a, b in ((h - t, p.get("wide", .072)), (-lo + t, -p.get("wide", .072))):
        o += [(g(on(a)), g(on(b, k)), t, False), (g(on(b, k)), g(eye), t, False)]
    return {**p, "parts": o, "eye": g(eye), "dir": g(d)}


def row_bar(p):
    """A bar for cable rows ("row_bar", 25 Dec 2026, our own shape): straight along X to +-half, the cable's eye in FRONT of the middle (eye, default 6 cm),
    so that a level cable pulls it. ends = [out, back, down] of bent ends (a long bar turned over for a row), [0, 0, 0] = short straight bar with caps."""
    h, r, t = p["half"], p.get("r", .016), p.get("ends", [0, 0, 0]); o = [([-h, 0., 0.], [h, 0., 0.], r, True)]
    for s in (1, -1):
        a = [s * h, 0., 0.]
        if any(t):
            z = [s * (h + t[0]), t[1], -t[2]]; o.append((a, z, r, True)); n = math.sqrt(sum(v * v for v in t)); d = [s * t[0] / n, t[1] / n, -t[2] / n]
        else:
            z, d = a, [s, 0., 0.]
        o.append((z, [v + .012 * u for v, u in zip(z, d)], r + .004, False))
    return o + [([0., 0., 0.], p.get("eye", [0, -.06, 0]), .010, False)]


def ez_curl(p):
    """The bent curl bar ("ez_curl", 25 Dec 2026, our own shape): one bar, a flat middle and on each side two angled grips with a short kink between and
    after them; the hands (grip_x) hold the outer grips. slope = degrees the grips rise toward the thumb; the ends (sleeves, plates) lie on the line through both
    hands. "hold": "inner" (26 Dec 2026) = the hands hold the inner grips, the outer ones stay free. "over": true = palms down: the recipe turns the bar over (slope minus, so the
    thumb's end, now the inner one, is the higher one). The bends lie in the plane of X and the direction "lie" (y, z), which turns with the forearms: see lie(). Without "lie": the bar's own frame."""
    g, h, w, r, a = p["grip_x"], p.get("up", .062), p.get("low", .084), p.get("r", .016), math.radians(p["slope"]); c, n = math.cos(a), math.sin(a); y, z = p.get("lie", (1., 0.)); k = p.get("kink", .028)
    lo, hi = (g - w * c, -w * n), (g + h * c, h * n); x = lo[0] - k; m = p.get("middle", .02)   # the inner grip rises with the same slope from the flat middle
    L = [(0., lo[1]), (m, lo[1]), (x, lo[1] + (x - m) * n / c), lo, hi, (hi[0] + k, 0.), (p["shaft"] / 2 + .01, 0.)]; o = []; at = 3
    if p.get("hold") == "inner":   # flat middle, the grip in the hand, kink, the free outer grip, the end
        q = hi[0] + k; e = q + (h + w) * c; L = [(0., lo[1]), lo, hi, (q, lo[1]), (e, hi[1]), (e + k, 0.), (p["shaft"] / 2 + .01, 0.)]; at = 1
    for s in (1, -1):
        q = [[s * u, v * y, v * z] for u, v in L]; o += [(a_, b_, r, i == at) for i, (a_, b_) in enumerate(zip(q, q[1:]))]
    return o


def lie(q):
    """which way the bends of an "ez_curl" rise in this pose (y, z): square to the line elbow - hand, like a dumbbell's handle turned inward.
    "roll" (26 Dec 2026, close grip) = degrees the bar is rolled, so that the outer ends of the grips lean away from the elbow: forearms that point inward then keep straight wrists"""
    y, z = q["at"][1] - q["pivot"][1], q["at"][2] - q["pivot"][2]; n = math.hypot(y, z)
    if q.get("roll"):
        c, s = math.cos(math.radians(q["roll"])), math.sin(math.radians(q["roll"])); return [(c * z + s * y) / n, (s * z - c * y) / n]
    return [z / n, -y / n]


def pull_bar(p):
    """The fixed bar of a pull-up frame ("pull_bar", 26 Dec 2026, our own shape): straight along X to +-half, it ends in the posts. "neutral": true = two short
    parallel handles under the hands instead (front to back, thumbs toward the face), held by a cross bar `front` metres in front of the hands."""
    h, r, g = p["half"], p.get("r", .016), p["grip_x"]
    if not p.get("neutral"):
        return [([-h, 0., 0.], [h, 0., 0.], r, True)]
    y = -p.get("front", .13); return [([s * g, p.get("back", .075), 0.], [s * g, y, 0.], r, True) for s in (1, -1)] + [([-h, y, 0.], [h, y, 0.], .018, False)]


def v_down(p):
    """The close handle of a high cable ("v_down", 26 Dec 2026, our own shape): two grips front to back, `grip_x` off the middle, palms in, thumbs toward the face; a rod
    from each end goes up to a short ridge in the middle, over it the eye. slant = degrees the thumb's end stands higher; front / back = length of the grips from the hand's middle."""
    g, r, a = p["grip_x"], p.get("r", .016), math.radians(p.get("slant", 0)); e = p.get("eye", [0, 0, .12]); t = e[2] - .035; o = []; q = lambda y: [y * math.cos(a), y * math.sin(a)]
    fr, bk = -p.get("front", .095), p.get("back", .075); u, v = [0., fr * .5, t], [0., bk * .5, t]
    for s in (1, -1):
        A, B = [s * g, *q(fr)], [s * g, *q(bk)]; o += [(A, B, r, True), (A, u, .008, False), (B, v, .008, False)]
    return o + [(u, v, .010, False), ([0., 0., t], list(e), .012, False)]


SHAPES = {"pull_bar": pull_bar, "v_down": v_down, "ez_curl": ez_curl, "v_handle": v_handle, "side_grips": side_grips, "v_bar": v_bar, "row_bar": row_bar, "rope": lambda p: p["parts"]}   # handles that are not one straight bar


def grip_line(p, s="L"):
    """direction of the grip toward the thumb of a palm-in hand; a straight bar: along X"""
    m = 1. if s == "L" else -1.
    if p["type"] == "rope":
        return [m * p["dir"][0], p["dir"][1], p["dir"][2]]
    if p["type"] == "ez_curl":
        a = math.radians(p["slope"]); y, z = p.get("lie", (1., 0.)); v = -1. if p.get("over") else 1.; return [v * m * math.cos(a), v * math.sin(a) * y, v * math.sin(a) * z]
    if p.get("neutral"):
        return [0., 1., 0.]
    if p["type"] == "v_down":
        a = math.radians(p.get("slant", 0)); return [0., math.cos(a), math.sin(a)]
    if p["type"] == "v_bar":
        a = math.radians(p["slope"]); return [-m * math.cos(a), 0., math.sin(a)]
    if p["type"] not in ("v_handle", "side_grips"):
        return [1., 0., 0.]
    a = math.radians(p.get("slant", 0)); return [0., -math.sin(a), math.cos(a)]


def pulled(c, p, w):
    """length of cable between the handle's eye (handle middle c, prop p) and the wheel point w"""
    return math.sqrt(sum((x + y - z) ** 2 for x, y, z in zip(c, p.get("eye", [0, 0, .05]), w)))


def side(lever, s):
    return lever["R"] if s == "R" and "R" in lever else lever
