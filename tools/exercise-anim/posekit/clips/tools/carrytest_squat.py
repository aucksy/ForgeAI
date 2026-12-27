"""animate.py's own pose_at, blend and carry (numpy stand-ins for Blender's vectors) against the pose kit, all 90 frames"""
import sys,types; sys.path.insert(0,"D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools")
from write_squat import *
class Vec(np.ndarray):
    def __new__(c,v): return np.array(v,float).view(c)
    x=property(lambda s:s[0]); y=property(lambda s:s[1],lambda s,v:s.__setitem__(1,v)); translation=None
class Rot:
    def __init__(s,m): s.m=m
    def __matmul__(s,v): return Vec(s.m@np.asarray(v))
class Eul:
    def __init__(s,v,o): s.v=[math.degrees(x) for x in v]
    def to_matrix(s): return Rot(euler(s.v))
for m in("bpy","mathutils","rig","props","muscles","look","props_other"): t=types.ModuleType(m); t.__getattr__=lambda a:None; sys.modules[m]=t
M=sys.modules["mathutils"]; M.Vector,M.Matrix,M.Euler,M.Quaternion=Vec,None,Eul,None; sys.modules["rig"].SIDES=("L","R")
src=open(WT+"pipeline/forgeanim/animate.py",encoding="utf8").read().replace("from . import","import"); ns={"__name__":"an"}; exec(compile(src,"an","exec"),ns); C=ns["Clip"]; c=C.__new__(C)
bn={f"upperleg01.{x}":types.SimpleNamespace(head_local=Vec(b.R[b.i[f"upperleg01.{x}"]][:3,3])) for x in"LR"}
c.spec=s; c.lever=bar; c.rig=types.SimpleNamespace(data=types.SimpleNamespace(bones=bn)); c.rest_root=types.SimpleNamespace(translation=Vec(R0))
fps,keys,n=c.timeline(); cache={}; w=0
for f in range(n):
    p=c.carry(c.pose_at(f/fps,keys,cache)); q=q_at(depth(f/30)); D_=lambda a,z:float(np.abs(np.array(a)-np.array(z)).max())
    w=max(w,D_(p["root"]["loc"],q["loc"]),D_(p["root"]["rot"],q["rot"]),D_(p["lever"]["at"],q["bar"]),D_(p["knees"]["L"],q["knee"]),D_(np.array(p["knees"]["R"])*[-1,1,1],q["knee"]),*[D_(p["bones"][k],v) for k,v in q["bones"].items()])
print(n,"frames, worst difference recipe code against pose kit (m or deg):",w,"| keys of a pose:",sorted(p))
