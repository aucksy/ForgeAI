import sys,io,contextlib
sys.argv=["free.py","turkish_get_up","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
r=lambda v:np.round(np.asarray(v,float),2).tolist()
for t in(0,1.5,2.7,3.68,4.4,4.85,5.4,5.95,6.45,6.9,7.6):
    q=q_at(t/15.6); I=FK.state(q,False)[1]; R_=euler(q["root"][3:]); print(t,"d",r(R_[:,2]),"s",r(R_[:,0]),"front",r(-R_[:,1]),*[f"\n   {s} "+" ".join(f"{k} {r(I[s][k])}" for k in("sh","elbow","hand","hip","knee","ankle"))+f" kb {I[s]['knee_bend']:.0f} eb {I[s]['elbow_bend']:.0f} wr {I[s]['wrist_off']:.0f} am {I[s]['ankle_mm']:.0f} hm {I[s]['hand_mm']:.0f}" for s in "LR"])
