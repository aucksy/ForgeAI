"""gaitpos.py <key> [n]: the left side of a clip that goes round (free_cardio.py), at n places of the first turn: ankle, bend of knee and elbow, thigh and trunk angle, hand."""
import sys,io,contextlib
KEY_=sys.argv[1]; N__=int(sys.argv[2]) if len(sys.argv)>2 else 12; sys.argv=["free.py",KEY_,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
T_=round(K_[-1][0]/.7) if "turns" not in C else C["turns"]
W_=float(C.get("one",1)) 
for i in range(N__+1):
    u=i/N__*W_; q=q_at(u); _,I=FK.state(q,False); r=[]
    for s in "LR":
        j=I[s]; t=j["knee"]-j["hip"]; th=math.degrees(math.atan2(-t[1],-t[2])); a=j["elbow"]-j["sh"] if "elbow" in j else np.zeros(3)
        r.append(f"ank {j['ankle'][1]:+.3f} {j['ankle'][2]:.3f} p{q['foot.'+s][3]:+4.0f} knee {j['knee_bend']:4.0f} hip {th+q['root'][3]:+4.0f}"+(f" el {j['elbow_bend']:4.0f} arm {math.degrees(math.atan2(-a[1],-a[2]))+q['root'][3]:+4.0f} w{j.get('wrist_off',0):3.0f} mm{j.get('hand_mm',0):4.1f}" if "elbow" in j else ""))
    print(f"{u:.3f} hz {I['L']['hip'][2]:.3f} | "+" | ".join(r))
