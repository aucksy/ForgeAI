"""Barbell bench press: pose and bench in numbers + sketch. bench.py [out.png]"""
import sys; from pk import *
TOP=.44; BN={"spine05":[-1,0,0],"spine04":[-2,0,0],"spine03":[-3,0,0],"spine02":[-3,0,0],"neck01":[2,0,0],"head":[1,0,0]}
GX=.36; CAM=(33,52)
base=dict(rot=[-85.3,0,0],foot=[.27,-.36,.0756],frot=[0,0,12],knee=[.45,-1.1,1.0],gx=GX)
ST=dict(clavicle=[0,0,0],pole=(.8,-.5,-.2)); EN=dict(clavicle=[0,0,0],pole=(.67,-.2,-.35))
def mk(q,loc,bar): return dict(base,loc=loc,bones=dict(BN,**{"clavicle.L":q["clavicle"]}),bar=bar,pole=q["pole"])
loc=[0,.05,.55]; PAD=([.29,1.16,.075],[0,.45,TOP-.0375])
HW=b.W[:,b.i["head"]] if "head" in b.i else None
def bighead(P):
    """the drawn athlete's head is 1.09 times bigger (character.py, FA_HEAD), about the head bone's start"""
    j=b.head("head"); return P+(.09*HW)[:,None]*(P-j)
HAIR=8   # mm: the hair cap lies 6 to 10 mm outside the skin, so the skin of the head stays this far off the pad
def seat(P):
    P=bighead(P); return [boxgap(P,m,*PAD) for m in(TR&(P[:,1]>.3),isb&~FOOT&~LEG&(P[:,1]>-.05)&(P[:,1]<.13),HEAD&isb)]
# hips, upper back and head go to the pad one after the other: height, then the lean of the trunk, then the neck
for _ in range(30):
    P,I=pose(mk(ST,loc,[0,.55,1.15])); g=seat(P); loc[2]-=np.clip(g[1]+1,-20,20)/1000*.8; base["rot"][0]-=np.clip(g[0]+4,-12,12)*.06; BN["neck01"][0]-=np.clip(g[2]-HAIR,-12,12)*.12
print("on the pad: back, hips, head mm",g,"trunk",round(base["rot"][0],2),"neck",round(BN["neck01"][0],2)); base["rot"][0]=round(base["rot"][0],2); BN["neck01"][0]=round(BN["neck01"][0],2); loc=[round(float(x),4) for x in loc]
P,I=pose(mk(ST,loc,[0,.55,1.15])); S=np.array(I["S"])
# bottom: bar on the chest at the lower chest line (0.16 toward the feet from the shoulders)
yb=S[1]-.140; q=P[TR&(np.abs(P[:,0])<.2)]; zz=lambda y:max(q[:,2]+np.sqrt(np.maximum(0,(R+.0)**2-np.minimum((q[:,1]-y)**2,R**2)))-9*(np.abs(q[:,1]-y)>R))
B1=[0,round(float(yb),4),round(float(zz(yb))-.002,4)]
r=.627; dx=GX-S[0]; B0=[0,round(float(S[1]-.015),4),round(float(S[2]+math.sqrt(r*r-dx*dx)),4)]
POS={"start":mk(ST,[round(float(x),4) for x in loc],B0),"end":mk(EN,[round(float(x),4) for x in loc],B1)}
# our own flat bench (one pad) and two uprights with hooks behind the head
PY=(-.13,1.03); H0=B0[2]-.10; UY=B0[1]+.20
PARTS=[dict(shape="box",size=[.29,PY[1]-PY[0],.075],at=[0,sum(PY)/2,TOP-.0375],mat="pad",role="pad"),
 dict(shape="box",size=[.18,PY[1]-PY[0]-.12,.02],at=[0,sum(PY)/2,TOP-.085],mat="frame"),
 dict(shape="box",size=[.07,PY[1]-PY[0]-.05,.06],at=[0,sum(PY)/2,.08],mat="frame"),
 dict(shape="box",size=[.06,.06,TOP-.195],at=[0,-.02,.225],mat="frame"),dict(shape="box",size=[.06,.06,TOP-.195],at=[0,.72,.225],mat="frame"),
 dict(shape="box",size=[.44,.07,.06],at=[0,PY[0]+.06,.03],mat="frame"),
 dict(shape="box",size=[1.10,.07,.06],at=[0,UY,.03],mat="frame"),
 dict(shape="box",size=[.05,.06,H0],at=[.52,UY,H0/2+.03],mat="frame",mirror=True),
 dict(shape="box",size=[.05,.10,.025],at=[.52,UY-.07,H0-.02],mat="frame",mirror=True),dict(shape="box",size=[.05,.02,.07],at=[.52,UY-.11,H0+.01],mat="frame",mirror=True)]
if __name__=="__main__":
    it={}; print("bar",B0,B1,"loc",POS["start"]["loc"])
    for n,qq in POS.items():
        P,I=pose(qq); P=bighead(P); print(n,I); L=isb&(P[:,0]>=-1e-6)
        print("  bar-chest mm",bargap(P,qq["bar"],TR&L),"bar-head",bargap(P,qq["bar"],HEAD&isb),"finger skin-bar",bargap(P,qq["bar"],FIN&isb&L)[0],"pad: back/hips/head/arm mm",[boxgap(P,m&L,PARTS[0]["size"],PARTS[0]["at"]) for m in(TR&(P[:,1]>.3),isb&(P[:,1]>-.05)&(P[:,1]<.13),HEAD&isb,ARM&isb)],"foot low z",round(float(P[FOOT&L,2].min()),4),"plate-body mm",cylgap(P,isb&L,qq["bar"],.225,.69,.735),"uprights-body",boxgap(P,isb&L,PARTS[7]["size"],PARTS[7]["at"]))
        it[n]=[athlete(P)]+barbell(qq["bar"])+draw_parts(PARTS)
    for n,q in POS.items(): print(n,"bar to upright+hook mm",round((UY-.12-q["bar"][1]-R)*1000))
    if len(sys.argv)>1: sheet(sys.argv[1],[((int(y),int(p)),it.values()) for y,p in(a.split(",") for a in(sys.argv[2:] or ["%d,%d"%CAM]))],[0,.25,.6],2.3,620)
