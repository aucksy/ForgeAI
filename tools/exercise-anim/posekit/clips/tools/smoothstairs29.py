"""smoothstairs.py: the same search as smoothgait.py for the foot on the stair climber (free_cardio.py, foot_)"""
import math,numpy as np
from gait import *
T2=2*math.pi; SH,SD,SN=.190,.290,.300; YL=-.250
def mk(c):
    DU,PT,q=c["DU"],c["pt"],c["sw"]; ZL=SN+.074+2*.60*SH
    def cl(f):
        a=np.array([YL+2*SD*f,ZL-2*SH*f]); x=max(0,(f-c["h0"])/(DU-c["h0"])); p=PT*x**c["pw"]; return np.array([a[0]+.158*(math.cos(rad(p))-1)-.0456*math.sin(rad(p)),a[1]+.158*math.sin(rad(p))+.0456*(math.cos(rad(p))-1),p])
    e=1e-4; k=1-DU; q0,q1,c0,c1=cl(DU),cl(DU-e),cl(0),cl(e); W=spline([0,*[w[0] for w in q],1],[q0,*[[q0[0]+w[1],ZL+w[2],w[3]] for w in q],c0],(q0-q1)/e*k,(c1-c0)/e*k)
    class M: pass
    m=M(); m.G=0; m.at=lambda f:tuple(float(v) for v in(cl(f%1.) if f%1.<DU else W((f%1.-DU)/k)))+(0,); m.ZL=ZL; return m
def cost(c,full=False):
    L=mk(c); hz=lambda u:L.ZL+c["hz"]+c["amp"]*math.cos(2*T2*(u-c["ph"])); o,lo,hi=acc(L,hz,2.1,n=60); J=max(o[k][0] for k in("knee","ankle","toe"))*100; pen=lambda v,a,b:max(0,a-v,v-b); y,z,p,_=L.at(0); b,t=joints((0.,hz(0)),(y,z))[:2]; P=pen(b,64,76)+pen(t+7,56,70)+pen(lo[0],7,16)+pen(hi[0],70,93)
    for i in range(1,30):   # the foot passes over the edges of the steps that come down: the step after next is one going in front of and one height over the next one
        g=i/30; f=c["DU"]+g*(1-c["DU"]); y,z,p,_=L.at(f); h=2*f%1.
        zt=max([L.ZL-.074+(j-h)*SH for j in range(-3,4) for a in[YL-.158-.082+SD/2-(j-h)*SD] if a-SD/2-.03<y-.158*math.cos(rad(max(0,p)))<a+SD/2 or a-SD/2<y+.05<a+SD/2] or [0.]); b0=z-.158*math.sin(rad(max(0,p)))-.0456*math.cos(rad(p))-.030; P+=max(0,.012*min(1,g*8,(1-g)*8)-(b0-zt))*120
    return J+.8*P if not full else (J,P,o,lo,hi,(b,t+7))
c0=dict(DU=.56,h0=.387,pw=2.587,pt=24.8,sw=[(.3091,-.0352,.0376,37.8),(.4848,-.1328-.02,.0875,9.),(.7632,-.2457-.045,.1381,-2.)],hz=.7452,amp=.0128,ph=.3409); best=c0; fb=cost(c0); print("before",round(fb,2),cost(c0,True)); rng=np.random.default_rng(5); sg=1.
for i in range(900):
    c={**best}; r=lambda s:float(rng.normal())*s*sg*(rng.random()<.5); c["sw"]=[tuple(x+r(s) for x,s in zip(w,(.03,.03,.02,4))) for w in best["sw"]]; c["hz"]+=r(.005); c["amp"]=min(.02,abs(c["amp"]+r(.004))); c["ph"]+=r(.03); c["DU"]=min(.63,max(.56,c["DU"]+r(.01))); c["h0"]=min(.5,max(.25,c["h0"]+r(.03))); c["pw"]=min(3,max(1.6,c["pw"]+r(.2))); c["pt"]=min(45,max(8,c["pt"]+r(3))); g=[w[0] for w in c["sw"]]
    if not(.1<g[0] and all(b-a>.1 for a,b in zip(g,g[1:])) and g[-1]<.93): continue
    f=cost(c)
    if f<fb: best,fb=c,f; sg=min(1.5,sg*1.1)
    else: sg=max(.15,sg*.995)
print("after",round(fb,2),cost(best,True)); print({k:(round(v,4) if not isinstance(v,list) else [tuple(round(x,4) for x in w) for w in v]) for k,v in best.items()})
