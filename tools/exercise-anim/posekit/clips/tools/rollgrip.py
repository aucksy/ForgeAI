"""rollgrip.py <name> <r> <dirY,dirZ..>: a bar that rolls from the closed fist into the half open fingers (28 Dec 2026, wrist curls). For w = 0 (fist) .. 1 (open) the fingers go from the fist (rowpose HF) to OPEN; the bar lies where it rests in the fingers when it is
pulled along the hand to the fingertips and onto the palm side of the fingers (its weight), its skin gap never under -1 mm. Writes hinge/<name>.json: {"r":, "w": [...], "angles": [{finger: [3 joints]}...], "c": [[place in the wrist's space]...]}."""
import sys,json,math; from pk import *
import rowpose as RP
HERE="D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/"; HF=RP.HF
OPEN={}; KINDS={"barroll":({"2":[0.,2.,36.],"3":[3.,6.,35.],"4":[11.,-3.,32.],"5":[8.,-8.,26.],"1":[[18.,-2.,14.],2.,10.]},(.77,-.64)),   # hand 50 degrees down on the forearm, palm up: the bar lies on the fingers
 "hookroll":({"2":[2.,22.,52.],"3":[5.,26.,51.],"4":[14.,15.,47.],"5":[10.,11.,40.],"1":[[18.,-2.,14.],2.,10.]},(1.,-.35))}   # hands that hang down: the fingers are a hook
def mix(w): return {f:[([a+(b_-a)*w for a,b_ in zip(x,y)] if isinstance(x,list) else x+(y-x)*w) for x,y in zip(HF["angles"][f],OPEN[f])] for f in OPEN}
def grip(name,r,ws=(0,.2,.4,.6,.8,1.),pull=(1.,-.35)):
    b.reset(); Wi=np.linalg.inv(b.R[b.i["wrist.L"]]); hand=np.where(isb&(b.P[:,0]>0)&np.array([x.startswith(("finger","wrist","metacarpal")) for x in nm]))[0]; A=un(np.array(HF["axis"],float)); c0=np.array(HF["c"],float); o=dict(r=r,w=list(ws),angles=[],c=[])
    y=un(np.array([0,1.,0])-A*A[1]); z=np.cross(A,y); z=z*(1 if (c0@z)>0 else -1); g=pull[0]*y+pull[1]*z; C=c0.copy()   # y = along the hand, z = out of the palm (the side where the bar is)
    for w in ws:
        an=mix(w); b.reset(); [b.eul(f"finger{f}-{j}.L",e if isinstance(e,list) else (e,0,0)) for f,v in an.items() for j,e in enumerate(v,1)]; P=b.skin(hand); P=(Wi@np.c_[P,np.ones(len(P))].T).T[:,:3]; n4=np.array([x.startswith("finger1") for x in nm[hand]])
        gap=lambda C,m=slice(None):float((np.linalg.norm((P[m]-C)-np.outer((P[m]-C)@A,A),axis=1)-r).min())
        F=~n4; k=0
        while gap(C,F)<-.0011 and k<60: k+=1; C=max((C+k*.0004*(math.cos(a)*y+math.sin(a)*z) for a in np.linspace(0,2*math.pi,25)),key=lambda c:gap(c,F))   # the fingers have moved into it: the nearest free place
        for s in(.004,.002,.001,.0005,.00025):   # small steps along the pull while the fingers and the palm let the bar through
            go=True
            while go:
                go=False
                for d in sorted((math.cos(a)*y+math.sin(a)*z for a in np.linspace(0,2*math.pi,49)),key=lambda d:-float(d@g)): 
                    D=C+un(d)*s
                    if gap(D,F)>-.001 and D@un(g)>C@un(g)+1e-6: C=D; go=True; break
                if np.linalg.norm(C-c0)>.09: go=False
        o["angles"].append(an); o["c"].append([round(float(v),5) for v in C]); print(w,"bar",(C-c0).round(4),"gap fingers",round(gap(C,F)*1000,2),"thumb",round(gap(C,n4)*1000,2),flush=True)
    json.dump(o,open(HERE+f"hinge/{name}.json","w"),indent=1)
if __name__=="__main__": o_,p_=KINDS[sys.argv[1]]; OPEN.update(o_); grip(sys.argv[1],float(sys.argv[2]),pull=p_)
