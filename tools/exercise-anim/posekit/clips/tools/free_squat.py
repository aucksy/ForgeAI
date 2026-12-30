"""free_squat.py: squats with a bar, belt, sled or landmine, step-ups, sissy squats, box jump, curtsy lunge (28 Dec 2026), for free.py. Card group E of REVIEW-2026-12-27/experts/new2.md.
Joints from the root at lean 0: hips (-.054, +.012), middle of the shoulders (-.079, +.483); ankle .074 over the floor, shin .45, thigh .47. A squat = the angles of hip and knee run together (u -> cos)."""
import math, numpy as np
from free_machines import box,rod,P,two
from free_walk import ankle,bump
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]
    def squat(n,x,toe,z0,z1,l0,l1,shy,**k):   # n places; hip z from z0 to z1, lean from l0 to l1, shy(lean) = where the shoulders are (y); the feet stand still
        o={}
        for i in range(n):
            u=i/(n-1); z=z0-(z0-z1)*(1-math.cos(rad(90*u))); l=l0+(l1-l0)*u; o[f"p{i}"]=dict(root=[0,.03+.2*u,z],lean=l,vars={"root.1":.03+.2*u,"root.2":z},goal=[["hip.L",2,z],["shs",1,shy(l)]],foot=[x,0,.074,0,0,toe,0],knee=[math.sin(rad(toe)),-math.cos(rad(toe)),0],**(k["arms"](u) if "arms" in k else {}))
        return o
    J=lambda n:[f"p{i}" for i in range(n)]
    BAR=lambda pl=(.225,.045),h=1.10:[rod("bar",P("w",-.66,0,0),P("w",.66,0,0),.014,"chrome",held=True),*two(lambda s,m:rod("sleeve "+s,P("w",m*.66,0,0),P("w",m*(.66+.30),0,0),.025,"chrome")),*two(lambda s,m:rod("collar "+s,P("w",m*.655,0,0),P("w",m*.68,0,0),.034,"chrome")),*(two(lambda s,m:rod("plate "+s,P("w",m*.68,0,0),P("w",m*(.68+pl[1]),0,0),pl[0],"iron")) if pl else [])]
    # ---- front squat: bar on the front of the shoulders, two or three fingers under it, elbows high
    F_,U_=.115,.083
    def inT(q,I,f,up):   # a point of the trunk's frame (from the middle of the shoulders) in the room
        s=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2; a=rad(q["root"][3]); return [0,float(s[1]-f*math.cos(a)-up*math.sin(a)),float(s[2]+up*math.cos(a)-f*math.sin(a))]
    fr=lambda u:dict(flatL=dict(at="trunk",p=[-.150,.122,.099],n=[.04,.10,-1],f=[-.80,-.60,-.10]),flatR=dict(at="trunk",p=[-.165,.122,.099],n=[.04,.10,-1],f=[-.80,-.60,.02]),poleL=[.25,1,.05],poleR=[.35,1,-.75],bones={**NECK,"clavicle.L":[10,0,12]})   # arms crossed: each hand lies flat on top of the bar at the other shoulder, the left forearm over the right one
    CH["front_squat"]=C_("Front Squat","quads","glutes adductors upper_back",60,8,U(2.0,.2,1.2,.3),J(5),squat(5,.215,20,.984,.450,2,20,lambda l:-.135+F_*math.cos(rad(l))+U_*math.sin(rad(l)),arms=fr),at={"start":0,"end":1},env=LEG,place="free",hand="flat",track=lambda q,I:{"w":inT(q,I,F_,U_)},machine=BAR())

    # ---- overhead squat: a stick or an empty bar over the middle of the foot, arms locked, shoulders push up
    ov=lambda u:dict(hold=[.50,-.543*math.sin(rad(1+24*u)),.543*math.cos(rad(1+24*u))],handle=[-1,0,0],pole=[1,-.3,0],bones={**NECK,"clavicle.L":[0,0,14]})
    CH["overhead_squat"]=C_("Overhead Squat","quads","glutes front_delts upper_back",22,8,U(2.4,.3,1.5,.3),J(5),squat(5,.215,18,.984,.450,1,25,lambda l:-.062,arms=ov),at={"start":0,"end":1},env=dict(LEG),place="free",hand="bar",track=lambda q,I:{"w":[0,*q["hand.L"][1:3]]},machine=[rod("stick",P("w",-.80,0,0),P("w",.80,0,0),.0145,"chrome",hold=True)])
    # ---- landmine squat: the bar turns round a joint on the floor; its end stays on the breastbone, so the body follows that circle
    LB,PY,PZ=2.15,-2.153,.03; FX,UX=.165,-.125
    def lm(n):
        o={}
        for i in range(n):
            u=i/(n-1); l=10+14*u; z=.965-(.965-.458)*(1-math.cos(rad(90*u))); sz=z+.471*math.cos(rad(l))-.025*math.sin(rad(l)); ez=sz+UX*math.cos(rad(l))-FX*math.sin(rad(l)); ey=PY+math.sqrt(LB**2-(ez-PZ)**2); a=math.asin((ez-PZ)/LB)
            o[f"p{i}"]=dict(root=[0,.03,z],lean=l,vars={"root.1":.0+.2*u,"root.2":z},goal=[["hip.L",2,z],["shs",1,ey+FX*math.cos(rad(l))+UX*math.sin(rad(l))]],foot=[.245,0,.074,0,0,20,0],knee=[.34,-.94,0],hold=[.030,FX+.025,UX-.004],handle=[0,math.cos(a),math.sin(a)],pole=[.25,.2,-1],bones=NECK)
        return o
    def lt(q,I):
        e=np.array(inT(q,I,FX,UX)); d=un(np.array([0,PY,PZ])-e); g=lambda k:(e+d*k).tolist(); return {"e":g(-.01),"s":g(.42),"p":g(.24),"r":g(.285),"c":g(.31)}
    CH["landmine_squat"]=C_("Landmine Squat","quads","glutes adductors",62,8,U(1.9,.2,1.1,.3),J(5),lm(5),at={"start":0,"end":1},env=LEG,place="free",hand="bar",fill=.92,track=lt,machine=[rod("bar",P("s"),[0,PY,PZ],.014,"chrome"),rod("sleeve",P("e"),P("s"),.0245,"chrome",hold="hug"),rod("plate",P("p"),P("r"),.20,"iron"),rod("collar",P("r"),P("c"),.036,"chrome"),box("floor joint",[.30,.34,.03],[0,PY-.02,.015])])
    # ---- step-up: the front foot stays on the box; hips go over it, up, and slowly down again
    sm=lambda a,b,v:(lambda x:x*x*x*(x*(6*x-15)+10))(min(1,max(0,(v-a)/(b-a))))
    def root(hy,hz,l): c,s=math.cos(rad(l)),math.sin(rad(l)); return [0,hy+.054*c+.012*s,hz-.012*c+.054*s]   # from the hips to the root
    H=.38; HANG=dict(upper=[.16,.0,-1],fore=[.03,-.05,-1],handle=[0,-1,0],pole=[.4,-.9,0],square=True,reach=-.0155)
    ONB=dict(hold=[.413,-.112,.062],handle_t=[-1,0,0],pole=[.35,-.92,-1],bones={**NECK,"clavicle.L":[-14,0,0]})
    def su(arms):
        def f(u):
            w=sm(0,1,u); hy=.200-.235*sm(0,.92,u); hz=.995+.3725*w; l=17*(1-sm(.15,1,u))+2+4*math.sin(math.pi*min(1,u/.6))*(u<.6)
            pt=14*(1-sm(.6,1,u))+26*bump(.0,.95,u); y0,z0=ankle(.34-.158,pt); ry=y0*(1-sm(.34,.98,u)); rz=z0+(H+.074-z0)*sm(.12,.70,u)+.15*bump(.14,1,u)
            v=np.array([ry-hy,rz-hz]); d=float(np.hypot(*v)); d2=.913-.004*math.log1p(math.exp((.913-d)/.004)); ry,rz=float(hy+v[0]*d2/d),float(hz+v[1]*d2/d)   # the rear knee never gets quite straight
            return dict(root=root(hy,hz,l),lean=l,footL=[.105,0,H+.074,0,0,6,0],kneeL=[.08,-1,0],footR=[-.105,ry,rz,pt,0,-6,-pt*(1-sm(.1,.3,u))],kneeR=[-.08,-1,-.1],**arms)
        return f
    BX=[box("box",[.62,.52,H],[0,-.155,H/2],0,"frame"),box("box top",[.62,.52,.025],[0,-.155,H-.0125],0,"pad")]
    KY=[[0,"start"],[1.5,"end"],[2.0,"end"],[4.2,"start"],[4.5,"start"]]
    CH["dumbbell_step_up"]=C_("Dumbbell Step-Up","quads","glutes hamstrings",68,8,KY,SE,{},fn=su({**HANG,"bones":NECK}),parts=5,knots=49,at={"start":0,"end":1},env={**LEG,"FA_HAM":"1"},props={"db_L":{"type":"dumbbell","lead":True},"db_R":{"type":"dumbbell","lead":True}},draw="db",place="free",hand="bar",machine=BX)
    CH["barbell_step_up"]=C_("Barbell Step-Up","quads","glutes hamstrings",68,8,KY,SE,{},fn=su(ONB),parts=5,knots=49,at={"start":0,"end":1},env={**LEG,"FA_HAM":"1"},place="free",hand="bar",track=lambda q,I:{"w":inT(q,I,-.112,.062)},machine=BX+BAR((.17,.035)))
    # ---- sissy squat: on the toes, one hand on a post, one line from the knees to the head
    PO=[.33,-.31]
    def si(s,b_,pt,**k): return dict(root=[0,0,.95],lean=-b_,vars={"root.1":.05,"root.2":.95-.2*s/45,"leg.ankle":-20,"leg.toes":-pt,"leg.out":3},goal=[["toe.L",0,.1485],["toe.L",1,-.20],["toe.L",2,.0335],["sole.L",0,0],["foot.L",0,pt]],leg=dict(flex=0,out=2+1.32*((s+b_-5)/72)**2,knee=s+b_,ankle=-20,toes=-pt),handL=[*PO,1.33],handleL=[0,0,1],poleL=[1,-.2,-.5],**k)
    import json; GF=json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/flathand.json"))
    CU_=[62,34,14]
    def hug(l,p=(-.058,.1775,-.158),f=(-1,.0,.20)):   # the free forearm lies over the plate and the fingers close round its far edge (29 Dec 2026: before, a flat open hand on its face); l = lean of the trunk, p and f in the trunk's frame (side, forward, up)
        un=lambda v:np.array(v,float)/np.linalg.norm(v); a=rad(l); X,F_f,U_u=np.array([1.,0,0]),np.array([0,-math.cos(a),-math.sin(a)]),np.array([0,-math.sin(a),math.cos(a)]); w=lambda v:X*v[0]+F_f*v[1]+U_u*v[2]; n0=un(GF["n"]); y0=un(np.array([0,1.,0])-n0*n0[1]); z0=np.cross(n0,y0); N=un(w((0,-1,0))); F=un(w(f)); F=un(F-N*(N@F)); M=np.stack([N,F,np.cross(N,F)],1)@np.stack([n0,y0,z0],1).T; c=np.array([.03422,.10568,.00125]); h=w(p)+M@(c-np.array(GF["c"]))
        return dict(holdR=[float(h@X),float(h@F_f),float(h@U_u)],handleR=(M@np.array([-.06744,.29604,.95279])).tolist(),fist_aimR=(-un(M@c)).tolist(),poleR=[1,.42,-.62],fgR={f"finger{n}-{j}.R":(x if isinstance(x,list) else [x+(0 if n=="1" else CU_[j-1]),0,0]) for n,v in GF["angles"].items() for j,x in enumerate(v,1)})
    PT=[box("post foot",[.17,.34,.04],[PO[0]+.03,PO[1]-.08,.02]),rod("post",[*PO,.04],[*PO,1.75],.021,"frame",hold="L")]
    for k_,n_,w_ in(("sissy_squat","Sissy Squat",False),("weighted_sissy_squat","Weighted Sissy Squat",True)):
        R_=(lambda u:hug(-(2+30*u))) if w_ else (lambda u:dict(armR=dict(up=14,fwd=10,bend=14),handleR=[0,-1,0],poleR=[.4,-.9,0]))
        def pl(q,I): return {"a":inT(q,I,.1483,-.155),"b":inT(q,I,.1713,-.158)}
        CH[k_]=C_(n_,"quads","",-72,6,U(2.6,.2,1.6,.4),J(9),{f"p{i}":si(3+42*i/8,2+30*i/8,40+12*i/8,**(lambda k:{**{a:b for a,b in k.items() if a!="fgR"},"bones":{"neck01":[1,0,0],"head":[2,0,0],**k.get("fgR",{})}})(R_(i/8))) for i in range(9)},at={"start":0,"end":1},env=LEG,place="free",hand="bar",**(dict(track=pl) if w_ else {}),machine=PT+([rod("plate",P("a"),P("b"),.112,"iron",held=True)] if w_ else []))
    # ---- curtsy lunge: the free foot goes back and across, hips stay square
    def cu(u):
        w=sm(0,1,u); hy=.03+.325*w; hz=.985-.468*w; l=2+11*w; x=-.11+.38*u**1.35; y=.66*(.45*u+.55*w); pt=62*sm(0,.85,u); z=.074+.128*sm(0,.85,u)+.05*math.sin(math.pi*sm(0,.95,u)); return dict(root=root(hy,hz,l),lean=l,turn=5*w,footL=[.11,0,.074,0,0,6,0],kneeL=[.12,-1,0],footR=[-.11*(1-w)+(x+.11*(1-w)),y,z,pt,0,-4-8*w,-pt*sm(.55,.95,u)],kneeR=[-.05+.35*w,-1,-.55*w],**HANG,bones=NECK)
    CH["curtsy_lunge"]=C_("Curtsy Lunge","glutes","quads abductors",122,8,U(2.0,.4,1.55,.3),SE,{},fn=cu,parts=5,knots=49,at={"start":0,"end":1},env=LEG,props={"db_L":{"type":"dumbbell","lead":True},"db_R":{"type":"dumbbell","lead":True}},draw="db",place="free",hand="bar")

    # ---- box jump: dip, jump, land soft, stand tall, step down one foot at a time
    BH=.45; HB_=[box("box",[.62,.56,BH],[0,-.735,BH/2]),box("box top",[.62,.56,.025],[0,-.735,BH-.0125],0,"pad")]   # near edge y -.455
    def way(t,K):   # soft way through (time, value): still at every key
        for (a,x),(b,y) in zip(K,K[1:]):
            if t<=b: return x+(y-x)*sm(a,b,t)
        return K[-1][1]
    def flow_(t,K):   # through the keys without a stop (Catmull-Rom over time)
        ts=[k[0] for k in K]; vs=[k[1] for k in K]; m=[(vs[min(i+1,len(K)-1)]-vs[max(i-1,0)])/(ts[min(i+1,len(K)-1)]-ts[max(i-1,0)]) if 0<i<len(K)-1 and (vs[i+1]-vs[i])*(vs[i]-vs[i-1])>0 else 0 for i in range(len(K))]   # a top, a low point and a rest are still: nothing swings past a key
        for i in range(len(K)-1):
            if t<=ts[i+1]: h=ts[i+1]-ts[i]; f=(t-ts[i])/h; return (2*f**3-3*f*f+1)*vs[i]+(f**3-2*f*f+f)*h*m[i]+(3*f*f-2*f**3)*vs[i+1]+(f**3-f*f)*h*m[i+1]
        return vs[-1]
    TB=6.575   # seconds: 0 stand, .55 dip, .80 take-off, 1.0 top, 1.2 landing, 1.45 deepest, 2.2 tall, 2.9 rest, 3.0-6.0 step down
    BY=-.60  # ankles on the box
    def bj(u):
        t0=u*TB; t=t0/1.25 if t0<1.875 else t0-.375; bf=BH+.074   # the dip, the jump and the landing are shown a little slower
        hz=flow_(t,[(0,.991),(.12,.975),(.55,.80),(.80,1.060),(1.0,1.30),(1.22,1.29),(1.5,1.20),(2.2,BH+.990),(3.0,BH+.990),(3.80,1.024),(4.15,.984),(4.5,.980),(5.2,.984),(6.2,.991)]); hy=flow_(t,[(0,.0),(.55,.19),(.80,-.05),(1.0,-.27),(1.22,-.42),(1.5,-.40),(2.2,BY+.0),(3.0,BY+.0),(3.80,-.22),(4.2,-.045),(4.5,.035),(5.2,.0),(6.2,.0)])
        l=flow_(t,[(0,3),(.55,38),(.80,12),(1.0,22),(1.25,30),(1.5,30),(2.2,3),(3.0,3),(3.75,15),(4.5,13),(5.2,5),(6.2,3)])
        def foot(s):
            m=1 if s=="L" else -1; pt=flow_(t,[(0,0),(.60,0),(.80,40),(1.0,24),(1.2,0),(2.2,0),(7,0)]) if t<2 else 0; y0,z0=ankle(-.158,max(0,pt)); 
            if t<.80: y,z=y0,z0
            elif t<1.24: a=sm(.86,1.24,t); y=y0+(BY-y0)*(.86*a+.14*(t-.80)/.44); z=z0+(bf-z0)*sm(.77,1.07,t)+.10*math.sin(math.pi*min(1,(t-.80)/.44))
            else: y,z=BY,bf
            if s=="R" and t>3.0:   # the right foot goes down first, its ball lands
                a=sm(3.05,3.80,t); b=sm(3.80,4.15,t); pt=26*sm(3.35,3.75,t)*(1-b); y1,z1=ankle(-.158-.02,26); y=BY+(y1-BY)*sm(3.05,3.62,t); z=bf+(z1-bf)*sm(3.38,3.85,t)+.07*bump(3.02,3.7,t); 
                if t>3.80: y,z=ankle(-.178,pt)
                if t>5.3: a=sm(5.3,5.9,t); y=ankle(-.178,0)[0]*(1-a)+ankle(-.158,0)[0]*a; z+=.02*bump(5.3,5.9,t)
            if s=="L" and t>3.9:   # then the left one, back beside it
                up=sm(4.05,4.35,t)*(1-sm(4.5,5.0,t)); pt=5*up; y=BY+(0-BY)*sm(4.0,4.85,t); z=bf+(.074-bf)*sm(4.35,4.96,t)+.044*bump(3.85,4.85,t)
            v=np.array([y-hy,z-hz]); d=float(np.hypot(*v)); c_,k_=(.9165,.002) if t<3 or t>5 else (.905,.004); d2=c_-k_*math.log1p(math.exp(min(600,(c_-d)/k_))); y,z=float(hy+v[0]*d2/d),float(hz+v[1]*d2/d)   # no knee gets quite straight in the air
            return [m*.12,y,z,pt,0,m*6,-pt*(1 if t<.82 or(s=="R" and 3.7<t<4.2) else .3)]
        sw=rad(flow_(t,[(0,5),(.10,3),(.46,-36),(.95,78),(1.14,86),(1.44,55),(1.70,42),(2.3,5),(6.2,5)])); v=un([.24,math.sin(sw),-math.cos(sw)]); up=math.degrees(math.acos(-v[2])); fw=math.degrees(math.atan2(v[1],v[0])); return dict(root=root(hy,hz,l),lean=l,footL=foot("L"),footR=foot("R"),kneeL=[.08,-1,0],kneeR=[-.08,-1,0],arm=dict(up=up,fwd=fw,bend=22),handle=[0,-1,0],pole=[.4,-.9,0],bones=NECK)
    CH["box_jump"]=C_("Box Jump","quads","glutes calves",82,7,[[0,"start"],[TB,"end","linear"]],SE,{},fn=bj,parts=5,knots=199,at={"start":0,"dip":.69/TB,"air":1.25/TB,"land":1.875/TB,"tall":2.8/TB,"down":4.2/TB,"end":1},env={**LEG,"FA_CALF":"1"},place="free",hand="flat",machine=HB_,us=[0,.69/TB,1.0/TB,1.25/TB,1.56/TB,1.875/TB,2.8/TB,4.0/TB,4.6/TB,5.1/TB])
    # ---- belt squat machine: two steps with a slot, a lever that turns on a low axle in front, a chain straight up to the belt
    HB=.36; HX,HYB,HZB=.22,-.522,HB+1.02; AX=(-.95,.10); RL=1.02; RH,UH=1.52,.20   # axle (y, z), axle to chain, axle to the plates (and how far they stand up from the lever)
    RING=[(0,-.187,.115),(.046,-.189,.115),(.102,-.180,.112),(.144,-.150,.108),(.170,-.105,.100),(.174,-.055,.092),(.155,-.002,.085),(.110,.038,.080),(.0,.050,.080)]
    def bs(u):
        w=1-math.cos(rad(90*u)); z=HB+.984-(.984-.497)*w; l=2+19.5*u; return dict(root=[0,.03+.2*u,z],lean=l,vars={"root.1":.03+.2*u,"root.2":z},goal=[["hip.L",2,z],["shs",1,-.06+.138*w]],foot=[.235,0,HB+.074,0,0,20,0],knee=[.36,-.93,0],hand=[HX,HYB,HZB],handle=[-1,0,0],pole=[.1,.5,-1],bones=NECK)
    def bt(q,I):
        r=np.asarray(q["root"][:3],float); a=rad(q["root"][3]); c,s=math.cos(a),math.sin(a); tr=lambda x,y,z:[x,float(r[1]+y*c-z*s),float(r[2]+z*c+y*s)]   # forward = -y, so a lean brings the top to the front
        o={}
        for i,(x,y,z) in enumerate(RING): o[f"b{i}"]=tr(x,y,z); o[f"b{i}R"]=[-x,*o[f"b{i}"][1:]]
        f=np.array(o["b0"][1:])
        def end(th): return np.array([AX[0]+RL*math.cos(th),AX[1]+RL*math.sin(th)])
        lo,hi=-.3,1.2
        for _ in range(50):   # the chain keeps its length
            m=(lo+hi)/2
            if np.linalg.norm(f-end(m))>LC: lo=m
            else: hi=m
        e=end(lo); h=[AX[0]+RH*math.cos(lo)-UH*math.sin(lo),AX[1]+RH*math.sin(lo)+UH*math.cos(lo)]; return {**o,"e":[0,*map(float,e)],"h":[0,*map(float,h)]}
    LC=.87
    CH["belt_squat"]=C_("Belt Squat","quads","glutes adductors",58,8,U(2.0,.2,1.1,.3),J(5),{f"p{i}":bs(i/4) for i in range(5)},at={"start":0,"end":1},env=LEG,place="free",hand="bar",fill=.92,track=bt,
        machine=two(lambda s,m:box("step "+s,[.36,.76,.04],[m*.28,-.02,HB-.02],0,"iron"))+[box(f"step leg {s}{e}",[.30,.05,HB-.04],[m*.28,y,(HB-.04)/2]) for s,m in(("L",1),("R",-1)) for e,y in(("f",-.36),("b",.32))]+two(lambda s,m:box("floor rail "+s,[.07,1.34,.05],[m*.42,-.35,.025]))
          +two(lambda s,m:rod("handle post "+s,[m*.42,HYB-.02,.05],[m*.42,HYB,HZB],.021))+[rod("handle bar",[-.42,HYB,HZB],[.42,HYB,HZB],.0155,"chrome",hold=True),box("front beam",[.91,.08,.05],[0,AX[0],.025]),box("axle block",[.14,.10,.13],[0,AX[0],.085]),rod("axle",[-.11,*AX],[.11,*AX],.02,"chrome"),rod("lever",[0,*AX],P("e"),.024),rod("lever end",P("e"),P("h"),.024),rod("plate horn",P("h",-.16,0,0),P("h",.16,0,0),.016,"chrome"),*two(lambda s,m:rod("plate "+s,P("h",m*.035,0,0),P("h",m*.115,0,0),.17,"iron")),rod("chain",P("b0",0,-.012,-.02),P("e"),.007,"chrome")]
          +[rod(f"belt {i}{s or 'L'}",P(f"b{i}"+s),P(f"b{i+1}"+s),.016,"pad",role="belt",check=False) for i in range(8) for s in("","R")])
    # ---- reverse hack squat: chest to the pad, shoulders under the pads; everything is the squat of the card seen from rails that stand 55 degrees steep
    ST=35.; RN=-.405; d_=np.array([0,-math.sin(rad(ST)),math.cos(rad(ST))]); n_=np.array([0,math.cos(rad(ST)),math.sin(rad(ST))]); A_=np.array([0,.55,.34]); SN=.03   # RN = the rails, 9 cm further from the body than before: 5 cm and more of air before the face (30 Dec 2026, fresh look 5t). d_ up the rails, n_ away from the pad, A_ the ankles, SN = the shoulders from the ankles, off the rails
    at_=lambda t,n,x=0:[round(float(v),4) for v in (A_+d_*t+n_*n+[x,0,0])]
    def rh(u):
        l=-1.5+41.5*math.sin(rad(90*u)); k=4+94*(1-math.cos(rad(90*u)))**.95; hn=SN+.471*math.sin(rad(l))+.025*math.cos(rad(l)); c2=.4705**2+.4486**2+2*.4705*.4486*math.cos(rad(k)); ht=math.sqrt(c2-hn*hn-.09**2); h=at_(ht,hn); t_=ht+.471*math.cos(rad(l))-.025*math.sin(rad(l))
        return dict(root=root(h[1],h[2],ST+l),lean=ST+l,foot=[.21,*A_[1:].tolist(),ST,0,18,0],knee=[.34,-.80,-.55],hand=at_(t_-.12,SN-.30,.30),handle=d_.tolist(),pole=[.75,.35,-1],bones=NECK)
    def ct(q,I): s=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2; return {"c":at_(float(np.dot(s-A_,d_)),SN)}
    on_=lambda t,n,x=0:P("c",x,*(d_*t+n_*n)[1:].round(4).tolist())
    CH["reverse_hack_squat"]=C_("Reverse Hack Squat","glutes","quads hamstrings",90,8,U(2.6,.4,1.2,.3),J(7),{f"p{i}":rh(i/6) for i in range(7)},at={"start":0,"end":1},env={**LEG,"FA_HAM":"1"},place="free",hand="bar",track=ct,
        machine=[box("chest pad",[.32,.60,.06],on_(-.33,-.215),-55,"pad"),box("carriage",[.26,.80,.05],on_(-.40,-.262),-55),*[box(f"slide {e}",[.38,.12,.13],on_(v,(RN-.287)/2-.012),-55) for e,v in(("top",-.10),("low",-.70))],box("platform",[.64,.50,.04],at_(-.1015,-.06),35,"iron"),box("platform post",[.10,.10,.20],[0,.60,.10]),box("floor beam",[.10,1.46,.05],[0,-.01,.025]),box("rear foot",[.70,.09,.05],[0,.68,.025]),box("front foot",[.75,.09,.05],[0,-.71,.025]),box("front post",[.10,.09,1.36],[0,-.71,.68]),box("rail head",[.40,.07,.07],at_(1.62,RN))]
          +two(lambda s,m:box("shoulder pad "+s,[.10,.17,.13],on_(.155,-.01,m*.175),35,"pad"))+two(lambda s,m:rod("shoulder arm "+s,on_(.16,-.05,m*.20),on_(.02,-.25,m*.12),.02))+two(lambda s,m:rod("handle "+s,on_(-.22,-.30,m*.30),on_(-.02,-.30,m*.30),.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,on_(-.22,-.30,m*.30),on_(-.22,-.262,m*.10),.0155))
          +two(lambda s,m:rod("rail "+s,at_(.02,RN,m*.16),at_(1.62,RN,m*.16),.02,"chrome")))
