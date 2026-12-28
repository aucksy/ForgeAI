"""smoothgait.py <name> [tries]: looks for the numbers of a step (gait.Leg) with the smallest jerk of knee, ankle and toes, close to the numbers taken from the cards; prints the new Leg line. 28 Dec 2026."""
import sys,math,numpy as np
from gait import *
T2=2*math.pi
C={  # name: (G, duty, y0, pitch, swing, heel, hz0, amp, phase, T, hy, limits: landing knee, lowest knee, highest knee, pitch rest)
 "walk":dict(G=1.28,duty=.61,y0=-.30,pitch=[(0,-15),(.10,0),(.35,0),(.61,52)],swing=[(.374,.1552,.2023,53.6),(.5815,-.1206,.125,10),(.8998,-.3018,.105,-12)],heel=(.30,2.2),hz=.9660,amp=.0125,ph=.31,T=1.04,hy=0.,land=(5,14),low=5,high=(56,66)),
 "inc":dict(G=1.24,duty=.63,y0=-.300,pitch=[(0,-12),(.09,0),(.33,0),(.63,48)],swing=[(.30,.21,.20,38),(.62,-.09,.135,4),(.87,-.31,.115,-12)],heel=(.30,2.2),hz=.956,amp=.009,ph=.31,T=1.12,hy=0.,land=(25,38),low=5,high=(56,66),slope=6.3),
 "hike":dict(G=.86,duty=.62,y0=-.215,pitch=[(0,-2),(.08,0),(.40,0),(.62,38)],swing=[(.32,.135,.215,34),(.64,-.10,.205,4),(.88,-.235,.125,-2)],heel=(.36,2.),hz=.935,amp=.010,ph=.31,T=1.5,hy=0.,land=(39,51),low=4,high=(60,83),slope=13.),
}
C.update({
 "run":dict(G=1.8,duty=.337,y0=-.13,pitch=[(0,-3),(.05,0),(.13,0),(.337,46)],swing=[(.22,.52,.375,74),(.48,.235,.405,60),(.70,-.03,.27,22),(.90,-.170,.135,0)],heel=(.15,2.),hz=.962,amp=.0275,ph=.418,T=.7334,hy=0.,land=(14,22),low=4,high=(96,110)),
 "carry":dict(G=1.2,duty=.62,y0=-.275,pitch=[(0,-13),(.10,0),(.34,0),(.62,48)],swing=[(.37,.16,.205,45),(.60,-.10,.125,8),(.86,-.29,.108,-9)],heel=(.28,2.4),hz=.963,amp=.0115,ph=.31,T=1.27,hy=0.,land=(5,14),low=5,high=(54,66)),
 "carry2":dict(G=1.14,duty=.6435,y0=-.263,pitch=[(0,-13),(.098,0),(.34,0),(.6435,52)],swing=[(.3845,.136,.2131,41.4),(.5933,-.139,.119,2.8),(.8481,-.270,.0956,.3)],heel=(.302,2.489),hz=.965,amp=.0095,ph=.321,T=1.40,hy=0.,land=(5,14),low=5,high=(54,66)),
 "push":dict(low2=16,G=1.34,duty=.55,y0=.051,pitch=[(0,28),(.12,28),(.28,28),(.55,50)],swing=[(.26,.640,.300,62),(.58,.20,.330,40),(.84,.005,.205,28)],heel=(.25,2.),hz=.78,amp=.004,ph=.30,T=1.2,hy=0.,land=(0,130),low=6,high=(80,118)),
 "pull":dict(G=-.62,duty=.56,y0=-.020,pitch=[(0,24),(.14,0),(.44,0),(.56,-7)],swing=[(.30,-.335,.150,-2),(.62,-.17,.175,8),(.86,-.055,.150,22)],heel=(.40,2.),hz=.919,amp=.006,ph=.02,T=1.2,hy=0.,land=(20,60),low=8,high=(50,72)),
 "high":dict(keep=True,G=1e-6,duty=.5,y0=-.03,pitch=[(0,20),(.16,9),(.30,10),(.5,34)],swing=[(.16,.02,.235,34),(.5,-.355,.545,-2),(.84,-.10,.235,18)],heel=(.30,2.),hz=1.002,amp=.009,ph=.25,T=.7334,hy=0.,land=(4,30),low=5,high=(92,111)),
})
def mk(c): 
    P=[tuple(p) for p in c["pitch"]]; return Leg(c["G"],c["duty"],c["y0"],P,[tuple(s) for s in c["swing"]],heel=c["heel"])
def slope_leg(L,s):
    """the same step on a hill: every place of the ankle is turned by the slope (up to the front)"""
    if not s: return L
    a=rad(s)
    class M: pass
    m=M(); m.G=L.G; m.at=lambda f:(lambda q:(q[0]*math.cos(a)+q[1]*math.sin(a),-q[0]*math.sin(a)+q[1]*math.cos(a),q[2]-s,q[3]))(L.at(f)); return m
def cost(c,c0,full=False):
    try: L=slope_leg(mk(c),c.get("slope",0))
    except Exception: return 9e9
    o,lo,hi=acc(L,lambda u:c["hz"]+c["amp"]*math.cos(2*T2*(u-c["ph"])),c["T"],lambda u:c["hy"],n=80); b0=joints((c["hy"],c["hz"]+c["amp"]*math.cos(2*T2*c["ph"])),L.at(0)[:2])[0]
    J=max(o[k][0] for k in("knee","ankle","toe"))*100; pen=lambda v,a,b:max(0,a-v,v-b)
    p=pen(b0,*c["land"])+pen(lo[0],c["low"],c.get("low2",99))+pen(hi[0],*c["high"])
    raw=mk(c); lift=0.   # in the air the foot stays 1.5 cm over the floor (near the push and the landing less)
    for i in range(1,24):
        g=i/24; q=raw.at(c['duty']+g*(1-c['duty'])); z0=float(ankle(0,q[2])[1]); lift+=max(0,.017*min(1,g*6,(1-g)*6)-(q[1]-z0))*60
    p+=lift
    d=sum(((x-y)/s)**2 for A,B in zip(c["swing"],c0["swing"]) for x,y,s in zip(A,B,(.05,.05,.02,10)))*.05+((c["hz"]-c0["hz"])/.012)**2*.1+((c["y0"]-c0["y0"])/.02)**2*.1
    return (J+p*.8+d) if not full else (J,o,lo,hi,b0)
if __name__=="__main__":
    n=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 600; c0={**C[n]}; rng=np.random.default_rng(3); best=c0; fb=cost(c0,c0); print("before",round(fb,2),cost(c0,c0,True)); sg=1.
    for i in range(N):
        c={**best}; r=lambda s:float(rng.normal())*s*sg*(rng.random()<.45); c["swing"]=[tuple(x+r(s) for x,s in zip(w,(.02,.03,.012,5))) for w in best["swing"]]; c["swing"]=[w0 if c0.get("keep") and i==1 else w for i,(w,w0) in enumerate(zip(c["swing"],c0["swing"]))]; c["hz"]+=r(.004); c["amp"]=abs(c["amp"]+r(.003)); c["ph"]+=r(.02); c["y0"]+=r(.008); c["heel"]=(min(c0["duty"]*.72,max(c0["duty"]*.35,c["heel"][0]+r(.03))),min(3.,max(1.6,c["heel"][1]+r(.2)))); c["duty"]=min(c0["duty"]+.03,max(c0["duty"]-.03,c["duty"]+r(.008)))
        c["pitch"]=[*c["pitch"][:3],(c["duty"],c["pitch"][3][1]+r(2.5))]; c["pitch"][1]=(min(c0["pitch"][1][0]+.05,max(c0["pitch"][1][0]-.02,c["pitch"][1][0]+r(.015))),c0["pitch"][1][1])
        g=[w[0] for w in c["swing"]]
        if not(.10<g[0] and all(b-a>.10 for a,b in zip(g,g[1:])) and g[-1]<.94) or c["pitch"][1][0]>=c["pitch"][2][0]-.02: continue
        f=cost(c,c0)
        if f<fb: best,fb=c,f; sg=min(1.5,sg*1.1)
        else: sg=max(.15,sg*.995)
    print("after",round(fb,2),cost(best,c0,True)); q=lambda v,k=4:round(float(v),k)
    print("Leg(%s,%s,%s,%s,%s,heel=%s)  hz %s amp %s phase %s"%(best["G"],q(best["duty"]),q(best["y0"]),[(q(a),q(b,1)) for a,b in best["pitch"]],[tuple(q(x,4 if i<3 else 1) for i,x in enumerate(w)) for w in best["swing"]],tuple(q(x,3) for x in best["heel"]),q(best["hz"]),q(best["amp"]),q(best["ph"],3)))
