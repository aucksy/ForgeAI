"""Numbers and limits for clips with the recipe field "flow" (arc.flow, 27 Dec 2026): hanging, floor, plank, jump and walk moves. Plain numpy: the drawing tool (posekit) and Blender use the same lines.
FLOWS[key] = what must hold for ONE clip, taken from its expert card before anything was measured:
 fixed = parts that do not move ("hand.L", "foot.R", "elbow.L", ...); floor = parts whose skin rests on the floor on every frame; at = {pose: {fact: (least, most)}} at the start, middle or end; all = {fact: (least, most)} on every frame;
 up / down = seconds; wrist = most degrees off straight; press = how deep arm and trunk may press together."""
import numpy as np
from . import bar_gaps as BG
from .flow_limits import LIMITS

FLOWS = dict(LIMITS)
PARTS = {"hand": ("wrist", "finger", "metacarpal"), "foot": ("foot", "toe"), "toe": ("toe",), "shin": ("lowerleg",), "thigh": ("upperleg",), "fore": ("lowerarm",)}
un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
ang = lambda a, b: float(np.degrees(np.arccos(np.clip(un(a) @ un(b), -1, 1))))


def masks(rest, top):
    """points of the skin by part and side; top = the bone of each skin point ("" = not skin)"""
    top = np.asarray(top).astype(str); on = lambda *p: np.any([np.char.startswith(top, q) for q in p], 0); o = {"skin": top != ""}
    for s, m in (("L", rest[:, 0] > 0), ("R", rest[:, 0] < 0)):
        for k, p in PARTS.items(): o[k + "." + s] = on(*p) & m
        o["arm." + s] = (on("upperarm02", "lowerarm") | o["hand." + s]) & m; o["leg." + s] = on("upperleg", "lowerleg", "foot", "toe") & m
        o["knee." + s] = on("upperleg", "lowerleg") & m & (np.abs(rest[:, 2] - .52) < .07); o["elbow." + s] = on("upperarm02", "lowerarm01") & m
    trunk = on("spine", "breast", "root", "pelvis", "clavicle", "shoulder"); o["trunk"] = trunk; o["head"] = on("head", "neck", "jaw", "eye", "tongue", "oris", "risorius", "levator", "orbic", "tempor", "special")
    o["seat"] = trunk & (rest[:, 2] < 1.02) & (rest[:, 1] > 0); o["lower_back"] = trunk & (rest[:, 2] > 1.06) & (rest[:, 2] < 1.20) & (rest[:, 1] > 0) & (np.abs(rest[:, 0]) < .06); o["upper_back"] = trunk & (rest[:, 2] > 1.34) & (rest[:, 1] > 0); o["belly"] = trunk & (rest[:, 2] < 1.30) & (rest[:, 1] < -.03); o["chest"] = trunk & (rest[:, 2] >= 1.30) & (rest[:, 1] < -.03); o["navel"] = trunk & (rest[:, 1] < -.05) & (np.abs(rest[:, 0]) < .03) & (np.abs(rest[:, 2] - 1.15) < .02)
    return o


def middle(P, F):
    """the body's middle of mass: the skin is a closed shell"""
    q = P[F]; o = np.zeros(3); v = 0.; c = P[np.unique(F)].mean(0)
    for a, b_, d in ((0, 1, 2), (0, 2, 3)):
        x, y, z = q[:, a] - c, q[:, b_] - c, q[:, d] - c; w = np.einsum("ij,ij->i", x, np.cross(y, z)) / 6; o += ((x + y + z) / 4 * w[:, None]).sum(0); v += w.sum()
    return c + o / v


def frame(P, F, rest, M, sets, J, ground=0.):
    """one frame. J = {"L": {"hip","knee","ankle","sh","elbow","wrist","hand"}, "R": ..., "low", "neck", "head"}: joints in the room"""
    N = BG.normals(P, F); r = {"low": float(P[M["skin"]][:, 2].min()) - ground}; line = un(np.subtract(J["neck"], J["low"])); front = np.zeros(3)
    x = un(np.subtract(J["L"]["sh"], J["R"]["sh"])); front = un(np.cross(line, x)) * 1.; front = -front if front @ (P[M["chest"]].mean(0) - P[M["upper_back"]].mean(0)) < 0 else front
    r["lean"] = ang(line, (0, 0, 1)); r["navel_z"] = float(P[M["navel"]][:, 2].mean()) - ground; r["head_line"] = ang(np.subtract(J["head"], J["neck"]), line); r["chest_z"], r["seat_z"], r["back_z"], r["low_back_z"], r["head_z"], r["belly_z"] = (float(P[M[k]][:, 2].min()) - ground for k in ("chest", "seat", "upper_back", "lower_back", "head", "belly"))
    c = middle(P, F); r["mass"] = c.tolist()
    for s in "LR":
        j = {k: np.asarray(v, float) for k, v in J[s].items()}; m = 1. if s == "L" else -1.
        if "hip" in j:
            t = j["knee"] - j["hip"]; r["hip." + s] = float(np.degrees(np.arctan2(un(t) @ front, -(un(t) @ line)))); r["out." + s] = float(np.degrees(np.arcsin(np.clip(m * (un(t) @ x), -1, 1)))); r["bend." + s] = ang(t, j["ankle"] - j["knee"]); r["thigh." + s] = float(np.degrees(np.arcsin(-un(t)[2]))); r["knee_z." + s] = float(P[M["knee." + s]][:, 2].min()) - ground
            r["shin." + s] = ang(j["knee"] - j["ankle"], (0, 0, 1)); r["foot_z." + s] = float(P[M["foot." + s]][:, 2].min()) - ground; r["toe_z." + s] = float(P[M["toe." + s]][:, 2].min()) - ground; r["@foot." + s] = j["ankle"].tolist(); r["@knee." + s] = j["knee"].tolist(); r["@toe." + s] = P[M["toe." + s]].mean(0).tolist()   # the foot may roll over toes that stay
        if "hand" in j:
            u = j["elbow"] - j["sh"]; r["elbow." + s] = ang(u, j["wrist"] - j["elbow"]); r["arm." + s] = ang(u, -line); r["fore_up." + s] = ang(j["elbow"] - j["wrist"], (0, 0, 1)); r["hand_z." + s] = float(P[M["hand." + s]][:, 2].min()) - ground; r["elbow_z." + s] = float(P[M["elbow." + s]][:, 2].min()) - ground
            r["wrist." + s] = j.get("wrist_off", 0.); r["miss." + s] = j.get("hand_mm", 0.); r["twist." + s] = float(j.get("twist", 0.)); r["@hand." + s] = j["hand"].tolist(); r["@elbow." + s] = j["elbow"].tolist()
            for k in ("arm_trunk", "fore_upper"): r[k + "." + s] = float(BG.small_gap(P, N, *sets[s][k]))
            A = np.where(M["arm." + s])[0][::4]; B = np.where(M["leg.L"] | M["leg.R"])[0]; d = np.linalg.norm(P[A][:, None] - P[B][None], axis=2); i = d.argmin(1); k_ = np.arange(len(A)); h = ((P[A] - P[B[i]]) * N[B[i]]).sum(1); r["arm_leg." + s] = float(np.where((h < 0) & (d[k_, i] < .05), h, d[k_, i]).min())
    if "hip" in J["L"] and "hip" in J["R"]:   # one shin or foot in the other leg, a thigh in the belly
        A = np.where(M["shin.L"] | M["foot.L"])[0][::4]; B = np.where(M["shin.R"] | M["foot.R"])[0]; d = np.linalg.norm(P[A][:, None] - P[B][None], axis=2); i = d.argmin(1); k_ = np.arange(len(A)); h = ((P[A] - P[B[i]]) * N[B[i]]).sum(1); r["legs"] = float(np.where((h < 0) & (d[k_, i] < .05), h, d[k_, i]).min())
    return r


def checks(rows, F_, at, jump, times):
    """F_ = FLOWS[key]; at = {"start": frame, "end": frame, ...}; times = {"up": s, "down": s, ...}"""
    mx = lambda k: max(r[k] for r in rows if k in r); mn = lambda k: min(r[k] for r in rows if k in r); two = lambda k: (round(mn(k), 4), round(mx(k), 4)); C = [("the limits of this clip are written", len(F_), len(F_) > 0), ("nothing of the body under the floor, lowest (m)", mn("low"), mn("low") > F_.get("low", -.004))]
    for p in F_.get("fixed", ()): v = max(float(np.linalg.norm(np.subtract(r["@" + p], rows[0]["@" + p]))) for r in rows); C.append((p + " does not move (m)", v, v < .003))
    for p in F_.get("floor", ()): C.append((p + ": skin on the floor, lowest / highest (m)", two(p), -.005 < mn(p) and mx(p) < .006))
    for s in "LR":
        if "miss." + s in rows[0]:
            C += [(f"hand {s} on its place, worst (mm)", mx("miss." + s), mx("miss." + s) < 2), (f"wrist {s} off straight, most (deg)", mx("wrist." + s), mx("wrist." + s) < F_.get("wrist." + s, F_.get("wrist", 35))), (f"arm {s} pressed into the trunk, deepest (m)", mn("arm_trunk." + s), mn("arm_trunk." + s) > F_.get("press", -.012)),
                  (f"forearm {s} pressed into the upper arm, deepest (m)", mn("fore_upper." + s), mn("fore_upper." + s) > -.030), (f"arm {s} to the legs, nearest (m)", mn("arm_leg." + s), mn("arm_leg." + s) > F_.get("arm_leg", .004)), (f"elbow {s} never past straight nor folded too far (deg)", two("elbow." + s), 1 < mn("elbow." + s) and mx("elbow." + s) < 152)]
            if "twist." + s in rows[0]: C.append((f"forearm {s} turned: palm up / palm down, most (deg)", two("twist." + s), -128 < mn("twist." + s) and mx("twist." + s) < 100))   # a hand turns 80 each way from thumb to the front (AAOS); that is -28 here, and a bent wrist adds up to 45 (28 Dec 2026: bench dip stood on turned-in hands)
        if "bend." + s in rows[0]: C.append((f"knee {s} never past straight nor folded too far (deg)", two("bend." + s), 1 < mn("bend." + s) and mx("bend." + s) < 150))
    if "legs" in rows[0]: C.append(("one lower leg in the other, nearest (m)", mn("legs"), mn("legs") > F_.get("legs", .002)))
    C.append(("head in line with the back, most (deg off)", mx("head_line"), mx("head_line") < F_.get("head", 40)))
    for p, d in F_.get("at", {}).items():
        for k, (a, z) in d.items():
            for q in ([k] if k in rows[0] else [k + "." + s for s in "LR" if k + "." + s in rows[0]]): C.append((f"{p}: {q}", rows[at[p]][q], a <= rows[at[p]][q] <= z))
    for k, (a, z) in F_.get("all", {}).items():
        for q in ([k] if k in rows[0] else [k + "." + s for s in "LR" if k + "." + s in rows[0]]): C.append((f"every frame: {q}", two(q), a <= mn(q) and mx(q) <= z))
    if "over" in F_:   # balance: the middle of mass over the feet (along y) on every frame it stands
        y = [(r["mass"][1] - r["@foot." + F_["over"][0]][1]) for r in rows]; C.append(("middle of mass in front of the ankle, least / most (m)", (round(-max(y), 4), round(-min(y), 4)), F_["over"][1] < -max(y) and -min(y) < F_["over"][2]))
    for k, (a, z) in F_.get("time", {}).items(): C.append((f"time {k} (s)", times[k], a <= times[k] <= z))
    return C + [("no jump: a skin point's step changes from frame to frame at most (m)", jump, jump < F_.get("jump", .012))]
