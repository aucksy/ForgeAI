"""Exercises of our app that the 3D set does not have (F598), written with the functions of the set. The name sorts before s_machines.py, so its benches and Smith machine are used here too."""
import copy
import numpy as np
from lib import *
from flow import skin_part
from gear import FRAME, STEEL, PAD, DARK, RUBBER, WOOD, BLUE
from sets import a_squat as A, b_lunge as B, c_legs as CL, d_hinge as D, e_glutes as E, f_bench as F, g_push as P, h_press as H, i_raise as R, j_arms as J, k_rows as K, l_pulls as L, m_core as M, n_power as N, r_cardio as W
smith, bench_seat, SIDES_ = A.smith, R.bench_seat, A.SIDES_; U, c, two_ = J.U, J.c, J.two_; IN = (-1, 0, 0); SW = R.SW; BI = 'bi fa.5'; HM = 'bi.9 fa.8'; FIRST = len(ALL)
HELD['plate-small'] = G('plate', np.eye(3) * .6)      # 27 cm, about 5 kg
ARMS = {'u', 'el', 'eb', 'tw', 'wr', 'h', 'th', 'sh'}
left = lambda k: {(n + 'L' if n in ARMS else n): v for n, v in k.items()}
def one_side(src, name, m=None, rest=H.REST, **kw):
    """The exercise src with the left hand only."""
    e = copy.copy(next(x for x in ALL if x['name'] == src)); s = e['spec']; mo = dict(s['modes']); a = mo.pop('arm', 'fk'); e.pop('set', None)
    e.update(id=slug(name), name=name, held='L' if e['held'] else None, spec={**s, 'base': {**left(s['base']), **rest}, 'keys': [left(k) for k in s['keys']], 'modes': {**mo, 'arm': 'fk', 'armL': a}})
    if m: e['muscles'] = muscles(m)
    e.update(kw); ALL.append(e)
def belt(g, up=.05, n=14):
    """A belt around the hips. Returns its place in front, left or right."""
    R = g.M[0][0][:, :3]; q = (skin_part(g.b, ('pelvis', 'chest', 'thigh'), 1).pose(g.M[0]) - g.at('hips')) @ R; q = q[abs(q[:, 1] - up) < .02]; z0 = (q[:, 2].min() + q[:, 2].max()) / 2; a = np.degrees(np.arctan2(q[:, 0], q[:, 2] - z0)); r = np.hypot(q[:, 0], q[:, 2] - z0)
    at = lambda d: (lambda w: V(np.sin(np.radians(d)) * w, up, z0 + np.cos(np.radians(d)) * w))(r[abs((a - d + 180) % 360 - 180) < 11].max() + .007); on = lambda p: (lambda i: g.at('hips', i) + g.M[i][0][:, :3] @ p); P_ = [at(360 * k / n) for k in range(n)]
    for y in (-.018, -.006, .006, .018): [g.move(0, .013, .013, DARK, on(P_[k] + V(0, y, 0)), on(P_[(k + 1) % n] + V(0, y, 0))) for k in range(n)]
    return lambda s: on(at(s * 34))
def hung_plate(g):
    f = belt(g); d = lambda i: g.at('hips', i) + g.M[i][0][:, :3] @ V(0, .02, .13) + V(0, -.42, .11); [g.move(0, .014, .014, STEEL, f(s), d) for s in (-1, 1)]; g.move(0, .34, .34, RUBBER, lambda i: d(i) + V(0, -.12, -.02), lambda i: d(i) + V(0, -.12, .025))
def bell(g):
    """A kettlebell in the left hand: it hangs in the line of a low arm and lies on the back of a high forearm."""
    def at(i):
        R = g.M[i][g.J.index('gripL')][:, :3]; f = unit(g.grip('L', i) - g.at('elbowL', i)); t = np.clip((f[1] + .35) / .9, 0, 1); t = t * t * (3 - 2 * t); o = unit((1 - t) * f + t * (R @ unit(V(0, -.55, -1)))); a = R @ X; a = unit(a - o * (a @ o)); return np.stack([a, -o, np.cross(a, -o)], 1), g.grip('L', i)
    g.carry('kettlebell-down', at)
def low_cross(y=.18, x=1.12, dz=0.):
    def g_(g):
        z = g.at('shoulderR')[2] + dz
        for s, k in ((-1, 'R'), (1, 'L')): p = g.side_tower(s * x, y, z); g.cable(p, g.d_handle(k, p))
    return g_
def tower1(z, y, x=-.2, back=1, at=None): return lambda g: (lambda p: at(g, p) if at else g.cable(p, g.d_handle('L', p)))(g.tower(z, y, x=x, back=back))
rope1 = J.sr
# --- chest
F.db_press('Dumbbell Squeeze Press', 'ch tr.7 fd.5', th=(0, 1, 0), keys=[dict(h=(-.115, -.02, .63), el=(.7, -1, -.1)), dict(h=(-.115, -.14, .235), el=(.75, -1, -.35))])
F.db_press('Incline Neutral-Grip Dumbbell Press', F.INC, 30, th=F.NEU, low=(.11, -.16, .11), el=(.38, -1, -.55))
ex('Incline Machine Fly', 'ch fd.7', [dict(u=(1, -.02, -.04)), dict(u=(.08, -.02, 1))], 3.4, REP, {**H.SIT, 'lean': -30, 'el': (0, -1, -.5), 'eb': 24, 'tw': 40}, af='c', root='fix', rig='grip', gear=H.pec, camera=(.8, .3, 1))
F.fly('Incline Cable Fly', 'ch fd.7 bi.25', 30, prop=None, held=None, rig='grip', gear=F.cables())
ex('Svend Press', 'ch fd.6 tr.4', [dict(h=(-.135, -.12, .24)), dict(h=(-.135, -.08, .58))], 3.4, REP, {**SW, 'th': (0, 1, 0), 'el': (1, -.7, -.2)}, prop='plate-side', arm='ik', af='c', rig='palm')
def back_plate(g):
    j = g.J.index('chest'); M0 = g.M[0]; q = (skin_part(g.b, ('chest',), 1).pose(M0) - g.at('waist')) @ M0[1][:, :3]; m = (abs(q[:, 0]) < .13) & (q[:, 1] > .16) & (q[:, 1] < .44); z = np.sort(q[m, 2])[6] - .024
    g.carry('plate-front', lambda i: (g.M[i][1][:, :3], g.at('waist', i) + g.M[i][1][:, :3] @ V(0, .30, z)))
P.pushup('Weighted Push-Up', P.PU, gear=back_plate); P.pushup('Close-Grip Push-Up', 'tr ch.8 fd.6 co.4', wide=.15, el=(.35, .1, -1), low=.22)
def blocks(g): [g.box([s * .27 * g.S, .06 * g.S, .03], [.22, .12 * g.S, .30], WOOD, .012) for s in (-1, 1)]
P.pushup('Deficit Push-Up', P.PU, hy=.12, low=.13, gear=blocks)
(sa, sb), sbase = P.pushup('Spiderman Push-Up', 'ch ob.6 tr.7 fd.6 co.6'); ALL.pop(); KNEE = lambda k: {f'hf{k}': 92, f'ha{k}': 52, f'hr{k}': 40, f'kb{k}': 98, f'ap{k}': 20}
ex('Spiderman Push-Up', 'ch ob.6 tr.7 fd.6 co.6', [sa, {**sb, **KNEE('L')}, {**sb, **KNEE('R')}], 6.0, ALT, sbase, root='pin', at='tipR', leg='fk', arm='flat', camera=(1, .3, .5)); ALL[-1]['spec']['modes']['at'] = 'tips'
ex('Hindu Push-Up', 'ch fd.8 tr.8 co.5', [dict(lean=132, hip=(0, .858, -.43), nod=-14), dict(lean=108, hip=(0, .46, -.40), nod=-20), dict(lean=91, hip=(0, .235, -.155), nod=-14), dict(lean=42, bend=-22, hip=(0, .21, -.22), nod=-20)], 4.6, [0, .22, .36, .56], {'h': (.23, 0, .085), 'el': (.6, .3, -.8), 'fw': .06, 'fo': 2, 'fp': 62, 'fz': -1.0, 'kn': (.05, -.2, 1)}, root='fix', arm='flat', flow=True, camera=(1, .25, .4))
def wall_front(g): z = g.skin('foot')[:, 2].max() + .004; g.box([0, 1.1, z + .03], [1.3, 2.2, .06], 0xDDE3E6, .01)
ex('Handstand Push-Up', 'fd sd tr.8 tp.5 co.4', [dict(lean=184, hip=(0, 1.02, .03)), dict(lean=182, hip=(0, .86, .07))], 3.6, LOWER, {'h': (.24, 0, 0), 'el': (.7, 0, -.7), 'hf': 0, 'kb': 3, 'ha': 2, 'ap': 34, 'nod': -14}, root='fix', leg='fk', arm='flat', gear=wall_front, camera=(.5, .2, -1))
def plyo_clap():
    a, back, Z = P.plank(0, arm=.50); a2, _, _ = P.plank(0, 0, .20, share=.3); af, _, _ = P.plank(.17, 0, .462); up = lambda x: dict(lean=90 - af, ap=af - 24, h=(x, .17, .02), hy=0); t = dict(lean=90 - a - .5, ap=a - 24)
    ex('Clap Push-Up', 'ch tr.9 fd.8 co.5', [dict(lean=90 - a, ap=a - 24), dict(lean=90 - a2, ap=a2 - 24), t, up(.045), t], 2.6, [0, .36, .55, .675, .80], {'h': (.27, 0, 0), 'el': (.75, .1, -.75), 'pin': (0, 0, -back - Z), 'kb': 3, 'ha': 2.5, 'nod': -10}, root='pin', at='tips', leg='fk', arm='flat', flow=True, camera=(1, .25, .45))
plyo_clap()
def dip_pad(g):
    P.bars(g); k = lambda i: (g.at('kneeL', i) + g.at('kneeR', i)) / 2 + V(0, -.075, -.10); g.move(1, .36, .28, PAD, lambda i: k(i) + V(0, -.07, 0), k); g.move(1, .06, .06, FRAME, lambda i: k(i) + V(0, -.10, 0), lambda i: V(0, k(i)[1] - .10, -.70)); g.beam([0, 0, -.72], [0, 1.9, -.72], .08); g.tower(-.80, .5, height=1.9)
def dip_weight(g): hung_plate(g); P.bars(g)
DIPS = [dict(hip=(0, 1.295, -.005), lean=4), dict(hip=(0, 1.02, -.17), lean=30, hf=2, nod=-6)]
ex('Assisted Dip', 'ch tr.9 fd.6', DIPS, 3.2, LOWER, {**P.DIP, 'kb': 88, 'ap': 50}, **{**P.DK, 'gear': dip_pad}); ex('Weighted Dip', 'ch tr.9 fd.6', DIPS, 3.2, LOWER, P.DIP, **{**P.DK, 'gear': dip_weight})
ex('Triceps Dip', 'tr ch.6 fd.5', [dict(hip=(0, 1.295, -.005), lean=2), dict(hip=(0, 1.025, -.055), lean=8, nod=-2)], 3.2, LOWER, {**P.DIP, 'h': (.255, 1.20, 0), 'el': (.15, .1, -1)}, **{**P.DK, 'camera': (1, .22, -.5)})   # upright, elbows close: not the chest dip of the set
# --- shoulders
H.push('Push Press', [H.OHP[0], {**H.OHP[0], 'drop': .075, 'lean': 2}, H.OHP[1]], 'bar', arm='bar', barf='front2', base=dict(gw=.152))
Y0, Y1 = dict(u=(.02, -1, .22), el=(.6, 0, -1), eb=12, tw=92), dict(u=(.42, .92, .12), el=(1, .3, -.3), eb=8, tw=92)
ex('Cable Y-Raise', 'sd tp.8 rd.4 fd.4', [Y0, Y1], 3.4, REP, SW, rig='overhead', gear=low_cross(dz=.35), camera=(.5, .24, 1))
R.raise_('Cable Lateral Raise', a=dict(u=(-.02, -1, .22), el=(.6, 0, -1), eb=12, tw=92), b=R.LB, prop=None, gear=low_cross(dz=.12), camera=(.5, .24, 1))
one_side('Dumbbell Lateral Raise', 'Single-Arm Dumbbell Lateral Raise'); one_side('Cable Front Raise', 'Single-Arm Cable Front Raise', gear=tower1(-.55, .16, back=-1), camera=(-1, .24, .7))
ex('Smith Machine Upright Row', R.UM, [dict(bar=(-.60, .13), el=(1, .2, -.3)), dict(bar=(-.09, .17), el=(1, .8, -.1))], 3.2, REP, {**SW, 'gw': .115, 'th': IN}, prop='bar-light', arm='bar', barf='sh', rig='grip', zpin='hands', root='high', gear=smith)
ex('Single-Arm Cable Reverse Fly', R.RM, [dict(uL=(-.42, .02, 1), elL=(1, -.4, 0), ebL=12, twL=20), dict(uL=(1, -.02, -.05), elL=(0, -.6, -1), ebL=16, twL=40)], 3.4, REP, {**SW, 'lean': 4, 'uR': HIPS['u'], 'elR': HIPS['el'], 'ebR': 92, 'twR': 120}, rig='grip', gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.side_tower(1.12, 1.45, g.at('shoulderR')[2] + .42)), camera=(-.5, .26, 1))
ex('Bent-Over Cable Rear Delt Raise', R.RM, R.REAR, 3.4, REP, {**SW, 'lean': 74, 'drop': .055}, af='c', rig='grip', camera=(.35, .5, -1)); two = ALL[-1]
one_side(two['name'], two['name'], rest=dict(uR=(.22, -.42, 1), elR=(1, 0, .3), ebR=22, twR=90), gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.side_tower(1.12, .18, g.at('shoulderR')[2]))); ALL.remove(two)
ex('Seated Cable Rear Delt Fly', R.RM, R.REAR, 3.4, REP, {**R.SEATB, 'lean': 62, 'bend': 6, 'fz': .30, 'fw': .055}, af='c', root='fix', rig='grip', gear=lambda g: (bench_seat(g), low_cross()(g)), camera=(.35, .5, -1))
ex('Incline Y-Raise', 'ub tp.9 rd.7', [R.DOWN, R.Y_], 3.4, REP, R.PRONEI, prop='dumbbell-small', held='LR', **R.PIK)
R.shrug('Cable Shrug', dict(u=(-.02, -1, .15), el=(.4, 0, -1), eb=6, tw=178), gear=R.low_front(lambda g, p: (g.bar(), g.cable(p, lambda i: g.mid(i)))))
# --- back
L.pullup('Weighted Chin-Up', 'la bi.9 ub.7 fa.5', **L.CHIN, gear=lambda g: (hung_plate(g), L.rack(g))); L.pullup('Assisted Chin-Up', 'la bi.9 ub.7 fa.5', **L.CHIN, gear=L.assisted, base=dict(hf=0, kb=88, ha=1, ap=50)); L.pullup('Negative Pull-Up', keys=[L.UPP, L.LOW], sec=5.4, times=(.06, .74, .78, .97))
ex('Kneeling Cable Pulldown', L.LAT, [dict(bar=(.62, .12), lean=0, sh=(0, .012, 0)), dict(bar=(-.02, .175), lean=-10, hf=-6, kb=96, sh=(0, -.022, -.008))], 3.4, REP, {**K.KN, 'gw': .205, 'th': K.OV, 'el': (1, -.7, -.15)}, arm='bar', barf='sh', rig='grip', gear=lambda g: (g.mat(-.65, .30), K.ptower(2.1, lambda g, p: K.straight(g, p, .12), .62)(g)), camera=(1, .20, .8), **K.KNEEL)
K.mrow('Iso-Lateral Low Row', 'la ub.9 bi.7 rd.5', (.0, .0, .60), (.05, -.36, .06), (0, 1, 0), (.3, -.6, -1), (.62, .42)); ALL[-1]['spec']['base']['fz'] = .02      # the feet behind the foot of the machine
D.pull('Smith Machine Deadlift', 'lb g h.8 q.5 tp.4 fa.4', 56, .32, dict(pin=(0, 0, .12)), zpin='hands', gear=smith); D.gm('Smith Machine Good Morning', 'h g.8 lb.8 ub.3', {**back_bar(), 'fz': .06, 'pin': (0, 0, -.02)}, 56, prop='bar-heavy', arm='bar', barf='back', root='high', zpin='hands', gear=smith)
def ball_at(dz, d=.58, y=0.): return lambda g: g.move(2, d, d, BLUE, lambda i: V(0, 0, g.at('hips', 0)[2] + dz), lambda i: V(0, d, g.at('hips', 0)[2] + dz))
ex('Stability Ball Back Extension', 'lb g.7 h.6', [dict(lean=112, bend=16, nod=4), dict(lean=74, bend=-4, nod=-4)], 3.8, REP, {'hip': (0, .70, 0), 'fw': .12, 'fo': 2, 'fp': 58, 'fz': -.76, 'kn': (.05, -.3, 1), **HEAD}, root='fix', af='c', gear=ball_at(.12), camera=(1, .22, .5))
D.dumb('Dumbbell Romanian Deadlift', D.HM, 66, .055)
# --- biceps
G = lambda a, b=None: c(*U, (a, 0, -1), (a, 0, -1), tw=(14, 14))
J.curl('EZ Bar Curl', keys=G(0), prop='ez'); J.curl('Close-Grip EZ Bar Curl', keys=G(.20), prop='ez'); J.curl('Wide-Grip EZ Bar Curl', keys=G(-.26), prop='ez')
SPI = lambda **k: dict(base=R.PRONEI, **{**R.PIK, 'af': 'w'}, **k)
J.curl('EZ Bar Spider Curl', keys=c((.02, -1, .06), (.02, -1, .16), (0, 0, -1), (0, 0, -1), tw=(14, 14), eb=(8, 122)), prop='ez', **SPI()); J.curl('Dumbbell Spider Curl', keys=c((.08, -1, .06), (.08, -1, .16), tw=(50, 4), eb=(8, 124)), **two_, **SPI())
B0, B1 = c(*U, (0, 0, -1), (0, 0, -1), tw=(2, 2)); J.curl('Barbell 21s', keys=[B0, {**B1, 'eb': 78}, B1], sec=7.6, times=[(0, 0), (.02, 0), (.11, 1), (.13, 1), (.22, 0), (.24, 0), (.33, 1), (.42, 2), (.44, 2), (.53, 1), (.55, 1), (.64, 2), (.66, 2), (.81, 0), (.82, 0)][:13] + [(.98, 0), (1, 0)])
def plate_grip(palms, mesh='plate-front'):
    """A plate held by its sides: it turns with the forearms."""
    def at(i):
        w = (g_.at('wristL', i) + g_.at('wristR', i)) / 2; f = unit((g_.mid(i) - w) * V(0, 1, 1)); return (np.stack([X, f, np.cross(X, f)], 1), g_.mid(i) + f * palms)
    def gear(g): nonlocal g_; g_ = g; g.carry(mesh, at)
    g_ = None; return gear
J.curl('Plate Curl', keys=c((-.02, -1, .10), (-.02, -1, .20), (.15, 0, -1), (.15, 0, -1), tw=(88, 88), eb=(12, 112)), prop=None, gear=plate_grip(.03)); PR = lambda eb: dict(h=(-.128, -.288 - .315 * np.cos(np.radians(6 + eb)), .03 + .315 * np.sin(np.radians(6 + eb))))
ex('Plate Reverse Curl', 'fa bi.7', [PR(12), PR(62), PR(118), PR(62)], 3.4, [0, .25, .5, .75], {**SW, 'th': IN, 'el': (1, -.4, -.4)}, arm='ik', flow=True, rig='grip', gear=plate_grip(.118, 'plate-small'))
J.curl('Rope Cable Curl', keys=c((-.04, -1, .06), (.06, -1, .16), (.10, 0, -1), (-.10, 0, -1), tw=(90, 24), eb=(12, 124)), prop=None, gear=J.FT(lambda g, p: g.cable(p, g.rope(p, .11))), camera=J.CAM)   # the palms turn up, the ends go apart
J.curl('Seated Hammer Curl', HM, base=R.SEATB, root='fix', gear=bench_seat, keys=c((.16, -1, .0), (.12, -1, .12), tw=(88, 88)), **two_); J.curl('Alternating Dumbbell Curl', keys=J.alternate(*c(tw=(70, 4))), sec=5.2, times=ALT, **two_)
ex('Waiter Curl', BI, J.GC, 3.4, [0, .26, .5, .76], {**SW, 'th': (0, 1, .1), 'el': (.35, -1, -.5)}, prop='goblet-dumbbell', arm='ik', flow=True)
SIDEV = (-1, .24, .55); J.curl('Single-Arm Cable Hammer Curl', HM, [left(k) for k in c(tw=(88, 88))], base=R.one_arm, prop=None, gear=tower1(.70, .18, at=rope1), camera=SIDEV); J.curl('Single-Arm Cable Curl', keys=[left(k) for k in c(tw=(20, 4))], base=R.one_arm, prop=None, gear=tower1(.70, .18), camera=SIDEV)
RESTP = dict(uR=(.0, -.80, .72), elR=(-.16, -.7, -.8), ebR=24, twR=60)
J.pre('Barbell Preacher Curl', prop='bar-light'); J.pre('Cable Preacher Curl', prop=None); one_side('Dumbbell Preacher Curl', 'Single-Arm Dumbbell Preacher Curl', rest=RESTP, camera=(-1, .26, .6)); one_side('Dumbbell Preacher Curl', 'Single-Arm Cable Preacher Curl', rest=RESTP, camera=(-1, .26, .6), prop=None, held=None)
HC = [dict(u=(1, .04, .10), el=(0, -1, -.1), eb=12, tw=4), dict(u=(1, .10, .10), el=(0, -1, -.1), eb=124, tw=4)]
ex('Overhead Cable Curl', BI, HC, 3.2, REP, SW, rig='grip', gear=H.two(1.75, 1.35, .05), camera=(.3, .2, 1)); ex('Single-Arm High Cable Curl', BI, [left(k) for k in HC], 3.2, REP, {**SW, 'uR': HIPS['u'], 'elR': HIPS['el'], 'ebR': 92, 'twR': 120}, rig='grip', gear=H.one(1.75, 'L', 1.35, .05), camera=(.3, .2, 1))
con = next(e for e in ALL if e['name'] == 'Dumbbell Concentration Curl'); ex('Cable Concentration Curl', BI, con['spec']['keys'], 3.2, REP, con['spec']['base'], root='fix', rig='grip', gear=lambda g: (bench_seat(g), tower1(1.05, .18, -.12)(g)), camera=(-1, .24, .35))
M.floor('Lying Cable Curl', BI, [dict(eb=10), dict(eb=122)], 3.2, REP, {'hip': (0, 0, -.40), 'hf': 92, 'kb': 4, 'ha': 4, 'ap': 20, 'nod': 8, 'u': (0, -1, .25), 'el': (0, 0, -1), 'tw': 2}, rig='grip', gear=lambda g: (g.mat(-1.2, .62), J.straight(g, g.tower(1.25, .18, back=1))), **{**M.LEGF, 'camera': (1, .3, .5)})
def shrug_levers(g):
    """Two loaded levers with a grip beside each leg, the pivots behind the body."""
    e = {}
    for s, k in SIDES_:
        x = g.grip(k, 0)[0] + s * .06; p = V(x, .60 * g.S, -.80); f = lambda i, k=k, p=p: p + (g.grip(k, i) * V(0, 1, 1) + V(p[0], 0, 0) - p) * 1.30; g.handle(k, .075)
        for q in (-.07, .07): g.rod(lambda i, k=k, q=q: g.grip(k, i) + g.across(k, i) * q, lambda i, k=k, q=q, x=x: (g.grip(k, i) + g.across(k, i) * q) * V(0, 1, 1) + V(x, 0, 0), .012)
        g.move(1, .045, .06, FRAME, lambda i, p=p: p, f); g.rod(f, lambda i, f=f, s=s: f(i) + X * s * .15, .014); g.move(0, .38, .38, RUBBER, lambda i, f=f, s=s: f(i) + X * s * .035, lambda i, f=f, s=s: f(i) + X * s * .08)
        g.beam([x, .03, p[2]], p + Y * .06, .07); g.beam([x, .03, p[2] - .10], [x, .03, .50], .06); e[k] = p
    for y in (0, .03 - .60 * g.S): g.beam(e['L'] + Y * y, e['R'] + Y * y, .06)
R.shrug('Machine Shrug', HANG, gear=shrug_levers)
# --- triceps
J.push('Single-Arm Cable Pushdown', None, tower1(.56, 1.98), keys=[dict(ebL=100), dict(ebL=8)], base={**H.REST, 'twL': 172}); J.push('Single-Arm Reverse-Grip Pushdown', None, tower1(.56, 1.98), keys=[dict(ebL=100), dict(ebL=8)], base={**H.REST, 'twL': 4})
ex('Cross-Body Cable Extension', 'tr', [dict(uL=(.30, -.22, .90), elL=(1, -.1, -.3), ebL=118, twL=96), dict(uL=(.88, -.26, .36), elL=(.5, 0, -1), ebL=8, twL=96)], 3.2, REP, {**SW, 'lean': 2, 'uR': HIPS['u'], 'elR': HIPS['el'], 'ebR': 92, 'twR': 120}, rig='grip', gear=lambda g: (lambda p: g.cable(p, g.d_handle('L', p)))(g.side_tower(1.12, 1.45, g.at('shoulderR')[2] + .34)), camera=(.15, .22, 1))   # one arm, pulley at shoulder height, the far hand
for e in ALL[-2:]: e['spec']['base'].pop('tw', None); e['spec']['base'].update(twR=80); e['camera'] = (-1, .24, .6)
ex('Kneeling Cable Triceps Extension', 'tr', [dict(eb=112), dict(eb=10)], 3.2, REP, {**K.KN, 'lean': 26, 'hf': 20, 'kb': 86, **J.OEB, 'u': (-.06, 1, .34), 'nod': 6}, rig='overhead', gear=lambda g: (g.mat(-.65, .30), J.ROPEP(g, g.tower(g.at('hips')[2] - .95, 1.5))), camera=(1, .24, .5), **K.KNEEL)
def skull_cable(name, a, tw, at, u=(0, .25, 1)): ex(name, 'tr', [dict(eb=8), dict(eb=104)], 3.4, F.PRESS, {**lying(a), 'u': u, 'el': (.10, -1, .1), 'tw': tw}, rig='grip', gear=lambda g: (g.bench(False), at(g, g.tower(g.at('shoulderL')[2] - 1.05, .30))), **LIE(a))
skull_cable('Cable Skull Crusher', 0, 172, J.straight); skull_cable('Lying Rope Triceps Extension', 0, 90, J.ROPEP); skull_cable('Incline Cable Triceps Extension', 30, 172, J.straight, (0, .45, 1))
ex('Bodyweight Triceps Extension', 'tr co.5 fd.3', [dict(lean=48, ap=18), dict(lean=60, ap=6)], 3.4, F.PRESS, {'h': (.17, .85, 0), 'th': IN, 'el': (.15, -1, .5), 'pin': (0, 0, -1.47), 'hf': 0, 'kb': 3, 'ha': 2.5, 'nod': -4}, root='pin', at='tips', leg='fk', arm='ik', hand='w', rig='grip', gear=P.low_bar(.85), camera=(1, .25, .35))
def arc(u0, l=.29, f=.32):
    a = np.arctan2(u0, 1.); q = lambda eb: (-.118, l * np.sin(a) + f * np.sin(a + np.radians(eb)), l * np.cos(a) + f * np.cos(a + np.radians(eb))); return [dict(h=q(10)), dict(h=q(58)), dict(h=q(104)), dict(h=q(58))]
ex('Single-Dumbbell Skull Crusher', 'tr', arc(.2), 3.4, [0, .25, .5, .75], {**lying(0), 'th': IN, 'el': (.25, -1, .1)}, prop='cup-dumbbell', held='R', arm='ik', flow=True, gear=lambda g: g.bench(False), **LIE())
F.skull('Incline Dumbbell Skull Crusher', 90, 'dumbbell', 30, held='LR', eb=112); F.skull('Incline Barbell Skull Crusher', 172, 'bar-light', 30); F.skull('Decline EZ Bar Skull Crusher', 158, 'ez', -18); F.skull('Behind-the-Head Skull Crusher', 158, 'ez', u=(0, .62, 1), eb=112)
one_side('Dumbbell Skullcrusher', 'Single-Arm Lying Dumbbell Extension', rest=dict(uR=(.55, -1, .25), elR=(1, 0, -.4), ebR=100, twR=100))
OV = {'u': (.02, 1, .06), 'el': (.12, .3, 1), 'tw': 172, 'nod': 4}; TRI = [dict(eb=118), dict(eb=8)]
ex('Standing Barbell Overhead Extension', 'tr', TRI, 3.2, REP, {**SW, **OV}, prop='bar-light', rig='overhead', root='bal', camera=(1, .24, .5)); ex('Seated Barbell Overhead Extension', 'tr', TRI, 3.2, REP, {**SITTING, 'hip': (0, .55, -.25), 'lean': -4, **OV}, prop='bar-light', rig='overhead', root='fix', gear=lambda g: H.seat_back(g, high=.50), camera=(1, .24, .5))
so = next(e for e in ALL if e['name'] == 'Dumbbell Seated Overhead Tricep Extension'); ex('Overhead Triceps Extension', 'tr', so['spec']['keys'], 3.2, [0, .24, .5, .76], {**SW, 'th': IN, 'el': (.45, .5, 1)}, flow=True, prop='goblet-dumbbell', arm='ik', rig='overhead', root='bal', camera=(1, .24, .5))
ro = next(e for e in ALL if e['name'] == 'Dumbbell Single Arm Row')['spec']['base']; ex('Dumbbell Triceps Kickback', 'tr rd.3', [dict(ebL=94), dict(ebL=6)], 3.0, REP, {**{k: v for k, v in ro.items() if k not in ('hL', 'thL', 'elL')}, 'uL': (.10, .02, -1), 'elL': (0, 1, -.1), 'twL': 90, 'fwL': .16}, prop='dumbbell', held='L', legR='fk', lf='w', armL='fk', armR='ik', hand='w', root='fix', gear=K.knee_bench, camera=(-1, .24, .6))   # one arm, the other hand and one knee on the bench
# --- forearms
J.curl('EZ Bar Reverse Curl', 'fa bi.7', c(*U, (0, 0, -1), (0, 0, -1), tw=(164, 164), eb=(9, 122)), prop='ez'); J.curl('Dumbbell Reverse Curl', 'fa bi.7', c(tw=(176, 176), eb=(9, 122)), **two_)
J.wrist('Reverse Barbell Wrist Curl', 'fa', 176, 'bar-empty', None, keys=[dict(wr=42), dict(wr=-40)]); J.wrist('Single-Arm Dumbbell Wrist Curl', 'fa', 2, 'dumbbell', 'L', keys=[dict(wrL=-42), dict(wrL=44)], base={'uR': (.10, -1, .16), 'twR': 150})
ex('Behind-the-Back Wrist Curl', 'fa', [dict(wr=-12), dict(wr=48)], 2.6, REP, {**SW, 'lean': 4, 'u': (.12, -1, -.24), 'el': (.4, 0, -1), 'eb': 6, 'tw': 178}, prop='bar-empty', rig='grip', camera=(1, .22, -.7))
# --- legs
ex('Barbell Sumo Squat', 'q ad g.9 h.4 lb.3', [A.UP, dict(drop=.205, lean=30)], 4.0, LOWER, {**A.WIDE, 'fw': .19, **back_bar()}, prop='bar-heavy', arm='bar', barf='back', load=.7)
ex('Overhead Squat', 'q g.8 sd.6 co.5 ub.5 ad.4', [N.soh(), N.soh(.262, 20, -.12)], 4.4, LOWER, N.SN, **{k: v for k, v in N.OL.items() if k != 'fast'})
SISS = [dict(hip=(0, .965, -.005), lean=-2, fp=8), dict(hip=(0, .80, -.025), lean=-23, fp=36, nod=6)]
def post(g): x, z = -.36 * g.S, .20 * g.S; g.tube([x, .02, z], [x, 2.0, z], .022); g.box([x, .015, z], [.34, .03, .34], DARK)
SPOST = dict(root='fix', af='c', rig='grip', hold=lambda k, sw, p: (V(-.36, 1.13, .20) * p['S'], Y), camera=(1, .2, .5))
ex('Sissy Squat With Post', 'q hf.4 co.35', SISS, 3.8, LOWER, {**H.REST, 'uR': HIPS['u'], 'elR': HIPS['el'], 'ebR': 92, 'twR': 120, 'elL': (-.6, -1, -.2), 'fw': .055, 'fo': 4, 'kn': (.08, 0, 1)}, armR='fk', armL='on', gear=post, **SPOST)
def chest_plate(g):
    q = (skin_part(g.b, ('chest',), 1).pose(g.M[0]) - g.at('waist')) @ g.M[0][g.J.index('chest')][:, :3]; m = (abs(q[:, 0]) < .13) & (q[:, 1] > .10) & (q[:, 1] < .42); z = np.sort(q[m, 2])[-6] + .024; j = g.J.index('chest')
    g.carry('plate-small', lambda i: (g.M[i][j][:, :3], g.at('waist', i) + g.M[i][j][:, :3] @ V(0, .25, z))); post(g)
ex('Weighted Sissy Squat', 'q hf.4 co.35', SISS, 3.8, LOWER, {'hR': (-.09, -.20, .22), 'thR': (0, 1, .1), 'elR': (.9, -.6, 0), 'elL': (-.6, -1, -.2), 'fw': .055, 'fo': 4, 'kn': (.08, 0, 1)}, armR='ik', armL='on', gear=chest_plate, **SPOST)
def landmine_hold(z):
    """The free end of the bar lies in the hands, it does not go into the chest."""
    def g_(g):
        P = V(0, .06, z); L = lambda i: np.linalg.norm(g.mid(i) - P); d = lambda i: unit(g.mid(i) - P); g.rod(lambda i: P, lambda i: P + d(i) * (L(i) - .30), .014); g.rod(lambda i: P + d(i) * (L(i) - .30), lambda i: P + d(i) * (L(i) + .035), .025)
        g.move(0, .34, .34, RUBBER, lambda i: P + d(i) * (L(i) - .27), lambda i: P + d(i) * (L(i) - .22)); g.box([0, .015, z], [.5, .03, .5], DARK); g.tube([0, .02, z], [0, .09, z], .035, FRAME)
    return g_
ex('Landmine Squat', 'q g.85 ad.4 co.4', [{**A.UP, 'lean': 6, 'h': (-.14, -.13, .33)}, dict(drop=.245, lean=18, h=(-.14, -.15, .24))], 4.0, LOWER, {**A.FEET, 'th': (.2, 1, .3), 'el': (.6, -1, -.2)}, arm='ik', af='c', rig='grip', gear=landmine_hold(1.9), load=.3, camera=(1, .22, .8))
B.split('Smith Machine Split Squat', B.M, {**B.BACK, 'pin': (0, 0, .02)}, zpin='hands', gear=smith, **B.BB); B.split('Dumbbell Split Squat', B.M + ' fa.3', HANG, **B.DB); B.lunge('Curtsy Lunge', 'g q.85 ab.7 ad.5', {}, B.curtsy(), HANG, **B.DB); B.stepup('Barbell Step-Up', B.M, B.BACK, h=.36, **B.BB)
jl = dict(drop=.195, lean=8, fzR=.30, fzL=-.36, fpL=48, knL=(.05, -.3, 1), uL=(.2, -.6, .9), uR=(.2, -1, -.4)); ja = dict(drop=-.10, lean=3, fy=.14, fp=28, fzR=.02, fzL=-.02); jt = lambda k, d: {**k, 'drop': .05, 'fpL': 40, 'fpR': 12}
N.jump('Jumping Lunge', [(0, jl), (.13, jt(jl, 0)), (.25, ja), (.37, mirror(jt(jl, 0))), (.5, mirror(jl)), (.63, mirror(jt(jl, 0))), (.75, ja), (.87, jt(jl, 0))], 2.2, 'q g.9 h.5 ca.6', dict(eb=70), root='high', camera=(1, .16, .7))
D.thrust('Smith Machine Hip Thrust', D.GM, {**D.HB, 'pin': (0, D.BENCH, -.48)}, prop='bar-heavy', arm='bar', barf='hips', gear=smith, zpin='hands'); D.thrust('Dumbbell Hip Thrust', D.GM, {**D.LAPD}, gear=D.flat_db, **D.ID)
ex('Cable Hip Adduction', 'ad', [dict(haL=26, side=-3), dict(haL=-9, side=1)], 3.0, None, {**E.STANDR, **HIPS, 'hfL': 15, 'apL': -6}, gear=lambda g: g.cable(g.side_tower(-1.05, .16), g.cuff('L')), camera=(.45, .2, 1), **E.FK1)
ex('Barbell Calf Raise', 'ca', [dict(drop=-1., fp=0), dict(drop=-1., fp=34, fy=.022)], 2.8, (.05, .40, .52, .93), {**E.EDGE, 'hip': (0, 0, .04), **back_bar()}, prop='bar-heavy', arm='bar', barf='back', **{**E.CR, 'camera': (1, .2, .55)}); E.calf('Dumbbell Calf Raise', base=HANG, prop='dumbbell', held='LR'); E.calf('Bodyweight Calf Raise', base={**E.POLE, 'uL': LOOSE['u'], 'elL': LOOSE['el'], 'ebL': 14, 'twL': 72}, armR='ik', hand='w', rig='grip', gear=E.rail, root='high')
ex('Seated Barbell Calf Raise', 'ca', [dict(fp=-16, fy=.06, h=(.17, .10, .36)), dict(fp=26, fy=.072, h=(.17, .235, .36))], 2.8, (.05, .40, .52, .93), {**E.SIT, 'th': IN, 'el': (.7, -.4, -.5), 'lean': 14}, root='fix', ball=True, arm='ik', hand='hip', prop='bar', gear=lambda g: (E.knee_db(g), g.move(0, .085, .085, PAD, lambda i: g.mid(i) - X * .13, lambda i: g.mid(i) + X * .13)), camera=(1, .22, .6))
ex('Clamshell', 'ab g.9', [dict(knR=(.02, 0, 1), pside=90), dict(knR=(.95, 0, .42), pside=87)], 3.0, None, {**SIDELIE, 'floor': .019, 'ft': (.05, -.59, .02), 'kn': (0, 0, 1), 'fp': 40}, **{**E.SIDE, 'gear': E.sidemat}, leg='ikp')
ex('Banded Lateral Walk', 'ab g.9 q.5', [dict(fw=.08), dict(fwL=.08, fwR=.20, hip=(.109, 0, 0)), dict(fwL=-.04, fwR=.20, hip=(.218, 0, 0))], 4.0, [(0, 0), (.02, 0), (.23, 1), (.26, 1), (.48, 2), (.52, 2), (.73, 1), (.76, 1), (.98, 0), (1, 0)], {**CHEST, 'fo': 6, 'kn': (.3, 0, 1), 'drop': .10, 'lean': 26}, root='high', gear=lambda g: E.loop(g, 'shin', .10, .085, .04), camera=(.4, .2, 1))
# --- core
HO = dict(lean=-108, bend=38)
CT = [(0, 0), (.06, 0), (.46, 1), (.56, 1), (.96, 0), (1, 0)]
M.floor('Weighted Crunch', 'co ob.3', [dict(bend=0), dict(bend=40, lean=-86, nod=12)], 2.8, REP, {**M.FEET, 'h': (-.130, -.12, .20), 'th': (.1, 1, .15), 'el': (.6, -1, -.1)}, prop='goblet-dumbbell', arm='ik')
M.floor('Cross-Body Crunch', 'ob co.9', alt(dict(bend=0), dict(bend=36, lean=-83, twist=26, nod=12, fyL=.26, fzL=-.14)), 5.0, ALT, {**M.FEET, **HEAD})
M.decl('Decline Oblique Crunch', alt(dict(bend=2), dict(bend=38, lean=-101, nod=12, twist=24)), 5.0, ALT, HEAD, 'ob co.9')
M.decl('Weighted Decline Crunch', [dict(bend=2), dict(bend=42, lean=-102, nod=14)], 2.8, REP, {'h': (-.130, -.12, .20), 'th': (.1, 1, .15), 'el': (.6, -1, -.1)}, 'co ob.3', prop='goblet-dumbbell', arm='ik')
ex('Stability Ball Crunch', 'co ob.4', [dict(lean=-97, bend=-8, nod=2), dict(lean=-80, bend=34, nod=14)], 3.0, REP, {'hip': (0, .56, -.40), 'fw': .11, 'fo': 10, 'fz': .10, 'kn': (.2, 1, .4), **M.CROSS}, root='fix', af='c', gear=ball_at(-.20), camera=(1, .22, .5))
def ball_shin(g): f = lambda i: (g.limb('L', .72, 0, i) + g.limb('R', .72, 0, i)) / 2; g.move(2, .50, .50, BLUE, lambda i: f(i) * V(0, 0, 1), lambda i: f(i) * V(0, 0, 1) + V(0, .50, 0))
ex('Stability Ball Knee Tuck', 'co hf.7 fd.4', [dict(lean=92, hf=0, kb=3), dict(lean=146, bend=20, hf=130, kb=78, nod=10)], 3.4, REP, {'h': (.19, 0, .02), 'el': (.6, .1, -.8), 'pin': (0, .53, 0), 'ha': 2, 'ap': 34, 'nod': -10}, root='pin', at='shoulders', leg='fk', arm='flat', gear=ball_shin, camera=(1, .22, .45))
def board(g):
    n = unit(g.M[0][1][:, :3] @ Z * V(0, 1, 1)); t = np.cross(X, n); q = g.pad(('chest', 'pelvis'), n, (.32, 1.30, .08), centre=g.at('waist') + t * .12); a, b = q - n * .11 + t * .55, q - n * .11 - t * .52; g.beam(a, b, .06); [(g.beam([0, .03, p[2]], p, .06), g.box([0, .025, p[2]], [.55, .05, .06])) for p in (a, b)]; y = g.mid(0); g.tube(V(-.24, *y[1:]), V(.24, *y[1:]), .017, RUBBER)
ex('Decline Leg Raise', 'co hf.8', [dict(hf=76), dict(hf=158)], 3.6, REP, {'lean': -68, 'hip': (0, .62, -.30), 'kb': 5, 'ha': 1, 'ap': 22, 'nod': 6, 'h': (-.03, .34, -.05), 'th': IN, 'el': (.8, .5, .6)}, root='fix', af='c', leg='fk', lf='w', arm='ik', rig='grip', gear=board, camera=(1, .22, .5))
M.eplank('Knee Plank', 'co fd.4 g.3', [dict(lean=76.4, hf=0, kb=15, ap=55, **M.fore(0)), dict(lean=76.4, bend=1, hf=0, kb=15, ap=55, **M.fore(1))], gear=M.matf(-1.35, .45))
def wheel(g): g.move(0, .18, .18, DARK, lambda i: g.mid(i) - X * .022, lambda i: g.mid(i) + X * .022); g.bar(.04); g.mat(-.6, 1.5)
def rollout(name, m, y, z0, z1, x, **kw): ex(name, m, [dict(lean=78, hf=78, kb=90, bend=8, h=(x, y, z0)), dict(lean=88, hf=22, kb=24, bend=-2, h=(x, y, z1))], 4.2, LOWER, {'pin': (0, .056, 0), 'ha': 3, 'ap': 58, 'th': IN, 'el': (.5, .3, -1), 'nod': -8}, root='pin', at='knees', leg='fk', arm='ik', hand='w', rig='grip', camera=(1, .22, .5), **kw)
rollout('Ab Wheel Rollout', 'co la.6 fd.4', .09, .72, 1.40, .10, gear=wheel); rollout('Barbell Rollout', 'co la.6 fd.4', .225, .86, 1.42, .20, prop='bar-heavy', gear=lambda g: g.mat(-.6, .35))
M.floor('Hollow Hold', 'co hf.6', [dict(HO, hf=118), dict(HO, hf=119.5)], 4.0, HOLD, {'kb': 4, 'ha': 1, 'ap': 28, 'nod': 10, 'u': (.10, 1, .24), 'el': (1, 0, .2), 'eb': 8, 'tw': 90}, **M.LEGF)
M.floor('Flutter Kicks', 'co hf.9', [dict(hfL=120, hfR=101), dict(hfL=101, hfR=120)], 1.1, [0, .5], dict(kb=5, ha=1, ap=26, bend=10, nod=10, **{**M.SIDEARM, 'u': (.28, -1, .14)}), flow=True, **M.LEGF)
M.floor('Toe Touch Crunch', 'co ob.3', [dict(bend=0, u=(0, -.05, 1)), dict(bend=40, lean=-80, nod=12, u=(-.02, .22, 1))], 2.8, REP, dict(hf=178, kb=6, ha=1, ap=6, el=(1, -.1, 0), eb=6, tw=120), **M.LEGF)
M.floor('Heel Touch', 'ob co.8', [dict(side=17), dict(side=-17)], 2.4, CT, {**M.FEET, 'fw': .085, 'bend': 26, 'lean': -86, 'nod': 12, 'u': (.24, -1, .36), 'el': (1, 0, -.2), 'eb': 6, 'tw': 150})
ex('Seated Knee Tuck', 'co hf.8', [dict(lean=-46, hf=104, kb=12), dict(lean=-26, bend=20, hf=142, kb=116)], 3.0, REP, {'ha': 2, 'ap': 22, 'nod': 8, 'h': (.24, 0, -.42), 'hy': 0, 'el': (.7, 0, -1)}, root='rest', on=('pelvis',), leg='fk', lf='w', arm='flat', gear=M.matf(-.8, .9), camera=(1, .25, .6))
ta, tb, tl = P.plank(0); ex('Plank Shoulder Tap', 'co fd.6 ob.6 tr.3', alt(dict(fl=1), dict(flL=0, flR=1, hL=(-.33, -.02, .13), elL=(.7, -.5, .3), twist=3, pin=(.02, 0, -tb - tl))), 4.4, ALT, {'hw': (.17, 0, 0), 'th': (0, .2, 1), 'el': (.6, .1, -.8), 'lean': 90 - ta, 'ap': ta - 24, 'pin': (0, 0, -tb - tl), 'kb': 3, 'ha': 8, 'nod': -8}, root='pin', at='tips', leg='fk', arm='mix', palm=True, rig='palm-flat', gear=M.matf(-1.7, .35), camera=(1, .25, .5))
ex("Captain's Chair Leg Raise", 'co hf.9', [dict(hf=-1, kb=8), dict(hf=90, kb=5, bend=8, lean=-4)], 3.2, REP, {'hip': (0, 1.12, 0), 'u': (.30, -1, .04), 'el': (.10, 0, -1), 'eb': 90, 'tw': 90, 'ha': 2, 'ap': 24, 'sh': (0, .035, 0)}, root='fix', leg='fk', rig='grip', gear=M.captain, camera=(.9, .16, .9))
BH = dict(th=(.2, 1, 0), el=(.8, -1, 0)); N.seq('Medicine Ball Slam', 'co la.8 fd.6 q.6 g.6', [(0, dict(drop=.19, lean=52, h=(-.06, -.52, .20))), (.24, dict(drop=.01, lean=6, h=(-.06, -.10, .36))), (.42, dict(drop=-.022, fp=20, lean=-5, h=(-.06, .56, .10), th=(.2, .2, -1), el=(.8, .2, .8))), (.52, dict(drop=-.022, fp=20, lean=-5, h=(-.06, .56, .08), th=(.2, .2, -1), el=(.8, .2, .8))), (.68, dict(drop=.09, lean=34, h=(-.06, -.34, .44))), (.80, dict(drop=.19, lean=52, h=(-.06, -.54, .20)))], 2.6, dict(fw=.115, fo=16, kn=(.3, 0, 1), **BH), prop='medball', arm='ik', root='bal', fast=True, camera=(1, .18, .7))
one_side('Double Kettlebell Clean and Press', 'Kettlebell Clean and Press', rest=N.R1, camera=(-.75, .2, 1), prop=None, held=None, gear=bell)
W.cycle('Walking', W.WALKM, W.gait(**W.WALK), 1.10, base=W.WB, rig='palm')
OWN = ALL[FIRST:]
