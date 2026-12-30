"""thighskin.py <key> <L|R> <u> <cm above the knee ..>: the skin on the front of a thigh, left-hand values: middle, inner third, outer third, and the way out of the skin (30 Dec 2026, meadows_row: a palm on the thigh)."""
import sys,io,contextlib
A_=sys.argv; k,s,u,hs=A_[1],A_[2],float(A_[3]),[float(x) for x in A_[4:]]; sys.argv=["free.py",k,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools/free.py",encoding="utf8").read(),"free.py","exec"))
P,I=FK.state(q_at(u)); m_=np.array([1 if s=="L" else -1,1,1.]); P=P*m_; kn=np.array(I[s]["knee"],float)*m_; hp=np.array(I[s]["hip"],float)*m_; print("knee",kn.round(3),"hip",hp.round(3),"shoulder",(np.array(I[s]["sh"],float)*m_).round(3))
a=(hp-kn)/np.linalg.norm(hp-kn); f=np.array([0,-1,0.]); f=f-a*(f@a); f/=np.linalg.norm(f); x=np.cross(a,f); x=x if x[0]>0 else -x; print("up the thigh",a.round(3),"front",f.round(3),"out",x.round(3))
TH=np.char.startswith(np.where(pk.isb,pk.nm,"").astype(str),"upperleg")|np.char.startswith(np.where(pk.isb,pk.nm,"").astype(str),"lowerleg")
for h in hs:
    d=P-kn; t=d@a; near=TH&(np.abs(t-h/100)<.02)&(np.linalg.norm(d-np.outer(t,a),axis=1)<.13)
    for g in(-50,-25,0,25,50):
        w=f*math.cos(rad(g))+x*math.sin(rad(g)); r=((d-np.outer(t,a))@w)[near].max(); print(h,"cm",g,"deg",(kn+a*h/100+w*r).round(3),"out",w.round(2),"r",round(float(r),3))
