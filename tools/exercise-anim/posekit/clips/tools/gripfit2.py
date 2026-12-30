"""gripfit2.py [s beta tx ty]: hand gripper, new place of both handles (found with griptry.py + griptry2.py) and all four fingers fitted so that each TIP lies over the near face of the finger handle, seen by the camera (30 Dec 2026, look 5w: the little finger stood behind the handle).
Starts come from the library of griptry.py. Writes hinge/gripper.json; run thumbgrip.py after it."""
import sys; a_=[float(v) for v in sys.argv[1:5]] or [.028,73,-19,10]; sys.argv=sys.argv[:1]
from griptry2 import *
A,e,C=place(*a_); m0=np.abs(QS[:,3])<.1; Q0=QS[m0]; L0={f:L[f][m0] for f in L}
AIM={"5":(8,2),"4":(11,5),"3":(12,6),"2":(9,5)}   # mm of the tip over the far edge: closed, open (w=1.05; 31 Dec 2026: wide opening, look 5x)
def meas(X,j,h1,h2):   # X (n,points,3)
    g,q=seg(X,h2,R_); g1,_=seg(X,h1,R_); d=un(h2[1]-h2[0]); a=np.array([d@r_,d@u_]); a/=np.linalg.norm(a); t2=np.array([a[1],-a[0]]); t2=t2 if t2[0]>0 else -t2; tv=r_*t2[0]+u_*t2[1]; T=j==3
    s=np.where((q@c_)[:,T]>.002,(q@tv)[:,T],.05).min(1); return [g[:,j==k].min(1)*1000 for k in(1,2,3)],g1.min(1)*1000,(R_-s)*1000,((q@tv)[:,j==2]).max(1)*1000
def cost(q,M,f,w,p):
    (g_1,g_2,g_3),gh,cv,far=M; lo=np.interp(w,[0,1.05],AIM[f])
    c=sum(5*np.maximum(0,-.8-g) for g in(g_1,g_2,g_3))+5*np.maximum(0,-.8-gh)+np.abs(g_3+.4)*1.5+.35*np.abs(g_2)+1.2*np.maximum(0,lo-cv)+.6*np.maximum(0,cv-lo-5)
    c=c+.06*np.abs(q[...,2]-.62*q[...,1])+np.maximum(0,8-q[...,1])+np.maximum(0,6-q[...,2])+np.maximum(0,q[...,1]-98)+np.maximum(0,q[...,2]-68)+np.maximum(0,q[...,0]-88)+np.maximum(0,-8-q[...,0])
    c=c+.12*np.maximum(0,45-24*w-q[...,1])   # a finger that grips is bent in its middle joint too (31 Dec 2026: without this the little finger closed almost straight)
    return c+(.05*np.abs(q-p).sum(-1) if p is not None else 0)
IDX={f:np.concatenate([S[f,j] for j in(1,2,3)]) for f in "2345"}; JJ={f:np.repeat([1,2,3],nj[f]) for f in "2345"}
def one(f,q): b.reset(); put(f,q); return loc(b.skin(IDX[f]))[None]
def fit(f,h1,h2,w,p):
    c0=cost(Q0[:,:3],meas(L0[f],J[f],h1,h2),f,w,p); st0=[Q0[i,:3] for i in c0.argsort()[:3]]+([p] if p is not None else []); B=None
    for q in st0:
        q=np.array(q,float); st=6.; ev=lambda v:float(cost(v[None],meas(one(f,v),JJ[f],h1,h2),f,w,p)[0]); c=ev(q)
        while st>.4:
            best=None
            for D in ([1,0,0],[0,1,0],[0,0,1],[1,-1,0],[0,1,1],[0,1,-1]):
                for sg in(1,-1):
                    v=q+sg*st*np.array(D); k=ev(v)
                    if k<c-1e-6: c,best=k,v
            if best is None: st/=2
            else: q=best
        if B is None or c<B[0]: B=(c,q)
    return B
WS=[0,.15,.3,.45,.6,.75,.9,1.05]; OUT=os.environ.get("OUT",F); o_=dict(w=WS,angles=[],h2=[]); PV={f:None for f in "2345"}
for w in WS:
    h1,h2=handles(A,e,C,w); an={"1":G["angles"][0]["1"]}; tx=[]
    for f in "2345":
        c,q=fit(f,h1,h2,w,PV[f]); PV[f]=q; g,gh,cv,far=meas(one(f,q),JJ[f],h1,h2); an[f]=[round(float(v),2) for v in q]; tx.append(f"{f}: {q.round().astype(int).tolist()} cost {c:.1f} gaps {[round(float(v[0]),1) for v in g]} palm handle {gh[0]:.1f} cover {cv[0]:.1f}")
    o_["angles"].append(an); o_["h2"].append(h2.round(5).tolist()); print(f"w {w} low gap {(np.linalg.norm(h2[1]-h1[1])-2*R_)*1000:.0f} mm |"," | ".join(tx),flush=True)
o_.update(h1=h1.round(5).tolist(),spring=(C+e*R_+A*.068).round(5).tolist(),axis=np.cross(A,e).round(5).tolist()); json.dump(o_,open(OUT,"w"),indent=1)
