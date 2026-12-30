"""griptry2.py <part i/n>: the search with the library of griptry.py: places of the handles x finger poses."""
from griptry import *
Lz=np.load(LIB_); L={f:Lz["f"+f][:,::4] for f in "2345"}; nj={f:[len(S[f,j]) for j in(1,2,3)] for f in "2345"}; J={f:np.repeat([1,2,3],nj[f])[::4] for f in "2345"}; A0=un(np.array(HF["axis"],float)); PAL2=PAL[::3]
def seg(P,h,r): d=h[1]-h[0]; n=np.linalg.norm(d); d=d/n; v=P-h[0]; t=np.clip(v@d,0,n); q=v-t[...,None]*d; return np.linalg.norm(q,axis=-1)-r,q
def place(s,beta,tx,ty,tz=0,push=0.):
    A=un(axang_(np.array([1.,0,0]),tx)@axang_(np.array([0,1.,0]),ty)@A0); y=un(np.array([0,1.,0])-A*A[1]); x=np.cross(y,A); x=x if x[0]>0 else -x; e=math.cos(math.radians(beta))*x+math.sin(math.radians(beta))*y; C=np.array(HF["c"],float)-y*s; k=0
    while seg(PAL2,(C-A*.050,C+A*.045),R_)[0].min()>-.001 and k<120: C=C-x*.0004; k+=1
    while seg(PAL2,(C-A*.050,C+A*.045),R_)[0].min()<-.0014 and k<240: C=C+x*.0004; k+=1
    return A,e,C
def axang_(k,a): a=math.radians(a); K_=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); return np.eye(3)+math.sin(a)*K_+(1-math.cos(a))*K_@K_
def handles(A,e,C,w):
    h1=np.stack([C+A*.040,C-A*.064]); sp=C+e*R_+A*.068; al=math.radians(20.5*w); ax=np.cross(A,e); Rt=axang_(ax,20.5*w); h=h1+e*2*R_; o=sp+(h-sp)@Rt.T
    if (o[1]-h[1])@e<0: Rt=axang_(ax,-20.5*w); o=sp+(h-sp)@Rt.T
    return h1,o
def cover(f,h1,h2,full=False):
    X=L[f]; j=J[f]; g,q=seg(X,h2,R_); g1,_=seg(X,h1,R_); d=un(h2[1]-h2[0]); a=np.array([d@r_,d@u_]); a/=np.linalg.norm(a); t2=np.array([a[1],-a[0]]); t2=t2 if t2[0]>0 else -t2; tv=r_*t2[0]+u_*t2[1]
    side_=q@tv; dep=q@c_; tip=(j==3)
    s=np.where(dep[:,tip]>.002,side_[:,tip],.05).min(1); cv=(R_-s)*1000   # mm over the far edge, on the near side
    ok=(g.min(1)>-.0012)&(g1.min(1)>-.0012)&(np.abs(g[:,tip].min(1))<.0022)
    pen=np.where(ok,cv,-99); i=int(pen.argmax()); return (float(pen[i]),i)
if __name__=="__main__":
    i,n=[int(v) for v in (sys.argv[1] if len(sys.argv)>1 else "1/1").split("/")]
    grid=list(itertools.product(*(json.loads(os.environ["GRID"]) if "GRID" in os.environ else ([.030,.022,.014,.006,-.002],[10,25,40,55],[-16,-8,0,8,16],[-10,0,10]))))[i-1::n]; out=[]; t=time.time()
    for g_ in grid:
        A,e,C=place(*g_); r=[]
        for w in(0,float(os.environ.get("WO",".55"))): h1,h2=handles(A,e,C,w); r+=[cover(f,h1,h2) for f in "5432"]
        out.append(((min(r[0][0],r[1][0]),min(v[0] for v in r)),g_,[round(v[0],1) for v in r],[QS[v[1]].astype(int).tolist() for v in(r[0],r[4])]))
        if time.time()-t>75: print("stopped at",len(out),"of",len(grid)); break
    out.sort(key=lambda o:-(min(o[2][0],8)+min(o[2][4],3)*2+min(o[2][1],8)*.5+min(o[2][5],3)+min(min(o[2]),2)*2)); 
    for o in out[:7]: print(o[1],"closed 5432",o[2][:4],"open",o[2][4:],o[3])
