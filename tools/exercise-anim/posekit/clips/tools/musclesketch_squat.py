"""musclesketch_squat.py <out.png>: the recipe's muscles and the shorts on the athlete: rest pose, start / end from the clip's camera, then close. No Blender."""
import sys,os,json; OUT=sys.argv.pop(); W_="D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/"; S_=json.load(open(W_+"specs/barbell_back_squat.json"))
for k,v in S_["env"].items(): os.environ.setdefault(k,v if isinstance(v,str) else json.dumps(v))
sys.path.insert(0,W_+"pipeline/forgeanim")
import write_squat as R_, muscle_map as M; from pk import *
b.reset(); P0=b.P.copy(); F=b.F; N=R_.BG.normals(P0,F); sel=lambda *p:b.W[:,[x.startswith(p) for x in b.names]].sum(1)
aw=sel("upperarm","lowerarm","wrist","finger","metacarpal"); lw=sel("upperleg","lowerleg","foot","toe"); S,E,H,Kn=[b.H[b.i[x]] for x in("upperarm01.L","lowerarm01.L","upperleg01.L","lowerleg01.L")]
im=M.pictures(S_["primary"],S_["secondary"],P0,N,S,E)+[M.leg_picture(S_["primary"],S_["secondary"],P0,N,H,Kn)]; uv=list(M.loops(P0,N,F,aw,S,E))+[M.leg_loops(P0,F,lw,H,Kn)]
k=6; g=np.linspace(0,1,k+1); w=lambda u,v:np.array([(1-u)*(1-v),u*(1-v),u*v,(1-u)*v])
def cut(Q): return np.concatenate([np.stack([np.einsum("c,fcd->fd",w(*c),Q) for c in((g[i],g[j]),(g[i+1],g[j]),(g[i+1],g[j+1]),(g[i],g[j+1]))],1) for i in range(k) for j in range(k)])
def look(im,uv): h,w_=im.shape[:2]; return im[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*w_).astype(int),0,w_-1)]
c=[look(i,cut(u.reshape(-1,4,2)).mean(1)) for i,u in zip(im,uv)]
def paint(base,layers):
    col=np.array(base)*np.ones((len(layers[0]),1)); ln=np.zeros((len(col),1))
    for m in layers: col[m[:,0]>.5]=(255,122,26); col[m[:,1]>.5]=(255,192,138); ln=np.maximum(ln,m[:,2:])
    return col*(1-ln*.8)
skin=paint((232,230,228.),c); q0=cut(P0[F]); n0=cut(N[F]); cz=q0.mean(1); HEM=float(os.environ.get("FA_HEM",.25)); hz=H[2]-HEM; ws=H[2]+.115
# the shorts as character.py cuts them: flat waist, hem that rises outward; the shell stands off the skin, more toward the hem
notarm=cut(aw[F][:,:,None]).mean((1,2))<.5; short=notarm&(cz[:,2]<ws)&(cz[:,2]>hz+.012+.13*(np.abs(cz[:,0])-.11))
off=.0065+.016*np.clip((H[2]+.02-q0[:,:,2])/(H[2]+.02-hz),0,1)**.8; cloth=paint((75,80,90.),[c[0]]+([c[2]] if os.environ.get("QUADSHORT") else []))
def body(P,mirror=False):
    n=R_.BG.normals(P,F); q=cut(P[F]); s=q[short]+cut(n[F])[short]*off[short][:,:,None]; q=np.concatenate([q[~short],s]); col=np.concatenate([skin[~short],cloth[short]])
    h=np.concatenate([cz[~short,0],cz[short,0]])>=-1e-6; q,col=q[h],col[h]; return (np.concatenate([q,(q*[-1,1,1])[:,::-1]]),np.concatenate([col,col]))
if __name__=="__main__":
    CY,CP=S_["camera"]["yaw"],S_["camera"]["pitch"]; mid=np.array([0,0,.88]); rest=body(P0); low=lambda it:(it[0][it[0][:,:,2].mean(1)<1.35],it[1][it[0][:,:,2].mean(1)<1.35]); rows=[np.hstack([K.draw([low(rest)],y,5,mid,1.0,390) for y in(0,50,90,180)])]
    big=[]; near=[]; alt=[]
    for t in(0,.4,1.):
        qq=R_.q_at(t); P=R_.bighead(pose(qq)[0]); it=body(P); hip=b.head("upperleg01.L")[2]
        if t!=.4: big.append(K.draw([it]+barbell(qq["bar"]),CY,CP,np.array([0,-.05,.85]),2.0,780)); alt+=[K.draw([it],y,10,np.array([0,-.02,hip-.1]),1.05,390) for y in(90,140)]
        near.append(K.draw([it],CY,CP,np.array([0,-.05,max(.42,hip-.2)]),.95,520))
    K.cv2.imwrite(OUT,np.vstack(rows+[np.hstack(big),np.hstack(near),np.hstack(alt)]))
