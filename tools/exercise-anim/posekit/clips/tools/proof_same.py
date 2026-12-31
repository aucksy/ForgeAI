"""proof.py <repo pipeline dir>: finger prints of what the three finished recipes get from the shared code."""
import sys,os,json,hashlib,subprocess
if len(sys.argv)==2:
    for k in("chest_supported_t_bar_row_machine","barbell_bench_press","lat_pulldown"): print(k,subprocess.run([sys.executable,__file__,sys.argv[1],k],capture_output=True,text=True).stdout or "BROKE")
    sys.exit()
PI,k=sys.argv[1:]; S=json.load(open(PI+"/../specs/"+k+".json"))
for a,v in S["env"].items(): os.environ[a]=v if isinstance(v,str) else json.dumps(v)
sys.path[:0]=[PI+"/forgeanim","D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools"]
import numpy as np, muscle_map as M; import pk; from rowpose import b
import types
h=lambda *a:hashlib.sha256(b"".join(np.ascontiguousarray(x).tobytes() for x in a)).hexdigest()[:16]
b.reset(); P=b.P; F=b.F; N=np.zeros_like(P); n=np.cross(P[F[:,2]]-P[F[:,0]],P[F[:,3]]-P[F[:,1]]); [np.add.at(N,F[:,i],n) for i in range(4)]; N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
aw=b.W[:,[x.startswith(("upperarm","lowerarm","wrist","finger","metacarpal")) for x in b.names]].sum(1); A,E=b.H[b.i["upperarm01.L"]],b.H[b.i["lowerarm01.L"]]
print("  pictures",[h(x) for x in M.pictures(S["primary"],S["secondary"],P,N,A,E)],"maps",[h(x) for x in M.loops(P,N,F,aw,A,E)])
# the mix of the poses on all frames: animate.py's own full_pose, blend and pose_at, with empty stand-ins for Blender's modules
for m in("bpy","mathutils"): sys.modules[m]=types.ModuleType(m)
class V(tuple):
    def __new__(c,*a): return tuple.__new__(c,*a)
    # 31 Dec 2026: enough arithmetic for a foot or hand that swings round a joint (leg extension)
    def __sub__(s,o): return V([x-y for x,y in zip(s,o)])
    def __add__(s,o): return V([x+y for x,y in zip(s,o)])
    def __mul__(s,k): return V([x*k for x in s])
    length=property(lambda s:float(np.linalg.norm(s)))
    def normalized(s): return V([x/s.length for x in s])
    def rotation_difference(s,o): c=np.cross(s,o); return Q_(c/max(1e-12,np.linalg.norm(c)),float(np.arctan2(np.linalg.norm(c),np.dot(s,o))))
class Q_:
    def __init__(s,ax=(1,0,0),an=0.): s.ax,s.an=np.array(ax,float),an
    def slerp(s,o,u): return Q_(o.ax,o.an*u)
    def __matmul__(s,v): v=np.array(v,float); return V([float(x) for x in v*np.cos(s.an)+np.cross(s.ax,v)*np.sin(s.an)+s.ax*(s.ax@v)*(1-np.cos(s.an))])
for x in("Vector","Matrix","Euler"): setattr(sys.modules["mathutils"],x,V)
sys.modules["mathutils"].Quaternion=Q_
src=open(PI+"/forgeanim/animate.py",encoding="utf8").read().replace("from . import","import"); 
for m in("rig","props","muscles","look","props_other"):
    t=types.ModuleType(m); t.__getattr__=lambda a:None; sys.modules[m]=t
ns={"__name__":"an"}; exec(compile(src,"an","exec"),ns); C=ns["Clip"]; ns["mirror"]=lambda v:[-v[0],v[1],v[2]]; ns["lerp"]=lambda a,z,u:[x+(y-x)*u for x,y in zip(a,z)]; c=C.__new__(C); c.spec=S; fps,keys,n=c.timeline(); cache={}
fr=[c.pose_at(f/fps,keys,cache) for f in range(n)]; print("  poses",n,"frames",hashlib.sha256(json.dumps(fr,sort_keys=True).encode()).hexdigest()[:16],"effort",hashlib.sha256(json.dumps([c.effort_at(f/fps,keys) for f in range(n)]).encode()).hexdigest()[:16] if S.get("effort") else "")
