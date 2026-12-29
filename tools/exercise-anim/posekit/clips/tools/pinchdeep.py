"""pinchdeep.py <theta> <thick> <radius of the plates> [name]: a deep pinch (29 Dec 2026, look 5k, plate pinch): four straight fingers side by side, flat on one face of the plates; the thumb straight and flat on the other face;
the plates as deep in the hand as the skin lets them. Writes hinge/<name>.json like pinchgrip.py, and "c" = the middle of the plates in the wrist's space."""
import sys,json,math; from pk import *
import rowpose as RP
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; FL=json.load(open(HERE+"hinge/flathand.json"))["angles"]; TH_,W_,RP_=(float(x) for x in sys.argv[1:4]); NAME=sys.argv[4] if len(sys.argv)>4 else "pinch"
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
FI={f:np.concatenate([on(f"finger{f}-2"),on(f"finger{f}-3")]) for f in "2345"}; T1,T2,T3=(on(f"finger1-{j}") for j in(1,2,3)); z=un(np.array([-.0674,.2960,.9528])); y=un(np.array([0,1.,0])-z*z[1]); x=np.cross(y,z); x=x if x[0]>0 else -x
d=un(math.cos(math.radians(TH_))*y+math.sin(math.radians(TH_))*x); m=un(math.cos(math.radians(TH_))*x-math.sin(math.radians(TH_))*y)
def put(o):
    b.reset(); [b.eul(f"finger{f}-{j}.L",e if isinstance(e,(list,tuple)) else (e,0,0)) for f,v in o.items() for j,e in enumerate(v,1)]
o={f:[[FL[f][0]+TH_,0.,0.],FL[f][1]+4,FL[f][2]+3] for f in "2345"}; o["1"]=FL["1"]; tipz={"2":.043,"3":.021,"4":.001,"5":-.017}; A=None
for f in "3245":
    v=np.array([o[f][0][0],0.])
    def res(v):
        o[f][0]=[float(v[0]),0.,float(v[1])]; put(o); P=loc(b.skin(FI[f])); t=loc(b.tail(f"finger{f}-3.L")[None])[0]; return np.array([float((P@m).max())-(A if A is not None else FACE),float(t@z)-tipz[f]])
    if A is None: put(o); FACE=float((loc(b.skin(FI["3"]))@m).max())
    for _ in range(12):
        r=res(v); J=np.stack([(res(v+np.eye(2)[i])-r) for i in(0,1)],1); s=-np.linalg.lstsq(J,r,rcond=None)[0]; v=v+np.clip(s,-15,15)
    r=res(v); print("finger",f,v.round(1).tolist(),"miss mm",(r*1000).round(2).tolist())
    if A is None: A=FACE
put(o); tip=np.mean([loc(b.tail(f"finger{f}-3.L")[None])[0] for f in "23"],0); B=A+W_; HAND=np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(("wrist.L","metacarpal","finger")) and x.endswith(".L") for x in nm]))[0]
rng=np.random.default_rng(2); lo_,hi_=np.array([-80,-80,-95,-8,-12.]),np.array([85,80,95,30,30.]); zt=.036
def cost(v):
    o["1"]=[list(v[:3]),float(v[3]),float(v[4])]; put(o); P3,P2,P1=(loc(b.skin(i)) for i in(T3,T2,T1)); t0,t1,t2=loc(np.stack([b.head("finger1-3.L"),b.tail("finger1-3.L"),b.head("finger1-2.L")])); tw=un(t1-t0); tw2=un(t0-t2)
    h=P3@m; return abs(h.min()-B)*2500+max(0,B-(P2@m).min())*2500+abs(float(tw@m))*8+max(0,.93-float(tw@d))*25+max(0,.75-float(tw2@d))*12+abs(float(t1@z)-zt)*120+np.abs(v).sum()*.004,(round((h.min()-B)*1000,1),round(((P2@m).min()-B)*1000,1),"flat",round(float(tw@m),2),"down",round(float(tw@d),2),round(float(tw2@d),2),"z",round(float(t1@z),3),"tip over the middle fingertips",round(float((tip-t1)@d),3))
best=None; X=[np.clip(np.array(s0)+rng.normal(0,18,5)*[1,1,1,.4,.4],lo_,hi_) for s0 in([30.,0,15,3,8],[41.,-49,-11,-5,0]) for _ in range(350)]; q=[cost(v)[0] for v in X]
for i in np.argsort(q)[:8]:
    v,c=X[i].copy(),q[i]; s=10.
    for t in range(300):
        w=np.clip(v+rng.normal(0,s,5),lo_,hi_); cw=cost(w)[0]
        if cw<c: v,c=w,cw
        elif t%20==19: s*=.78
    if best is None or c<best[0]: best=(c,v)
c,v=best; print("thumb",v.round(1).tolist(),"cost",round(c,2),cost(v)[1])
o["1"]=[[round(float(a),1) for a in v[:3]],round(float(v[3]),1),round(float(v[4]),1)]; put(o); P=loc(b.skin(HAND)); h=P@m; S_=P[(h>A+.004)&(h<B-.004)]; tc=.018; need=lambda P_:[math.sqrt(max(0,(RP_+.003)**2-(p@z-tc)**2))+float(p@d) for p in P_ if abs(p@z-tc)<RP_]
sc=max(need(S_)); thumb=loc(b.skin(np.concatenate([T3,T2]))); on_=[float(tip@d-(p@d)) for p in thumb if p@m<B+.004]; top_=sc-RP_
td=max(float(p@d) for p in loc(b.skin(T3))); fd={f:max(float(p@d) for p in loc(b.skin(FI[f]))) for f in "2345"}; print("on the plates (cm): thumb",round((td-top_)*100,1),"fingers",{f:round((fd[f]-top_)*100,1) for f in fd})
cen=d*sc+z*tc+m*(A+W_/2); json.dump({"angles":o,"p":(cen).round(5).tolist(),"m":m.round(5).tolist(),"d":d.round(5).tolist(),"z":z.round(5).tolist(),"thick":W_,"c":cen.round(5).tolist()},open(HERE+f"hinge/{NAME}.json","w"),indent=1)
