"""ropetoe.py: jump rope: the height of the rope over the floor and the air between the rope and the skin of the feet while it passes (29 Dec 2026). The shoe is about 12 mm bigger than the skin at the tip, 8 mm at the sole."""
import sys,io,contextlib
sys.argv=["free.py","jump_rope","dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
F=np.array([str(t).startswith(("foot","toe")) for t in top])&isb
for u in np.arange(.215,.29,.0078):
    q=q_at(float(u)); P=np.asarray(FK.state(q)[0])[F]; R=np.array([q["pt.r%d"%i] for i in range(23)],float); best=9.; 
    for a,b in zip(R[:-1],R[1:]):
        t=np.clip(((P-a)@(b-a))/((b-a)@(b-a)),0,1); best=min(best,float(np.linalg.norm(P-a-t[:,None]*(b-a),axis=1).min()))
    print("u %.4f rope low %.3f y %.3f | skin of the feet low %.3f, toe tip y %.3f | air %.1f mm"%(u,R[:,2].min()-.0065,R[R[:,2].argmin()][1],P[:,2].min(),P[:,1].min(),(best-.0065)*1000))
