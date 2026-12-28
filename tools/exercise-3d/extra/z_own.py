"""What our own exercises (r_own.py) need after s_machines.py has put in the benches and machines of the set."""
import copy
from lib import *
from sets import j_arms as J, s_machines as S
from sets.r_own import OWN
own = {e['name']: e for e in OWN}
def after(e, more): old = e['gear']; e['gear'] = lambda g: (old(g), more(g))
# the low cable in front of the preacher bench
after(own['Cable Preacher Curl'], lambda g: J.straight(g, g.tower(1.15, .30, back=1)))
after(own['Single-Arm Cable Preacher Curl'], lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.tower(1.15, .30, x=g.at('shoulderL')[0], back=1)))
for n in ('Single-Arm Cable Preacher Curl', 'Single-Arm Dumbbell Preacher Curl'): m = own[n]['spec']['modes']; f = m['own']; m['own'] = lambda s, f=f: {'uL': f(s)['u']}
S.on_bench(own['Seated Barbell Overhead Extension'], 'bench-75', z=-.25)
# the chest lifts, so the hips carry the body
def hips_carry(e):
    s = e['spec']; P = s['modes']['piece']; hz = s['base']['hip'][2]; near = min(P.spots('back|seat|^pad', 'uphol'), key=lambda q: abs(q['mid'][2] - hz))
    s['modes']['sit'] = S.pads(P, (('pelvis',), near, S.UP, None)) + [('hips', lambda sw, p: V(0, 0, hz), (0, 0, 1))]
for n in ('Decline Oblique Crunch', 'Weighted Decline Crunch'): hips_carry(own[n])
# leg extension with the right leg, the roller goes with that leg only
def one_leg():
    e = copy.copy(next(x for x in ALL if x['name'] == 'Machine Leg Extension')); s = e['spec']; P = S.centred('leg-extension', .255)
    class Right:
        def __init__(self, g): self.g = g
        def at(self, name, i=0): return self.g.at(name[:-1] + 'R', i)
    e.pop('set', None); e.update(id='single-leg-extension', name='Single-Leg Extension', spec={**s, 'base': {**s['base'], 'kbL': 88, 'apL': -5}, 'keys': [dict(kbR=80, apR=-5), dict(kbR=12, apR=-12)]}, gear=lambda g: g.place(P, move=S.shin_drive(P, Right(g), 'move', '^shin roller', .120))); ALL.append(e); OWN.append(e)
one_leg()
