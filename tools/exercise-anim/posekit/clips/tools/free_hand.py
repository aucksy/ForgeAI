"""free_hand.py: one open hand in a clip whose other hand holds a bar (hand="bar"): flat("R", p, n, f, curl) = the palm at p, looking along n, the fingers along f and bent by curl (degrees at the three joints), all in the room, left-hand values (29 Dec 2026).
Gives the pose fields and the finger bones: q, bones = flat(..); dict(.., **q, bones={..., **bones})."""
import json, math, numpy as np
GF = json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/closedhand.json"))   # the fingers side by side
def flat(s, p, n, f, curl=(0, 0, 0)):
    un = lambda v: np.array(v, float) / np.linalg.norm(v); n0 = un(GF["n"]); y0 = un(np.array([0, 1., 0]) - n0 * n0[1]); z0 = np.cross(n0, y0); N = un(n); F = un(f); F = un(F - N * (N @ F))
    M = np.stack([N, F, np.cross(N, F)], 1) @ np.stack([n0, y0, z0], 1).T; c = np.array([.03422, .10568, .00125]); h = np.array(p, float) + M @ (c - np.array(GF["c"]))
    return {"hand" + s: h.tolist(), "handle" + s: (M @ np.array([-.06744, .29604, .95279])).tolist(), "fist_aim" + s: (-un(M @ c)).tolist()}, {f"finger{k}-{j}.{s}": ([x[0] + (0 if k == "1" else curl[j - 1]), *x[1:]] if isinstance(x, list) else [x + (0 if k == "1" else curl[j - 1]), 0, 0]) for k, v in GF["angles"].items() for j, x in enumerate(v, 1)}
