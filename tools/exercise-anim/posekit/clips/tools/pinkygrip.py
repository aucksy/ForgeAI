"""pinkygrip.py [finger 5]: hand gripper: the little finger, fitted from the closed fist outwards: it hooks round the moving handle when the handles meet and stays on it while they open (30 Dec 2026, look 5u). Writes it into hinge/gripper.json."""
import json,math,sys; from pk import *
F="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/gripper.json"; G=json.load(open(F)); R_=.010; f=sys.argv[1] if len(sys.argv)>1 else "5"
b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); on=lambda p:np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(p) for x in nm]))[0]; loc=lambda P:(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]
S=[on(f"finger{f}-{j}") for j in(1,2,3)]; h1=np.array(G["h1"]); un_=lambda v:v/np.linalg.norm(v)
def gap(P,h): d=h[1]-h[0]; L=np.linalg.norm(d); d=d/L; t=np.clip((P-h[0])@d,0,L); return float((np.linalg.norm(P-h[0]-t[:,None]*d,axis=1)-R_).min())
def put(q):
    b.reset(); [b.eul(f"finger{f}-{j}.L",(float(q[j-1]),0,0)) for j in(1,2,3)]; return [loc(b.skin(s)) for s in S]
def round_(X,h):   # how far the finger tip has gone round the handle: 0 = beside its far side, 90 = on the near side, 180 = at the palm
    d=un_(h[1]-h[0]); T=X[2][np.argsort(-np.linalg.norm(X[2]-X[0].mean(0),axis=1))[:12]].mean(0); far=h[0]+d*((T-h[0])@d); v=T-far; e=un_(np.array(G["h2"][-1][1])-np.array(G["h2"][0][1])); e=un_(e-d*(e@d)); k=np.cross(d,e); a=math.degrees(math.atan2(v@k,v@e)); return a,T
un=un_; isn=lambda f,j:b.i[f"finger{f}-{j}.L"]; PN_={}; END={}   # 30 Dec 2026 evening: the handle must stand on the PALM side of the middle and the end bone (the same test as side() in gripfit.py)
b.reset(); X0=[x.mean(0) for x in put([0,0,0])]; X1=[x.mean(0) for x in put([6,0,0])]; b.reset()
for j in(1,2,3):
    M=Wi@b.M[isn(f,j)]; p_=M[:3,3]; d_=un(X0[j-1]-p_); v_=X1[j-1]-X0[j-1]; v_=un(v_-d_*(v_@d_)); PN_[j]=M[:3,:3].T@v_; END[j]=M[:3,:3].T@(2*(X0[j-1]-p_))
def side(j,h):
    M=Wi@b.M[isn(f,j)]; p=M[:3,3]; q_=p+M[:3,:3]@END[j]; m=(p+q_)/2; d=un(h[1]-h[0]); s_=un(q_-p); r=m-h[0]; k=np.cross(s_,d); n=M[:3,:3]@PN_[j]
    if np.linalg.norm(k)<.2: return float(un(h[0]+d*(r@d)-m)@n)
    k=un(k); return float(np.sign((h[0]-m)@k)*(k@n))
def cost(q,h,p,w):
    X=put(q); g=[gap(x,h) for x in X]; gh=min(gap(x,h1) for x in X)
    return 1000*(sum(5*max(0,-.0008-v) for v in g)+5*max(0,-.0008-gh)+abs(g[2]+.0005)+(.8 if w<.65 else .3)*abs(g[1]))+(.03*float(np.abs(q-p).sum()) if p is not None else 0)+60*max(0,.75-side(2,h))+60*max(0,.60-side(3,h))+1.*(max(0,5-q[1])+max(0,8-q[2])+max(0,q[1]-95)+max(0,q[2]-65)+max(0,q[0]-88)+max(0,-8-q[0]))
def fit(starts,h,p,w):
    B=None
    for s in starts:
        q=np.array(s,float); st=8.; c=cost(q,h,p,w)
        while st>.4:
            best=None
            for i in range(3):
                for sg in(1,-1):
                    for j in(None,0,1,2):
                        if j==i: continue
                        for s2 in((0,) if j is None else(1,-1)):
                            v=q.copy(); v[i]+=sg*st
                            if j is not None: v[j]+=s2*st
                            k=cost(v,h,p,w)
                            if k<c-1e-6: c,best=k,v
            if best is None: st/=2
            else: q=best
        if B is None or c<B[0]: B=(c,q)
    return B
P=None
for i,w in enumerate(G["w"]):
    h=np.array(G["h2"][i]); st=[[24,56,44],[10,70,45],[-5,60,60],[35,75,40],[60,50,50],[75,55,35],[50,65,50],[85,45,35],[40,70,60]] if P is None else [P,P-[6,4,2],P-[2,8,4],P-[12,0,0]]
    c,q=fit(st,h,P,w); P=q; X=put(q); a,T=round_(X,h); print("open %.2f"%w,q.round(),"cost %.1f"%c,"gaps mm",[round(gap(x,h)*1000,1) for x in X],"palm handle %.1f"%(1000*min(gap(x,h1) for x in X)),"round %.0f"%a,"side %.2f %.2f"%(side(2,h),side(3,h)),flush=True); G["angles"][i][f]=[round(float(v),2) for v in q]
json.dump(G,open(F,"w"),indent=1)
