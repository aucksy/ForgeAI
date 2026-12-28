"""python3 pack.py <folder with f0000.png ... and info.json> <out>: one film from the pictures of film.mjs.
<id>.<sex>.mp4 960 px, .webp 480 px with round corners, .poster.webp, .strip.jpg (6 moments, to look at), .report.json"""
import glob, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw
import imageio_ffmpeg

d, out = sys.argv[1:3]
info = json.load(open(os.path.join(d, "info.json"), encoding="utf-8")); name = info["id"] + "." + info["sex"]; base = os.path.join(out, name)
files = sorted(glob.glob(os.path.join(d, "f*.png"))); os.makedirs(out, exist_ok=True)
assert len(files) == info["frames"], (len(files), info["frames"])
load = lambda p: Image.open(p).convert("RGB")
# one crop for all pictures: what is not white in any of them, plus 5 percent of air
low = np.asarray(load(files[0])).min(2)
for p in files[1:]: low = np.minimum(low, np.asarray(load(p)).min(2))
mark = low < 246
ys, xs = np.nonzero(mark); x0, x1, y0, y1 = int(xs.min()), int(xs.max()) + 1, int(ys.min()), int(ys.max()) + 1; H, W = mark.shape
cut = [n for n, v in (("left", x0 <= 0), ("right", x1 >= W), ("top", y0 <= 0), ("bottom", y1 >= H)) if v]
s = round(max(x1 - x0, y1 - y0) * 1.1); ox, oy = round(s / 2 - (x0 + x1) / 2), round(s / 2 - (y0 + y1) / 2)


def card(p):
    g = Image.new("RGB", (s, s), (255, 255, 255)); g.paste(load(p), (ox, oy))
    return g.resize((960, 960), Image.LANCZOS)


big = [card(p) for p in files]; small = [b.resize((480, 480), Image.LANCZOS) for b in big]
f = subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", "960x960", "-r", str(info["fps"]), "-i", "-",
                      "-c:v", "libx264", "-preset", "slow", "-crf", "21", "-pix_fmt", "yuv420p", "-movflags", "+faststart", base + ".mp4"], stdin=subprocess.PIPE)
for b in big: f.stdin.write(b.tobytes())
f.stdin.close(); assert f.wait() == 0
m = Image.new("L", (1920, 1920), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, 1919, 1919), 106, fill=255); m = m.resize((480, 480), Image.LANCZOS)
for i in small: i.putalpha(m)
small[0].save(base + ".webp", save_all=True, append_images=small[1:], duration=round(1000 / info["fps"]), loop=0, quality=80, method=4)
# the list picture is the moment that shows most of the full orange (the main muscle)
lit = [int(((c := np.asarray(b.resize((240, 240))).astype(int))[..., 0] - c[..., 2] > 110).sum()) for b in big]; top = int(np.argmax(lit)); small[top].save(base + ".poster.webp", quality=85, method=6)
if info.get("body"):   # the list picture: the same moment, close to the body, so that the muscle is seen at 120 px
    bx0, by0, bx1, by1 = [v * W for v in info["body"]]; q = min(s, round(max(bx1 - bx0, by1 - by0) * 1.16)); lx, ly = round((bx0 + bx1 - q) / 2), round((by0 + by1 - q) / 2)
    g = Image.new("RGB", (q, q), (255, 255, 255)); g.paste(load(files[top]), (-lx, -ly)); g = g.resize((360, 360), Image.LANCZOS); lit120 = (c := np.asarray(g.resize((120, 120))).astype(int))[..., 0] - c[..., 2] > 110
    g.putalpha(m.resize((360, 360), Image.LANCZOS)); g.save(base + ".list.webp", quality=85, method=6)
else: lit120 = np.zeros(1)
n = len(big); strip = Image.new("RGB", (6 * 320, 320), (255, 255, 255))
for k in range(6): strip.paste(big[k * n // 6].resize((320, 320), Image.LANCZOS), (k * 320, 0))
strip.save(base + ".strip.jpg", quality=88)
a = [np.asarray(b.resize((160, 160)), dtype=np.int16) for b in big]; step = [float(np.abs(a[i] - a[i - 1]).mean()) for i in range(1, n)]
orange = int(((np.asarray(big[top]).astype(int)[..., 0] - np.asarray(big[top]).astype(int)[..., 2]) > 60).sum())
r = {"name": info["name"], "frames": n, "fps": info["fps"], "seconds": round(n / info["fps"], 1), "cut": cut, "seam": round(float(np.abs(a[0] - a[-1]).mean()), 3), "biggest_step": round(max(step), 3),
     "orange_px": orange, "turn": info.get("turn"), "main_seen": info.get("main_seen"), "main_seen_their_view": info.get("main_seen_their_view"), "poster_frame": top, "poster_orange_120": round(lit[top] / 4), "list_orange_120": int(lit120.sum()), "muscles": info["muscles"], "kb": {e: round(os.path.getsize(base + e) / 1024) for e in (".mp4", ".webp", ".poster.webp")}}
json.dump(r, open(base + ".report.json", "w", encoding="utf-8"), indent=1)
print(name, n, "pictures", "cut " + "+".join(cut) if cut else "whole", "seam", r["seam"], "of", r["biggest_step"], "orange", orange, "turn", r["turn"], "main", r["main_seen"], r["kb"])
