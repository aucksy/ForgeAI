# Body-part tile art from the app's own body map (tracker/catalog/bodyMapPaths.ts, react-native-body-highlighter, MIT).
# The picked part's muscles fill with the gym's accent colour; the rest of the body stays in the map's quiet greys.
import os, re

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "..", "..", "apps", "mobile", "src", "tracker", "catalog", "bodyMapPaths.ts")
_t = open(SRC, encoding='utf-8').read()


def _view(name):
    i = _t.index(f'export const {name}: BodyView')
    j = _t.find('export const', i + 10)
    blk = _t[i:j if j > 0 else None]
    vb = [float(v) for v in re.search(r'viewBox: \{ x: ([-\d.]+), y: ([-\d.]+), width: ([\d.]+), height: ([\d.]+)', blk).groups()]
    outline = re.search(r'outline: "([^"]+)"', blk).group(1)
    parts = re.findall(r'\{ region: "([a-z_]+)", d: "([^"]+)" \}', blk)
    return {'vb': vb, 'outline': outline, 'parts': parts}


VIEWS = {('male', 'front'): _view('BODY_FRONT'), ('male', 'back'): _view('BODY_BACK'),
         ('female', 'front'): _view('BODY_FEMALE_FRONT'), ('female', 'back'): _view('BODY_FEMALE_BACK')}

# Which side of the body, which muscles light up, and the square crop (fractions of the view: x, y, size).
PART_ART = {
    'Chest':     ('front', {'chest'}, (0.17, 0.10, 0.66)),
    'Back':      ('back', {'lats', 'upper_back', 'traps', 'lower_back'}, (0.13, 0.09, 0.74)),
    'Shoulders': ('front', {'front_delts'}, (0.17, 0.10, 0.66)),
    'Arms':      ('front', {'biceps', 'triceps', 'forearms'}, (0.04, 0.13, 0.92)),
    'Legs':      ('front', {'quads', 'adductors', 'calves'}, (0.16, 0.42, 0.68)),
    'Core':      ('front', {'abs', 'obliques'}, (0.19, 0.17, 0.62)),
}

BODY = '#232836'      # a touch lighter than MAP_BODY so the figure reads on a card
IDLE = '#323A4E'      # a touch lighter than MAP_IDLE
LINE = 'rgba(255,255,255,0.16)'   # borderStrong (dark)


def art(part, accent, size, figure='male', dim=False):
    side, lit, (fx, fy, fs) = PART_ART[part]
    v = VIEWS[(figure, side)]
    x0, y0, w, h = v['vb']
    cx, cy, cs = x0 + fx * w, y0 + fy * h, fs * w
    gid = f'g{abs(hash((part, accent, figure, size))) % 10**8}'
    out = [f'<svg width="{size}" height="{size}" viewBox="{cx:.1f} {cy:.1f} {cs:.1f} {cs:.1f}" aria-hidden="true" style="display:block">'
           f'<defs><linearGradient id="{gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{accent}" stop-opacity="1"/>'
           f'<stop offset="1" stop-color="{accent}" stop-opacity="0.78"/></linearGradient></defs>']
    out.append(f'<path d="{v["outline"]}" fill="{BODY}"/>')
    glow = []
    for region, d in v['parts']:
        if region == 'body':
            out.append(f'<path d="{d}" fill="{BODY}"/>')
        elif region in lit and not dim:
            glow.append(d)
            out.append(f'<path d="{d}" fill="url(#{gid})"/>')
        else:
            out.append(f'<path d="{d}" fill="{IDLE}"/>')
    # a soft rim of light round the lit muscles (a wide, faint stroke: react-native-svg draws it too)
    for d in glow:
        out.insert(2, f'<path d="{d}" fill="none" stroke="{accent}" stroke-opacity="0.28" stroke-width="{cs / 40:.1f}" stroke-linejoin="round"/>')
    out.append(f'<path d="{v["outline"]}" fill="none" stroke="{LINE}" stroke-width="{cs / 160:.2f}"/>')
    out.append('</svg>')
    return ''.join(out)


if __name__ == '__main__':
    import sys
    cells = []
    for figure in ('male', 'female'):
        for accent, label in (('#FF7A3B', 'MettleUp ember'), ('#4C8DFF', 'a blue gym'), ('#2BC48A', 'a green gym')):
            row = ''.join(f'<div style="width:120px;height:132px;border-radius:18px;background:#10131C;border:1px solid rgba(255,255,255,0.12);'
                          f'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px">{art(p, accent, 84, figure)}'
                          f'<span style="font:700 14px Sora,sans-serif;color:#F4F5F7">{p}</span></div>' for p in PART_ART)
            cells.append(f'<div style="font:600 14px Manrope,sans-serif;color:#C9CCD3;margin:14px 0 8px">{figure}, {label}</div><div style="display:flex;gap:10px">{row}</div>')
    doc = ('<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Manrope:wght@600&family=Sora:wght@700&display=swap" rel="stylesheet">'
           '<style>body{margin:0;background:#07080C;padding:10px 24px;width:820px}</style></head><body>' + ''.join(cells) + '</body></html>')
    open(sys.argv[1], 'w', encoding='utf-8').write(doc)
