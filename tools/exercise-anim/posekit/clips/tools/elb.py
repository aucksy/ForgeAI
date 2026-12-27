"""elb.py <key> [L|R] [from to]: elbow and knee bend of each film frame (deg), to find where a limb is pulled straight."""
import sys,io,contextlib
k=sys.argv[1]; SD=sys.argv[2] if len(sys.argv)>2 else "L"; A0,B0=[int(x) for x in sys.argv[3:5]] if len(sys.argv)>4 else (0,10**9); sys.argv=["free.py",k,"dry","check=30"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
import numpy as np
for f in range(A0,min(B0,int(K_[-1][0]*30))):
    q=q_at(u_at(f/30)); P,I=FK.state(q); print(f,round(u_at(f/30),3),{x:np.round(np.degrees(v) if np.max(np.abs(v))<4 else v,1).tolist() for x,v in I[SD].items() if x in("elbow","knee","bend","reach")})
