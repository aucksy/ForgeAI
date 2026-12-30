"""ppgap.py '[list]': push press: gap in cm from the bar to the face (nose, chin, forehead) on the way up and down, and the head angle (30 Dec 2026)."""
import sys,io,contextlib,os
os.environ["PPV"]=sys.argv[1]; sys.argv=["free.py","push_press","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
print("\n".join(l for l in o_.getvalue().splitlines() if "check" in l or "FAIL" in l or "fail" in l)[:1500])
for t in (0,.6,.85,1.0,1.1,1.2,1.3,1.4,1.5,1.6,1.7,1.8,2.0,2.4,3.1,3.3,3.5,3.7,3.9,4.1,4.35):
    q=q_at(t/5.4); P,I=FK.state(q); h=np.array(q["hand.L"][:3]); m=pk.isb&(np.abs(P[:,0])<.07)&(P[:,2]>h[2]-.02)&(P[:,2]<h[2]+.02)&(np.abs(P[:,1]-h[1])<.40)
    n=P[pk.isb&(np.abs(P[:,0])<.03)]; zt=n[:,2].max(); 
    d=np.hypot(P[pk.isb&(np.abs(P[:,0])<.09)][:,1]-h[1],P[pk.isb&(np.abs(P[:,0])<.09)][:,2]-h[2]).min()-.014
    print("t %.2f bar y %.3f z %.3f top of head %.3f  gap to skin %.1f cm  front skin at this height %s"%(t,h[1],h[2],zt,100*d,"%.1f"%(100*(P[m][:,1].min()-h[1]-.014)) if m.any() else "-"))
