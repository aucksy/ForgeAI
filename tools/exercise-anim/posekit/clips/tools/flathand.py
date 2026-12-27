"""The open flat hand (26 Dec 2026): palm, fingers and thumb lie on one plane. Writes hinge/flathand.json in the form of the recipe's grip fit (left wrist bone's space):
angles, c = a point of the plane under the middle of the palm, axis = across the hand (little finger to index finger), n = out of the palm. For a hand that leans on a bench or a wall."""
import json,itertools,numpy as np
from pk import *
import rowpose as RP
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"
def skin(ang):
    b.reset(); W=np.linalg.inv(b.M[b.i["wrist.L"]])
    for f,v in ang.items():
        for j,e in enumerate(v,1): b.eul(f"finger{f}-{j}.L",e if isinstance(e,(list,tuple)) else (e,0,0))
    P=b.skin(); h=lambda n:(W@np.r_[b.head(n),1])[:3]; return P@W[:3,:3].T+W[:3,3],h
top=np.array([str(x) for x in nm]); on=lambda *p:isb&np.array([x.startswith(p) and x.endswith(".L") for x in top])
A0={k:[0,0,0] for k in "12345"}; P,h=skin(A0)
kn=[h(f"finger{k}-1.L") for k in "2345"]; ax=un(kn[0]-kn[3]); mid=(kn[1]+kn[2])/2; ln=un(mid-ax*(mid@ax)); n=np.cross(ax,ln)
f,_=skin({**A0,"3":[40,40,0]}); i3=on("finger3-3"); n=n if ((f-P)[i3].mean(0)@n)>0 else -n   # toward the side the fingers curl to
palm=on("wrist","metacarpal")|on("finger2-1","finger3-1","finger4-1","finger5-1"); Q=P[palm]; al=Q@ln; L=mid@ln
heel=palm.copy(); heel[palm]=al<.35*L; front=palm.copy(); front[palm]=al>.75*L
for _ in range(20):   # the plane that touches heel of the hand and the pads under the fingers
    H=P@n; a,c=np.where(heel)[0],np.where(front)[0]; i,j=a[H[a].argmax()],c[H[c].argmax()]; v=P[j]-P[i]; v-=ax*(v@ax); n2=np.cross(ax,un(v)); n2=n2 if n2@n>0 else -n2; n=un(n2)
D=float((P[heel|front]@n).max()); print("palm length",round(L,3),"plane",n.round(3),"heel, front",round(float((P[heel]@n).max()-D)*1000,1),round(float((P[front]@n).max()-D)*1000,1))
pc={(k,q):on(f"finger{k}-{q+1}") for k in "12345" for q in range(3)}; low=lambda P,k,q:float((P[pc[k,q]]@n).max()-D)*1000
F4="2345"; V=np.zeros((4,3)); mk=lambda V:{**A0,**{k:V[i].tolist() for i,k in enumerate(F4)}}; res=lambda V:(lambda P:np.array([[low(P,k,q)+.5 for q in range(3)] for k in F4]))(skin(mk(V))[0]); w_=.05   # w_: mm for each degree, keeps the fingers near their own easy shape
for _ in range(12):
    r=res(V); Jc=np.stack([(res(V+np.eye(3)[q]*2.)-r)/2. for q in range(3)],2)
    for i in range(4): A_=np.vstack([Jc[i],np.eye(3)*w_]); V[i]=np.clip(V[i]+.7*np.linalg.lstsq(A_,np.r_[-r[i],-w_*V[i]],rcond=None)[0],-30,35)
ang={k:V[i].round(1).tolist() for i,k in enumerate(F4)}
def rt(x): P=skin({**ang,"1":[x[:3].tolist(),float(x[3]),float(x[4])]})[0]; g=[low(P,"1",q) for q in range(3)]; return np.array([max(0,g[0]-.3)*2,g[1]+.5,g[2]+.5])
x=np.array([0,-10,-15,0,0.]); rw=np.array([.04,.04,.04,.07,.07])
for _ in range(16): r=rt(x); Jc=np.stack([(rt(x+np.eye(5)[q]*2.)-r)/2. for q in range(5)],1); x=np.clip(x+.6*np.linalg.lstsq(np.vstack([Jc,np.diag(rw)]),np.r_[-r,-rw*x],rcond=None)[0],-45,45)
best=(0,[x[:3].round(1).tolist(),*x[3:].round(1).tolist()])
ang["1"]=best[1]; P,_=skin(ang); print(ang,{k:[round(float((P[on(f"finger{k}-{q}")]@n).max()-D)*1000,1) for q in(1,2,3)] for k in "12345"})
c=ln*(.6*L)+n*D; c+=ax*float((mid)@ax)
json.dump(dict(r=.016,angles=ang,c=c.round(5).tolist(),axis=ax.round(5).tolist(),n=n.round(5).tolist()),open(HERE+"hinge/flathand.json","w"))
P,h=skin(ang); print("joints over the plane (mm), base to tip",{k:[round((D-float(h(f"finger{k}-{q}.L")@n))*1000,1) for q in(1,2,3)] for k in "12345"})
P0,h0=skin(A0); print("at rest",{k:[round((D-float(h0(f"finger{k}-{q}.L")@n))*1000,1) for q in(1,2,3)] for k in "12345"},{k:[round(low(P0,k,q),1) for q in range(3)] for k in "12345"})
