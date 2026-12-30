"""griptry.py: hand gripper: where must the handles lie so that ALL four finger tips come over the near face of the finger handle, seen by the camera of the film? (30 Dec 2026, look 5w)
A library of finger poses (4 fingers), then many places of the handles. cover = mm that the tip lies over the handle's far edge, on the camera side. "now" = the table of hinge/gripper.json."""
import json,math,sys,itertools,os,time; from pk import *
import rowpose as RP
import sketch as K
os.makedirs("D:/Apps/_tmp/animations/hg",exist_ok=True)   # griptry.py first (it writes the library there), then griptry2.py or gripfit2.py; delete the folder after it
F="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/gripper.json"; G=json.load(open(F)); HF=RP.HF; R_=float(os.environ.get("RH",".010")); LIB_="D:/Apps/_tmp/animations/hg/lib.npz"
MW=np.array([[-0.987,0.159,0],[-0.146,-0.911,0.385],[0.061,0.38,0.923]]); c_,r_,u_=[MW.T@np.array(v) for v in K.cam(-78,14)]   # camera of the film in the space of the wrist
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); on=lambda *p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]; PAL=loc(b.skin(on("wrist","metacarpal")))
S={(f,j):on(f"finger{f}-{j}") for f in "2345" for j in(1,2,3)}
QS=np.array([(a,m,d,s) for a in range(-5,90,5) for m in range(5,100,8) for d in range(6,70,9) for s in(-8,0,8)],float)
def put(f,q): b.eul(f"finger{f}-1.L",(float(q[0]),0,float(q[3]) if len(q)>3 else 0)); b.eul(f"finger{f}-2.L",(float(q[1]),0,0)); b.eul(f"finger{f}-3.L",(float(q[2]),0,0))
def fast(f):   # only the bones of this finger move: skin by hand
    ks=[b.i[f"finger{f}-{j}.L"] for j in(1,2,3)]; idx=np.concatenate([S[f,j] for j in(1,2,3)]); W=b.W[idx]; W=np.asarray(W.todense()) if hasattr(W,"todense") else W; P_=np.c_[b.P[idx],np.ones(len(idx))]; O=[]
    b.reset(); base=np.einsum("vb,bij->vij",np.delete(W,ks,1),np.delete(np.einsum("bij,bjk->bik",b.M,b.Ri),ks,0))
    for q in QS:
        b.reset(); put(f,q); A=b.M[ks]@b.Ri[ks]; X=base+np.einsum("vb,bij->vij",W[:,ks],A); O.append((Wi@np.einsum("vij,vj->vi",X,P_).T).T[:,:3])
    return np.array(O,np.float32)
if __name__=="__main__":
    t=time.time(); L={f:fast(f) for f in "2345"}; np.savez(LIB_,**{"f"+f:L[f] for f in L}); print("lib",{f:L[f].shape for f in L},round(time.time()-t,1),"s")
    b.reset(); put("5",(40,40,20,0)); X=loc(b.skin(np.concatenate([S["5",j] for j in(1,2,3)]))); i=int(np.abs(QS-[40,37,24,0]).sum(1).argmin()); print("check",QS[i],float(np.abs(L["5"][i]-X).max())*1000,"mm (small = right)")
    print("finger bones mm",{f:[round(float(np.linalg.norm(b.R[b.i[f'finger{f}-{j+1}.L']][:3,3]-b.R[b.i[f'finger{f}-{j}.L']][:3,3]))*1000,1) for j in(1,2)] for f in "2345"})
    print("cam",np.round(c_,2),"right",np.round(r_,2),"up",np.round(u_,2),"A",np.round(HF["axis"],2))
