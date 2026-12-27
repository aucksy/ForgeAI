"""cupthumb.py: a new thumb for presses/cupup.json: beside the handle, in front of it, off the other thumb"""
import cup; from cup import *; J=json.load(open(HERE+"presses/cupup.json")); o={k:v for k,v in J["fit"]["angles"].items()}; Rh,X=np.array(J["rot"]),np.array(J["point"]); b.reset()
for k,v in o.items():
    if k!="1": [b.eul(f"finger{k}-{j}.L",(e,0,0)) for j,e in enumerate(v,1)]
T=np.concatenate(fing[1]); t1=len(fing[1][0]); F2=b.skin(np.concatenate([np.concatenate(fing[2]),np.concatenate(fing[3]),on("metacarpal1","metacarpal2","metacarpal3")])); K0=b.M.copy(); rng=np.random.default_rng(3); lo,hi=np.array([-40,-60,-60,-5,-5.]),np.array([60,60,60,60,60.])
print("rest tip",mv(b.tail("finger1-3.L"),Rh,X).round(3))
def cost(x):
    b.M=K0.copy(); b.eul("finger1-1.L",x[:3]); b.eul("finger1-2.L",(x[3],0,0)); b.eul("finger1-3.L",(x[4],0,0)); Q=b.skin(T); W=mv(Q,Rh,X); d=sd(W); fd=np.linalg.norm(Q[t1:,None]-F2[None],axis=2).min(); tip=mv(b.tail("finger1-3.L"),Rh,X)
    return max(0,-d.min()-.0012)*900+max(0,d[t1:].min()+.0005)*150+max(0,.004-fd)*500+max(0,.002-W[:,0].min())*900+max(0,tip[0]-.032)*300+max(0,tip[1]-.012)*150+np.abs(x).sum()*.0035,(round(d.min()*1000,1),round(d[t1:].min()*1000,1),round(fd*1000,1),round(W[:,0].min()*1000,1),tip.round(3).tolist())
Xs=rng.uniform(lo,hi,(2200,5)); Xs[0]=0; q=[cost(x)[0] for x in Xs]; best=None
for i in np.argsort(q)[:5]:
    x,qx=Xs[i].copy(),q[i]; s=10.
    for t in range(260):
        y=np.clip(x+rng.normal(0,s,5),lo,hi); qy=cost(y)[0]
        if qy<qx: x,qx=y,qy
        elif t%20==19: s*=.75
    print(round(qx,3),x.round(1).tolist(),cost(x)[1])
    if best is None or qx<best[0]: best=(qx,x)
x=best[1]; J["fit"]["angles"]["1"]=[[float(v) for v in x[:3].round(1)],float(x[3].round(1)),float(x[4].round(1))]; json.dump(J,open(HERE+"presses/cupup.json","w"),indent=1)
