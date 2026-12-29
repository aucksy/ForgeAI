"""camlook.py <key> <yaw> <pitch> <lens> <fill> <x> <y> <z> [u ..]: the camera of make_clip.py reckoned here (render.frame_camera): which "offset" puts the room point x,y,z in the middle of a near picture (fill > 1), and how wide the picture is there. x = "hand": the middle of the left hand, y and z = shift back along the forearm and up. old=ox,oy,oz: where that point stands in the picture (960 px) with this offset (29 Dec 2026)."""
import sys,io,contextlib
CLA=[x for x in sys.argv if not x.startswith("old=")]; CLO=[x[4:] for x in sys.argv if x.startswith("old=")]; k,CLY,CLP,CLL,CLF=CLA[1],*map(float,CLA[2:6]); CLAT=CLA[6:9]; sys.argv=["free.py",k,"dry"]; o_=io.StringIO()
with contextlib.redirect_stdout(o_): exec(compile(open("free.py",encoding="utf8").read(),"free.py","exec"))
pts=[]
for u in np.linspace(0,1,9):
    q=q_at(float(u)); P=np.asarray(FK.state(q)[0]); pts.append(P[isb][::9]); pts.append(np.array([v[:3] for n,v in q.items() if n.startswith("pt.")]).reshape(-1,3))
pts=np.vstack(pts); a,e=math.radians(CLY),math.radians(CLP); D=np.array([math.sin(a)*math.cos(e),-math.cos(a)*math.cos(e),math.sin(e)]); R=np.array([math.cos(a),math.sin(a),0]); U=np.cross(D,R); c=(pts.min(0)+pts.max(0))/2; t=18/CLL; dist=6.
def uv(p,c,dist): v=p-(c+D*dist); z=-(v@D); return np.stack([v@R/(2*t*z),v@U/(2*t*z)],-1)
for _ in range(30):
    w=uv(pts,c,dist); ext=np.abs(w).max()*2; w_=2*dist*t; c=c+R*w_*(w[:,0].min()+w[:,0].max())/2+U*w_*(w[:,1].min()+w[:,1].max())/2; dist*=ext/CLF
q=q_at(0.); I=FK.state(q)[1]
if CLAT[0]=="hand": E_=np.array(I["L"]["elbow"],float); H_=np.array(q["hand.L"][:3],float); f_=(H_-E_)/np.linalg.norm(H_-E_); T=H_-f_*float(CLAT[1])+np.array([0,0,float(CLAT[2])])
else: T=np.array([float(v) for v in CLAT])
print("camera is",round(dist,2),"m away, the picture is",round(2*dist*t,3),"m wide there; offset",np.round((lambda v:v-D*(v@D))(T-c),3).tolist())
if CLO: c2=c+np.array([float(v) for v in CLO[0].split(",")]); w=uv(T[None],c2,dist)[0]; print("with that offset the point stands at px",round(480+960*w[0]),round(480-960*w[1]))
if CLO:
    for n,v in {"wrist":I["L"]["wrist"],"elbow":I["L"]["elbow"],"shoulder":b.head("upperarm01.L"),"head":b.head("head"),**{k[3:]:v for k,v in q.items() if k.startswith("pt.")}}.items(): w=uv(np.array(v[:3],float)[None],c2,dist)[0]; print(n,round(480+960*w[0]),round(480-960*w[1]),end=" | ")
