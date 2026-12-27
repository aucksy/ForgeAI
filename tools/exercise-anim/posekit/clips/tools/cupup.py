"""cupup.py [seed]: the open hands of an overhead dumbbell extension (27 Dec 2026): cup.py with the fingers pointing BACK under the top plate, so the palms look up while the arms are up.
Same search and same file form; writes presses/cupup.json. The wrist is judged at both ends of the move: forearm up with the dumbbell's top end leaning TOP degrees forward,
and forearm back and down with the dumbbell upright."""
import sys,json,math,time; import numpy as np; import cup; from cup import *
TOP=math.radians(18); UPW=un(np.array([-.12,math.sin(TOP),math.cos(TOP)])); B_=math.radians(37+20); DOWNW=un(np.array([-.12,math.cos(B_),-math.sin(B_)]))   # at the bottom the top end leans 20 degrees back   # elbow -> wrist in the dumbbell's frame, left arm
def place(tilt,yaw,pitch,x,y,drop=0):
    t,w,p=(math.radians(v) for v in(tilt,yaw,pitch)); f=np.array([math.sin(w)*math.cos(p),math.cos(w)*math.cos(p),math.sin(p)]); up=np.array([0,0,1.]); u=un(up-f*(up@f)); inn=np.cross(u,f) if np.cross(u,f)[0]<0 else -np.cross(u,f); N=un(u*math.cos(t)+inn*math.sin(t)); a=np.cross(N,f); a=a if np.linalg.det(np.stack([f,a,N],1)@H0.T)>0 else -a
    return np.stack([f,a,N],1)@H0.T,np.array([x,y,0.]),N
old=cup.fit
def fit(par,full=False):
    Rh,X,o,g,_,W=old(par,full); w=[math.degrees(math.acos(np.clip(-d@(Rh@FD),-1,1))) for d in(UPW,DOWNW)]
    return Rh,X,o,g,(max(w[0]-30,w[1]-5),0,[round(v,1) for v in w]),W
four=np.concatenate([np.concatenate(fing[k]) for k in(2,3,4,5)]+[palm])
def score(p,full=False):
    r=fit(p,full); Rh,X,o,g,arm,W=r; w=arm[2]; cross=max(0,.002-float(mv(b.skin(four),Rh,X)[:,0].min()))*1000   # the thumb is fitted later
    return max(0,max(min(v) for v in g.values()))*3+max(0,-min(min(v) for v in g.values())-1.3)*6+max(0,w[0]-72)*.35+max(0,w[1]-60)*.35+sum(max(0,-v[0]-5)*.35 for v in o.values())+sum(abs(o[k][i]-o[k+1][i]) for k in(2,3,4) for i in(0,1,2))*.03+cross*.8+sum(min(20,max(0,v[2]-1))*.25 for v in g.values())+abs(p[1])*.03,r
cup.place,cup.fit=place,fit
if __name__=="__main__":
    T0=time.time(); rng=np.random.default_rng(int(sys.argv[1]) if len(sys.argv)>1 else 0); top=[]
    for p0 in((15,-5,5,.055,-.02,.002),(20,-15,10,.065,-.02,.002),(5,5,0,.058,-.035,.002),(0,0,5,.062,-.01,.002)):
        p=np.array(p0,float); q=score(p)[0]; s=np.array([10,10,10,.010,.012,.004])
        for t in range(110):
            y=p+rng.normal(0,1,6)*s; y[5]=np.clip(y[5],0,.02); y[3]=np.clip(y[3],.042,.10); y[4]=np.clip(y[4],-.05,.02); qy=score(y)[0]
            if qy<q: p,q=y,qy
            elif t%15==14: s*=.75
        top.append((q,p)); print(round(q,2),p.round(3).tolist(),round(time.time()-T0),"s",flush=True)
    q,p=min(top,key=lambda r:r[0]); p=p.round(3); q,r=score(p,True); settle(r); Rh,X,o,g,arm,W=r; print("fine",round(q,2),p.tolist(),o,g,"wrist up / down",arm[2]); x,c=thumb(p,r); print("thumb",x.round(1).tolist(),c)
    o[1]=[[float(v) for v in x[:3].round(1)],float(x[3].round(1)),float(x[4].round(1))]; b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]])
    json.dump({"fit":{"r":.0165,"angles":o,"c":(Wi@np.r_[PC,1])[:3].round(5).tolist(),"axis":(Wi[:3,:3]@ax).round(5).tolist()},"point":X.round(5).tolist(),"rot":Rh.round(6).tolist(),"axis":(Rh@ax).round(5).tolist(),"par":p.tolist()},open(HERE+"presses/cupup.json","w"),indent=1)
    b.reset(); [b.eul(f"finger{k}-{j}.L",e if isinstance(e,list) else (e,0,0)) for k,v in o.items() for j,e in enumerate(v,1)]; Q=mv(b.P.copy() if False else b.skin(),Rh,X); np.save(HERE+"presses/cupup_hand.npy",Q[allh]); print("seconds",round(time.time()-T0))
