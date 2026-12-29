"""kb.py: the kettlebell in the clean, moment for moment: how far the bell is over the hand, how level the forearm is, wrist (29 Dec 2026)."""
import sys,io,contextlib
sys.argv=["free.py","kettlebell_clean_and_press","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
for t in [0,.4,.6,.8,.9,1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.8,2.0,3.0,4.0]:
    q=q_at(t/8.1); I=FK.state(q)[1]; h=np.array(q["hand.L"][:3]); b_=np.array(q["pt.b"]); L=I["L"]; E=np.array(L["elbow"]); W=np.array(L["wrist"]); f=(W-E)/np.linalg.norm(W-E); hd=(h-W)/np.linalg.norm(h-W); print(f"{t:4} lean {q['root'][3]:5.1f} hand",np.round(h,2).tolist(),"elbow",np.round(E,2).tolist(),"fore up",round(math.degrees(math.asin(f[2]))),"bell over hand cm",round(100*(b_[2]-h[2]),1),"d",np.round((b_-h)/.172,2).tolist(),"bell floor cm",round(100*(b_[2]-.092),1),"wrist",round(float(L.get("wrist_deg",math.degrees(math.acos(min(1,f@hd))))),0))
