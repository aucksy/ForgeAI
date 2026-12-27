"""free_push.py: planks, push-ups and roll-outs (28 Dec 2026), for free.py. Card group C of REVIEW-2026-12-27/experts/new2.md. The body lies face down along y, head at -y; palm to shoulder with a straight arm .572."""
import math, numpy as np
from free_machines import box,rod,P,two
from free_hips import ball
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def add(CH,C_,LEG,NECK,KN,PLK,QUAD,DOWN,HOLD):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; HD={"neck01":[-4,0,0],"head":[-4,0,0]}
    TOE=dict(flex=0,knee=4,ankle=-20,toes=-60)
    V=lambda **k:{"lean":76,"root.1":.6,"root.2":.42,"leg.ankle":-20,**k}
    # the body of the clip push_up that passed (27 Dec): root y, z and lean at 9 places from the top (0) to the bottom (1), moved so that the hands are at y -.10; blades apart at the top, together at the bottom
    PK9=[[0.4283, 0.4882, 70.454], [0.4118, 0.4738, 71.652], [0.3941, 0.4545, 73.116], [0.3757, 0.4303, 74.847], [0.357, 0.4011, 76.844], [0.3384, 0.3667, 79.107], [0.3205, 0.3271, 81.636], [0.304, 0.2823, 84.432], [0.2894, 0.2324, 87.493]]
    ROLL=lambda s,u=0:[["toe."+s,1,1.235+.0034*u],["toe."+s,2,.0335-.002*u],["sole."+s,0,0]]   # the foot rolls over the toes, the toes hold their place
    def PU(u,**k):
        q=[float(np.interp(u*8,range(9),[r[i] for r in PK9])) for i in range(3)]; return dict(dict(root=[0,q[0],q[1]],lean=q[2],vars={"leg.flex":0,"leg.ankle":-20-10*u,"leg.toes":-55-15*u},goal=ROLL("L",u),leg=TOE,hand=[.30,-.10,-.0005],aim=[-.0954,.9075,.4091],handle=[-.9945,-.1045,0],pole=[.8+.2*u,-.15,-1],bones={**HD,"clavicle.L":[6-14*u,0,0]}),**k)
    TOP=PU(0)
    BACK={"legL":TOE,"legR":TOE}
    # ---- plank on the knees: the elbows walk forward until the hips are open; the elbows and the knees hold their places
    KE=dict(root=[0,.45,.24],lean=74,vars={"lean":74,"root.1":.45,"root.2":.24,"leg.knee":30,"leg.ankle":-20},goal=[["shs",1,0],["shs",2,.318],["knee.L",2,.060],["ankle.L",2,.182],["foot.L",0,60]],leg=dict(flex=0,knee=30,ankle=-20,toes=-60),hand=[.212,-.340,-.0005],**DOWN,pole=[.1,1,.1],bones=HD)
    def kp(y): return dict(base="end",vars={"root.1":.45+y*.8,"root.2":.24+y*2,"lean":73+y*230,"leg.flex":y*490,"leg.knee":33+y*260,"leg.ankle":-20},goal=[["shs",1,y],["shs",2,.048+math.sqrt(.0725-(y+.002)**2)],["knee.L",1,"@end"],["knee.L",2,.060],["ankle.L",2,.182],["foot.L",0,60]],pole=[.1+1.0*y,1,.1])
    CH["knee_plank"]=C_("Knee Plank","abs","",72,5,HOLD,["start","m1","m2","m3","end"],{"end":KE,"start":kp(.10),"m1":kp(.075),"m2":kp(.05),"m3":kp(.025)},at={"start":0,"end":1},plant=True,**QUAD)
    # ---- plank with everything tight: pelvis tucked, elbows 5 cm ahead, fists
    RK={**PLK,"bones":{**HD,"spine05":[5,0,0],"spine04":[4,0,0]},"hand":[.12,-.345,.064],"handle":[0,-.12,.99],"pole":[.1,1,.1]}; [RK.pop(k,None) for k in("aim",)]
    CH["rkc_plank"]=C_("RKC Plank","abs","obliques glutes",70,8,HOLD,SE,{"end":dict(RK,leg=dict(flex=-6,knee=3,ankle=-20,toes=-60),goal=[["ankle.L",2,.182],["shs",1,.05],["shs",2,.3145],["foot.L",0,60]]),"start":dict(base="end",leg=dict(flex=12,knee=20,ankle=-20,toes=-60),bones={"spine05":[0,0,0],"spine04":[0,0,0]},vars={"lean":86,"root.1":.5,"root.2":.28,"leg.flex":12,"leg.knee":20,"leg.ankle":-15},pole=[.13,1,.1],goal=[["shs",1,.10],["shs",2,.3025],["knee.L",2,.062],["ankle.L",1,"@end"],["ankle.L",2,.182],["foot.L",0,60]])},plant=True,env=LEG,place="free",hand="bar",yes=True)
    # ---- mountain climber: one knee in, the other leg long, then change; hips a little higher than in a push-up
    def mc(s,o): return dict(base="top",vars={"root.1":.45,"root.2":.51,"lean":74,f"leg{o}.flex":5,f"leg{o}.ankle":-20,f"leg{o}.toes":-55},goal=[["shs",1,"@top"],["shs",2,"@top"],["hip.L",2,.48],*ROLL(o)],**{"leg"+o:TOE,"leg"+s:dict(flex=110,knee=127,ankle=48,toes=0)})
    TOPX={**TOP,"legL":TOE,"legR":TOE,"vars":{"legL.flex":0,"legL.ankle":-20,"legL.toes":-55,"legR.flex":0,"legR.ankle":-20,"legR.toes":-55},"goal":ROLL("L")+ROLL("R")}; TOPX.pop("leg")
    CH["mountain_climber"]=C_("Mountain Climber","abs","front_delts",75,8,[[0,"a"],[.55,"b"],[.7,"b"],[1.25,"a"],[1.4,"a"]],["a","m","b"],{"top":TOPX,"a":mc("L","R"),"m":dict(base="top",vars={"root.1":.45,"root.2":.54,"lean":78},goal=[["shs",1,"@top"],["shs",2,"@top"],["hip.L",2,.505]],legL=dict(flex=62,knee=84,ankle=30,toes=-20),legR=dict(flex=62,knee=84,ankle=30,toes=-20)),"b":mc("R","L")},at={"a":0,"b":1},**QUAD)
    # ---- tap the other shoulder, feet wide, hips still, the body leans 3 cm over the standing hand
    TW=PU(0,leg=dict(TOE,out=7),vars={"leg.flex":0,"leg.ankle":-20,"leg.toes":-55,"leg.out":7},goal=ROLL("L")+[["ankle.L",0,.25]],hand=[.24,-.10,-.0005],palm=[0,0,-1]); TW.pop("aim"); s2=math.sqrt(.5); TW["leg"]=dict(TOE,out=7,knee=6); TW["vars"]={"root.1":.43,"root.2":.488,"lean":70.5,"leg.ankle":-20,"leg.toes":-55,"leg.out":7}; TW["goal"]=[["shs",1,-.084],["shs",2,.5702],["foot.L",0,52],["toe.L",2,.0335],["sole.L",0,0],["ankle.L",0,.25]]
    def tap(s,k,x): h=dict(hand=[-.09,-.10,.47],handle=[0,-1,0],palm=[0,0,1],pole=[.1,1,.1]) if k==2 else dict(hand=[.08,-.14,.20],handle=[-.5,-.5,s2],palm=[-s2,s2,0],pole=[.6,.8,-.4]); return dict(base="mid",shift=[x*.2,0,-.006],bones={"clavicle."+s:[18,0,0],"clavicle."+("R" if s=="L" else "L"):[6,0,0],"spine04":[0,0,x*70],"spine03":[0,0,x*70],"spine02":[0,0,x*70]},**{n+s:v for n,v in h.items()})
    SIX=[[0,"mid"],[.9,"a"],[1.2,"a"],[2.1,"mid"],[2.4,"mid"],[3.3,"b"],[3.6,"b"],[4.5,"mid"],[4.8,"mid"]]
    CH["plank_shoulder_tap"]=C_("Plank Shoulder Tap","abs","obliques front_delts",25,12,SIX,["a","a1","mid","b1","b"],{"mid":TW,"a":tap("L",2,-.016),"a1":tap("L",1,-.014),"b1":tap("R",1,.014),"b":tap("R",2,.016)},at={"a":0,"mid":.5,"b":1},plant="mid",mono=True,**QUAD)
    # ---- roll-outs on the knees: hips and shoulders go forward together, the arms stay long
    def roll(h,gx,zs,back=(5,5,4)):
        r2=(.640 if h>.1 else .647)**2-(gx-.212)**2; p={}
        for i,z in enumerate(zs): p[f"p{i}"]=dict(root=[0,-.35,.4],lean=50+i*4,leg=dict(flex=4-i*2.5,knee=60,ankle=-20,toes=-60),vars={"root.1":-.35,"root.2":.4,"lean":50+i*4,"leg.knee":60,"leg.ankle":-20},goal=[["knee.L",1,.20],["knee.L",2,.057],["shs",2,z],["ankle.L",2,.182],["foot.L",0,60]],under=[gx-.212,-math.sqrt(r2-(z-h)**2),h],handle=[-1,0,0],pole=[.6,.6,.3],bones={**HD,"spine04":[back[0],0,0],"spine03":[back[1],0,0],"spine02":[back[2],0,0]})
        return p
    W=lambda q,I:{"w":[0,*q["hand.L"][1:3]]}; ZS=[.727,.690,.635,.575,.515]
    CH["ab_wheel_rollout"]=C_("Ab Wheel Rollout","abs","lats front_delts",75,8,U(2.0,.3,1.6,.3),["p0","p1","p2","p3","p4"],roll(.095,.15,ZS),at={"start":0,"end":1},plant="p0",place="free",hand="bar",track=W,machine=[rod("handle",P("w",-.185,0,0),P("w",.185,0,0),.014,"pad",hold=True),rod("wheel",P("w",-.028,0,0),P("w",.028,0,0),.095,"iron")])
    ZB=[.795,.745,.68,.61,.545]
    CH["barbell_rollout"]=C_("Barbell Rollout","abs","lats front_delts",60,12,U(2.0,.3,1.6,.3),["p0","p1","p2","p3","p4"],roll(.16,.235,ZB),at={"start":0,"end":1},plant="p0",place="free",hand="bar",track=W,machine=[rod("bar",P("w",-.66,0,0),P("w",.66,0,0),.014,"chrome",hold=True)]+two(lambda s,m:rod("plate "+s,P("w",m*.50,0,0),P("w",m*.535,0,0),.16,"iron"))+two(lambda s,m:rod("collar "+s,P("w",m*.535,0,0),P("w",m*.565,0,0),.024,"chrome")))
    # ---- push-up with a plate on the upper back
    def plate(q,I):
        a=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2; h=(np.asarray(I["L"]["hip"],float)+I["R"]["hip"])/2; d=un(h-a); n=np.array([0,-d[2],d[1]]); m=un(n+.10*d); c=a+d*.125+n*.133; return {"a":(c-m*.014).tolist(),"b":(c+m*.014).tolist()}
    CH["weighted_push_up"]=C_("Weighted Push-Up","chest","triceps front_delts",35,16,U(1.9,.15,1.2,.25),[f"p{i}" for i in range(9)],{f"p{i}":PU(i/8) for i in range(9)},at={"start":0,"end":1},track=plate,machine=[rod("plate",P("a"),P("b"),.155,"iron")],**QUAD)
    # ---- clap push-up: down, a fast push, the hands leave the floor and meet under the chest, land with soft elbows
    air=lambda z,dz,h,**k:dict(base="top",root=[0,TOP["root"][1],TOP["root"][2]+dz],lean=TOP["lean"]-z,vars={"root.1":.43,"leg.ankle":-20,"leg.toes":-55},goal=ROLL("L"),hand=h,**k)
    CH["clap_push_up"]=C_("Clap Push-Up","chest","triceps front_delts",35,10,[[0,"top"],[1.1,"low"],[1.2,"low"],[1.55,"clap"],[1.9,"low"],[2.9,"top"],[3.1,"top"]],["top","m1","m2","low","u1","u2","rel","clap"],{"top":TOP,"m1":PU(.27),"m2":PU(.53),"low":PU(.80),"u1":PU(.53),"u2":PU(.27),"rel":air(1.5,.022,[.27,-.09,.04]),"clap":air(5,.075,[.035,.02,.22],pole=[1,-.1,-.3])},at={"top":0,"low":3/7,"clap":1},mono=True,**QUAD)
    # ---- spiderman push-up: the knee comes out to the elbow while the body goes down
    SPL={.4:dict(flex=6.47,out=43.82,turn=66.11,knee=35.81),.75:dict(flex=12.47,out=86.49,turn=79.77,knee=74.19),1:dict(flex=12.88,out=117.65,turn=88.2,knee=102.48)}   # hip, knee and foot worked out from the places of the knee (beside the elbow, just over the floor) and the ankle
    def spi(s,u,k):
        o="R" if s=="L" else "L"; p=PU(u); p.pop("leg"); p.update(vars={f"leg{o}.flex":0,f"leg{o}.ankle":-20,f"leg{o}.toes":-55},goal=ROLL(o,u),**{"leg"+o:TOE,"leg"+s:dict(**SPL[k],ankle=-20*(1-k)+25*k,toes=-60*(1-k))}); return p
    MID={**TOPX}; CH["spiderman_push_up"]=C_("Spiderman Push-Up","chest","triceps front_delts obliques",35,14,[[0,"mid"],[1.7,"a"],[1.9,"a"],[3.1,"mid"],[3.4,"mid"],[5.1,"b"],[5.3,"b"],[6.5,"mid"],[6.8,"mid"]],["a","a2","a1","mid","b1","b2","b"],{"mid":MID,"a":spi("L",.88,1),"a2":spi("L",.58,.75),"a1":spi("L",.27,.4),"b1":spi("R",.27,.4),"b2":spi("R",.58,.75),"b":spi("R",.88,1)},at={"a":0,"mid":.5,"b":1},mono=True,**QUAD)
