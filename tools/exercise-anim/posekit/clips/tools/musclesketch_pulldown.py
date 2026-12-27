"""musclesketch_pulldown.py <out.png>: the recipe's muscles on the athlete: rest pose from behind, start / end from the clip's camera, then close. No Blender."""
import sys,os,json; OUT=sys.argv.pop(); W_="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; S_=json.load(open(W_+"specs/lat_pulldown.json"))
for k,v in S_["env"].items(): os.environ[k]=v if isinstance(v,str) else json.dumps(v)
sys.path.insert(0,W_+"pipeline/forgeanim")
import write_pulldown as R_, muscle_map as M; from pk import *
b.reset(); P0=b.P; F=b.F; N=np.zeros_like(P0); n=np.cross(P0[F[:,2]]-P0[F[:,0]],P0[F[:,3]]-P0[F[:,1]]); [np.add.at(N,F[:,i],n) for i in range(4)]
N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
aw=b.W[:,[x.startswith(("upperarm","lowerarm","wrist","finger","metacarpal")) for x in b.names]].sum(1); S,E=b.H[b.i["upperarm01.L"]],b.H[b.i["lowerarm01.L"]]
im=M.pictures(S_["primary"],S_["secondary"],P0,N,S,E); ut,ua=M.loops(P0,N,F,aw,S,E)
k=6; g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v])
def cut(Q): return np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j]),(g[i+1],g[j]),(g[i+1],g[j+1]),(g[i],g[j+1]))],1) for i in range(k) for j in range(k)])
def look(im,uv): h,w_=im.shape[:2]; return im[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w_).astype(int),0,w_-1)]
c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,(ut,ua))]; arm=c[1][:,:2].max(1)>.5; m=np.where(arm[:,None],c[1],c[0])
short=np.array([x.startswith(("root","pelvis")) or x.startswith("upperleg01") for x in nm])[np.tile(F[:,0],k*k)]
col=np.array([232,230,228.])*np.ones((len(m),1)); col[m[:,0]>.5]=(255,122,26); col[m[:,1]>.5]=(255,192,138); col[short]=(75,80,90); l=m[:,2:]; col=col*(1-l*.8)
q0=cut(P0[F]); up=q0[:,:,2].mean(1)>1.0; mid=np.array([.0,0,1.33]); r=[np.hstack([K.draw([(q0[up],col[up])],y,p,mid,.84,520) for y,p in((180,4),(140,14),(100,5))])]
half=np.tile(P0[F][:,:,0].mean(1)>=-1e-6,k*k); CY,CP=S_["camera"]["yaw"],S_["camera"]["pitch"]; big=[]; near=[]
for t in(0,1/2.0,1.0):
    qq=R_.q_at(t); q=cut(R_.bighead(pose(qq)[0])[F])[half]; body=(np.concatenate([q,(q*[-1,1,1])[:,::-1]]),np.concatenate([col[half]]*2))
    if t in(0,1.0): big.append(K.draw([body]+R_.drawn(qq["bar"]),CY,CP,np.array([0,-.35,1.09]),2.55,780))
    near.append(K.draw([body],CY,CP,np.array([0,.02,1.13 if t else 1.2]),.92,520))
K.cv2.imwrite(OUT,np.vstack(r+[np.hstack(big)]+[np.hstack(near)]))
if os.environ.get("TRY"):   # other camera angles for the end pose
    o=[]
    for y in(140,152,164): o.append(np.vstack([K.draw([(np.concatenate([q_:=cut(R_.bighead(pose(R_.q_at(t))[0])[F])[half],(q_*[-1,1,1])[:,::-1]]),np.concatenate([col[half]]*2))]+R_.drawn(R_.q_at(t)["bar"]),y,CP,np.array([0,-.35,1.09]),2.55,560) for t in(0,1.)]))
    K.cv2.imwrite(os.environ["TRY"],np.hstack(o))
