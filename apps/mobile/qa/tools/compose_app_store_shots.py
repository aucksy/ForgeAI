"""Compose the 8 App Store iPhone pictures (R-902, 4 Dec 2026) from real iPhone captures.

The layout is the owner's approved Claude Design board (https://claude.ai/artifact/5oTwxCBnW7T6j4GedvDmmx,
approved 4 Dec 2026: "I approve the iphone listing images"), drawn there at a quarter of Apple's 6.9-inch size
(330 x 717) and here at full size (1320 x 2868, x4): a plain warm or cool card, a two-line headline (Space Grotesk
700, dark first line, orange #C9481A second line), one small line under it (Inter 400), and the real app screen in a
thin dark phone frame that runs off the bottom edge. Words exactly as approved; only the screen changes.

The captures come from the iPhone run's trial "ios-store-shots" (.github/workflows/ios.yml, ios-store-*.yaml):
ios-s1-logging.png ... ios-s8-gym.png from the artifact "iphone-screens", iphone-screens-launch/shots/ folder (R-963).

Usage: python compose_app_store_shots.py SHOTS_DIR OUT_DIR [--space-grotesk TTF] [--inter TTF]
Output: OUT_DIR/01-beat-your-last-workout.png ... 08-join-your-gym.png (RGB PNG, no transparency, 1320 x 2868).
"""
import argparse
import os
import sys

from PIL import Image, ImageDraw, ImageFont

W, H = 1320, 2868
S = 4  # the board is drawn at a quarter of this size
INK, ORANGE, MUTED = (0x1B, 0x1F, 0x26), (0xC9, 0x48, 0x1A), (0x4A, 0x50, 0x5A)
WARM, COOL, SCREEN_BG = (0xF7, 0xF3, 0xEE), (0xF1, 0xF2, 0xF4), (0x0E, 0x11, 0x16)

# n, first line, orange line, small line, capture, file name (board order; odd frames warm, even cool)
FRAMES = [
    (1, "Beat your", "previous workout", "Your previous weight and reps on every set.", "ios-s1-logging", "01-beat-your-last-workout"),
    (2, "Know when you", "set a record", "A message the moment you beat your best.", "ios-s2-record", "02-know-when-you-set-a-record"),
    (3, "See your", "strength grow", "A progress chart for every lift.", "ios-s3-chart", "03-see-your-strength-grow"),
    (4, "A new number", "to beat", "Every workout ends with your total.", "ios-s4-finish", "04-a-new-number-to-beat"),
    (5, "See which muscles", "you trained", "A body map of your last 7 days.", "ios-s5-muscles", "05-see-which-muscles-you-trained"),
    (6, "Ready plans, or", "build your own", "Push Pull Legs, Upper Lower and more.", "ios-s6-up-next", "06-ready-plans-or-build-your-own"),
    (7, "Logs with", "no internet", "No signal in the gym? Keep going.", "ios-s7-history", "07-logs-with-no-internet"),
    (8, "Join your gym", "with one scan", "If your gym uses MettleUp.", "ios-s8-gym", "08-join-your-gym-with-one-scan"),
]


def draw_tracked(d, x_center, y, text, font, fill, tracking):
    """Centred text with letter-spacing (the board's letter-spacing: -0.4px at quarter size)."""
    widths = [d.textlength(ch, font=font) for ch in text]
    total = sum(widths) + tracking * (len(text) - 1)
    x = x_center - total / 2
    for ch, w in zip(text, widths):
        d.text((x, y), ch, font=font, fill=fill)
        x += w + tracking
    return total


def compose(shot_path, n, line1, line2, sub, fonts):
    head, small = fonts
    bg = WARM if n % 2 == 1 else COOL
    img = Image.new("RGB", (W, H), bg)
    d = ImageDraw.Draw(img)
    # Text block: padding 40px top, 26px sides (x4); headline 31px, line-height 1.08; sub 14px, 12px below.
    line_h = round(31 * 1.08 * S)
    y = 40 * S
    for text, colour in ((line1, INK), (line2, ORANGE)):
        top = d.textbbox((0, 0), "Hg", font=head)
        glyph_h = top[3] - top[1]
        width = draw_tracked(d, W / 2, y + (line_h - glyph_h) / 2 - top[1], text, head, colour, -0.4 * S)
        if width > W - 2 * 26 * S:
            sys.exit(f"frame {n}: '{text}' is wider than the card ({width:.0f} px)")
        y += line_h
    y += 12 * S
    # The small line wraps at the card's inner width, as the board's text box does, each line centred.
    sub_line_h = round(14 * 1.35 * S)
    lines, cur = [], ""
    for word in sub.split():
        trial = (cur + " " + word).strip()
        if cur and d.textlength(trial, font=small) > W - 2 * 26 * S:
            lines.append(cur)
            cur = word
        else:
            cur = trial
    lines.append(cur)
    ref = d.textbbox((0, 0), "Hg", font=small)
    for line in lines:
        lw = d.textlength(line, font=small)
        d.text(((W - lw) / 2, y + (sub_line_h - (ref[3] - ref[1])) / 2 - ref[1]), line, font=small, fill=MUTED)
        y += sub_line_h
    # Phone: left 34, top 196, 262 x 560, border 7, radius 38 (x4); the screen fills it from the top (cover).
    px, py, pw, ph, bw, r = 34 * S, 196 * S, 262 * S, 560 * S, 7 * S, 38 * S
    d.rounded_rectangle((px, py, px + pw - 1, py + ph - 1), radius=r, fill=INK)
    iw, ih = pw - 2 * bw, ph - 2 * bw
    shot = Image.open(shot_path).convert("RGB")
    scale = max(iw / shot.width, ih / shot.height)
    sw, sh = round(shot.width * scale), round(shot.height * scale)
    shot = shot.resize((sw, sh), Image.LANCZOS)
    left = (sw - iw) // 2  # object-position: top (centred across)
    shot = shot.crop((left, 0, left + iw, ih))
    screen = Image.new("RGB", (iw, ih), SCREEN_BG)
    screen.paste(shot, (0, 0))
    mask = Image.new("L", (iw, ih), 0)
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, iw - 1, ih - 1), radius=r - bw, fill=255)
    img.paste(screen, (px + bw, py + bw), mask)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("shots")
    ap.add_argument("out")
    ap.add_argument("--space-grotesk", default=os.path.join("node_modules", "@expo-google-fonts", "space-grotesk",
                                                             "700Bold", "SpaceGrotesk_700Bold.ttf"))
    ap.add_argument("--inter", default=r"C:\Windows\Fonts\Inter-Regular.ttf")
    a = ap.parse_args()
    for f in (a.space_grotesk, a.inter):
        if not os.path.isfile(f):
            sys.exit(f"font not found: {f}")
    fonts = (ImageFont.truetype(a.space_grotesk, 31 * S), ImageFont.truetype(a.inter, 14 * S))
    os.makedirs(a.out, exist_ok=True)
    missing = [c for _, _, _, _, c, _ in FRAMES if not os.path.isfile(os.path.join(a.shots, c + ".png"))]
    if missing:
        sys.exit("missing captures: " + ", ".join(missing))
    for n, l1, l2, sub, cap, name in FRAMES:
        img = compose(os.path.join(a.shots, cap + ".png"), n, l1, l2, sub, fonts)
        assert img.size == (W, H) and img.mode == "RGB"
        path = os.path.join(a.out, name + ".png")
        img.save(path, "PNG", optimize=True)
        print(f"{path}  {img.size[0]}x{img.size[1]} {img.mode} {os.path.getsize(path) // 1024} KB")


if __name__ == "__main__":
    main()
