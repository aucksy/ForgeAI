"""dots.py <png>...: finds tiny lone dark spots (24 Dec 2026: the first clip had some on the shorts and the elbow).
A spot = a small dark island with only lighter picture round it: 2 to 60 points at 768 px, not a long line."""
import os, sys, numpy as np, cv2
bad = 0
for p in [q for q in sys.argv[1:] if os.path.isfile(q)]:
    im = cv2.imread(p, cv2.IMREAD_UNCHANGED).astype(float); k = im.shape[0] / 768
    a = im[..., 3:] / 255 if im.shape[2] == 4 else 1.0
    g = (im[..., :3] * a + 255 * (1 - a)).max(2); dark = (g < 75).astype(np.uint8)
    n, lab, st, ce = cv2.connectedComponentsWithStats(dark, connectivity=8); hits = []
    for i in range(1, n):
        x, y, w, h, area = st[i]
        if 2 * k * k <= area <= 60 * k * k and max(w, h) < 11 * k:
            r = g[max(0, y - 3):y + h + 3, max(0, x - 3):x + w + 3]
            sp = np.zeros(r.shape, np.uint8); y0, x0 = max(0, y - 3), max(0, x - 3); sp[lab[y0:y0 + r.shape[0], x0:x0 + r.shape[1]] == i] = 1
            ring = r[(cv2.dilate(sp, np.ones((7, 7), np.uint8)) - cv2.dilate(sp, np.ones((3, 3), np.uint8))) > 0]   # clean all round = a lone spot; a piece of a line goes on into this ring
            if len(ring) and np.median(r) - g[lab == i].mean() > 25 and ring.min() > 110:
                hits.append((int(ce[i][0]), int(ce[i][1]), int(area)))
    bad += len(hits); print("DOTS", p.split("/")[-1], len(hits), hits[:12])
print("CHECK", "PASS" if not bad else "FAIL", "tiny black dots =", bad)
