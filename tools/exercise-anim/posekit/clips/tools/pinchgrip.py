"""pinchgrip.py <theta> <thick>: a pinch: four straight fingers on one flat face, the thumb on the other one (28 Dec 2026, plate pinch). theta = degrees the fingers bend at the knuckles, thick = the plates together (m). A third word = the name of the file (else pinch). Writes hinge/pinch.json: finger angles, place and way of the plate in the wrist's space:
"p" = the middle of the thumb's touch and the fingers' touch, "m" = from the fingers' face to the thumb's face, "d" = the way of the fingers (into the plate), "z" = across the hand."""
import sys,json,math; from pk import *
import rowpose as RP
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; FL=json.load(open(HERE+"hinge/flathand.json"))["angles"]; TH_,W_=float(sys.argv[1]),float(sys.argv[2])
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
FI={f:np.concatenate([on(f"finger{f}-2"),on(f"finger{f}-3")]) for f in "2345"}; T1,T2,T3=(on(f"finger1-{j}") for j in(1,2,3)); z=un(np.array([-.0674,.2960,.9528])); y=un(np.array([0,1.,0])-z*z[1]); x=np.cross(y,z); x=x if x[0]>0 else -x
d=un(math.cos(math.radians(TH_))*y+math.sin(math.radians(TH_))*x); m=un(math.cos(math.radians(TH_))*x-math.sin(math.radians(TH_))*y)   # m = out of the fingers' palm side
def put(o):
    b.reset(); [b.eul(f"finger{f}-{j}.L",e if isinstance(e,(list,tuple)) else (e,0,0)) for f,v in o.items() for j,e in enumerate(v,1)]
o={f:[FL[f][0]+TH_,FL[f][1]+4,FL[f][2]+3] for f in "2345"}; o["1"]=FL["1"]; put(o); A=float((loc(b.skin(FI["3"]))@m).max())   # the face lies on the middle finger
for f in "245":   # every finger comes to the same face
    lo,hi=-25.,45.
    for _ in range(18): k=(lo+hi)/2; o[f][0]=FL[f][0]+k; put(o); lo,hi=(k,hi) if float((loc(b.skin(FI[f]))@m).max())<A else (lo,k)
put(o); tip=np.mean([loc(b.tail(f"finger{f}-3.L")[None])[0] for f in "23"],0); B=A+W_; aim=tip-d*.062; rng=np.random.default_rng(2); lo_,hi_=np.array([-70,-80,-80,-5,-10.]),np.array([80,80,80,50,50.]); K0=b.M.copy()
def cost(v):
    o["1"]=[list(v[:3]),float(v[3]),float(v[4])]; put(o); P3,P2,P1=(loc(b.skin(i)) for i in(T3,T2,T1)); h=P3@m; t0,t1=loc(np.stack([b.head("finger1-3.L"),b.tail("finger1-3.L")])); tw=un(t1-t0); near=P3[np.argsort(h)[:12]].mean(0); dv=near-aim; dv=dv-m*(dv@m)
    P2=P2[P2@d>float(tip@d)-.085]; P2=P2 if len(P2) else P3   # only what lies beside the plate (its edge is 8 cm from the fingertips): the root of the thumb goes round the edge (29 Dec 2026: before, this made a thumb across the palm, cost 71)
    return abs(h.min()-B)*2500+max(0,B-(P2@m).min())*2500+abs(float(tw@m))*6+max(0,.35-float(tw@d))*6+abs(float(dv@d))*200+abs(float(dv@z))*150+np.abs(v).sum()*.006,(round((h.min()-B)*1000,1),round(((P2@m).min()-B)*1000,1),round(float(tw@m),2),round(float(tw@d),2),np.round(dv,3).tolist())
best=None; X=[np.array([35.,0,0,2,2])+rng.normal(0,18,5)*[1,1,1,.4,.4] for _ in range(500)]; X=[np.clip(x_,lo_,hi_) for x_ in X]; q=[cost(v)[0] for v in X]
for i in np.argsort(q)[:8]:
    v,c=X[i].copy(),q[i]; s=10.
    for t in range(260):
        w=np.clip(v+rng.normal(0,s,5),lo_,hi_); cw=cost(w)[0]
        if cw<c: v,c=w,cw
        elif t%20==19: s*=.78
    if best is None or c<best[0]: best=(c,v)
c,v=best; assert c<10,f"BAD FIT, cost {c:.1f}: nothing is written; change theta or thick"   # 29 Dec 2026: a fit with cost 71 was taken over unseen
print("thumb",v.round(1).tolist(),round(c,2),cost(v)[1]); o["1"]=[[round(float(a),1) for a in v[:3]],round(float(v[3]),1),round(float(v[4]),1)]; put(o); print({f:[round(a,1) for a in o[f]] for f in "2345"})
pt=tip-m*(tip@m)+m*(A+W_/2)   # p = beside the fingertips
json.dump({"angles":o,"p":pt.round(5).tolist(),"m":m.round(5).tolist(),"d":d.round(5).tolist(),"z":z.round(5).tolist(),"thick":W_},open(HERE+"hinge/"+(sys.argv[3] if len(sys.argv)>3 else "pinch")+".json","w"),indent=1)
