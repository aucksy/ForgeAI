"""A quick sketch without Blender (1 s): flat faces painted back to front, light from the camera's upper left."""
import numpy as np,cv2,math
def cam(yaw,pitch):
    y,p=math.radians(yaw),math.radians(pitch); c=np.array([math.sin(y)*math.cos(p),-math.cos(y)*math.cos(p),math.sin(p)])
    r=np.array([math.cos(y),math.sin(y),0]); return c,r,np.cross(c,r)
def cyl(c0,c1,r,n=24):
    c0,c1=np.array(c0,float),np.array(c1,float); a=(c1-c0)/np.linalg.norm(c1-c0); h=np.array([0,0,1.]) if abs(a[2])<.9 else np.array([1.,0,0]); u=np.cross(a,h); u/=np.linalg.norm(u); v=np.cross(a,u)
    t=np.linspace(0,2*np.pi,n+1); ring=np.cos(t)[:,None]*u+np.sin(t)[:,None]*v; q=[]
    m=max(1,int(np.linalg.norm(c1-c0)/.03)); ps=[c0+(c1-c0)*i/m for i in range(m+1)]
    for p0,p1 in zip(ps,ps[1:]):
        for i in range(n): q.append([p0+r*ring[i],p1+r*ring[i],p1+r*ring[i+1],p0+r*ring[i+1]])
    for p in(c0,c1):
        for i in range(n): q.append([p,p+r*ring[i],p+r*ring[i+1],p])
    return np.array(q)
def box(size,M):
    """box of `size` centred on the 4x4 matrix M, faces cut into small squares"""
    q=[]; s=np.array(size)/2
    for ax in range(3):
        o=[i for i in range(3) if i!=ax]; n=[max(1,int(2*s[i]/.05)) for i in o]
        for sg in(-1,1):
            for i in range(n[0]):
                for j in range(n[1]):
                    f=[]
                    for di,dj in((0,0),(1,0),(1,1),(0,1)):
                        p=np.zeros(3); p[ax]=sg*s[ax]; p[o[0]]=-s[o[0]]+2*s[o[0]]*(i+di)/n[0]; p[o[1]]=-s[o[1]]+2*s[o[1]]*(j+dj)/n[1]; f.append(M[:3,:3]@p+M[:3,3])
                    q.append(f)
    return np.array(q)
def draw(items,yaw,pitch,center,span,px=600):
    """items: (quads (n,4,3), colours (n,3) or one colour rgb 0-255)"""
    c,r,u=cam(yaw,pitch); im=np.full((px,px,3),255,np.uint8); L=c*.7-r*.45+u*.55; L/=np.linalg.norm(L); Q=[];C=[]
    for q,k in items: Q.append(q); C.append(np.broadcast_to(np.array(k,float),(len(q),3)))
    Q=np.concatenate(Q);C=np.concatenate(C); n=np.cross(Q[:,2]-Q[:,0],Q[:,3]-Q[:,1]); z=np.linalg.norm(n,axis=1); flat=z<1e-12
    n2=np.cross(Q[:,1]-Q[:,0],Q[:,2]-Q[:,0]); n[flat]=n2[flat]; n/=np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12); n*=np.sign(n@c+1e-9)[:,None]
    sh=np.clip(.62+.45*(n@L),.35,1.05)[:,None]; C=np.clip(C*sh,0,255)[:,::-1]; d=(Q.mean(1)-center)@c; S=px/span
    X=((Q-center)@r)*S+px/2; Y=px/2-((Q-center)@u)*S; P=np.stack([X,Y],2)
    for i in d.argsort(): cv2.fillConvexPoly(im,(P[i]*16).astype(np.int32),C[i].tolist(),cv2.LINE_8,4)
    return im
