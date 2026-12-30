"""skinwhere.py <key> <part> <u> ..: which skin (bone groups) lies nearest to a round flat part (rod: from, to, radius) or goes into it (30 Dec 2026)."""
import sys,io,contextlib
A_=sys.argv; KEY_,part,us=A_[1],A_[2],[float(x) for x in A_[3:]]; sys.argv=["free.py",KEY_,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
nm_=np.where(pk.isb,pk.nm,"").astype(str)
for u in us:
    q=q_at(u); P,I=FK.state(q); P=P.copy(); T_,o_=FK.frame_(); I=dict(I,T=T_); tr=hug_(q,I) if (hug_:=CH[KEY_].get("track")) else {}; p=[x for x in CH[KEY_]["machine"] if x["name"]==part][0]; e=lambda v:np.array(np.array(tr[v["track"]],float)+v.get("off",[0,0,0]) if isinstance(v,dict) else (tr[v[0]] if isinstance(v,(list,tuple)) and isinstance(v[0],str) else v),float)[:3]
    a,b_=e(p.get("from",p.get("a"))),e(p.get("to",p.get("b"))); r=p["size"][0]; ax=b_-a; L=np.linalg.norm(ax); ax=ax/L; d=P-a; t=d@ax; w=np.linalg.norm(d-np.outer(t,ax),axis=1); dep=np.minimum(np.minimum(t,L-t),r-w); o={}
    for i in np.where((dep>-.004)&pk.isb&~np.char.startswith(nm_,"finger"))[0]: g=nm_[i]+(".L" if P[i,0]>0 else ".R"); o[g]=max(o.get(g,-9),float(dep[i]))
    print(u,sorted(((round(v,4),g) for g,v in o.items()),reverse=True)[:8])
