import json
"""free_core.py: stomach and hip clips on the floor and on a decline bench (28 Dec 2026), for free.py. Numbers: the app's own steps + the expert cards (REVIEW-2026-12-27/experts/new2.md).
flat = a flat hand: at (room | trunk | head), p = its middle, n = where the palm looks, f = where the fingers point (left-hand values). Room: a body on its back has its head at +y and its feet at -y."""
import numpy as np, math
from free_machines import box,rod,P
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def add(CH,C_,LEG,NECK,UP_,UPF,UPDN,PLATE,KN,QUAD,LIE,box,rod,P):
    SE=["start","end"]; ON=["seat","lower_back","upper_back"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]
    curl=lambda k,n=1:{"spine05":[9*k,0,0],"spine04":[11*k,0,0],"spine03":[9*k,0,0],"spine02":[5*k,0,0],"spine01":[4*k,0,0],"neck01":[4*n,0,0],"head":[4*n,0,0]}
    EAR=dict(flat=dict(at="head",p=[.145,.050,.018],n=[-.17,-.97,-.1],f=[-.88,.12,.45]),pole=[1,.1,.1])   # finger tips behind the ears, elbows wide
    CROSS=dict(flatL=dict(at="trunk",p=[-.10,.130,-.03],n=[.28,-.95,-.1],f=[-.80,-.24,.55]),flatR=dict(at="trunk",p=[-.09,.160,-.095],n=[.22,-.97,-.1],f=[-.82,-.18,.55]),pole=[.9,.45,-.45])   # arms crossed on the chest, the right one lower and in front
    global CROSS_,EAR_; CROSS_=CROSS; EAR_=EAR
    FEET=dict(foot=[.15,-.64,.074,0,0,6,0],knee=[.1,0,1])
    FLAT=dict({**UP_,"bones":UPF,"lean":-100},on=ON)
    FLAT_E=dict(FLAT,lean=-102)   # hands at the head pull the skin of the upper back off the floor: 2 degrees more
    CH["crunch"]=C_("Crunch","abs","",70,12,U(1.2,.3,1.7,.2),SE,{"start":dict(FLAT_E,height=.002,**EAR,**FEET),"end":dict(base="start",bones=curl(1))},place="lie",hand="flat")
    CH["sit_up"]=C_("Sit-Up","abs","",70,10,U(1.6,.2,2.2,.2),["start","mid","up","end"],{"start":dict(FLAT,height=.002,**CROSS,**FEET),"mid":dict(base="start",lean=-92,bones=curl(1.15,1.5)),"up":dict(base="start",lean=-58,bones=curl(1.0,1.2)),"end":dict(base="start",lean=-35,bones=curl(.62,.4))},at={"start":0,"end":1},place="lie",hand="flat")
    CH["reverse_crunch"]=C_("Reverse Crunch","abs","",104,28,U(1.1,.2,1.8,.2),SE,{"start":dict(FLAT,height=.0025,on=["upper_back"],hand=[.33,-.08,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[1,.2,0],vars={"root.1":0},goal=[["shs",1,.47]],leg=dict(flex=82,knee=92,ankle=15)),
        "end":dict(base="start",lean=-145,leg=dict(flex=74,knee=92,ankle=15),bones={"spine05":[18,0,0],"spine04":[20,0,0],"spine03":[15,0,0],"spine02":[-3,0,0]})},each=True,place="lie",hand="flat",machine=[{"name":"mat","shape":"box","size":[.72,1.45,.012],"at":[0,.175,-.007],"mat":"frame"}])   # 31 Dec 2026 (look 12): hips 12 cm off the floor (were 9), thighs less over the belly, a light mat shows the lift
    LOW=dict(hand=[.105,-.02,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[1,.2,0])
    CH["flutter_kicks"]=C_("Flutter Kicks","abs","",62,12,[[0,"a"],[.42,"b"],[.84,"a"],[1.26,"b"],[1.68,"a"]],["a","mid","b"],{"mid":dict(FLAT,**CH["lying_leg_raise"]["poses"]["start"]) if False else dict({k:v for k,v in CH["lying_leg_raise"]["poses"]["start"].items() if k not in("leg","hand","aim","handle","pole")},**LOW,legL=dict(flex=16,knee=6,ankle=35),legR=dict(flex=16,knee=6,ankle=35)),
        "a":dict(base="mid",legL=dict(flex=26,knee=7,ankle=35),legR=dict(flex=9,knee=5,ankle=35)),"b":dict(base="mid",legL=dict(flex=9,knee=5,ankle=35),legR=dict(flex=26,knee=7,ankle=35))},at={"a":0,"b":1},place="lie",hand="flat")
    CH["toe_touch_crunch"]=C_("Toe Touch Crunch","abs","",70,12,U(1.1,.3,1.6,.2),SE,{"start":dict(FLAT,arm=dict(up=86,fwd=84,bend=6),handle=[-1,0,0],pole=[1,0,-.2],leg=dict(flex=82,knee=7,ankle=8)),"end":dict(base="start",arm=dict(up=106,fwd=87,bend=6),bones=curl(1.25,1.2))},place="lie",hand="flat")
    CH["v_up"]=C_("V-Up","abs","",70,10,U(1.3,.2,1.9,.2),["start","mid","end"],{"start":dict(FLAT,arm=dict(up=174,fwd=86,bend=6),handle=[-1,0,0],pole=[1,.2,0],leg=dict(flex=4,knee=4,ankle=35)),
        "mid":dict(base="start",lean=-86,arm=dict(up=136,fwd=88),leg=dict(flex=44,knee=5,ankle=35),bones=curl(1.0,.8)),"end":dict(base="start",lean=-60,arm=dict(up=84,fwd=86),leg=dict(flex=93,knee=6,ankle=30),bones=curl(.95,.5))},at={"start":0,"end":1},place="lie",hand="flat")
    CH["seated_knee_tuck"]=C_("Seated Knee Tuck","abs","",56,8,U(1.1,.2,1.6,.2),SE,{"start":dict(lean=-40,on=["seat"],flat=dict(at="room",p=[.28,.335,-.0005],n=[0,0,-1],f=[1,-.1,0]),pole=[.12,-1,0],leg=dict(flex=70,knee=12,ankle=25),bones={"spine05":[3,0,0],"spine04":[3,0,0],"spine03":[2,0,0]}),
        "end":dict(base="start",lean=-46,leg=dict(flex=121,knee=106,ankle=20),bones={"spine05":[9,0,0],"spine04":[8,0,0],"spine03":[6,0,0],"spine02":[3,0,0]})},place="lie",hand="flat")
    tw=lambda a:{"spine05":[0,.06*a,0],"spine04":[0,.14*a,0],"spine03":[0,.25*a,0],"spine02":[0,.30*a,0],"spine01":[0,.25*a,0]}
    mix=lambda *d:{k:[sum(x) for x in zip(*[q.get(k,[0,0,0]) for q in d])] for k in set().union(*d)}
    # elbow to the OTHER knee (28 Dec 2026: the legs were on the wrong side in v1): the trunk rolls up and turns, the hands stay at the ears
    BI=dict(FLAT_E,**EAR)
    CH["bicycle_crunch"]=C_("Bicycle Crunch","abs obliques","",62,14,[[0,"a"],[1.0,"b"],[1.2,"b"],[2.2,"a"],[2.4,"a"]],["a","mid","b"],{"mid":dict(BI,bones=curl(.95),legL=dict(flex=72,knee=75,ankle=20),legR=dict(flex=72,knee=75,ankle=20)),
        "a":dict(base="mid",bones=mix(curl(1.05),tw(-34)),legR=dict(flex=108,knee=102,ankle=15),legL=dict(flex=20,knee=8,ankle=30)),"b":dict(base="mid",bones=mix(curl(1.05),tw(34)),legL=dict(flex=108,knee=102,ankle=15),legR=dict(flex=20,knee=8,ankle=30))},at={"a":0,"b":1},env={"FA_FRONT":"1"},place="lie",hand="flat")
    SIX=[[0,"mid"],[1.2,"a"],[1.4,"a"],[2.8,"mid"],[3.0,"mid"],[4.2,"b"],[4.4,"b"],[5.8,"mid"],[6.0,"mid"]]
    CH["cross_body_crunch"]=C_("Cross-Body Crunch","obliques","abs",62,14,SIX,["a","mid","b"],{"mid":dict(FLAT_E,height=.002,**EAR,**FEET),"a":dict(base="mid",bones=mix(curl(1.1),tw(-32))),"b":dict(base="mid",bones=mix(curl(1.1),tw(32)))},at={"a":0,"mid":.5,"b":1},place="lie",hand="flat")
    SBD=lambda a:{"spine05":[0,0,.3*a],"spine04":[0,0,.3*a],"spine03":[0,0,.25*a],"spine02":[0,0,.15*a]}
    CH["heel_touch"]=C_("Heel Touch","obliques","abs",40,34,[[0,"a"],[.9,"b"],[1.1,"b"],[2.0,"a"],[2.2,"a"]],["a","mid","b"],{"mid":dict(FLAT,foot=[.17,-.37,.074,0,0,8,0],knee=[.15,0,1],bones=curl(.8,1.2),flat=dict(at="room",p=[.28,-.085,.075],n=[-1,0,0],f=[-.12,-1,0]),pole=[1,.1,.2]),
        "a":dict(base="mid",bones=mix(curl(.8,1.2),SBD(-20),{"clavicle.L":[0,0,-8]}),flatL=dict(at="room",p=[.275,-.19,.06],n=[-1,0,0],f=[-.12,-1,0]),flatR=dict(at="room",p=[.29,-.015,.08],n=[-1,0,0],f=[-.12,-1,0])),"b":dict(base="mid",bones=mix(curl(.8,1.2),SBD(20),{"clavicle.R":[0,0,-8]}),flatR=dict(at="room",p=[.275,-.19,.06],n=[-1,0,0],f=[-.12,-1,0]),flatL=dict(at="room",p=[.29,-.015,.08],n=[-1,0,0],f=[-.12,-1,0]))},at={"a":0,"b":1},place="lie",hand="flat")
    # Russian twist without a weight: feet off the floor, hands together
    TW=lambda a:{"spine05":[0,.10*a,0],"spine04":[0,.2*a,0],"spine03":[0,.25*a,0],"spine02":[0,.25*a,0],"spine01":[0,.2*a,0],"neck01":[0,-.45*a,0],"head":[0,-.4*a,0]}
    HX=.040; CL=lambda x,y,z,h=(0,-.35,1):dict(handL=[x+HX,y,z],handR=[-x+HX,y,z],handleL=[h[0],h[1],h[2]],handleR=[-h[0],h[1],h[2]])   # the two fists touch each other (x, y, z = the place between them in the room)
    RT_=lambda x,y,z,h=(0,-.35,1),px=(.55,.2,-1),w=1:dict(handL=[x+.020,y-.010*w,z],handR=[-x+.020,y+.010*w,z],handleL=[h[0],h[1],h[2]],handleR=[-h[0],h[1],h[2]],pole=list(px))   # clasped hands: palm on palm (29 Dec 2026: only the finger tips touched)
    import os; T_=json.loads(os.environ.get("TWA","[0.40,-0.07,0.165,78,1,-1,0.6]")); ex,ey,ez,ew=T_[:4]; NP_=[1,.5,-.3]; FP_=T_[4:7] if len(T_)>4 else [.9,-1,.1]; sb=T_[7] if len(T_)>7 else 0
    CH["russian_twist"]=C_("Russian Twist","obliques","abs",24,36,[[0,"mid"],[.9,"a"],[1.2,"a"],[2.1,"mid"],[3.0,"b"],[3.3,"b"],[4.2,"mid"]],["a","am","mid","bm","b"],{"mid":dict(lean=-40,on=["seat"],leg=dict(flex=92,knee=72,ankle=10,out=2),**RT_(0,-.10,.42)),"am":dict(base="mid",bones=mix(TW(ew/2),SBD(-sb/2)),**{**RT_(ex*.6,ey*.4-.09,ez*.35+.42*.65+.055),"poleL":[.8,.3,-.7],"poleR":[(.55+FP_[0])/2,(.2+FP_[1])/2,(-1+FP_[2])/2]}),"a":dict(base="mid",bones=mix(TW(ew),SBD(-sb)),**{**RT_(ex,ey,ez),"poleL":NP_,"poleR":FP_}),"bm":dict(base="mid",bones=mix(TW(-ew/2),SBD(sb/2)),**{**RT_(-ex*.6,ey*.4-.09,ez*.35+.42*.65+.055),"poleR":[.8,.3,-.7],"poleL":[(.55+FP_[0])/2,(.2+FP_[1])/2,(-1+FP_[2])/2]}),"b":dict(base="mid",bones=mix(TW(-ew),SBD(sb)),**{**RT_(-ex,ey,ez,w=-1),"poleR":NP_,"poleL":FP_})},at={"a":0,"mid":.5,"b":1},place="lie",hand="bar")
    # ---- decline bench: head low, the feet held by two rollers
    T=20; H=.60; dn=np.array([0,math.cos(rad(T)),-math.sin(rad(T))]); nn=np.array([0,math.sin(rad(T)),math.cos(rad(T))])
    def pad(H,t,y0,y1,w=.30):
        d=np.array([0,math.cos(rad(t)),-math.sin(rad(t))]); n=np.array([0,math.sin(rad(t)),math.cos(rad(t))]); c=n*(H-.04)+d*(y0+y1)/2; return d,n,[box("pad",[w,y1-y0,.08],c,-t,"pad"),box("rail",[.10,y1-y0+.10,.06],c-n*.07,-t)]
    def stand(d,n,H,ys):
        o=[]
        for i,y in enumerate(ys): c=n*(H-.14)+d*y; o+=[box(f"post {i}",[.08,.08,c[2]-.02],[0,c[1],(c[2]-.02)/2]),box(f"foot {i}",[.56,.09,.05],[0,c[1],.025])]
        return o+[box("floor beam",[.08,abs(ys[1]-ys[0]),.05],[0,sum((d*y)[1]+(n*(H-.14))[1] for y in ys)/2,.025])]
    def hook(q,I):   # one roller behind the knees, one in front of the ankles
        h,k,a=(np.asarray(I["L"][n],float)*[0,1,1] for n in("hip","knee","ankle")); s=un(a-k); w=un(un(h-k)+s); f=np.array([0,-s[2],s[1]]); f=f if f@w<0 else -f; r=k+w*.180+s*.03; t=a-s*.055+f*.088; o={}
        for n,m in(("L",1),("R",-1)): o.update({"k"+n:[m*.24,*r[1:]],"t"+n:[m*.24,*t[1:]]})
        o.update({"kc":[0,*r[1:]],"tc":[0,*t[1:]]}); return o
    HOOK=[rod("knee roller",P("kL"),P("kR"),.05,"pad"),rod("foot roller",P("tL"),P("tR"),.045,"pad"),rod("roller bar",P("kc"),P("tc"),.02)]
    d,n,PAD=pad(H,T,-.36,.86); DEC=dict(machine=HOOK+PAD+stand(d,n,H,(-.28,.70)),track=hook,plant="start",place="lie",hand="flat")
    LIEB=dict({**UP_,"bones":UPF},root=[0,0,0],on=ON,lean=-100-T,plane=T,height=H,leg=dict(flex=-4,knee=76,ankle=10))
    CH["decline_crunch"]=C_("Decline Crunch","abs","",70,10,U(1.2,.3,1.7,.2),SE,{"start":dict(LIEB,**CROSS),"end":dict(base="start",bones=curl(1))},**DEC)
    CH["decline_sit_up"]=C_("Decline Sit-Up","abs","",70,10,U(1.7,.2,2.4,.2),["start","mid","up","end"],{"start":dict(LIEB,**CROSS),"mid":dict(base="start",lean=-112,bones=curl(1.15,1.5)),"up":dict(base="start",lean=-72,bones=curl(1.0,1.2)),"end":dict(base="start",lean=-30,bones=curl(.75,.4))},at={"start":0,"end":1},**DEC)
    CH["weighted_decline_crunch"]=C_("Weighted Decline Crunch","abs","",70,10,U(1.2,.3,1.7,.2),SE,{"start":dict(LIEB,hold=[.142,.20,-.10],handle_t=[0,0,1],pole=[1,-.5,-.6]),"end":dict(base="start",bones=curl(1))},**{**DEC,"hand":"bar","machine":PLATE["machine"]+DEC["machine"],"track":lambda q,I:{**PLATE["track"](q,I),**hook(q,I)}})
    CH["decline_oblique_crunch"]=C_("Decline Oblique Crunch","obliques","abs",62,12,SIX,["a","mid","b"],{"mid":dict(LIEB,**CROSS),"a":dict(base="mid",bones=mix(curl(1.1),tw(-32))),"b":dict(base="mid",bones=mix(curl(1.1),tw(32)))},at={"a":0,"mid":.5,"b":1},**{**DEC,"plant":"mid"})
    # leg raise with the head at the high end; the hands hold a roller behind the head
    T2=-22; H2=.62; d2,n2,PAD2=pad(H2,T2,-.15,.86); hb=(n2*(H2+.03)+d2*.99).round(4)
    CH["decline_leg_raise"]=C_("Decline Leg Raise","abs","",70,10,U(1.4,.2,2.2,.2),SE,{"start":dict({**UP_,"bones":UPF},root=[0,0,0],on=["lower_back","upper_back"],lean=-101-T2,plane=T2,height=H2,hand=[.13,*hb[1:].tolist()],handle=[-1,0,0],pole=[.8,.9,.5],leg=dict(flex=10,knee=7,ankle=30)),"end":dict(base="start",leg=dict(flex=86,knee=8,ankle=30))},place="lie",hand="bar",
        machine=PAD2+stand(d2,n2,H2,(-.02,.80))+[rod("head roller",[.24,*hb[1:].tolist()],[-.24,*hb[1:].tolist()],.022,"pad",hold=True)]+[rod("roller arm "+s,[m*.235,*hb[1:].tolist()],[m*.10,*(n2*(H2-.10)+d2*.84)[1:].tolist()],.012) for s,m in(("L",1),("R",-1))])
