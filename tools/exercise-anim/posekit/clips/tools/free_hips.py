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
    CH["fire_hydrant"]=C_("Fire Hydrant","abductors","glutes",128,14,U(1.1,.4,1.5,.2),["start","mid","end"],{"start":dict(QF,**side(0)),"mid":dict(base="start",**side(28)),"end":dict(base="start",**side(56))},at={"start":0,"end":1},env=LEG,**QUAD)
    CH["donkey_kick"]=C_("Donkey Kick","glutes","hamstrings",100,8,U(1.1,.4,1.5,.2),SE,{"start":KN,"end":dict(base="start",legL=dict(flex=-11,knee=90,ankle=14))},swing=True,env={**LEG,"FA_HAM":"1"},**QUAD)
    # ---- clamshell: on the side, the feet stay together, the upper knee opens round the line hip - ankle
    CS=dict(bones={"neck01":[0,0,-16],"head":[0,0,-16]},lean=0,roll=79,on=["trunk"],height=.0315,legL=dict(flex=42,out=-13,knee=90,ankle=8),footR=[-.655,-.036,.206,53,83,0,0],kneeR=[.47,-.525,.058],handL=[.745,-.12,.170],handleL=[-1,.15,0],palmL=[0,-.3,.95],poleL=[-.09,1,0],holdR=[.205,.02,-.255],handle_tR=[.3,-.95,0],poleR=[1,-.4,0],square=True)
    CH["clamshell"]=C_("Clamshell","abductors","glutes",172,30,U(1.0,.4,1.5,.2),["start","mid","end"],{"start":CS,"mid":dict(base="start",kneeR=[.399,-.476,.267]),"end":dict(base="start",kneeR=[.268,-.352,.415])},at={"start":0,"end":1},env={**LEG,"FA_ONE_SIDE":"R"},place="lie",hand="flat")   # the upper knee turns 0 / 25 / 48 degrees round the line from the hip to the ankle
    # ---- lying leg curl on a bench, a dumbbell upright between the feet
    def bell(q,I):
        a=(np.asarray(I["L"]["ankle"],float)+I["R"]["ankle"])/2; k=(np.asarray(I["L"]["knee"],float)+I["R"]["knee"])/2; d=un(a-k); n=np.array([0,d[2],-d[1]]); c=a+d*.014+n*.10; n_=lambda t:(c+d*t).tolist(); return {"h1":n_(-.075),"h2":n_(.075),"i1":n_(-.065),"i2":n_(-.115),"o1":n_(.065),"o2":n_(.115)}
    LG=dict(flex=-3,out=-2.7,knee=6,ankle=2)
    CH["dumbbell_leg_curl"]=C_("Dumbbell Leg Curl","hamstrings","",75,12,U(1.2,.2,2.2,.2),SE,{"start":dict(lean=88,on=["trunk"],height=.46,leg=LG,hand=[.17,-.66,.36],handle=[0,-1,0],pole=[1,0,.2],bones={"neck01":[-8,0,0],"head":[-10,0,0]}),"end":dict(base="start",leg=dict(LG,knee=88))},env={**LEG,"FA_HAM":"1"},track=bell,place="lie",hand="bar",
        machine=[box("pad",[.30,1.22,.08],[0,-.185,.415],0,"pad"),box("rail",[.08,1.05,.06],[0,-.18,.345])]+[box("post "+n,[.07,.07,.32],[0,y,.16]) for n,y in(("front",-.62),("rear",.30))]+[box("foot "+n,[.50,.08,.04],[0,y,.02]) for n,y in(("front",-.62),("rear",.30))]+[rod("bell handle",P("h1"),P("h2"),.015,"chrome"),rod("bell head 1",P("i1"),P("i2"),.066,"iron"),rod("bell head 2",P("o1"),P("o2"),.066,"iron")]
            +two(lambda s,m:rod("bench handle "+s,[m*.17,-.74,.36],[m*.17,-.58,.36],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,[m*.17,-.58,.36],[m*.04,-.58,.345],.012)))
    # ---- the big ball: 55 cm, pressed a little flat by the body (top at 52 cm). It rolls on the floor under the lower legs
    RB=.26; BY=np.polyfit([4,26,48,70,92],[.03,.02,.005,-.01,-.03],2)   # the ball's middle against the ankle (m) for the knee bend (degrees): the place where it touches the skin of the leg
    SW=dict(lean=-111,on=["upper_back"],height=.001,vars={"root.1":.03,"lean":-111},goal=[["shs",1,.47],["ankle.L",2,.450,"shs"]],hand=[.36,-.06,-.0005],aim=[0,.9125,.4091],handle=[-1,0,0],pole=[1,.2,0],leg=dict(flex=0,out=3,knee=4,ankle=2),bones={"spine03":[0,0,0],"spine02":[3,0,0],"spine01":[5,0,0],"neck01":[11,0,0],"head":[6,0,0]})
    SWK=lambda q,I:math.degrees(math.acos(float(np.clip(un(np.subtract(I["L"]["knee"],I["L"]["hip"]))@un(np.subtract(I["L"]["ankle"],I["L"]["knee"])),-1,1))))
    SWP=lambda k,f,z,a,h:dict(base="start",goal=[["shs",1,.47],["ankle.L",2,z,"shs"]],leg=dict(flex=f,out=3,knee=k,ankle=a),bones={"spine03":[.1*h,0,0],"spine02":[3+.1*h,0,0],"spine01":[5+.1*h,0,0],"neck01":[11+.3*h,0,0],"head":[6+.2*h,0,0]})   # h = how much more the neck bends, so that the head stays on the floor
    CH["swiss_ball_leg_curl"]=C_("Swiss Ball Leg Curl","hamstrings","glutes",70,10,U(1.2,.3,1.8,.2),["start","a","mid","b","end"],{"start":SW,**{n:SWP(k,f,z,a,h) for n,k,f,z,a,h in(("a",26,4.5,.430,4,9),("mid",48,9,.438,8,18),("b",70,13,.447,14,32),("end",92,17,.462,20,45))}},at={"start":0,"end":1},each=True,env={**LEG,"FA_HAM":"1"},track=lambda q,I:{"c":[0,float(I["L"]["ankle"][1]+np.polyval(BY,SWK(q,I))),RB]},machine=[ball(RB,P("c"))],place="lie",hand="flat")
    SC=dict(root=[0,-.13,.507],lean=-76,foot=[.22,-.45,.074,0,0,8,0],knee=[.15,0,1],bones={"spine05":[-9,0,0],"spine04":[-11,0,0],"spine03":[-8,0,0],"spine02":[-3,0,0],"neck01":[4,0,0],"head":[4,0,0]},**CROSS)
    CH["stability_ball_crunch"]=C_("Stability Ball Crunch","abs","",70,10,U(1.2,.3,1.8,.2),SE,{"start":SC,"end":dict(base="start",bones={"spine05":[-8,0,0],"spine04":[-8,0,0],"spine03":[6,0,0],"spine02":[12,0,0],"spine01":[12,0,0],"neck01":[8,0,0],"head":[5,0,0]})},env=LEG,machine=[ball(RB,[0,0,RB])],place="free",hand="flat")
