"""gripcheck.py [table.json ..]: hand gripper: how many mm each finger tip lies over the finger handle, SEEN by the camera of the film, closed and open (30 Dec 2026). FAIL = under 5 mm closed or under 2 mm open.
"The finger touches the handle" was true while fingers stood behind it (looks 5r, 5u, 5w). Run it before every new film of the gripper; needs no library."""
import sys; T_=sys.argv[1:]; sys.argv=sys.argv[:1]
from griptry import *
GO=.45
for t in T_ or [F]:
    g=json.load(open(t)); bad=0
    for w,lo in((0,5),(GO,2)):
        h=np.array([[[np.interp(w,g["w"],[v[j][i] for v in g["h2"]]) for i in range(3)] for j in(0,1)]])[0]; d=un(h[1]-h[0]); a=np.array([d@r_,d@u_]); a/=np.linalg.norm(a); s=np.array([a[1],-a[0]]); s=s if s[0]>0 else -s; o=[]
        for f in "2345":
            b.reset(); put(f,[np.interp(w,g["w"],[x[f][k] for x in g["angles"]]) for k in range(3)]); X=loc(b.skin(S[f,3])); q=X-h[0]-np.clip((X-h[0])@d,0,np.linalg.norm(h[1]-h[0]))[:,None]*d; n=(q@c_)>.002
            c=(R_-float((q[n]@(r_*s[0]+u_*s[1])).min()))*1000 if n.any() else -99.; o.append(round(c,1)); bad+=c<lo
        print("CHECK","PASS" if min(o)>=lo else "FAIL",t.split("/")[-1],"closed" if w==0 else "open","tips over the handle, fingers 2 3 4 5 (mm):",o,"at least",lo)
