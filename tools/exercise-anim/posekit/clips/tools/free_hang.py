"""free_hang.py: hanging from a bar, dips and dip machines (28 Dec 2026), for free.py. Card group D of REVIEW-2026-12-27/experts/new2.md. The pull-up body = the passed recipe pull_up / chin_up (root goes straight up, bar 2.286)."""
import math, json, numpy as np
from free_machines import box,rod,P,two,seat,back,on_circle
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def add(CH,C_,HB,HANG,PULLBAR,DP,BARS,ROLL):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; HD={"spine03":[-2,0,0],"spine02":[-2,0,0],"neck01":[6,0,0],"head":[4,0,0]}
    LE=json.load(open("D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/pull_up.json",encoding="utf8"))["env"]; LATS={k:(json.dumps(v) if not isinstance(v,str) else v) for k,v in LE.items() if k=="FA_SHAPES"}
    mix=lambda a,z,w:[x+(y-x)*w for x,y in zip(a,z)]
    def pull(n,chin,leg,lean=(-5,-13),y=(.06,.19),gx=None,**k):   # n places from the hang (0) to the chin over the bar (1)
        Z=2.2837 if chin else 2.2861; z0,z1=(1.1517,1.7347) if chin else (1.1535,1.7531); pl=((.2,.28,-.59),(.275,.15,-.94)) if chin else ((.75,.25,-.6),(.72,.05,-.7)); bl=((0,0,12),(-10,0,-14)) if chin else ((0,0,12),(-10,0,-10)); o={}
        for i in range(n):
            u=i/(n-1); l=dict(leg(u) if callable(leg) else leg); l=l if "vars" in l or "legL" in l else {"leg":l}; g_=gx or (.248 if chin else .30); zz=Z-math.sqrt(.637**2-max(0,g_-.214)**2-y[0]**2); V={"root.1":.1,"root.2":z0+(z1-z0)*u,**l.pop("vars",{})}; G=[["shs",1,y[0]+(y[1]-y[0])*u],["shs",2,zz+((2.179 if chin else 2.206)-zz)*u]]+l.pop("goal",[]); o[f"p{i}"]=dict(root=[0,.1,z0+(z1-z0)*u],vars=V,goal=G,lean=lean[0]+(lean[1]-lean[0])*u,hand=[g_,0,Z],handle=[1 if chin else -1,0,0],pole=mix(*pl,u),bones={**HD,"clavicle.L":mix(*bl,u)},**l,**k)
        return o
    J5=[f"p{i}" for i in range(5)]; BAR=lambda h,z=2.2861:[rod("bar",[-h,0,z],[h,0,z],.016,"chrome",hold=True)]
    FRAME=lambda z=2.2861:BAR(.60,z)+[{**box("upright",[.06,.06,z+.02],[.628,0,(z+.02)/2]),"mirror":True},{**box("foot of the upright",[.07,1.0,.05],[.628,0,.025]),"mirror":True},box("floor cross bar",[1.2,.06,.05],[0,-.45,.025])]
    # ---- toes to the bar
    CH["toes_to_bar"]=C_("Toes to Bar","abs","lats forearms",50,4,U(2.15,.25,2.6,.3),["start","m1","m2","end"],{"start":dict(HB,leg=dict(flex=5,knee=5,ankle=42)),"m1":dict(base="start",lean=-20,back=8,leg=dict(flex=62,knee=8,ankle=40),bones={"spine05":[4,0,0],"spine04":[4,0,0],"spine03":[3,0,0]}),
        "m2":dict(base="start",lean=-46,back=20,leg=dict(flex=104,knee=10,ankle=38),bones={"spine05":[9,0,0],"spine04":[8,0,0],"spine03":[6,0,0],"spine02":[3,0,0]}),
        "end":dict(base="start",lean=-62,back=22,leg=dict(flex=120,knee=12,ankle=40),vars={"leg.flex":120,"back":22},goal=[["toe.L",1,-.035],["toe.L",2,2.415]],bones={"spine05":[12,0,0],"spine04":[11,0,0],"spine03":[8,0,0],"spine02":[5,0,0]})},at={"start":0,"end":1},**{**HANG,"env":{"FA_FORE":"1","FA_LATS":"1"},"machine":[{**p,**({"a":[-1.0,0,2.42],"b":[1.0,0,2.42]} if p["name"]=="bar" else {"size":[2.0,.06,.05]} if p["name"]=="floor cross bar" else {"at":[1.028,*p["at"][1:]]})} for p in PULLBAR]})
    # ---- the chair with arm pads: the back stays on the pad, the pelvis rolls
    z=1.10; sh=z+.526; el=sh-.272; CC=dict(root=[0,0,z],lean=0,hand=[.235,-.4464,el],handle=[0,-.12,1],pole=[.2,-.35,-1],leg=dict(flex=3,knee=5,ankle=30),bones={"clavicle.L":[0,0,-3]})
    RL=lambda r:dict(lean=-r,vars={"root.1":0,"root.2":z},goal=[["shs",1,"@start"],["shs",2,"@start"]],bones={"clavicle.L":[0,0,-3],"spine05":[.4*r,0,0],"spine04":[.35*r,0,0],"spine03":[.25*r,0,0]})
    CHAIR=[box("back pad",[.28,.62,.08],[0,.076,z+.30],90,"pad"),box("rear post",[.10,.10,z+.55],[0,.17,(z+.55)/2]),box("base",[.10,1.0,.05],[0,-.10,.025]),box("foot rear",[.62,.09,.05],[0,.36,.025]),box("foot front",[.62,.09,.05],[0,-.60,.025])]+two(lambda s,m:box("arm pad "+s,[.10,.34,.06],[m*.235,-.225,el-.092],0,"pad"))+two(lambda s,m:rod("arm beam "+s,[m*.235,-.44,el-.135],[m*.235,.17,el-.135],.022))+two(lambda s,m:rod("grip "+s,[m*.235,-.4302,el-.135],[m*.235,-.4596,el+.11],.0165,"chrome",hold=True))+[rod("cross beam",[-.235,.17,el-.135],[.235,.17,el-.135],.022)]
    for k_,n_,l1,r_ in(("captains_chair_knee_raise","Captain's Chair Knee Raise",dict(flex=96,knee=105,ankle=22),22),("captains_chair_leg_raise","Captain's Chair Leg Raise",dict(flex=79,knee=8,ankle=32),12)):
        CH[k_]=C_(n_,"abs","",58,6,U(1.2,.4,2.4,.3),SE,{"start":CC,"end":dict(base="start",**RL(r_),leg=l1)},place="free",hand="bar",machine=CHAIR)
    # ---- pull-ups with help
    tuck=dict(flex=26,knee=78,ankle=18,toes=0);
    # the slow way down with the knees drawn up; then both feet stand on the high box and the LEGS lift him (29 Dec 2026, look 5h: he pulled himself up before)
    PY_=[-0.00242, 0.00376, 0.00945, 0.04559, 0.06412]; PZ_=[-0.00027, -0.00304, 0.00708, 0.62755, 1.12177]
    NZ,NF=.70,-.11; sm_=lambda a,b,v:(lambda x:x*x*x*(x*(6*x-15)+10))(min(1,max(0,(v-a)/(b-a)))); NR=lambda u:np.array([np.polyval(PY_,u),np.polyval(PZ_,u)])
    def npu(v):
        dn=v<.5; u=1-sm_(0,.5,v) if dn else sm_(.5,.88,v); r=NR(u); pt=34*sm_(.72,.88,v); a=rad(pt); foot=np.array([NF-.158+.158*math.cos(a)-.0456*math.sin(a),NZ-.0016+.030+.158*math.sin(a)+.0456*math.cos(a)]); low=np.array([NF,NZ+.074])-NR(0)
        if dn: f=r+low+[0,.035*(1-sm_(.40,.5,v))]; pt=22*(1-sm_(.24,.40,v))   # the soles get flat before they touch the box
        elif v>.88: w=sm_(.88,1,v); f=foot+(r+low+[0,.035]-foot)*w; pt=34+(22-34)*w
        else: f=foot
        q=pull(2,False,{})[ "p0"]; q=dict(q); [q.pop(k,None) for k in("vars","goal","leg")]
        return dict(q,root=[0,*r.tolist()],lean=-5-8*u,pole=mix((.75,.25,-.6),(.72,.05,-.7),u),bones={**HD,"clavicle.L":mix((0,0,12),(-10,0,-10),u)},foot=[.11,*f.tolist(),pt,0,4,-pt*(1-sm_(.88,1,v)) if v>=.5 else 0],knee=[.10,-1,.15])
    CH["negative_pull_up"]=C_("Negative Pull-Up","lats","biceps upper_back",140,8,[[0,"start"],[.3,"start"],[4.3,"low"],[4.6,"low"],[6.4,"stand"],[7.0,"end"],[7.1,"end"]],SE,{},fn=npu,parts=6,knots=121,us=[0,.15,.3,.5,.62,.75,.88,.94],at={"start":0,"low":.5,"stand":.88,"end":1},place="free",hand="bar",env=LATS,machine=FRAME()+[box("box",[.60,.55,NZ],[0,NF-.06,NZ/2])])
    def band(u): return {"legL":dict(flex=30,knee=95,ankle=20),"legR":dict(flex=8,knee=24,ankle=32)}
    def bt(q,I): k=np.asarray(I["L"]["knee"],float); a=np.asarray(I["L"]["ankle"],float); c=k+(a-k)*.14; d=un(a-k); n=un(np.cross([1,0,0],d)); n=n if n[2]<0 else -n; b=c+n*.056; return {"l":(b+[.052,0,.0]).tolist(),"r":(b-[.052,0,.0]).tolist(),"l1":(c+[.066,-.03,.03]).tolist(),"r1":(c+[-.066,-.03,.03]).tolist()}
    CH["band_assisted_pull_up"]=C_("Band-Assisted Pull-Up","lats","biceps upper_back",150,6,U(1.1,.4,2.6,.2),J5,pull(5,False,band),at={"start":0,"end":1},place="free",hand="bar",env=LATS,track=bt,machine=FRAME()+[rod("band knot",[-.028,0,2.2861],[.028,0,2.2861],.024,"orange" if False else "pad"),rod("band L",[.012,0,2.27],P("l1"),.009,"pad"),rod("band R",[-.012,0,2.27],P("r1"),.009,"pad"),rod("band low L",P("l1"),P("l"),.009,"pad"),rod("band low R",P("r1"),P("r"),.009,"pad"),rod("band under the knee",P("l"),P("r"),.011,"pad")])
    # ---- the machine with a knee pad: the pad goes straight up and down with the body
    def kn(y): return lambda u:{"leg":dict(flex=5,knee=90,ankle=30),"vars":{"leg.flex":5},"goal":[["knee.L",1,y]]}
    pad=lambda q,I:{"k":[0,float(I["L"]["knee"][1]),float(I["L"]["knee"][2])-.074]}
    KP=[box("knee pad",[.40,.34,.07],P("k",0,.10,-.035),0,"pad"),box("pad arm",[.07,.62,.06],P("k",0,-.32,-.10)),box("slide",[.16,.12,.20],P("k",0,-.62,-.10))]
    GRAV=lambda y,zt:[box("column",[.12,.10,zt+.06],[0,y,(zt+.06)/2]),box("weight box",[.34,.22,1.25],[0,y-.18,.66]),box("base",[.12,1.25,.05],[0,y+.62,.025]),box("foot rear",[.70,.09,.05],[0,y+1.20,.025]),box("foot front",[.70,.09,.05],[0,y-.18,.025])]+two(lambda s,m:box("step "+s,[.16,.22,.035],[m*.33,y+.26,.42]))+two(lambda s,m:rod("step arm "+s,[m*.33,y+.18,.395],[m*.06,y+.02,.395],.02))
    TOPB=lambda y,zt:two(lambda s,m:rod("top arm "+s,[m*.05,y,zt+.03],[m*.52,0,zt],.024))+BAR(.56,zt)
    for k_,n_,c_,g in(("assisted_pull_up","Assisted Pull-Up",False,.31),("assisted_chin_up","Assisted Chin-Up",True,.215)):
        zt=2.2837 if c_ else 2.2861; CH[k_]=C_(n_,"lats","biceps upper_back",140,8,U(1.1,.4,2.6,.2),J5,pull(5,c_,kn(-.001),lean=(-3,-9),y=(.033,.150),gx=g),at={"start":0,"end":1},place="free",hand="bar",env=LATS,track=pad,machine=KP+GRAV(-.60,zt)+TOPB(-.60,zt))
    # ---- dips: upright body = triceps
    TD=dict(DP,lean=7,hand=[.27,0,1.30],pole=[.15,-1,.2],goal=[["shs",1,-.045],["shs",2,1.9365]]); B27=[{**x,**({"at":[math.copysign(.27,x["at"][0]),*x["at"][1:]]} if "at" in x else {"a":[math.copysign(.27,x["a"][0]),*x["a"][1:]],"b":[math.copysign(.27,x["b"][0]),*x["b"][1:]],"hold":True})} for x in BARS]; sc=lambda l,y,z_:dict(base="start",lean=l,goal=[["shs",1,y],["shs",2,z_]])
    CH["triceps_dip"]=C_("Triceps Dip","triceps","chest front_delts",62,8,U(1.8,.3,1.1,.2),["start","m1","m2","end"],{"start":TD,"m1":sc(9,-.10,1.86),"m2":sc(11,-.155,1.765),"end":sc(13,-.195,1.668)},at={"start":0,"end":1},env={"FA_TRI":"1"},machine=B27,place="free",hand="bar")
    pad2=lambda q,I:{"k":[0,float(I["L"]["knee"][1]),float(I["L"]["knee"][2])-.044]}
    AD=lambda l,y,z_:dict(lean=l,root=[0,.1,1.4],hand=[.28,0,1.30],handle=[0,-1,0],pole=[.3,-1,.2],leg=dict(flex=12,knee=90,ankle=30),vars={"root.1":.1,"root.2":1.4,"leg.flex":12},goal=[["shs",1,y],["shs",2,z_],["knee.L",1,.10]],bones={"clavicle.L":[0,0,-4]})
    CH["assisted_dip"]=C_("Assisted Dip","chest","triceps front_delts",58,8,U(1.9,.3,1.2,.2),["start","m1","m2","end"],{"start":AD(13,-.05,1.930),"m1":AD(17,-.095,1.86),"m2":AD(20,-.14,1.765),"end":AD(23,-.17,1.668)},at={"start":0,"end":1},env={"FA_TRI":"1"},place="free",hand="bar",track=pad2,
        machine=KP+GRAV(-.60,1.95)+two(lambda s,m:rod("dip bar "+s,[m*.28,-.10,1.30],[m*.28,.16,1.30],.018,"chrome",hold=True))+two(lambda s,m:rod("dip arm "+s,[m*.06,-.60,1.30],[m*.28,-.10,1.30],.02)))
    # ---- seated dip machine: one lever a side round an axle behind the seat
    rs=[0,0,.56]; AX=(.50,.50)
    def hd(u): a=rad(7.6-17.3*u); return [.27,AX[0]-.64*math.cos(a),AX[1]+.64*math.sin(a)]
    CH["seated_dip_machine"]=C_("Seated Dip Machine","triceps","chest front_delts",62,8,U(1.0,.35,1.9,.2),J5,{f"p{i}":dict(root=rs,lean=3,foot=[.17,-.45,.074,0,0,8,0],knee=[.1,-1,.2],hand=hd(i/4),handle=[0,-1,.0],pole=[.25,-1,.25],bones={"clavicle.L":[0,0,-5]}) for i in range(5)},at={"start":0,"end":1},env={"FA_TRI":"1"},place="free",hand="bar",
        track=lambda q,I:{"g":[.27,*[float(x) for x in q["hand.L"][1:3]]],"gR":[-.27,*[float(x) for x in q["hand.L"][1:3]]]},machine=seat(.465)+[back(-1,[0,-.008,.56],l=.62,at=.36)]+[box("rear post",[.10,.10,1.0],[0,.42,.50]),box("weight box",[.34,.22,1.15],[0,.70,.61]),box("rear beam",[.10,.86,.05],[0,.27,.025]),box("rear foot",[.60,.09,.05],[0,.70,.025])]
            +[x for s,m,g in(("L",1,"g"),("R",-1,"gR")) for x in(rod("handle "+s,P(g,0,-.07,0),P(g,0,.09,0),.0165,"chrome",hold=True),rod("lever "+s,P(g,0,.09,0),[m*.27,.50,.50],.021),rod("axle "+s,[m*.06,.50,.50],[m*.30,.50,.50],.028,"chrome"))])
    # ---- body-weight triceps extension on a fixed bar: only the elbows bend, the body turns round the toes
    zb=.98; HD2={"neck01":[-3,0,0],"head":[-3,0,0]}
    def bx(l,y,z_,w_): return dict(root=[0,.6,.8],lean=l,vars={"root.1":y+.35,"root.2":z_-.4,"lean":l,"leg.ankle":0,"leg.toes":-40},goal=[["toe.L",1,1.523],["toe.L",2,.0335],["sole.L",0,0],["shs",1,y],["shs",2,z_]],leg=dict(flex=0,knee=4,ankle=0,toes=-40),hand=[.20,0,zb],handle=[-1,0,0],pole=[.12,.3+.7*w_,-1+1.1*w_],bones=HD2)
    RB=1.497
    def bl(u): l=38.0+u*20.3; return bx(l,1.523-RB*math.sin(rad(l)),.0335+RB*math.cos(rad(l)),u)
    CH["bodyweight_triceps_extension"]=C_("Bodyweight Triceps Extension","triceps","",72,6,U(2.3,.15,1.45,.4),J5,{f"p{i}":bl(i/4) for i in range(5)},at={"start":0,"end":1},env={"FA_TRI":"1"},place="free",hand="bar",
        machine=[rod("bar",[-.66,0,zb],[.66,0,zb],.0145,"chrome",hold=True)]+two(lambda s,m:box("upright "+s,[.07,.07,1.55],[m*.60,-.055,.775]))+two(lambda s,m:box("foot "+s,[.09,.90,.05],[m*.60,-.055,.025])))
    # ---- muscle-up: hang, fast pull with the chest behind the bar, both elbows turn over it, push to straight arms; places of the shoulders from the bar (y, z), lean, pole of the elbows, clavicle, legs
    ZM=2.35; MU=[(.05,-.6295,-3,(.75,.25,-.6),12,16,6),(.11,-.575,-8,(.75,.12,-.6),8,20,9),(.19,-.395,-14,(.72,-.05,-.65),0,24,12),(.262,-.135,-17,(.66,-.35,-.68),-8,27,14),(.238,.105,-5,(.56,-.75,-.35),-9,31,15),(.10,.245,17,(.45,-1,.05),-7,35,13),(-.045,.345,35,(.38,-1,.3),-6,37,10),(-.072,.54,29,(.3,-1,.2),-6,19,6),(-.020,.6321,15,(.3,-1,0),-8,1,4)]
    CH["muscle_up"]=C_("Muscle-Up","lats","biceps triceps chest",68,6,[[0,"start"],[2.6,"end"],[3.0,"end"],[6.5,"start"],[6.9,"start"]],["start",*[f"m{i}" for i in range(1,8)],"end"],{("start" if i==0 else "end" if i==8 else f"m{i}"):dict(root=[0,.1,ZM+z_-.55],lean=l,vars={"root.1":.1,"root.2":ZM+z_-.55},goal=[["shs",1,y],["shs",2,ZM+z_]],hand=[.29,0,ZM],handle=[-1,0,0],pole=list(pl),leg=dict(flex=f,knee=k,ankle=34),bones={**HD,"clavicle.L":[0,0,c] if i<4 else [0,0,c]}) for i,(y,z_,l,pl,c,f,k) in enumerate(MU)},at={"start":0,"turn":.75,"end":1},us=[0,.3,.5,.75,1],place="free",hand="bar",env={**LATS,"FA_TRI":"1"},machine=FRAME(ZM))
