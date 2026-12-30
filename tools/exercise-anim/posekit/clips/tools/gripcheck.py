"""gripcheck.py [table.json ..] [go=.45]: hand gripper, two questions (30 and 31 Dec 2026). FAIL = do not draw the film.
1. How many mm does each finger tip lie over the finger handle, SEEN by the camera of the film? Closed: at least 5. Open: fingers 2 3 4 at least 2, the little finger at least .5 (order of look 5x: "0 to 2 mm when fully open").
   "The finger touches the handle" was true while fingers stood behind it (looks 5r, 5u, 5w).
2. How far do the handles open at the lower end (free gap)? At least 40 mm open (look 5x; a real gripper has about 50), at most 1 mm closed. The opening .45 of 30 Dec was only 21 mm: half a movement, and no check asked.
The opening GO is read from free_last.py, so the check and the film use the same number. Run it before every new film of the gripper; needs no library."""
import sys,re; T_=[x for x in sys.argv[1:] if not x.startswith("go=")]; go_=[float(x[3:]) for x in sys.argv if x.startswith("go=")]; sys.argv=sys.argv[:1]
from griptry import *
m_=re.findall(r'GG=RG\["gripper"\].*?\bGO=([\d.]+)',open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free_last.py",encoding="utf8").read()); assert len(m_)==1,"GO not found in free_last.py"
GO=go_[0] if go_ else float(m_[0]); bad_=0
for t in T_ or [F]:
    g=json.load(open(t)); n_=t.split("/")[-1]
    if not g["w"][0]<=GO<=g["w"][-1]: print("CHECK FAIL",n_,"has no fingers for the opening",GO,"(last:",g["w"][-1],")"); bad_=1; continue
    for w,lo in((0,[5,5,5,5]),(GO,[2,2,2,.5])):
        h=np.array([[np.interp(w,g["w"],[v[j][i] for v in g["h2"]]) for i in range(3)] for j in(0,1)]); d=un(h[1]-h[0]); a=np.array([d@r_,d@u_]); a/=np.linalg.norm(a); s=np.array([a[1],-a[0]]); s=s if s[0]>0 else -s; o=[]
        for f in "2345":
            b.reset(); put(f,[np.interp(w,g["w"],[x[f][k] for x in g["angles"]]) for k in range(3)]); X=loc(b.skin(S[f,3])); q=X-h[0]-np.clip((X-h[0])@d,0,np.linalg.norm(h[1]-h[0]))[:,None]*d; n=(q@c_)>.002
            o.append(round((R_-float((q[n]@(r_*s[0]+u_*s[1])).min()))*1000 if n.any() else -99.,1))
        gap=float(np.linalg.norm(h[1]-np.array(g["h1"][1]))-2*R_)*1000; ok1=all(x>=y for x,y in zip(o,lo)); ok2=gap<=1 if w==0 else gap>=40; bad_|=not(ok1 and ok2); st="closed" if w==0 else f"open {GO}"
        print("CHECK","PASS" if ok1 else "FAIL",n_,st,"tips over the handle, fingers 2 3 4 5 (mm):",o,"at least",lo); print("CHECK","PASS" if ok2 else "FAIL",n_,st,"free gap at the lower end (mm):",round(gap,1),"at most 1" if w==0 else "at least 40")
sys.exit(int(bad_))
