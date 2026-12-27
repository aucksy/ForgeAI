"""musclesketch_bench.py <out.png>: chest, front shoulder and triceps on the athlete: rest pose (front, side, back), then start / end of the bench press. No Blender."""
import sys,os; OUT=sys.argv.pop(); os.environ["FA_FRONT"]="1"; os.environ.update(FA_FIBRE=".0011",FA_BORDER=".0026")
sys.path.insert(0,"D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/pipeline/forgeanim")
from pk import *; import bench as B, muscle_map as M
b.reset(); P0=b.P; F=b.F; N=np.zeros_like(P0); n=np.cross(P0[F[:,2]]-P0[F[:,0]],P0[F[:,3]]-P0[F[:,1]]); [np.add.at(N,F[:,i],n) for i in range(4)]
N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
aw=b.W[:,[x.startswith(("upperarm","lowerarm","wrist","finger","metacarpal")) for x in b.names]].sum(1); S,E=b.H[b.i["upperarm01.L"]],b.H[b.i["lowerarm01.L"]]
im=M.pictures(["chest"],["triceps","front_delts"],P0,N,S,E); ut,ua=M.loops(P0,N,F,aw,S,E); print("pictures",im[0].shape,im[1].shape)
k=5; g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v])
def cut(Q): return np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j]),(g[i+1],g[j]),(g[i+1],g[j+1]),(g[i],g[j+1]))],1) for i in range(k) for j in range(k)])
def look(im,uv): h,w_=im.shape[:2]; return im[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w_).astype(int),0,w_-1)]
c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,(ut,ua))]; m=np.maximum(c[0],c[1])
short=np.array([x.startswith(("root","pelvis")) or x.startswith("upperleg01") for x in nm])[np.tile(F[:,0],k*k)]
col=np.array([232,230,228.])*np.ones((len(m),1)); col[m[:,0]>.5]=(255,122,26); col[m[:,1]>.5]=(255,192,138); col[short]=(75,80,90); l=m[:,2:]; col=col*(1-l*.8)
q0=cut(P0[F]); up=q0[:,:,2].mean(1)>1.05; mid=np.array([.0,0,1.36]); r=[np.hstack([K.draw([(q0[up],col[up])],y,p,mid,.84,520) for y,p in((0,0),(60,5),(150,5))])]
L=P0[F][:,:,0].mean(1)>=-1e-6; half=np.tile(L,k*k); r2=[]
for n_ in B.POS:
    q=cut(bigh[F])[half] if (bigh:=B.bighead(pose(B.POS[n_])[0])) is not None else 0
    it=[(np.concatenate([q,(q*[-1,1,1])[:,::-1]]),np.concatenate([col[half]]*2))]+barbell(B.POS[n_]["bar"])+draw_parts(B.PARTS); r2.append(K.draw(it,B.CAM[0],B.CAM[1],np.array([0,.3,.68]),1.9,780))
z=[]
for n_ in B.POS:   # near side of the chest and the near arm, close
    q=cut(B.bighead(pose(B.POS[n_])[0])[F])[half]; d=np.linalg.norm(q.mean(1)-[.18,.5,.65],axis=1)<.36; z.append(K.draw([(np.concatenate([q[d],(q[d]*[-1,1,1])[:,::-1]]),np.concatenate([col[half][d]]*2))],B.CAM[0],B.CAM[1],np.array([.14,.47,.66]),.72,780))
r2=[np.hstack(r2)]+[np.hstack(z)]
K.cv2.imwrite(OUT,np.vstack(r+r2))
