"""kneelfit.py: a body on both knees, tall: where the hips, the feet and the knees are, with the skin of the knees and the toes on the floor (27 Dec 2026)."""
import sys,os
sys.path.insert(0,"D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/pipeline/forgeanim"); sys.path.insert(0,"D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/tools")
import pk; from pk import *
b=pk.b; b.reset(); R0=b.P.copy(); tops=np.array(nm); H=b.head("upperleg01.L"); K_=b.head("lowerleg01.L"); A=b.head("foot.L"); L1,L2=np.linalg.norm(K_-H),np.linalg.norm(A-K_); hx=H[0]; h0=H-b.head("root") if "root" in b.i else H
KS=np.array([x.startswith(("upperleg","lowerleg")) for x in tops])&(np.abs(R0[:,2]-K_[2])<.12)&(R0[:,0]>0)&isb; FT=np.array([x.startswith(("foot","toe")) for x in tops])&(R0[:,0]>0)&isb
print("rest hip",H.round(3),"knee",K_.round(3),"ankle",A.round(3),"L",L1.round(3),L2.round(3))
def q(shin,point,lean,z,back,x=.13):
    a=math.radians(shin); Kp=np.array([x,0.,.06]); F=Kp+L2*np.array([0,math.cos(a),math.sin(a)])
    return dict(loc=[0,back,z],rot=[lean,0,0],bones={},foot=F.tolist(),frot=[90+shin+point,0,0],toesL=0,knee=[x,-.6,.1],bar=[0,-.4,1.2],gx=.3,pole=[0,.3,-1],axis=[-1,0,0],step=.6)
for shin,point in((0,30),(3,45),(5,50),(8,40)):
    for lean in (0,5):
        z=.52
        for _ in range(8):
            P,I=pose(q(shin,point,lean,z,.05)); lo=float(P[KS][:,2].min()); z-=lo*.9
            if abs(lo)<.0004: break
        print("shin",shin,"point",point,"lean",lean,"root z",round(z,4),"knee skin",round(lo,4),"foot skin",round(float(P[FT][:,2].min()),4),"knee",I["kneeP"],"hip",I["hip"],"bend",I["knee"],"ankle_mm",I["ankle_mm"])
