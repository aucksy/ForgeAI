"""Pack rendered frames into app files. Plain Python (Pillow + imageio-ffmpeg), no Blender.

python encode.py <key> [version]
Writes to out/<key>/:
  <key>.v<N>.webp         animated WebP loop, 480 px (in-app player: expo-image)
  <key>.v<N>.mp4          H.264 loop, 640 px (full-screen / share)
  <key>.v<N>.poster.webp  still for lists (the top of the rep)
  <key>.v<N>.sheet.png    QA contact sheet
Older versions of the same key are deleted (only the latest is kept).
"""
import sys, os, glob, json, subprocess, re
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "out")


def compose_drawn(ims, side=768):
    """Every RGBA frame on the same card as the start / end pictures (export_pictures.py look D). The crop and the floor
    ellipse come from all frames together, so nothing in the background moves."""
    sys.path.insert(0, os.path.dirname(HERE))
    import export_pictures as X
    al = [np.asarray(im, float)[..., 3] / 255 for im in ims]
    x0, y0, x1, y1 = X.union_box(al)
    box = (x0, y0, x1, y1 + 0.03 * max(x1 - x0, y1 - y0))
    every = Image.fromarray((np.maximum.reduce(al) * 255).astype(np.uint8))
    s = max(box[2] - box[0], box[3] - box[1]) * (1 + 2 * X.LOOKS["D"]["pad"]); cx, cy = (box[0] + box[2]) / 2, (box[1] + box[3]) / 2

    def crop(im):
        big = Image.new(im.mode, (int(s) + 2, int(s) + 2), 0)
        big.paste(im, (int(round(s / 2 - cx)), int(round(s / 2 - cy))))
        return big.resize((side, side), Image.LANCZOS)
    card = X.floor_ellipse(X.background("D", "dark", side), np.asarray(crop(every), float) / 255, X._rgb(X.LOOKS["D"]["dark"]["floor"]))
    out = []
    for im in ims:
        a = np.asarray(crop(im), float) / 255
        bg = X.edge_halo(card, a[..., 3])
        out.append(Image.fromarray((np.clip(bg * (1 - a[..., 3:]) + a[..., :3] * a[..., 3:], 0, 1) * 255).astype(np.uint8)))
    return out


WHITE = {"card": 960, "pad": 0.05, "radius": 0.055}   # muscle look: card size in points, air, corner


CUT = []


def compose_white(ims):
    """Every RGBA frame on one plain white square (24 Dec 2026, the "muscle" look), one crop for all frames so nothing
    but the athlete and the lever moves. The round corners come later: see-through in the WebP and the poster; the MP4 stays a plain white square."""
    al = np.maximum.reduce([np.asarray(im)[..., 3] for im in ims]) > 10
    ys, xs = np.nonzero(al); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    CUT[:] = [n for n, v in (("left", x0 <= 0), ("right", x1 >= al.shape[1]), ("top", y0 <= 0), ("bottom", y1 >= al.shape[0])) if v]   # the drawing reaches the last line of the picture: something is cut off
    s = int(round(max(x1 - x0, y1 - y0) * (1 + 2 * WHITE["pad"]))); ox, oy = int(round(s / 2 - (x0 + x1) / 2)), int(round(s / 2 - (y0 + y1) / 2))
    out = []
    for im in ims:
        g = Image.new("RGB", (s, s), (255, 255, 255)); g.paste(im, (ox, oy), im)
        out.append(g.resize((WHITE["card"],) * 2, Image.LANCZOS))
    return out


def corners(side):
    """the card's mask with smooth round corners"""
    from PIL import ImageDraw
    m = Image.new("L", (side * 4, side * 4), 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, side * 4 - 1, side * 4 - 1), int(WHITE["radius"] * side * 4), fill=255)
    return m.resize((side, side), Image.LANCZOS)


def main():
    key = sys.argv[1]
    ver = sys.argv[2] if len(sys.argv) > 2 else "1"
    d = os.path.join(OUT, key)
    frames = sorted(glob.glob(os.path.join(d, "frames", "f*.png")))
    meta = json.load(open(os.path.join(d, "frames", "meta.json")))
    assert len(frames) == meta["frames"], f"{len(frames)} frames on disk, expected {meta['frames']}"
    fps = meta["fps"]
    for old in glob.glob(os.path.join(d, f"{key}.v*.*")):
        if not re.search(rf"\.v{re.escape(ver)}\.", os.path.basename(old)):
            os.remove(old)
    base = os.path.join(d, f"{key}.v{ver}")

    ims = [Image.open(p) for p in frames]
    white = json.load(open(os.path.join(os.path.dirname(HERE), "specs", key + ".json"), encoding="utf-8")).get("style") == "muscle"
    if white:   # coloured-muscle look: a white card
        ims = compose_white(ims); src = os.path.join(d, "flat"); os.makedirs(src, exist_ok=True)
        for i, im in enumerate(ims):   # the MP4 is a plain white square: in the app it stands on a white card
            im.save(os.path.join(src, f"f{i:04d}.png"))
    elif ims[0].mode == "RGBA":   # drawn look: lay every frame on the app's card with ONE crop and ONE floor ellipse
        ims = compose_drawn(ims)
        flat = os.path.join(d, "flat"); os.makedirs(flat, exist_ok=True)
        for i, im in enumerate(ims):
            im.save(os.path.join(flat, f"f{i:04d}.png"))
        src = flat
    else:
        ims = [im.convert("RGB") for im in ims]; src = os.path.join(d, "frames")
    small = [im.resize((480, 480), Image.LANCZOS) for im in ims]
    if white:
        m = corners(480)
        for im in small:
            im.putalpha(m)
    small[0].save(base + ".webp", save_all=True, append_images=small[1:], duration=round(1000 / fps),
                  loop=0, quality=80, method=6, lossless=False)

    sz = 960 if white else 640
    ff = __import__("imageio_ffmpeg").get_ffmpeg_exe()
    subprocess.run([ff, "-y", "-loglevel", "error", "-framerate", str(fps), "-i", os.path.join(src, "f%04d.png"),
                    "-vf", f"scale={sz}:{sz}:flags=lanczos,format=yuv420p", "-c:v", "libx264", "-preset", "slow",
                    "-crf", "21", "-tune", "animation", "-movflags", "+faststart", base + ".mp4"], check=True)

    # poster = the top of the rep (make_clip writes it into meta.json); fallback: the frame with the most highlight
    def red_px(im):
        a = np.asarray(im.resize((160, 160))).astype(int)
        return int(((a[:, :, 0] - a[:, :, 2]) > 70).sum())
    best = meta.get("poster")
    if best is None:
        best = max(range(len(small)), key=lambda i: red_px(small[i]))
    small[best].save(base + ".poster.webp", quality=85, method=6)

    # QA: loop seam = difference between the last and first frame vs a normal frame step
    arr = [np.asarray(im.resize((160, 160))).astype(np.float32) for im in ims]
    steps = [np.abs(arr[i + 1] - arr[i]).mean() for i in range(len(arr) - 1)]
    seam = float(np.abs(arr[0] - arr[-1]).mean())
    sheet_idx = np.linspace(0, len(ims) - 1, 8).astype(int)
    tiles = [ims[i].resize((240, 240)) for i in sheet_idx]
    sheet = Image.new("RGB", (240 * 4, 240 * 2), "white")
    for j, t in enumerate(tiles):
        sheet.paste(t, ((j % 4) * 240, (j // 4) * 240))
    if white:   # bigger sheet: 12 frames over the loop, then first, last and their difference (x8)
        q = 480; idx = np.linspace(0, len(ims) - 1, 12).astype(int); sheet = Image.new("RGB", (q * 4, q * 4), "white")
        df = np.abs(np.asarray(ims[0], float) - np.asarray(ims[-1], float)).max(2); print("first to last frame, biggest point difference (0-255):", df.max())
        for j, t in enumerate([ims[i] for i in idx] + [ims[0], ims[-1], Image.fromarray((255 - np.clip(df * 8, 0, 255)).astype(np.uint8)).convert("RGB")]):
            sheet.paste(t.resize((q, q), Image.LANCZOS), ((j % 4) * q, (j // 4) * q))
    sheet.save(base + ".sheet.png")

    rep = {"key": key, "version": ver, "frames": len(ims), "fps": fps, "seconds": round(len(ims) / fps, 2),
           "webp_kb": round(os.path.getsize(base + ".webp") / 1024), "mp4_kb": round(os.path.getsize(base + ".mp4") / 1024),
           "poster_kb": round(os.path.getsize(base + ".poster.webp") / 1024), "poster_frame": best,
           "loop_seam": round(seam, 2), "median_step": round(float(np.median(steps)), 2), "max_step": round(float(max(steps)), 2)}
    rep["seamless"] = rep["loop_seam"] <= 1.5 * rep["max_step"]
    if white:
        rep["cut"] = CUT[:]
        print("CUT OFF at the edge of the picture:", ", ".join(CUT)) if CUT else None
    json.dump(rep, open(base + ".report.json", "w"), indent=1)
    print(json.dumps(rep))


if __name__ == "__main__":
    main()
