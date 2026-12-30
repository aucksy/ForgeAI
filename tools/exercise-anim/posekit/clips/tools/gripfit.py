"""gripfit.py: a hand gripper in the fist (28 Dec 2026): one handle lies in the palm, the other one in the middle joints of the fingers and turns round the spring at the thumb's side. For every opening (0 = the handles touch, 1 = 65 mm apart at the low end) each finger closes until its skin lies on
the moving handle. Writes hinge/gripper.json: {"w", "angles", "h1": [[top],[low]], "h2": [[[top],[low]]..], "spring"} in the wrist's space."""
import sys,json,math; from pk import *
import rowpose as RP
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; HF=RP.HF; R_=.010; A=un(np.array(HF["axis"],float)); BETA=float(sys.argv[1]) if len(sys.argv)>1 else 25.
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
y=un(np.array([0,1.,0])-A*A[1]); x=np.cross(y,A); x=x if x[0]>0 else -x; e=math.cos(math.radians(BETA))*x+math.sin(math.radians(BETA))*y
FI={f:on(f"finger{f}") for f in "2345"}; T=on("finger1"); PAL=on("wrist","metacarpal"); LOOSE={"2":[0.,2.,36.],"3":[3.,6.,35.],"4":[11.,-3.,32.],"5":[8.,-8.,26.]}; TH1=[[30.,6.,10.],1.,24.]
def put(o): b.reset(); [b.eul(f"finger{f}-{j}.L",v if isinstance(v,(list,tuple)) else (v,0,0)) for f,q in o.items() for j,v in enumerate(q,1)]
# 30 Dec 2026 (look 5r): "touches the skin" was not enough, the handle stood on the NAIL side. PN_ = the palm side of each finger bone (in the space of the bone), found once with a small bend
bon=lambda f,j:b.i[f"finger{f}-{j}.L"]; PN_={}; END={}
for f in "2345":
    b.reset(); X0={j:loc(b.skin(on(f"finger{f}-{j}"))).mean(0) for j in(1,2,3)}; put({f:(6.,0.,0.)}); X1={j:loc(b.skin(on(f"finger{f}-{j}"))).mean(0) for j in(1,2,3)}; b.reset()
    for j in(1,2,3):
        M=Wi@b.M[bon(f,j)]; p=M[:3,3]; d=un(X0[j]-p); v=X1[j]-X0[j]; v=un(v-d*(v@d)); PN_[f,j]=M[:3,:3].T@v; END[f,j]=M[:3,:3].T@(2*(X0[j]-p))
def side(f,j,a,c):   # 1 = the middle of the handle stands straight on the palm side of this bone, -1 = on the nail side
    M=Wi@b.M[bon(f,j)]; p=M[:3,3]; q_=p+M[:3,:3]@END[f,j]; m=(p+q_)/2; d=un(c-a); s_=un(q_-p); r=m-a; k=np.cross(s_,d); n=M[:3,:3]@PN_[f,j]
    if np.linalg.norm(k)<.2: v=a+d*(r@d)-m; return float(un(v)@n)
    k=un(k); g=float((a-m)@k); return float(np.sign(g)*(k@n))   # nearest line from the bone to the handle
def gap(P,a,c): d=un(c-a); t=np.clip((P-a)@d,0,np.linalg.norm(c-a)); return float((np.linalg.norm(P-a-t[:,None]*d,axis=1)-R_).min())
b.reset(); PP=loc(b.skin(PAL)); C=np.array(HF["c"],float)-y*(float(sys.argv[2]) if len(sys.argv)>2 else .010)
while gap(PP,C+A*.045,C-A*.050)>-.001: C=C-x*.0004   # the first handle lies in the palm
h1=np.stack([C+A*.040,C-A*.064]); sp=C+e*R_+A*.068; o_=dict(w=[],angles=[],h1=h1.round(5).tolist(),h2=[],spring=sp.round(5).tolist(),axis=np.cross(A,e).round(5).tolist())
HK=json.loads(sys.argv[3]) if len(sys.argv)>3 else {"5":[38,44,30,40],"4":[34,46,22,36]}   # 30 Dec 2026 (look 5u): the little finger lay straight BEHIND the handle: least bend of the middle and the end joint, closed and open
def hook(f,w,q):
    if f not in HK: return 0.
    h=HK[f]; k=w/.9; return 1.2*(max(0,h[0]+(h[2]-h[0])*k-q[1])+max(0,h[1]+(h[3]-h[1])*k-q[2]))
PREV={}; print(HF["angles"])
for w in(.9,.75,.6,.45,.3,.15,0):
    al=math.radians(20.5*w); rot=lambda v:(lambda d:sp+A*((d@A)*math.cos(al)-(d@e)*math.sin(al)*0)+e*((d@e)*math.cos(al)-(d@A)*math.sin(al))-A*(d@e)*math.sin(al)*0+A*(d@A)*0)(v-sp); h2=np.stack([rot(h1[0]+e*2*R_),rot(h1[1]+e*2*R_)]); o={"1":TH1}; s={}
    for f in "2345":   # the middle and the end part of the finger both lie on the moving handle, the first part does not go through it
        S2,S3,S1=[on(f"finger{f}-{j}") for j in "231"]; q=np.array(PREV.get(f,HF["angles"][f]),float); w0=np.array(PREV.get(f,HF["angles"][f]),float)
        def cost(q):
            put({f:list(q)}); X=[loc(b.skin(s_)) for s_ in(S2,S3,S1)]; g2,g3,g1=[gap(v,*h2) for v in X]; gh=min(gap(v,*h1) for v in X)
            return (abs(g2+.0008)*(1 if g2>-.0008 else 4)+abs(g3+.0008)*(1 if g3>-.0008 else 4)+max(0,-.0008-g1)*4+max(0,-.0010-gh)*4)*1000+(.05*float(np.abs(q-w0).sum())+.4*float(np.maximum(0,w0-q-.5).sum()) if w<.9 else .03*float(np.abs(q-[48.,32.,24.]).sum()))+.5*(max(0,6-q[1])+max(0,6-q[2])+max(0,q[1]-95)+max(0,q[2]-70)+max(0,(-22 if f=='5' else -10)-q[0]))+60*max(0,.75-side(f,2,*h2))+60*max(0,.60-side(f,3,*h2))+.02*abs((q[2]-HF["angles"][f][2])-.6*(q[1]-HF["angles"][f][1]))+hook(f,w,q)
        BEST=None   # three ways to begin: the last pose, and two hooks (29 Dec 2026: no finger bends back at its middle joint any more)
        for q in (np.array([48.,32.,24.]),np.array([22.,55.,25.]),np.array([10.,70.,45.]),np.array([-5.,60.,60.]),np.array([35.,75.,40.]),np.array([75.,60.,35.]),np.array([65.,75.,40.]),np.array([80.,40.,30.]),np.array([70.,45.,60.]),*([np.array(o['3'],float)] if f in '45' else [])) if w==.9 else (q,q+[4.,8.,5.],*([np.array(o['3'],float)] if f in '45' else [])):
            st=8.; c=cost(q)
            while st>.4:
                best=None
                for i in range(3):
                    for sg in(1,-1):
                        for j in(None,0,1,2):
                            if j==i: continue
                            for s2 in((0,) if j is None else (1,-1)):
                                p=q.copy(); p[i]+=sg*st
                                if j is not None: p[j]+=s2*st
                                v=cost(p)
                                if v<c-1e-6: c,best=v,p
                if best is None: st/=2
                else: q=best
            if BEST is None or c<BEST[0]-.3: BEST=(c,q)
        q=BEST[1]
        o[f]=[float(v) for v in q]; PREV[f]=o[f]; put({f:o[f]}); s[f]=([round(v) for v in q],[round(gap(loc(b.skin(s_)),*h2)*1000,1) for s_ in(S1,S2,S3)],round(gap(loc(b.skin(FI[f])),*h1)*1000,1),'side',round(side(f,2,*h2),2),round(side(f,3,*h2),2))
    put(o); print(w,s,"thumb to handles",round(gap(loc(b.skin(T)),*h1)*1000,1),round(gap(loc(b.skin(T)),*h2)*1000,1),"handles apart low",round((np.linalg.norm(h2[1]-h1[1])-2*R_)*1000,1),"mid",round((np.linalg.norm(h2.mean(0)-h1.mean(0))-2*R_)*1000,1),flush=True)
    o_["w"].append(w); o_["angles"].append({f:[v if isinstance(v,list) else round(float(v),2) for v in q] for f,q in o.items()}); o_["h2"].append(h2.round(5).tolist())
i_=np.argsort(o_["w"]); [o_.__setitem__(k,[o_[k][i] for i in i_]) for k in("w","angles","h2")]; json.dump(o_,open(HERE+"hinge/gripper.json","w"),indent=1)
