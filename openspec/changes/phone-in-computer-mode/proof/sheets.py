"""Contact sheets of the pictures, 8 on a sheet, each with its name, so that every picture can be read."""
import glob, os, sys
from PIL import Image, ImageDraw
out = sys.argv[1]
files = sorted(f for f in glob.glob(out + "/*.png") if not os.path.basename(f).startswith("sheet"))
os.makedirs(out + "/sheets", exist_ok=True)
for i in range(0, len(files), 8):
    part = files[i:i + 8]
    s = Image.new("RGB", (4 * 380, 2 * 850), "white")
    d = ImageDraw.Draw(s)
    for k, f in enumerate(part):
        x, y = (k % 4) * 380, (k // 4) * 850
        d.text((x + 6, y + 4), os.path.basename(f)[:-4], fill="black")
        try:
            im = Image.open(f).convert("RGB")
            im.thumbnail((370, 820))
            s.paste(im, (x + 5, y + 22))
        except Exception as e:
            d.text((x + 6, y + 40), "bad picture " + str(e)[:40], fill="red")
    s.save(f"{out}/sheets/sheet-{i // 8:02d}.jpg", quality=80)
print(len(files), "pictures")
