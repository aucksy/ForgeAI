"""balls.py <key> <u..>: where the skin meets the ball of a clip: for the legs the ball's y at which it just presses 12 mm in; for the trunk the gap. 28 Dec 2026"""
import sys,io,contextlib
k=sys.argv[1]; us=[float(x) for x in sys.argv[2:]]; sys.argv=["free.py",k,"dry"]; o=io.StringIO()
with contextlib.redirect_stdout(o): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
R=[p for p in S["machine"]["parts"] if p["shape"]=="ball"][0]["size"][0]
for u in us:
    q=q_at(u); P,I=FK.state(q); X=P[isb]; n=top[isb]; h,kn,an=(np.asarray(I["L"][j_]) for j_ in("hip","knee","ankle")); r=lambda v:np.round(np.asarray(v,float),3).tolist()
    kb=math.degrees(math.acos(np.clip(un(kn-h)@un(an-kn),-1,1))); print("u",u,"root",r(q["root"]),"sh",r(I["L"]["sh"]),"hip",r(h),"knee",r(kn),"ankle",r(an),"knee bend",round(kb,1),"trunk over level",round(math.degrees(math.atan2(h[2]-I["L"]["sh"][2],I["L"]["sh"][1]-h[1])),1),"lowest",round(float(X[:,2].min()),3),n[int(X[:,2].argmin())],r(X[int(X[:,2].argmin())]))
    L=X[(np.char.startswith(n.astype(str),"lowerleg"))|(np.char.startswith(n.astype(str),"foot"))|(np.char.startswith(n.astype(str),"toe"))]
    if len(L) and KEY.startswith("swiss"):
        ys=np.linspace(an[1]-.35,an[1]+.45,161); g=np.array([np.linalg.norm(L-[0,y,R],axis=1).min()-R if 0 else np.sqrt(((L-np.array([0,y,R]))**2).sum(1)).min()-R for y in ys]); ok=[(round(float(y-an[1]),3),round(float(v),3)) for y,v in zip(ys,g)]; print("   least gap",min(ok,key=lambda x:x[1]),"| ball y - ankle y : gap",ok[::10])
    T=X[np.char.startswith(n.astype(str),"spine")|np.char.startswith(n.astype(str),"root")|np.char.startswith(n.astype(str),"pelvis")]; c=np.array([0,0,R]); d=np.linalg.norm(T-c,axis=1)-R; i=int(d.argmin()); print("   trunk to a ball at y 0:",round(float(d[i]),3),"at",r(T[i]))
