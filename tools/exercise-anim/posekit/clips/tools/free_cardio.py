"""free_cardio.py: group L (28 Dec 2026), for free.py: walk, run, carry, sled, jump, bike, rower, stairs, ropes, ball. Numbers from the cards of REVIEW-2026-12-27/experts/new2.md, group L.
The body stays in the middle of the picture; belts, steps, wheels and the lines on the floor move. The feet of a gait come from gait.py. y - = to the front, x + = left.
The app's main "muscle" of these moves is the heart ("cardio"): no muscle is painted dark for it, the helping muscles are painted light."""
import math, numpy as np
from free_machines import box,rod,P
from free_walk import AT,floor,LINES
from gait import Leg,sm,ankle,spline,joints,A1,A2
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v); T2=2*math.pi; cos,sin=math.cos,math.sin
r4=lambda v:[round(float(x),4) for x in v]
def root(hy,hz,l): a=rad(l); return [0,hy+.0546*cos(a)+.012*sin(a),hz+.0546*sin(a)-.012*cos(a)]   # root of a body whose hip joints are at (hy, hz)
def shs(hy,hz,l): a=rad(l); _,y,z=root(hy,hz,l); return np.array([y-.483*sin(a)-.079*cos(a),z+.483*cos(a)-.079*sin(a)])   # middle of the shoulder joints
def arm(a,e,out=.16,inn=-.06): c=a+e; return dict(upper=[out,-sin(rad(a)),-cos(rad(a))],fore=[.03+(inn-.03)*sm(24,46,e),-sin(rad(c)),-cos(rad(c))],handle=[0,-cos(rad(c)),sin(rad(c))])   # upper arm a degrees in front of straight down, elbow e degrees bent, thumb up
def side(d,s): return {k+s:v for k,v in d.items()}
def feet(L,u,x,yaw=4,slope=0,dy=0.,shift=.5,kx=.03):
    """both feet of a gait at time u; slope = degrees that the way goes up to the front; dy = the hips against the middle of the way"""
    o={}; c,s=cos(rad(slope)),sin(rad(slope))
    for k,m,f in(("L",1,u),("R",-1,u+shift)): y,z,p,t=L.at(f); o["foot"+k]=[m*x,y*c+z*s+dy,-y*s+z*c,p-slope,0,m*yaw,t]; o["knee"+k]=[m*kx,-1,.0]
    return o
def tilt(y,z,s): c,k=cos(rad(s)),sin(rad(s)); return y*c+z*k,-y*k+z*c
def lines(n,d,w,half,slope=0,k=1):
    """lines over the way that go with the belt (AT["s"]), on a slope too"""
    t=floor(n,d,w,half)
    if slope or k!=1:
        for a,v in t.items(): y,z=tilt(v[1],v[2]*k,slope); t[a]=[v[0],y,z]
    return t
def loop(n,t): return [[0,"start"],[round(t/2,4),"other","linear"],[round(t,4),"end","linear"]] if n==1 else None
def add(CH,C_,LEG,NECK):
    HAM={**LEG,"FA_HAM":"1"}; CALF={**LEG,"FA_CALF":"1"}; ALL={**HAM,"FA_CALF":"1"}; TW=lambda t:{**NECK,**{b:[0,t,0] for b in("spine04","spine03","spine02")},"neck01":[0,-1.5*t,0],"head":[0,-1.5*t,0]}
    AT_={"start":0,"other":.5,"end":1}
    def cyc(key,name,sec,yaw,pitch,t,fn,pri="",turns=1,env=None,machine=(),track=None,us=(0,.12,.25,.37),knots=97,**k):
        """one full turn (two steps) that starts again without a stop; turns = how often it stands in the film"""
        f=(lambda u:fn((u*turns)%1. if u<1 else (0. if turns else 1.))) if turns>1 else (lambda u:fn(u)); CH[key]=dict(name=name,primary=pri.split(),secondary=sec.split(),yaw=yaw,pitch=pitch,keys=loop(1,t*turns),path=["start","end"],poses={},fn=f,knots=(knots-1)*turns+1,at=AT_,env=env or ALL,track=track or (lambda q,I:{}),machine=list(machine),us=[x/turns for x in us],place="free",one=1/turns,**{"hand":"bar","effort":{"start":1,"other":1,"end":1},**k})
    # ---- walking: outdoors, on a belt that goes up, up a hill with a rucksack
    def walk(L,hz,amp,lean,a0,a1,e0,e1,x=.085,slope=0,dy=0.,G=1.28,pk=.31,tw=1.4,hy=0.,out=.17):
        def f(u):
            AT["s"]=-G*u; o=dict(root=root(hy,hz+amp*cos(2*T2*(u-pk)),lean),lean=lean,**feet(L,u,x,slope=slope,dy=dy),pole=[.4,-.9,0],square=True,bones=TW(tw*cos(T2*(u-.02))))
            for s,m in(("L",1),("R",-1)): w=.5-.5*cos(T2*(u-.02))*m; o.update(side(arm(a0+(a1-a0)*w,e0+(e1-e0)*w,out),s))   # the arm goes with the other leg
            return o
        return f
    WALK=Leg(1.28,.5898,-.2901,[(0,-15),(.1823,0),(.35,0),(.5898,48.66)],[(.4136,.1709,.2216,32.9),(.6086,-.0977,.1056,8.27),(.8194,-.2914,.0931,-11.6)],heel=(.2608,2.6))   # worked out with smoothgait.py
    cyc("walking","Walking","quads calves",80,6,1.04,walk(WALK,.96769,.02091,2,-22,24,24,42,pk=.1643),env=CALF,track=lambda q,I:floor(6,.64),machine=LINES(6))
    # the belt: its top is the floor of the picture; the machine stands lower
    BL=lambda s,f=0:[box("belt",[.50,1.50+f,.02],[0,*tilt(-.02-f/2,-.011,s)],-s,"pad"),box("deck",[.70,1.60+f,.10],[0,*tilt(-.02-f/2,-.073,s)],-s),box("side strip L",[.09,1.60+f,.03],[.305,*tilt(-.02-f/2,-.012,s)],-s,"iron"),box("side strip R",[.09,1.60+f,.03],[-.305,*tilt(-.02-f/2,-.012,s)],-s,"iron")]
    def tread(s,cord=True,re=-.22,f=0):   # re = where the side rails end; f = how far the screen and the front stand further forward (29 Dec 2026: the fist of the runner came to 10 cm from the screen)
        F=-.16; Y=-.80-f; M=BL(s,f)+[box("motor cover",[.70,.30,.16],[0,*tilt(-.78-f,.0,s)],-s)]+[p for m,k in((1,"L"),(-1,"R")) for p in(rod("upright "+k,[m*.385,Y,F],[m*.385,Y+.03,1.04],.028),rod("rail "+k,[m*.385,Y+.03,1.00],[m*.385,re,.96],.020,"chrome"),rod("rail end "+k,[m*.385,re,.96],[m*.385,re-.02,.90],.020,"chrome"),box("base "+k,[.07,1.50+f,.05],[m*.385,-.05-f/2,F],0))]+[box("console",[.74,.10,.30],[0,Y,1.16],-20),box("screen",[.40,.02,.20],[0,Y+.055,1.18],-20,"iron"),rod("cross bar",[-.385,Y+.03,1.02],[.385,Y+.03,1.02],.022)]
        return M+[dict(p,size=[.0035],mat="chrome") for p in LINES(5)]
    BELT=lambda s:lambda q,I:lines(5,.36 if s==0 else .31,.22,.70,s)
    INC=Leg(1.24,.586,-.2935,[(0,-12),(.1473,0),(.33,0),(.586,55.7)],[(.392,.1882,.2043,35.3),(.5927,-.0903,.1371,8.6),(.8449,-.3098,.1157,-3.3)],heel=(.207,2.787))
    cyc("incline_treadmill_walk","Incline Treadmill Walk","glutes hamstrings calves",80,7,1.12,walk(INC,.9543,.0038,7,-24,16,76,86,slope=6.3,G=1.24,tw=1.2,pk=.264),track=BELT(6.3),machine=tread(6.3,re=-.46))
    # ---- hiking up a hill
    HS=13.; HIKE=Leg(.86,.58,-.2127,[(0,-2),(.1334,0),(.4,0),(.58,28.5)],[(.3387,.1627,.2195,25.5),(.6106,-.1139,.1982,5.2),(.8741,-.2414,.1073,-.6)],heel=(.274,2.795))
    PK=lambda f,g:(lambda a,S_:r4([S_[0]-f*cos(a)+g*sin(a),S_[1]-f*sin(a)-g*cos(a)]))(rad(12),shs(-.015,.935,12))   # f in front of the shoulders, g under them, along the trunk
    def straps(x):   # rucksack straps over the shoulder and round to the back; places read from the skin
        W=[(-.115,-.045,x),(-.03,-.092,x),(.055,-.045,x),(.098,.06,x+.004),(.088,.17,x+.022),(.02,.27,x+.062),(-.10,.33,x+.03)]; return [rod(f"strap {i}{'L' if m>0 else 'R'}",[m*a[2],*PK(a[0],a[1])],[m*b[2],*PK(b[0],b[1])],.014,"iron",check=False) for m in(1,-1) for i,(a,b) in enumerate(zip(W,W[1:]))]
    def hill(q,I): return lines(6,.43,.40,.80,HS)
    cyc("hiking","Hiking","quads glutes calves",80,6,1.5,walk(HIKE,.9323,.0031,12,-14,18,46,62,slope=HS,G=.86,hy=-.015,dy=-.015,tw=1.0,pk=.337),env=CALF,track=hill,machine=[box("hill",[.86,1.66,.10],[0,*tilt(0,-.055,HS)],-HS,"pad"),box("rucksack",[.29,.16,.44],[0,*PK(-.219,.17)],-12,"iron"),box("pocket",[.22,.06,.20],[0,*PK(-.324,.25)],-12)]+straps(.105)+[dict(p,size=[.005]) for p in LINES(6)])
    # ---- running: the foot lands under the body, both feet in the air for a moment
    RUN=Leg(1.8,.3249,-.1096,[(0,-3),(.1,0),(.13,0),(.3249,50.8)],[(.2276,.4582,.3700,71.5),(.4381,.2939,.419,43.5),(.6328,.0224,.2578,36.6),(.8456,-.1715,.14,-.8)],heel=(.14,2.36))
    def run(G=1.8,hz=.9628,lean=5):
        def f(u):
            AT["s"]=-G*u; o=dict(root=root(0,hz+.0184*cos(2*T2*(u-.426)),lean),lean=lean,**feet(RUN,u,.065,yaw=3),pole=[.5,-.8,0],square=True,bones=TW(1.8*cos(T2*(u-.97))))
            for s,m in(("L",1),("R",-1)): w=.5-.5*cos(T2*(u-.97))*m; o.update(side(arm(-39+60*w,88+6*sin(math.pi*w),.20,-.16),s))
            return o
        return f
    cyc("outdoor_run","Outdoor Run","quads hamstrings calves",80,6,.7334,run(),turns=2,track=lambda q,I:floor(6,.6),machine=LINES(6))
    cyc("treadmill_run","Treadmill Run","quads hamstrings calves",80,7,.7334,run(),turns=2,track=lambda q,I:{**lines(5,.36,.22,.70),"k1":[.12,-.50,.80],"k2":[.10,float(q["root"][1])-.135,float(q["root"][2])+.045]},machine=tread(0,re=-.42,f=.20)+[rod("safety cord 1",[.10,-.94,1.10],P("k1"),.005,"iron",check=False),rod("safety cord 2",P("k1"),P("k2"),.005,"iron",check=False)])
    # ---- high knees: on the spot, the thigh up to level
    HK=Leg(1e-6,.47,-.0523,[(0,20),(.1471,9),(.3,10),(.47,36.9)],[(.1689,-.1383,.2677,22.5),(.5,-.355,.545,-2),(.8498,-.1624,.211,11.4)],heel=(.183,2.947))
    def high(u):
        o=dict(root=root(0,1.0132+.0022*cos(2*T2*(u-.296)),2),lean=2,**feet(HK,u,.105,yaw=3),pole=[.5,-.8,0],square=True,bones=TW(1.5*cos(T2*(u-.25))))
        for s,m in(("L",1),("R",-1)): w=.5-.5*cos(T2*(u-.25))*m*-1; o.update(side(arm(-32+66*w,88,.205,-.12),s))
        return o
    cyc("high_knees","High Knees","quads calves",75,6,.7334,high,turns=2,env=CALF)
    # ---- one heavy dumbbell on the left side, the trunk stays upright
    ST=.567; CAR=Leg(2*ST,.6435,-.263,[(0,-13),(.1229,0),(.34,0),(.6435,50.4)],[(.3994,.1738,.2005,39.3),(.6666,-.1464,.1185,-1.3),(.8562,-.2754,.0959,-7.4)],heel=(.3124,2.898))
    def carry(u):
        AT["s"]=-2*ST*u; w=.5+.5*cos(T2*(u-.02)); o=dict(root=root(0,.96524+.01115*cos(2*T2*(u-.3052)),2),lean=2,**feet(CAR,u,.080),pole=[.4,-.9,0],square=True,bones=NECK,reachL=-.0155,upperL=[.16,.0,-1],foreL=[.03,-.05,-1],handleL=[0,-1,0]); o.update(side(arm(-13+26*w,24,.20),"R")); return o
    cyc("suitcase_carry","Suitcase Carry","forearms traps abs",-22,14,1.40,carry,pri="obliques",env={"FA_ONE_SIDE":"R","FA_FORE":"1","FA_SIDES":"fore:L,arm:L","FA_SIDE":"1"},track=lambda q,I:floor(6,ST),machine=LINES(6),props={"db_L":{"type":"dumbbell","lead":True}},draw="dbL")
    # ---- sled: pushed with a long low line, and pulled while walking backward
    def sled(y,poles=None,rope=None):   # y = the end near the athlete
        c=y-.50; M=[box("runner "+k,[.05,1.0,.06],[m*.29,c,.031],0) for m,k in((1,"L"),(-1,"R"))]+[box("cross "+k,[.60,.06,.05],[0,c+d,.075],0) for d,k in((-.40,"front"),(.0,"middle"),(.40,"near"))]+[rod("weight post",[0,c,.10],[0,c,.62],.022,"chrome"),rod("plate low",[0,c,.102],[0,c,.150],.225,"iron"),rod("plate up",[0,c,.154],[0,c,.202],.225,"iron")]
        return M
    LP=45.; HP=.78; PUSH=Leg(1.34,.5451,.0495,[(0,28),(.1,28),(.28,28),(.5451,51.9)],[(.3282,.6149,.3115,49.6),(.6042,.2026,.2955,46),(.8674,-.0285,.1909,35.4)],heel=(.366,2.455)); SP=shs(0,HP,LP); PZ=1.00; PY=float(SP[0]-math.sqrt(.618**2-(SP[1]-PZ)**2-.02**2))
    def push(u): AT["s"]=-1.34*u; return dict(root=root(0,HP+.0084+.0047*cos(2*T2*(u-.296)),LP),lean=LP,**feet(PUSH,u,.10,yaw=2,kx=.05),handle=[0,0,1],pole=[.75,-.1,-.6],hand=[.235,PY,PZ],bones={**NECK,"neck01":[-8,0,0],"head":[-8,0,0]})
    cyc("sled_push","Sled Push","glutes calves",88,6,1.2,push,pri="quads",env=CALF,track=lambda q,I:lines(6,.67,.42,1.4),machine=sled(PY+.06)+[rod("pole "+k,[m*.235,PY,.05],[m*.235,PY,1.10],.0165,"chrome",hold=True) for m,k in((1,"L"),(-1,"R"))]+LINES(6))
    LB=-12.; HB=.919; PULL=Leg(-.62,.53,-.0101,[(0,24),(.19,0),(.44,0),(.53,-17.1)],[(.3198,-.3234,.1521,-5.3),(.5966,-.1159,.1581,7.1),(.9209,-.027,.1423,21.9)],heel=(.382,2.922)); SB=shs(0,HB,LB)
    def pull(u): AT["s"]=.62*u; return dict(root=root(0,HB+.0156*cos(2*T2*(u-.062)),LB),lean=LB,**feet(PULL,u,.105,yaw=3),reach=-.0155,upper=[.06,-sin(rad(46)),-cos(rad(46))],fore=[.0,-sin(rad(49)),-cos(rad(49))],handle=[-1,0,0],pole=[.6,-.6,-.4],square=True,bones={**NECK,"neck01":[5,0,0],"head":[5,0,0]})
    SY=-1.62
    def rope(q,I):
        o=lines(6,.62,.42,1.5)
        for s,m in(("L",1),("R",-1)): h=np.array(q["hand."+s][:3])*[m,1,1]; d=un(np.array([m*.12,SY,.10])-h); o.update({"g1"+s:(h+[.06,0,0]).tolist(),"g2"+s:(h-[.06,0,0]).tolist(),"k"+s:(h+d*.10).tolist()})
        return o
    cyc("sled_pull","Sled Pull","glutes forearms",80,6,1.2,pull,pri="quads",env={**LEG,"FA_FORE":"1"},track=rope,machine=sled(SY)+[p for s,m in(("L",1),("R",-1)) for p in(rod("handle "+s,P("g1"+s),P("g2"+s),.0155,"chrome",hold=s),rod("tie 1 "+s,P("g1"+s),P("k"+s),.008,"iron",check=False),rod("tie 2 "+s,P("g2"+s),P("k"+s),.008,"iron",check=False),rod("strap "+s,P("k"+s),[m*.12,SY,.10],.012,"iron"))]+LINES(6))
    # ==== both feet jump: jumping jack and rope
    def reach(b): return math.sqrt(A1*A1+A2*A2+2*A1*A2*cos(rad(b)))   # hip to ankle with a knee that is bent b degrees
    def jack(u):   # u 0 -> .5 out, .5 -> 1 back; a half = push, fly, land, soften
        o=u<.5; h=2*u if o else 2*u-1; w=sm(.16,.76,h) if o else 1-sm(.16,.76,h); wd=.052+.283*w; b=[24,19][0]*(1-sm(0,.17,h))+9*sm(0,.17,h)+5*sm(.25,.6,h)+10*sm(.74,1,h); pt=4+17*sm(.0,.17,h)*(1-sm(.74,1,h)); y,z=ankle(-.154,pt); x=(h-.17)/.57; z+=.042*(16*x*x*(1-x)**2) if 0<x<1 else 0
        hz=z+math.sqrt(reach(b)**2-(wd-.112)**2-y*y); a=.5-.5*cos(math.pi*h)*(1 if o else -1); up=8+154*a; k=sm(.15,.7,a); c,d=rad(up),rad(up-2+27*sm(.05,.8,a)); ud,fd=np.array([sin(c),-.03*(1-a),-cos(c)]),np.array([sin(d),-.50*(1-a)-.20*sin(math.pi*a)-.10,-cos(d)]); po=ud/np.linalg.norm(ud)-fd/np.linalg.norm(fd)
        return dict(root=root(0,hz,2),lean=2,foot=[wd,y,z,pt,0,5+9*w,-pt],knee=[.12+.55*w,-1,0],upper=ud.tolist(),fore=fd.tolist(),handle=[0,float(fd[2]),-float(fd[1])],pole=[float(po[0]),-float(po[1]),float(po[2])],square=True,bones={**NECK,"clavicle.L":[0,0,16*sm(.35,1,a)]})
    CH["jumping_jack"]=dict(name="Jumping Jack",primary=[],secondary=["calves"],yaw=0,pitch=5,keys=[[0,"start"],[.5667,"wide","linear"],[1.1333,"end","linear"]],path=["start","end"],poses={},fn=jack,knots=97,at={"start":0,"wide":.5,"end":1},effort={"start":1,"wide":1,"end":1},env=CALF,us=[0,.15,.25,.35,.5],place="free",hand="bar")
    RN=22; RW=.345; RH=1.145
    def hop(u):   # u .5 = the top of the hop
        f=max(0.,1-((u-.5)/.27)**2) if abs(u-.5)<.27 else 0.; f=f*f*(3-2*f); b=14+11*(.5+.5*cos(T2*(u-.04)))**1.5; pt=14+8*sm(.06,.25,u)*(1-sm(.75,.98,u)); y,z=ankle(-.150,pt); z+=.048*f; AT["r"]=u; c=T2*(u-.10); hz=z+math.sqrt(reach(b)**2-.064**2-y*y)
        return dict(root=root(0,hz,2),lean=2,foot=[.048,y,z,pt,0,3,-pt*(1-f)],knee=[.12,-1,0],hand=[RW+.012+.018*cos(c),-.225+.030*sin(c),RH+.030*cos(c)+hz-1.045],handle=[1,0,.1],pole=[.06,-.6,-1],square=True,bones=NECK)
    def turn(q,I):   # the rope goes over the head to the front and down, and under the feet when they are in the air (u .5)
        u=AT["r"]; ph=T2*u; o={}; H=[np.array(q["hand."+s][:3])*[m,1,1] for s,m in(("L",1),("R",-1))]; D=[un(np.array(q["hand."+s][3:6])*[m,1,1]) for s,m in(("L",1),("R",-1))]; E=[h-d*(.10 if (d[0]*m)<0 else -.10) for h,d,m in zip(H,D,(1,-1))]; o.update(hL=(H[0]*2-E[0]).tolist(),hR=(H[1]*2-E[1]).tolist(),r0=E[0].tolist()); d=np.array([0,-sin(ph),cos(ph)]); M=(E[0]+E[1])/2; R_=(float(M[2])-.008)*(.5-.5*cos(ph))+1.152*(.5+.5*cos(ph))   # 29 Dec 2026: its lowest point just touches the floor (it cut through the toes)
        for i in range(1,RN): a=math.pi*i/RN; w=abs(cos(a))**.62*(1 if a<math.pi/2 else -1); o[f"r{i}"]=(M+(E[0]-E[1])/2*w+d*R_*sin(a)**.80).tolist()
        o[f"r{RN}"]=E[1].tolist(); return o
    CH["jump_rope"]=dict(name="Jump Rope",primary=[],secondary=["calves"],yaw=32,pitch=5,keys=[[0,"start"],[.5333,"other","linear"],[1.0667,"end","linear"]],path=["start","end"],poses={},fn=lambda u:hop((2*u)%1.),knots=193,at=AT_,effort={"start":1,"other":1,"end":1},env=CALF,us=[0,.0625,.125,.1875,.25,.3125,.375,.4375],place="free",hand="bar",track=turn,machine=[rod("handle L",P("hL"),P("r0"),.0135,"iron",hold=True),rod("handle R",P("hR"),P(f"r{RN}"),.0135,"iron",hold=True)]+[rod(f"rope {i}",P(f"r{i}"),P(f"r{i+1}"),.0065,"iron",check=False) for i in range(RN)])
    # ==== bikes: the ball of the foot goes round with the pedal, the foot keeps its angle
    FP=12.; fy,fz=(.158*cos(rad(FP))-.0456*sin(rad(FP)),.030+.158*sin(rad(FP))+.0456*cos(rad(FP)))
    def pedal(C,r,u,shift=0): a=T2*(u+shift); return np.array([C[0]-r*sin(a),C[1]+r*cos(a)])   # u 0 = this pedal at the top, then to the front and down
    def legs(C,r,u,x=.112):
        o={}
        for k,m,sh in(("L",1,0),("R",-1,.5)): y,z=pedal(C,r,u,sh); o["foot"+k]=[m*x,float(y+fy),float(z+fz),FP,0,m*2,-3]; o["knee"+k]=[m*.06,-1,.3]
        return o
    def cranks(C,r):
        def f(q,I):
            o={}
            for k,m in(("L",1),("R",-1)): a=np.array(q["foot."+k][:3])*[m,1,1]; y,z=a[1]-fy,a[2]-fz; n=np.array([0,sin(rad(FP)),-cos(rad(FP))]); c=np.array([m*.112,y,z])+n*.014; o.update({"p"+k:c.tolist(),"q"+k:[m*.060,float(c[1]),float(c[2])]})
            return o
        return f
    CRK=lambda C:[p for s,m in(("L",1),("R",-1)) for p in(box("pedal "+s,[.095,.085,.022],P("p"+s),FP,"iron"),rod("pedal axle "+s,P("q"+s),P("p"+s),.009,"chrome"),rod("crank "+s,[m*.055,*C],P("q"+s),.014,"chrome"))]+[rod("crank axle",[-.06,*C],[.06,*C],.022,"chrome")]
    BC=(-.20,.25); BH=1.084; BLN=30; BS=shs(0,BH,BLN); BZ=.985; BY=float(BS[0]-math.sqrt(.624**2-(BS[1]-BZ)**2)); UPB={**NECK,"neck01":[-7,0,0],"head":[-8,0,0]}
    def ride(C,r,hz,l,hand,handle=(-1,0,0),pole=(.8,-.2,-.6),bones=UPB,**k): return lambda u:dict(root=root(0,hz,l),lean=l,**legs(C,r,u),hand=list(hand),handle=list(handle),pole=list(pole),square=True,bones=bones,**k)
    SAD=lambda z,l,d=0.:[box("saddle",[.17,.18,.055],[0,.065+d,z-.0205],0,"pad"),box("saddle nose",[.048,.19,.050],[0,-.12,z-.0245],0,"pad")]
    cyc("stationary_bike","Stationary Bike","quads glutes",85,6,.7334,ride(BC,.17,BH,BLN,[.215,BY,BZ]),turns=2,env=LEG,track=cranks(BC,.17),machine=CRK(BC)+SAD(BH-.136,BLN)+[rod("seat post",[0,.04,BH-.15],[0,-.02,.40],.022,"chrome"),rod("seat tube",[0,-.015,.55],[0,-.06,.16],.032),box("floor beam",[.07,1.10,.06],[0,-.26,.035]),box("front foot",[.52,.08,.05],[0,-.80,.025]),box("rear foot",[.52,.08,.05],[0,.29,.025]),rod("wheel cover",[-.036,-.52,.36],[.036,-.52,.36],.225,"iron"),rod("wheel ring",[-.040,-.52,.36],[.040,-.52,.36],.075,"chrome"),box("body",[.062,.46,.12],[0,-.29,.25],0),rod("front tube",[0,-.52,.36],[0,BY+.05,.96],.030),rod("bar",[-.29,BY,BZ],[.29,BY,BZ],.0155,"chrome",hold=True),rod("bar stem",[0,BY+.05,.95],[0,BY,BZ],.018),box("screen",[.20,.03,.13],[0,BY-.03,1.10],-25,"iron"),rod("screen post",[0,BY,BZ],[0,BY-.03,1.05],.012)])
    # ---- outdoors
    OC=(-.20,.275); OH=1.104; OL=40; OS=shs(0,OH,OL); OZ=1.03; OY=float(OS[0]-math.sqrt(.622**2-(OS[1]-OZ)**2)); WR=.341; RWH=(.250,WR); FWH=(-.850,WR); GO=3.0
    def spin(q,I):
        o=cranks(OC,.17)(q,I); f=np.array(q["foot.L"][:3]); u=(math.atan2(-(f[1]-fy-OC[0]),f[2]-fz-OC[1])/T2)%1.; AT["s"]=-GO*u; o.update(lines(6,.75,.30,1.30)); a=rad(504)*u
        for w,c in(("r",RWH),("f",FWH)): o.update({f"{w}{i}":[0,c[0]-(WR-.02)*sin(a+rad(72*i)),c[1]+(WR-.02)*cos(a+rad(72*i))] for i in range(5)})
        return o
    def wheel(n,c,w): V=[[0,c[0]+(WR-.016)*sin(T2*i/24),c[1]+(WR-.016)*cos(T2*i/24)] for i in range(25)]; return [rod(f"{n} tyre {i}",V[i],V[i+1],.016,"iron",check=False) for i in range(24)]+[rod(f"{n} spoke {i}",[0,*c],P(f"{w}{i}"),.004,"chrome",check=False) for i in range(5)]+[rod(n+" hub",[-.05,*c],[.05,*c],.022,"chrome")]
    HT=[0,-.640,.86]; HL=[0,-.690,.70]; ST_=[0,-.012,.86]; BB=[0,*OC]
    # a helmet: ribs over the skull (places read from the skin of the bigger drawn head, the hair cap and the foam lie between), a rim and thin straps
    HC=(-.4667,1.6874); hp_=lambda x,th,r:[round(x,4),round(HC[0]-(r+.022)*cos(rad(th)),4),round(HC[1]+(r+.022)*sin(rad(th)),4)]; TH=(32,60,90,120,150,176)
    RB={0:(.0,(.128,.108,.1005,.096,.095,.091)),1:(.037,(.121,.104,.098,.095,.088,.085)),2:(.074,(.094,.080,.078,.066,.062,.056))}; NR={k:[hp_(x,h,r) for h,r in zip(TH,R)] for k,(x,R) in RB.items()}; mir=lambda v,m:[v[0]*m,v[1],v[2]]
    SF,SB_=[.092,-.500,1.700],[.090,-.405,1.690]; HELM=[rod(f"helmet {k} {i} {m}",mir(NR[k][i],m),mir(NR[k][i+1],m),.0165) for k in NR for m in((1,) if k==0 else (1,-1)) for i in range(5)]+[rod(f"rim {n_} {m}",mir(a_,m),mir(b_,m),.012) for m in(1,-1) for n_,a_,b_ in(("a",NR[0][0],NR[1][0]),("b",NR[1][0],NR[2][0]),("c",NR[2][0],SF),("d",SF,SB_),("e",SB_,NR[2][5]),("f",NR[2][5],NR[1][5]),("g",NR[1][5],NR[0][5]))]+[rod(f"strap {n_} {m}",mir(a_,m),mir(b_,m),.004,"iron",check=False) for m in(1,-1) for n_,a_,b_ in(("front",SF,[.079,-.500,1.590]),("rear",SB_,[.079,-.500,1.590]),("chin",[.079,-.500,1.590],[.0,-.535,1.500]))]
    cyc("outdoor_cycling","Outdoor Cycling","quads glutes",85,5,.7334,ride(OC,.17,OH,OL,[.225,OY,OZ],bones={**NECK,"neck01":[-13,0,0],"head":[-15,0,0]}),turns=2,env=LEG,track=spin,fingers={"2":[-22.,14.,26.]},machine=CRK(OC)+SAD(OH-.1505,OL,-.049)+wheel("rear",RWH,"r")+wheel("front",FWH,"f")+[rod("seat post",[0,.030,OH-.16],[0,-.02,.80],.014,"chrome"),rod("seat tube",ST_,BB,.018),rod("top tube",ST_,HT,.018),rod("down tube",HL,BB,.021),rod("head tube",HT,HL,.021),rod("stem up",HT,[0,-.625,.96],.016,"chrome"),rod("stem",[0,-.625,.96],[0,OY,OZ],.016,"chrome"),rod("bar",[-.30,OY,OZ],[.30,OY,OZ],.0155,"chrome",hold=True)]+[p for m,s in((1,"L"),(-1,"R")) for p in(rod("brake clamp "+s,[m*.118,OY-.004,OZ-.002],[m*.118,OY-.026,OZ-.020],.011,"iron",check=False),rod("brake "+s,[m*.112,OY-.024,OZ-.019],[m*.300,OY-.058,OZ-.031],.0055,"iron"),rod("fork "+s,[m*.045,HL[1],HL[2]],[m*.045,*FWH],.011),rod("chain stay "+s,[m*.045,*OC],[m*.045,*RWH],.010),rod("seat stay "+s,[m*.045,ST_[1],ST_[2]],[m*.045,*RWH],.009))]+[rod("fork crown",[-.045,HL[1],HL[2]],[.045,HL[1],HL[2]],.012)]+HELM+LINES(6))
    # ---- air bike: the arms push and pull in turn, joined to the pedals
    AC=(-.20,.25); AL=17; AS=shs(0,BH,AL); AP=np.array([-.52,.34]); AZ=1.235; YF=float(AS[0]-math.sqrt(.630**2-(AS[1]-AZ)**2)); YN=float(AS[0]-math.sqrt(.405**2-(AS[1]-AZ)**2)); AR=math.hypot(YF-AP[0],AZ-AP[1]); W0,W1=(math.asin((AP[0]-y)/AR) for y in(YF,YN))   # the handle's lean to the front when far and when near
    def air(u):
        o=dict(root=root(0,BH,AL),lean=AL,**legs(AC,.17,u),pole=[.35,-.6,-1],bones={**UPB,**{b:[0,1.5*cos(T2*(u-.25)),0] for b in("spine04","spine03","spine02")},"neck01":[-4,-2.2*cos(T2*(u-.25)),0],"head":[-5,-2.2*cos(T2*(u-.25)),0]})
        for s,m in(("L",1),("R",-1)): w=.5+.5*cos(T2*(u-.25))*m; a=W0+(W1-W0)*w; o.update({"hand"+s:[.255,float(AP[0]-AR*sin(a)),float(AP[1]+AR*cos(a))],"handle"+s:[0,-sin(a),cos(a)]})   # left leg goes to the front (u .25): the left arm comes back
        return o
    def bars(q,I):
        o=cranks(AC,.17)(q,I)
        for s,m in(("L",1),("R",-1)): h=np.array(q["hand."+s][1:3]); d=un(h-AP); o.update({"t"+s:[m*.255,*(h+d*.08).tolist()],"m"+s:[m*.255,*(h-d*.08).tolist()]})
        return o
    cyc("air_bike","Air Bike","quads glutes front_delts",85,6,1.0667,air,env={**LEG,"FA_FRONT":"1"},track=bars,machine=CRK(AC)+SAD(BH-.137,AL)+[rod("seat post",[0,.04,BH-.15],[0,-.02,.40],.022,"chrome"),rod("seat tube",[0,-.015,.55],[0,-.06,.16],.032),box("floor beam",[.07,1.24,.06],[0,-.34,.035]),box("front foot",[.56,.08,.05],[0,-.95,.025]),box("rear foot",[.56,.08,.05],[0,.29,.025]),rod("fan",[-.05,-.86,.46],[.05,-.86,.46],.330,"iron"),rod("fan ring",[-.058,-.86,.46],[.058,-.86,.46],.270,"frame"),rod("fan hub",[-.066,-.86,.46],[.066,-.86,.46],.060,"chrome"),box("body",[.062,.44,.12],[0,-.36,.25]),rod("mast",[0,-.56,.20],[0,-.80,1.16],.026),box("screen",[.20,.03,.14],[0,-.80,1.20],-20,"iron"),rod("lever axle",[-.27,*r4(AP)],[.27,*r4(AP)],.018,"chrome")]+[p for s,m in(("L",1),("R",-1)) for p in(rod("lever "+s,[m*.255,*r4(AP)],P("m"+s),.017),rod("handle "+s,P("m"+s),P("t"+s),.0165,"iron",hold=s))])
    # ==== rower: legs, back, arms; back again arms, back, legs. The feet stay, the seat rolls, the handle goes on one level line
    RF=[.105,0,.240,-44,0,3,0]; RZ=.725; Y0,Y1=.439,.888; L0,L1=27,-17
    def row(u):   # u 0 = front, .36 = back, 1 = front
        if u<=.36: v=u/.36; g,k,a=sm(.0,.72,v),sm(.30,.88,v),sm(.52,1,v)
        else: v=(u-.36)/.64; g,k,a=1-sm(.36,1,v),1-sm(.14,.60,v),1-sm(0,.36,v)
        hy=Y0+(Y1-Y0)*g; l=L0+(L1-L0)*k; S_=shs(hy,.467,l); far=S_[0]-math.sqrt(.639**2-(S_[1]-RZ)**2-.015**2); near=float(shs(Y1,.467,L1)[0])-.232; dn=near-(float(shs(Y1,.467,L1)[0])-math.sqrt(.639**2-(float(shs(Y1,.467,L1)[1])-RZ)**2-.015**2)); y=far+dn*a
        return dict(root=root(hy,.467,l),lean=l,foot=RF,knee=[.10,-.6,1],hand=[.205,float(y),RZ],handle=[-1,0,0],pole=[.85,-.4,-.35],square=True,bones={**NECK,"neck01":[-.25*l,0,0],"head":[-.25*l,0,0]})
    def rowt(q,I): h=q["hand.L"]; y=q["root"][1]; l=q["root"][3]; hy=y-.0546*cos(rad(l))-.012*sin(rad(l)); return {"h":[0,h[1],h[2]],"c":[0,h[1]-.05,h[2]],"s":[0,hy+.01,.330],"w":[0,hy+.01,.288]}
    ND=np.array([0,-cos(rad(46)),sin(rad(46))])   # across the foot plate, up and to the front... its long way
    CH["rowing_machine"]=dict(name="Rowing Machine",primary=[],secondary=["upper_back","lats","quads"],yaw=85,pitch=8,keys=[[0,"start"],[.9,"end","linear"],[2.5,"back","linear"]],path=["start","end"],poses={},fn=row,knots=121,at={"start":0,"end":.36,"back":1},effort={"start":1,"end":1,"back":1},env={**LEG,"FA_LATS":"1"},us=[0,.14,.24,.36,.55,.75],place="free",hand="bar",track=rowt,
        machine=[rod("handle",P("h",-.25,0,0),P("h",.25,0,0),.0155,"iron",hold=True),rod("handle middle",P("h"),P("c"),.012,"chrome",check=False),rod("chain",P("c"),[0,-.55,RZ-.05],.005,"iron",check=False),box("seat",[.30,.26,.05],P("s"),0,"pad"),box("seat wheels",[.10,.16,.035],P("w"),0,"iron"),box("rail",[.075,1.56,.055],[0,.52,.240],0,"chrome"),rod("rear leg",[0,1.24,.22],[0,1.27,.03],.024),box("rear foot",[.46,.07,.05],[0,1.27,.025]),rod("wheel cover",[-.085,-.62,.42],[.085,-.62,.42],.270,"iron"),rod("wheel ring",[-.092,-.62,.42],[.092,-.62,.42],.200,"frame"),rod("wheel hub",[-.098,-.62,.42],[.098,-.62,.42],.050,"chrome"),box("wheel body",[.12,.34,.12],[0,-.40,.26]),box("chain guide",[.09,.12,.09],[0,-.50,RZ-.06]),rod("guide post",[0,-.50,RZ-.08],[0,-.52,.40],.020),box("front foot",[.60,.08,.05],[0,-.72,.025]),rod("front leg",[0,-.72,.05],[0,-.66,.30],.024),rod("screen arm",[0,-.55,.62],[0,-.62,1.02],.014),box("screen",[.20,.03,.15],[0,-.61,1.06],-15,"iron")]+[box("foot plate "+k,[.125,.31,.02],[m*.105,-.1305,.2505],-44,"iron") for k,m in(("L",1),("R",-1))]+[box("plate holder",[.34,.05,.05],[0,-.150,.215])])
    # ==== elliptical: pedal bar from the low end of a handle lever to a crank behind; the hand goes against the foot of its side
    EP=(-.506,1.045); EH=1.195; EC=np.array([.780,.300]); EA=.250; EL=.805; EU=.325
    GT=rad(22)   # the grip bends to the front at the top of the lever
    def ell(u,s):   # pedal place (y, z of the bar under the foot), hand, low end, crank pin
        c=T2*u; lo=EP[0]-EA*cos(c); a=math.asin((EP[0]-lo)/EL); low=np.array([lo,EP[1]-EL*cos(a)]); hand=np.array([EP[0]+EU*sin(a),EP[1]+EU*cos(a)]); pin=EC+EA*np.array([-cos(c),-sin(c)]); w=.476/(pin[0]-low[0]); return low+(pin-low)*w,hand,low,pin,a
    def elli(u):
        o=dict(root=root(0,EH,4),lean=4,pole=[.45,-.7,-.8],bones=TW(1.3*cos(T2*u)))
        for k,m,f in(("L",1,u),("R",-1,u+.5)): p,h,_,_,a=ell(f,k); o.update({"foot"+k:[m*.115,float(p[0]),float(p[1])+.028+.074,0,0,m*3,0],"knee"+k:[m*.03,-1,0],"hand"+k:[.265,float(h[0]),float(h[1])],"handle"+k:[0,sin(a-GT),cos(a-GT)]}); AT["e"]=u
        return o
    def elt(q,I):
        o={}
        for k,m in(("L",1),("R",-1)):
            f=np.array(q["foot."+k][:3])*[m,1,1]; h=np.array(q["hand."+k][:3])*[m,1,1]; a=math.asin((h[1]-EP[0])/EU); low=np.array([EP[0]-EL*sin(a),EP[1]-EL*cos(a)]); b=np.array([f[1],f[2]-.102]); d=un(b-low); L_=EC[0]-low[0]; y=low[0]+0; pin=None
            t_=(b-low); s_=0; best=None
            for g in np.linspace(.9,1.7,81):   # the far end of the bar lies on the crank circle
                e=low+d*g; v=abs(float(np.linalg.norm(e-EC))-EA)
                if best is None or v<best[0]: best=(v,e)
            e=best[1]; o.update({"b"+k:[m*.115,float(b[0]),float(b[1])+.013],"l"+k:[m*.225,*low.tolist()],"e"+k:[m*.225,*e.tolist()],"n"+k:[m*.045,*e.tolist()],"t"+k:(h+[0,.055*sin(a-GT),.055*cos(a-GT)]).tolist(),"m"+k:(h-[0,.055*sin(a-GT),.055*cos(a-GT)]).tolist(),"j"+k:[m*.115,float(b[0]),float(b[1])-.004],"i"+k:[m*.225,float(b[0]),float(b[1])-.004]})
        return o
    cyc("elliptical","Elliptical","quads glutes",85,6,1.0,elli,env=LEG,track=elt,machine=[p for k,m in(("L",1),("R",-1)) for p in(box("pedal "+k,[.150,.36,.028],P("b"+k,0,-.055,0),0,"iron"),rod("pedal pin "+k,P("j"+k),P("i"+k),.014,"chrome",check=False),rod("pedal bar "+k,P("l"+k),P("e"+k),.019),rod("lever low "+k,[m*.265,*EP],P("l"+k),.018),rod("lever up "+k,[m*.265,*EP],P("m"+k),.0155),rod("handle "+k,P("m"+k),P("t"+k),.0165,"iron",hold=k),rod("crank "+k,[m*.045,*r4(EC)],P("n"+k),.020,"chrome"),rod("crank pin "+k,P("n"+k),P("e"+k),.014,"chrome"))]+[rod("lever axle",[-.29,*EP],[.29,*EP],.020,"chrome"),rod("wheel cover",[-.035,*r4(EC)],[.035,*r4(EC)],.285,"iron"),rod("wheel hub",[-.042,*r4(EC)],[.042,*r4(EC)],.060,"chrome"),box("floor beam",[.08,1.72,.06],[0,.02,.032]),box("front foot",[.60,.08,.05],[0,-.80,.025]),box("rear foot",[.60,.08,.05],[0,.84,.025]),rod("mast",[0,-.80,.06],[0,-.640,1.46],.032),box("mast arm",[.06,.18,.06],[0,-.590,1.10]),box("screen",[.26,.04,.18],[0,-.630,1.52],-18,"iron"),box("wheel post",[.06,.08,.26],[0,.78,.15])])
    # ==== stairs that come down: every step moves one place in half a turn
    SH,SD=.190,.290; SN=.300; UP=Leg(1e-6,.58,0,[(0,0),(.58,0)],[(.5,0,.2,0)])
    DU=.56; YL=-.250; ZL=SN+.074+2*.60*SH   # numbers of the way: smoothstairs.py (28 Dec 2026)
    def climb_(f):   # one foot: on its step while f < DU, then up over two steps
        f=f%1.
        if f>=DU: return None
        p=21.72*max(0,(f-.3864)/(DU-.3864))**3; return YL+2*SD*f+.158*(cos(rad(p))-1)-.0456*sin(rad(p)),ZL-2*SH*f+.158*sin(rad(p))+.0456*(cos(rad(p))-1),p
    e_=1e-4; q0,q1=np.array(climb_(DU-1e-9)),np.array(climb_(DU-e_)); c0,c1=np.array(climb_(0)),np.array(climb_(e_)); k_=1-DU
    SW=spline([0,.2959,.4929,.7654,1],[q0,[q0[0]-.0354,ZL+.0400,37.85],[q0[0]-.1756,ZL+.1047,6.81],[q0[0]-.3050,ZL+.1463,-.68],c0],(q0-q1)/e_*k_,(c1-c0)/e_*k_)
    foot_=lambda f:climb_(f) if f%1.<DU else tuple(SW((f%1.-DU)/(1-DU)))
    def stairs(u):
        AT["st"]=u; o=dict(root=root(0,ZL+.7456+.0113*cos(2*T2*(u-.2993)),7),lean=7,pole=[.5,-.7,0],square=True,bones=TW(1.0*cos(T2*(u-.02))))
        for k,m,f in(("L",1,u),("R",-1,u+.5)): y,z,p=foot_(f); o["foot"+k]=[m*.100,float(y),float(z),float(p),0,m*4,-max(0,float(p))*(1 if f%1.<DU else 1-sm(DU,DU+.15,f%1.))]; o["knee"+k]=[m*.04,-1,0]; w=.5-.5*cos(T2*(u-.02))*m; o.update(side(arm(-16+30*w,70+6*w,.16,-.03),k))
        return o
    ED=YL-.158-.082   # front edge (riser) of the step under the foot that has just landed
    def moving(q,I):
        u=AT["st"]; h=(2*u)%1.; return {f"s{i}":[0,ED+SD/2-(i-h)*SD-.0,ZL-.074+(i-h)*SH] for i in range(-2,3)}
    cyc("stair_climber","Stair Climber","glutes quads calves",75,14,2.1,stairs,env=ALL,track=moving,machine=[q_ for i in range(-2,3) for q_ in(box(f"step {i}",[.60,SD+.004,SH-.004],P(f"s{i}",0,0,-SH/2-.0005),0,"iron"),box(f"step edge {i}",[.604,.030,.034],P(f"s{i}",0,SD/2-.012,-.0180),0,"chrome")   # dark steps: the white shoes stand out (29 Dec 2026)
        )]+[p for m,k in((1,"L"),(-1,"R")) for p in(box("side "+k,[.045,.91,.20],[m*.345,-.26,.241],-math.degrees(math.atan2(SH,SD)),"pad"),box("base "+k,[.06,1.50,.07],[m*.345,-.04,-.135]),box("front post "+k,[.055,.09,2.12],[m*.345,-.66,.895]),rod("rail "+k,[m*.345,-.66,1.80],[m*.345,.12,1.46],.019,"chrome"),rod("rail post "+k,[m*.345,.12,1.46],[m*.345,.34,-.10],.019,"chrome"))]+[box("front cover",[.64,.53,1.25],[0,-.825,.455],0),box("rear cover",[.64,.74,.23],[0,.37,-.055],0),box("screen",[.70,.07,.34],[0,-.66,1.90],-15,"iron")])
    # ==== battle ropes: one hand up while the other goes down; a wave runs along each rope to the anchor
    RL=2.35; RP=26; RK=.80; BR=root(0,.927,22)
    def ropes(u):
        AT["w"]=u; o=dict(root=BR,lean=22,foot=[.205,-.075,.074,0,0,9,0],knee=[.22,-1,0],pole=[.6,.5,-.9],square=True,bones={**NECK,"neck01":[-5,0,0],"head":[-6,0,0]})
        for s,m in(("L",1),("R",-1)): w=.5+.5*sin(T2*u)*m; a=-2+26*w; e=30+48*w; c=rad(a+e); o.update({"upper"+s:[.12,-sin(rad(a)),-cos(rad(a))],"fore"+s:[-.06,-sin(c),-cos(c)],"handle"+s:[0,-cos(c),sin(c)]})
        return o
    def waves(q,I):
        u=AT["w"]; o={}
        for s,m in(("L",1),("R",-1)):
            h=np.array(q["hand."+s][:3])*[m,1,1]; d=un(np.array(q["hand."+s][3:6])*[m,1,1]); o["h"+s]=(h-d*.055).tolist(); A=h+d*.075; o[s+"0"]=A.tolist(); zm=.93
            for i in range(1,RP+1):
                x=i/RP; e=sm(0,.16,x); y=A[1]+(-RL-A[1])*x; base=.045+(zm-.045)*(1-x)**2.6; amp=.155*(1-x)**.75; ph=T2*(u-1.9*x)+(0 if m>0 else math.pi); z=base+amp*sin(ph)*sm(0,.10,x)*sm(1.0,.93,x) if False else base+amp*sin(ph)*e*(1-sm(.94,1,x)); z=z+(A[2]-.045-(zm-.045))*(1-e)*1.0; o[f"{s}{i}"]=[float(A[0]*(1-x)+m*.05*x),float(y),float(max(.021,z))]
        return o
    cyc("battle_ropes","Battle Ropes","front_delts forearms abs",62,8,RK,ropes,turns=2,env={"FA_FRONT":"1","FA_FORE":"1"},track=waves,machine=[p for s in "LR" for p in([rod("grip "+s,P("h"+s),P(s+"0"),.0205,"pad",hold=True)]+[rod(f"rope {s}{i}",P(f"{s}{i}"),P(f"{s}{i+1}"),.019,"iron",check=False) for i in range(RP)])]+[box("anchor",[.26,.20,.10],[0,-RL-.05,.05]),rod("anchor ring",[-.10,-RL,.05],[.10,-RL,.05],.028,"chrome")])
    # ==== ball slam: chest, overhead on the toes, down hard, squat to pick it up
    MB=.120; TM=4.0
    def tab(K,per=True):
        x=[k for k,*_ in K]; y=[np.array(v,float) for _,v in K]; return spline(x,y,np.zeros_like(y[0]),np.zeros_like(y[0]))
    #            time   hip y   hip z  lean  heel  | hand y  hand z  (middle of the ball while it is held)
    SL=[(0.,  [ .012,  .985,   2,    0,   -.300, 1.300]),(.30,[.012,.975,3,0,-.285,1.33]),(.72,[-.010,1.000,1,10,-.330,1.80]),(1.12,[-.040,1.058,-3,28,-.045,2.151]),(1.34,[-.030,1.045,2,24,-.165,2.090]),(1.56,[.070,.930,22,4,-.560,1.42]),(1.74,[.190,.760,41,0,-.510,.72]),(2.0,[.215,.725,43,0,-.440,.55]),(2.30,[.240,.600,52,0,-.430,.370]),(2.62,[.250,.480,60,0,-.420,.170]),(2.85,[.250,.480,60,0,-.420,.170]),(3.25,[.190,.690,42,0,-.360,.56]),(3.70,[.030,.950,9,0,-.305,1.16]),(TM,[.012,.985,2,0,-.300,1.300])]
    SLT=tab(SL); T_REL=1.70; T_HIT=1.86; T_UP=2.85
    def slam(u):
        t=u*TM; hy,hz,l,he,by,bz=SLT(t); AT["t"]=t; y,z=ankle(-.158,he); hold=t<=T_REL or t>=2.62; xo=MB+.004 if hold else MB+.004+.05*min(1,(t-T_REL)/.12)*(1-sm(2.40,2.62,t)); c=np.array([0,by,bz]); up=np.array(SLT(min(TM,t+.01))[4:6])-np.array(SLT(max(0,t-.01))[4:6])
        S_=shs(hy,hz,l); v=np.array([by,bz])-S_; D=min(.63,float(np.linalg.norm(v))); d=un(v); q_=np.array([-d[1],d[0]]) if True else 0; e_c=min(1,max(-1,(.0784+.1296-D*D)/(2*.28*.36)*-1)); be=math.asin(min(1,.28*math.sqrt(max(0,1-e_c*e_c))/D)); q_=np.array([-d[1],d[0]]); d2=d*cos(be)-q_*sin(be); c_,s_=cos(rad(l)),sin(rad(l)); pf,pu=-(q_[0]*c_)-(q_[1]*s_),-q_[0]*s_+q_[1]*c_; return dict(root=root(float(hy),float(hz),float(l)),lean=float(l),foot=[.205,y,z,he,0,18,-he],knee=[.52,-1,0],flat=dict(at="room",p=[xo,float(by),float(bz)],n=[-1,0,0],f=[-.05,float(d2[0]),float(d2[1])]),pole=[.40,float(pf),float(pu)],bones={**NECK,"spine03":[-3*sm(.7,1.1,t)*(1-sm(1.3,1.6,t)),0,0],"clavicle.L":[0,0,14*sm(.6,1.1,t)*(1-sm(1.3,1.6,t))],"neck01":[-.16*max(0,l),0,0],"head":[-.18*max(0,l),0,0]})
    def ballt(q,I):
        t=AT["t"]; r0=SLT(T_REL)[4:6]; b=np.array(SLT(t)[4:6]); f=np.array([-.420,MB])
        if T_REL<t<T_HIT: w=(t-T_REL)/(T_HIT-T_REL); b=np.array(r0)*(1-w)+f*w
        elif T_HIT<=t<2.62: b=f
        return {"o":[0,float(b[0]),max(MB,float(b[1]))]}
    CH["medicine_ball_slam"]=dict(name="Medicine Ball Slam",primary=[],secondary=["lats","abs","front_delts"],yaw=78,pitch=6,keys=[[0,"start"],[1.12,"top","linear"],[2.0,"slam","linear"],[2.62,"pick","linear"],[TM,"end","linear"]],path=["start","end"],poses={},fn=slam,knots=161,at={"start":0,"top":1.12/TM,"slam":2.0/TM,"pick":2.62/TM,"end":1},effort={"start":.3,"top":1,"slam":1,"pick":.3,"end":.3},env={"FA_LATS":"1","FA_FRONT":"1"},us=[0,.18,.28,.335,.39,.435,.5,.655,.8,.92],place="free",hand="flat",track=ballt,machine=[dict(name="ball",shape="ball",size=[MB],at=P("o"),mat="iron",check=False)])
    # ==== band above the knees: step out, let the other foot follow slowly, and back
    WN,WW=.165,.305   # half of the narrow and of the wide stand
    def bandw(u):   # .0-.5 to the left, .5-1 back to the right
        v=2*u if u<.5 else 2*u-1; g=sm(.02,.40,v); h=sm(.50,.94,v); m=1 if u<.5 else -1; D=2*(WW-WN); a,b=(-D/2+D*g,-D/2+D*h); lift=lambda x:.035*max(0,4*x*(1-x))**1.5
        lead,foll=(m*(WN)+m*a,-m*(WN)+m*b); X={"lead":lead,"foll":foll}; L_,R_=(lead,foll) if m>0 else (foll,lead); zl,zf=lift(g),lift(h); ZL_,ZR_=(zl,zf) if m>0 else (zf,zl); hx=(L_+R_)/2*1.0+m*.02*sin(math.pi*v)*0; wid=(L_-R_)/2; HB_=.915-.015*(wid-WN)/(WW-WN)
        r_=root(.115,HB_,22); return dict(root=[hx,r_[1],r_[2]],lean=22,footL=[L_,0,.074+ZL_,0,0,3,0],footR=[R_,0,.074+ZR_,0,0,-3,0],kneeL=[.16,-1,0],kneeR=[-.16,-1,0],hold=[.036,.215,-.10],handle_t=[-.5,0,.86],pole=[.8,-.3,-.6],square=True,bones={**NECK,"neck01":[-5,0,0],"head":[-6,0,0]})
    BN=7
    def bandt(q,I):
        o={}
        for lv,up in enumerate((.075,.095,.115,.135)):
            ring=[]
            for s,m in(("L",1),("R",-1)):
                k,h=(np.asarray(I[s][n],float) for n in("knee","hip")); d=un(h-k); c=k+d*up; x=un(np.array([m,0,0])-d*(m*d[0])); y=un(np.cross(d,x))*(1 if np.cross(d,x)[1]<0 else -1); r=.071+.045*(up-.075); ring.append([(c+x*r*sin(math.pi*j/(BN-1))+y*(r*cos(math.pi*j/(BN-1))+.020*max(0,cos(math.pi*j/(BN-1))))).tolist() for j in range(BN)])
            for s,rr in zip("LR",ring):
                for j,p in enumerate(rr): o[f"{s}{lv}{j}"]=p
        return o
    CH["banded_lateral_walk"]=dict(name="Banded Lateral Walk",primary=["abductors"],secondary=["glutes"],yaw=34,pitch=6,keys=[[0,"start"],[1.0,"wide","linear"],[2.4,"other","linear"],[3.4,"wide 2","linear"],[4.8,"end","linear"]],path=["start","end"],poses={},fn=bandw,knots=121,at={"start":0,"wide":.21,"other":.5,"wide 2":.71,"end":1},effort={"start":.7,"wide":1,"other":.7,"wide 2":1,"end":.7},env=LEG,us=[0,.1,.21,.36,.5],place="free",hand="bar",track=bandt,machine=[rod(f"band {s}{lv}{j}",P(f"{s}{lv}{j}"),P(f"{s}{lv}{j+1}"),.0112,"iron",check=False) for s in "LR" for lv in range(4) for j in range(BN-1)]+[rod(f"band {n}{lv}",P(f"L{lv}{j}"),P(f"R{lv}{j}"),.0112,"iron",check=False) for lv in range(4) for n,j in(("front",0),("back",BN-1))])
