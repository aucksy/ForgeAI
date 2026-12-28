"""Repairs of the set itself, made in the cloud copy before our own exercises are built. python3 fix_set.py <motions folder>"""
import sys
from pathlib import Path


def fix(M):
    """Calf raises on a block: the ball of the foot stays where it stands. The set turned the foot about a point at the height of the ankle (or the heel), so the ball slid 6 cm back, over the edge."""
    p = Path(M) / 'flow.py'; t = p.read_text(encoding='utf8'); full = "V(0, 0, b.ball[2]) - b.p['ankle%s] * V(0, 1, 1)"
    for old, new in (("c[key] = (a[1], ball)", "ball = F @ (" + full % "' + k" + ") if self.g.get('ball') else ball; c[key] = (a[1], ball)"),
                     ("base = Yw @ (V(x, 0, b.p['ankleR'][2] + g('fz', k) * S))\n                turnf", "base = Yw @ (V(x, 0, b.p['ankleR'][2] + g('fz', k) * S)); flat = " + full % "R'" + " if self.g.get('ball') else flat\n                turnf")):
        assert t.count(old) == 1, old; t = t.replace(old, new)
    p.write_text(t, encoding='utf8')


if __name__ == '__main__': fix(sys.argv[1])
