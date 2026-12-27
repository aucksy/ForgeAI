"""free_hips.py: hips on the floor, the big ball (28 Dec 2026), for free.py. The left side is the one the camera sees; +y = behind the body on hands and knees."""
import numpy as np, math
from free_machines import box,rod,P,two
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def ball(r,c): return dict(name="ball",shape="ball",size=[r],at=c,mat="pad")
def add(CH,C_,LEG,NECK,UP_,UPF,KN,QUAD,CROSS):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]
    # ---- fire hydrant: the bent left leg turns outward round the hip, everything else stays
    def side(a): s,c=math.sin(rad(a)),math.cos(rad(a)); return dict(footL=[.112+.446*s,.448,.523-.446*c,167.195,-a,0,0],kneeL=[s,-1,-c])
    QF=dict(root=[0,.02,.575],lean=81.3,footR=[-.112,.448,.08,167.195,0,0,0],kneeR=[0,-1,0],under=[0,-.115,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[.4,1,0],bones={"neck01":[-2,0,0],"head":[-4,0,0]})
    CH["fire_hydrant"]=C_("Fire Hydrant","abductors","glutes",128,14,U(1.1,.4,1.5,.2),["start","mid","end"],{"start":dict(QF,**side(0)),"mid":dict(base="start",**side(36)),"end":dict(base="start",**side(72))},at={"start":0,"end":1},env=LEG,**QUAD)
    CH["donkey_kick"]=C_("Donkey Kick","glutes","hamstrings",100,8,U(1.1,.4,1.5,.2),SE,{"start":KN,"end":dict(base="start",legL=dict(flex=-11,knee=90,ankle=14))},swing=True,env={**LEG,"FA_HAM":"1"},**QUAD)
    # ---- clamshell: on the side, the feet stay together, the upper knee opens round the line hip - ankle
    CS=dict(lean=0,roll=79,on=["trunk"],height=.022,legL=dict(flex=42,out=-13,knee=90,ankle=8),footR=[-.655,-.036,.203,53,83,0,0],kneeR=[.47,-.525,.058],handL=[1.12,-.10,-.0005],handleL=[0,-1,0],palmL=[0,0,-1],poleL=[-1,1,.3],handR=[-.52,-.32,-.0005],handleR=[0,-1,0],palmR=[0,0,-1],poleR=[1,1,.5])
    CH["clamshell"]=C_("Clamshell","abductors","glutes",20,26,U(1.0,.4,1.5,.2),["start","mid","end"],{"start":CS,"mid":dict(base="start",kneeR=[.399,-.476,.267]),"end":dict(base="start",kneeR=[.268,-.352,.415])},at={"start":0,"end":1},env=LEG,place="lie",hand="flat")   # the upper knee turns 0 / 25 / 48 degrees round the line from the hip to the ankle
    # ---- lying leg curl on a bench, a dumbbell upright between the feet
    def bell(q,I):
        a=(np.asarray(I["L"]["ankle"],float)+I["R"]["ankle"])/2; k=(np.asarray(I["L"]["knee"],float)+I["R"]["knee"])/2; d=un(a-k); n=np.array([0,d[2],-d[1]]); c=a+d*.014+n*.10; n_=lambda t:(c+d*t).tolist(); return {"h1":n_(-.075),"h2":n_(.075),"i1":n_(-.065),"i2":n_(-.115),"o1":n_(.065),"o2":n_(.115)}
    LG=dict(flex=-3,out=-2.7,knee=6,ankle=2)
    CH["dumbbell_leg_curl"]=C_("Dumbbell Leg Curl","hamstrings","",75,12,U(1.2,.2,2.2,.2),SE,{"start":dict(lean=88,on=["trunk"],height=.46,leg=LG,hand=[.17,-.66,.36],handle=[0,-1,0],pole=[1,0,.2],bones={"neck01":[-8,0,0],"head":[-10,0,0]}),"end":dict(base="start",leg=dict(LG,knee=88))},env={**LEG,"FA_HAM":"1"},track=bell,place="lie",hand="bar",
        machine=[box("pad",[.30,1.22,.08],[0,-.185,.415],0,"pad"),box("rail",[.08,1.05,.06],[0,-.18,.345])]+[box("post "+n,[.07,.07,.32],[0,y,.16]) for n,y in(("front",-.62),("rear",.30))]+[box("foot "+n,[.50,.08,.04],[0,y,.02]) for n,y in(("front",-.62),("rear",.30))]+[rod("bell handle",P("h1"),P("h2"),.015,"chrome"),rod("bell head 1",P("i1"),P("i2"),.066,"iron"),rod("bell head 2",P("o1"),P("o2"),.066,"iron")]
            +two(lambda s,m:rod("bench handle "+s,[m*.17,-.74,.36],[m*.17,-.58,.36],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,[m*.17,-.58,.36],[m*.04,-.58,.345],.012)))
    # ---- the big ball (65 cm). It rolls on the floor: a heel that lies on it moves by the ball's way + its turn
    RB=.325; by=np.polyfit([-.79,-.646,-.49],[-.61,-.54,-.47],2)
    SW=dict(lean=-114,on=["upper_back"],height=.001,vars={"root.1":.03},goal=[["shs",1,.47]],hand=[.36,-.06,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[1,.2,0],foot=[.10,-.79,.66,-100,0,3,0],knee=[.05,0,1],bones={"spine02":[3,0,0],"spine01":[5,0,0],"neck01":[11,0,0],"head":[8,0,0]})
    CH["swiss_ball_leg_curl"]=C_("Swiss Ball Leg Curl","hamstrings","glutes",70,10,U(1.2,.3,1.8,.2),["start","mid","end"],{"start":SW,"mid":dict(base="start",lean=-118,foot=[.10,-.646,.705,-60,0,3,0]),"end":dict(base="start",lean=-124,foot=[.10,-.49,.735,-22,0,3,0])},at={"start":0,"end":1},each=True,env={**LEG,"FA_HAM":"1"},track=lambda q,I:{"c":[0,float(np.polyval(by,I["L"]["ankle"][1])),RB]},machine=[ball(RB,P("c"))],place="lie",hand="flat")
    SC=dict(root=[0,-.145,.715],lean=-76,foot=[.22,-.66,.074,0,0,8,0],knee=[.15,0,1],bones={"spine05":[-7,0,0],"spine04":[-9,0,0],"spine03":[-9,0,0],"spine02":[-6,0,0],"neck01":[4,0,0],"head":[4,0,0]},**CROSS)
    CH["stability_ball_crunch"]=C_("Stability Ball Crunch","abs","",70,10,U(1.2,.3,1.8,.2),SE,{"start":SC,"end":dict(base="start",bones={"spine05":[0,0,0],"spine04":[2,0,0],"spine03":[3,0,0],"spine02":[2,0,0],"spine01":[3,0,0],"neck01":[6,0,0],"head":[5,0,0]})},env=LEG,machine=[ball(RB,[0,0,RB])],place="free",hand="flat")
