"""python3 still.py <folder with s0.png and s1.png> <out> <name>: start and end picture with a clear background, one square for both.
<name>.start.webp, <name>.end.webp, 768 px. The app size and the card colour come from exercise-anim/export_pictures.py."""
import os, sys
import numpy as np
from PIL import Image
d, out, name = sys.argv[1:4]; os.makedirs(out, exist_ok=True); P = [Image.open(os.path.join(d, f"s{n}.png")).convert("RGBA") for n in (0, 1)]
ys, xs = np.nonzero(np.maximum(*[np.asarray(p)[..., 3] for p in P]) > 12); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1; s = round(max(x1 - x0, y1 - y0) * 1.06)
for p, n in zip(P, ("start", "end")):
    g = Image.new("RGBA", (s, s), (0, 0, 0, 0)); g.paste(p, (round(s / 2 - (x0 + x1) / 2), round(s / 2 - (y0 + y1) / 2))); g.resize((768, 768), Image.LANCZOS).save(os.path.join(out, f"{name}.{n}.webp"), quality=88, method=6)
print(name, "stills", [round(os.path.getsize(os.path.join(out, f"{name}.{n}.webp")) / 1024) for n in ("start", "end")], "KB")
