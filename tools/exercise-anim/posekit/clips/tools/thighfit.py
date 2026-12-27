"""thighfit.py arm|hand [seconds]: finds the pose of the concentration curl (26 Dec 2026). arm = body, elbow on the inside of the left thigh, start and end of the forearm; hand = the open right hand on the right thigh.
Writes curls/thighfit.json (read by curls.py)."""
import sys,json,time,os
WT="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; sys.path.insert(0,WT+"pipeline/forgeanim")
sys.path.insert(0,HERE+"tools"); import pk,seat,arc,bar_gaps as BG; from pk import *
OUT=HERE+"curls/thighfit.json"; J=json.load(open(OUT)) if os.path.exists(OUT) else {}; rng=np.random.default_rng(2); b.reset(); REST=b.P.copy(); F=b.F; top=np.where(isb,nm,"").astype(str); on=lambda *p:np.any([np.char.startswith(top,q) for q in p],0)
X0=REST[:,0]; TL=F[(on("upperleg","lowerleg")&(X0>0))[F].all(1)]; TRK=isb&~ARM&~HEAD&~LEG; UP=np.where(on("upperarm","lowerarm01")&(X0>0))[0][::4]; FA=np.where(on("lowerarm02","wrist","finger")&(X0>0))[0][::8]; AT=np.where(on("upperarm02","lowerarm")&(X0>0))[0][::6]; TF=F[(TRK&(X0>-.02))[F].all(1)]
def body(p): return dict(loc=[0,0,p["z"]],rot=[p["lean"],0,0],bones={"clavicle.L":[0,0,0],**{f"spine0{k}":[p["flex"],0,0] for k in(2,3,4,5)},"neck01":[p["neck"],0,0],"head":[p["neck"],0,0]},foot=[p["fx"],p["fy"],.074],frot=[0,0,p["toe"]],knee=[p["kx"],-1.2,.62])
def arm(p,B,TT,S,w):
    f,o=math.radians(p["fwd"]),math.radians(p["out"]); up=np.array([math.sin(o),-math.sin(f)*math.cos(o),-math.cos(f)*math.cos(o)]); E=S+.2727*up; k=lambda n:p[n+"0"]+(p[n+"1"]-p[n+"0"])*(w*w if n=="turn" else w)
    lv=arc.crossed(dict(pivot=E.tolist(),pole=(TT.T@up).tolist(),cross=dict(r=k("r"),ang=k("ang"),turn=k("turn"),palm=k("palm")))); return lv,dict(B,bar=[0,*lv["at"][1:]],gx=lv["at"][0],pole=lv["pole"],axis=(TT.T@np.array(lv["handle"])).tolist(),step=.6),E
def look(p):
    B=body(p); pose(dict(B,bar=[0,-.4,.4],gx=.2,pole=[0,.3,-1],axis=[1,0,0])); TT=torso()[0]; S=b.head("upperarm01.L"); g=dict(S=S.round(3).tolist(),lean=round(BG.trunk_lean(b.head("spine05"),b.head("neck01")),1)); c=0; SE=seat.flat()[0]; ov=lambda v,lo,hi:max(0,lo-v,v-hi)
    for w in(0,.5,1):
        lv,q,E=arm(p,B,TT,S,w); P,I=pose(q); N=BG.normals(P,F); H=np.array(lv["at"]); M=np.eye(4); M[:3,:3]=frame(np.array(lv["handle"]),np.array([0,0,1.]) if abs(lv["handle"][2])<.99 else np.array([0,1.,0])); M[:3,3]=H; d=BG.weight(P,M)
        el=np.linalg.norm(b.head("lowerarm01.L")-E); t=BG.small_gap(P,N,UP,TL); a=BG.small_gap(P,N,AT,TF); v=dict(thigh=t,arm_trunk=a,db_trunk=d[TRK].min(),db_leg=d[LEG&isb].min(),db_head=d[HEAD&isb].min(),floor=float(BG.weight_points(M)[:,2].min()),up=H[2]-S[2],el=el,bend=I["elbow"],wrist=I["wrist"])
        v["seat"]=BG.box(P,M4((0,0,0),SE["at"]),SE["size"])[TRK|(LEG&isb)].min(); c+=100*ov(v["seat"],-.008,-.002)+300*ov(t,-.0035,-.0005)+100*ov(a,-.008,9)+60*ov(v["db_trunk"],.012,9)+60*ov(v["db_leg"],.03,9)+60*ov(v["db_head"],.053,9)+30*ov(v["floor"],.05,9)+150*max(0,el-.001)+.05*ov(v["wrist"],0,20)
        if w==0: c+=.08*ov(v["bend"],8,20)
        if w==1: c+=.2*ov(v["bend"],109,130)+15*ov(v["up"],-.12,.02)
        g[w]={k:round(float(x),3) for k,x in v.items()}
    return c+40*max(0,.30-p["fx"])+.03*ov(g["lean"],35,58),g
def search(p,s,fn,T,ks=None):
    t=time.time(); best=fn(p)[0]; sc=.7; n=0; ks=list(s)
    while time.time()-t<T and best>1e-3:
        q=dict(p); [q.__setitem__(k,q[k]+s[k]*sc*rng.normal()) for k in ks if rng.random()<.35]; c=fn(q)[0]; n+=1
        if c<best: best,p=c,q; sc=min(1.2,sc*1.3)
        else: sc=max(.04,sc*.98)
    print(n,"tries, cost",round(best,4)); return p
if __name__=="__main__":
    T=float(sys.argv[2]) if len(sys.argv)>2 else 100
    if sys.argv[1]=="arm":
        p=J.get("arm") or dict(z=.55,lean=38,flex=5,neck=-4,fx=.34,fy=-.42,toe=28,kx=.75,fwd=12,out=-8,r=.365,ang0=18,ang1=128,turn0=45,turn1=45,palm0=10,palm1=0)
        p=search(p,dict(z=.006,neck=.0,r0=.004,r1=.004,lean=6,flex=2,fx=.03,fy=.03,kx=.12,fwd=7,out=5,ang0=6,ang1=8,turn0=12,turn1=12,palm0=15,palm1=15),look,T); c,g=look(p); J["arm"]=p; [print(k,v) for k,v in g.items()]
    else:
        RP=pk.RP; grp={k:np.where(on(x)&(X0>0))[0][::2] for k,x in dict(palm="metacarpal",f2="finger2",f3="finger3",f4="finger4",f5="finger5",thumb="finger1").items()}; FO=np.where(on("lowerarm")&(X0>0))[0][::8]; B=body(J["arm"]); P,I=pose(dict(B,bar=[0,-.4,.4],gx=.3,pole=[0,.3,-1],axis=[1,0,0])); TT=torso()[0]; Q=BG.dense(P,TL); N=BG.dense(BG.normals(P,F),TL); N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
        hip,kn=np.array(I["hip"]),np.array(I["kneeP"]); print("hip",hip,"knee",kn); TQ=Q[np.linalg.norm(Q-(hip+.72*(kn-hip)),axis=1)<.14]; top_=TQ[TQ[:,2].argmax()]; hf0=dict(pk.HF)
        def sd(X): u=np.linalg.norm(Q-X.mean(0),axis=1); u=u<u.min()+.12; Q_,N_=Q[u],N[u]; d=np.linalg.norm(X[:,None]-Q_[None],axis=2); j=d.argmin(1); m=d[np.arange(len(X)),j]; h=((X-Q_[j])*N_[j]).sum(1); return np.where((h<0)&(m<.05),h,m)
        def made(p):
            hf={**hf0,"c":[.03,.095,0.],"axis":[-.06744,.29604,.95279],"angles":{**{f:[p["c"+f],p["k"]*p["c"+f]+8,8] for f in "2345"},"1":[[10+p["ta"],8+p["tb"],10+p["tc"]],5+p["td"],10+p["td"]]}}; RP.HF=hf; fit=(*RP.grasp(),hf); RP.HF=hf0; a,e=math.radians(p["az"]),math.radians(p["el"]); h=[-math.cos(a)*math.cos(e),-math.sin(a)*math.cos(e),math.sin(e)]
            return dict(B,bar=[0,p["y"],p["z"]],gx=p["x"],pole=(TT.T@un(np.array([p["px"],p["py"],.0]))).tolist(),axis=(TT.T@np.array(h)).tolist(),cock=p["cock"],step=.6,fit=fit),h,hf
        def lookh(p):
            q=made(p)[0]; P,I=pose(q); g={k:sd(P[i]) for k,i in grp.items()}; v={k:float(x.min()) for k,x in g.items()}; mean=float(np.clip(g["palm"],0,.05).mean()); fo=float(sd(P[FO]).min()); a=np.array(list(v.values())); c=np.array([p["c"+f] for f in "2345"]); at=float(BG.small_gap(P,BG.normals(P,F),AT[::3],TF))
            return 60*np.clip(-.0015-a,0,None).sum()+15*np.clip(a-.003,0,None).sum()+30*mean+.03*max(0,abs(p["el"])-20)+8*max(0,.015-fo)+.04*max(0,I["wrist"]-50)+.02*max(0,abs(I["twist"])-70)+.05*max(0,I["hand_mm"]-.3)+.02*np.clip(-3-c,0,None).sum()+.002*np.clip(c-40,0,None).sum()+.002*np.abs(np.diff(c)).sum()+30*max(0,-.005-at)+.02*max(0,p["cock"]*0+abs(p["az"]+60)-40)+.004*max(0,abs(p["ta"])+abs(p["tb"])+abs(p["tc"])-50),dict(mm={k:round(x*1000,1) for k,x in v.items()},mean=round(mean*1000,1),fore=round(fo*1000),I={k:I[k] for k in("wrist","twist","hand_mm","elbow","S","E")})
        p0=dict(x=float(top_[0]),y=float(top_[1]),z=float(top_[2])+.03,az=10.,el=0.,cock=0.,c2=12,c3=12,c4=12,c5=12,k=.8,px=1.,py=.0,ta=0.,tb=0.,tc=0.,td=0.); st=dict(x=.02,y=.03,z=.015,az=20,el=12,cock=15,c2=8,c3=8,c4=8,c5=8,k=.2,px=.2,py=.4,ta=12,tb=12,tc=12,td=10)
        p=J["hand"]["p"] if "hand" in J and "more" in sys.argv else min((dict(p0,cock=c,z=p0["z"]+dz,az=az) for c in(-60,-40,-20,0,20,40,60) for dz in(-.02,.01) for az in(-75,-45)),key=lambda p:lookh(p)[0]); p=search(p,st,lookh,T); print(lookh(p)[1],{k:round(v,2) for k,v in p.items()}); q,h,hf=made(p); J["hand"]=dict(p=p,at=[p["x"],p["y"],p["z"]],handle=h,pole=q["pole"],cock=p["cock"],fit={k:hf[k] for k in("angles","c","axis")})
    print({k:round(v,3) for k,v in J["arm"].items()}); json.dump(J,open(OUT,"w"),indent=1)
