"""free_walk.py: clips that travel (walking lunge, farmer's walk) and the kneeling cable crunch, for free.py (28 Dec 2026). Numbers from the expert cards (REVIEW-2026-12-27/experts/new.md).
A walk is worked out in the room (the planted foot stands still there) and drawn with the hips in the middle: the picture travels along, the lines on the floor show the way. y - = to the front."""
import numpy as np, math, json, os
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v); AT={"s":0.}
def sm(a,b,v): x=min(1,max(0,(v-a)/(b-a))); return x*x*x*(x*(6*x-15)+10)
def bump(a,b,v): x=min(1,max(0,(v-a)/(b-a))); return (4*x*(1-x))**2
def ankle(ball,pitch):
    """ankle (y, z) of a foot that turns round its ball (pitch +, heel up) or its heel (pitch -, toes up); ball = y of the ball on the floor"""
    a=rad(max(0,pitch)); y,z=ball+.158*math.cos(a)-.0456*math.sin(a),.030+.158*math.sin(a)+.0456*math.cos(a); t=rad(max(0,-pitch)); return y,z-.0016+.055*math.sin(t)
def floor(n,d,w=.42,half=1.05):
    """lines across the way, d apart; they get short at both ends, so none of them jumps in or out"""
    t={}
    for i in range(n):
        y=(i*d-AT["s"]+half)%(n*d)-half; e=.0002+w*sm(0,.30,half-abs(y)) if abs(y)<half else .0002; y=min(half,y); t[f"a{i}"]=[e,float(y),-.004]; t[f"b{i}"]=[-e,float(y),-.004]
    return t
LINES=lambda n:[dict(name=f"line {i}",shape="rod",size=[.006],a={"track":f"a{i}"},b={"track":f"b{i}"},mat="frame",check=False) for i in range(n)]
flip=lambda p:{**p,**{a+"L":[-p[a+"R"][0],*p[a+"R"][1:4],-p[a+"R"][4],-p[a+"R"][5],p[a+"R"][6]] if a=="foot" else [-p[a+"R"][0],*p[a+"R"][1:]] for a in("foot","knee")},**{a+"R":[-p[a+"L"][0],*p[a+"L"][1:4],-p[a+"L"][4],-p[a+"L"][5],p[a+"L"][6]] if a=="foot" else [-p[a+"L"][0],*p[a+"L"][1:]] for a in("foot","knee")}}
HANG=dict(upper=[.16,.0,-1],fore=[.03,-.05,-1],handle=[0,-1,0],pole=[.4,-.9,0],square=True,reach=-.0155)
def add(CH,C_,LEG,NECK):
    L=.96; X=.105
    def step(v):   # one step with the left foot in front, v 0 -> 1, in the room
        s=-L*(.5*sm(.04,.50,v)+.5*sm(.52,.97,v)); B=sm(.06,.50,v)*(1-sm(.54,.93,v)); hf=-L*sm(.03,.40,v); pf=16*bump(.02,.22,v)-9*bump(.24,.46,v); zf=ankle(0,pf)[1]+.09*bump(.04,.40,v)
        pr=54*sm(.14,.46,v)*(1-sm(.66,.95,v))+8*bump(.54,.74,v); g=sm(.60,.96,v); y0,z0=ankle(-.158,pr); yr=y0*(1-g)-L*g; zr=z0*(1-g)+.074*g+.12*bump(.60,.96,v)
        return s,dict(root=[0,0,.976-.426*B],lean=1+5*B,footL=[X,hf-s,zf,pf,0,4,-pf*.4],footR=[-X,yr-s,zr,pr,0,-3,-pr*(1-g)],kneeL=[.05,-1,.2*B],kneeR=[-.05,-1,-.6*B],**HANG,bones=NECK)
    def lunge(u):
        k,v=(0,2*u) if u<=.5 else (1,2*u-1); s,p=step(v); AT["s"]=k*-L+s; return flip(p) if k else p
    CH["walking_lunge"]=dict(name="Walking Lunge",primary=["quads"],secondary=["glutes","hamstrings"],yaw=65,pitch=8,keys=[[0,"start"],[1.65,"low L","linear"],[3.2,"mid","linear"],[3.4,"mid"],[5.05,"low R","linear"],[6.6,"end","linear"],[6.8,"end"]],path=["start","end"],poses={},fn=lunge,knots=97,at={"start":0,"low L":.25,"mid":.5,"low R":.75,"end":1},env={**LEG,"FA_HAM":"1"},props={"db_L":{"type":"dumbbell","lead":True},"db_R":{"type":"dumbbell","lead":True}},track=lambda q,I:floor(6,L/2),machine=LINES(6),draw="db",us=[.12,.25,.38],place="free",hand="bar")
    ST=.46
    def leg(f,x,side):   # f 0 = this heel touches the floor, .60 = the ball leaves it, 1 = the heel touches again; place against the hips
        G=2*ST; q0=-.30
        if f<.60: pt=-12*(1-sm(0,.12,f))+42*sm(.30,.60,f); y,z=ankle(q0+G*f-.158,pt); return [x,y,z,pt,0,side*4,-max(0,pt)]
        g=(f-.60)/.40; w=sm(0,1,g); a=ankle(q0+G*.60-.158,42); b=ankle(q0+G-.158-G,-12); pt=42*(1-sm(0,.85,g))-12*sm(.35,1,g); return [x,a[0]+G*.40*g-(a[0]+G*.40-b[0])*w,a[1]*(1-w)+b[1]*w+.045*bump(0,1,g),pt,0,side*4,-42*(1-w)]
    def walk(u):
        AT["s"]=-2*ST*u; fL,fR=u%1.,(u+.5)%1.; return dict(root=[0,0,.9545+.0085*math.cos(4*math.pi*(u-.31))],lean=2,footL=leg(fL,.065,1),footR=leg(fR,-.065,-1),kneeL=[.03,-1,0],kneeR=[-.03,-1,0],**HANG,bones=NECK)
    CH["farmers_walk"]=dict(name="Farmer's Walk",primary=["forearms","traps"],secondary=["abs","glutes"],yaw=122,pitch=12,keys=[[0,"start"],[.67,"other","linear"],[1.34,"end","linear"]],path=["start","end"],poses={},fn=walk,knots=97,at={"start":0,"mid":.31,"other":.5,"end":1},env={"FA_FORE":"1","FA_TRAPS":"1"},props={"db_L":{"type":"dumbbell","lead":True},"db_R":{"type":"dumbbell","lead":True}},track=lambda q,I:floor(6,ST),machine=LINES(6),draw="db",us=[0,.15,.31],place="free",hand="bar")
    # ---- kneeling cable crunch: the hips stay, the back rolls up; the cable runs over a wheel to the weights
    PU=np.array([0,-.72,2.08])
    def cable(q,I):
        l,r=(np.array(q["hand."+s][:3])*[m_,1,1] for s,m_ in(("L",1),("R",-1))); m=(l+r)/2; k=m+un(PU-m)*KN; dl,dr=(un(q["hand."+s][3:6])*[m_,1,1] for s,m_ in(("L",1),("R",-1))); dl,dr=-dl,-dr; up=float(np.linalg.norm(PU-k))-CRL; return {"k":k.tolist(),"l":l.tolist(),"r":r.tolist(),"le":(l-dl*.085).tolist(),"re":(r-dr*.085).tolist(),"lt":(l+dl*.05).tolist(),"rt":(r+dr*.05).tolist(),"w":[0,-1.0,.46+up]}
    KN,HXC,HTC,PXC=json.loads(os.environ.get("CCK","[0.38,0.143,[0,-1,-0.6],0.5]")); CRL=.921; T=lambda n,*o:{"track":n,**({"off":list(o)} if o else {})}; R=lambda n,a,b,r,m,**k:dict(name=n,shape="rod",size=[r],a=a,b=b,mat=m,**k); Bx=lambda n,s,a,m="frame":dict(name=n,shape="box",size=s,at=a,mat=m)
    CH["cable_crunch"]=C_("Cable Crunch","abs","",62,8,[[0,"start"],[1.3,"end"],[2.0,"end"],[3.9,"start"],[4.1,"start"]],["start","end"],{"start":dict(root=[0,.13,.52],lean=17,leg=dict(flex=34,out=1,knee=107,ankle=60),vars={"root.1":.13,"root.2":.52,"leg.knee":107},goal=[["knee.L",1,0],["knee.L",2,.06],["ankle.L",2,.075]],hold=[HXC,.12,.19],handle_t=HTC,pole=[PXC,1,-.6]),"end":dict(base="start",lean=26,leg=dict(flex=43,out=1,knee=107,ankle=60),bones={"spine05":[14,0,0],"spine04":[15,0,0],"spine03":[14,0,0],"spine02":[12,0,0],"neck01":[9,0,0],"head":[7,0,0]})},track=cable,each=True,place="free",hand="bar",
        machine=[Bx("column",[.09,.09,2.16],[0,-.86,1.08]),Bx("base",[.60,.60,.05],[0,-.92,.025]),Bx("arm",[.05,.12,.05],[0,-.78,2.08]),R("wheel",[-.016,-.735,2.075],[.016,-.735,2.075],.045,"chrome"),Bx("top",[.30,.22,.05],[0,-.95,2.16]),R("guide L",[.08,-1.0,.05],[.08,-1.0,2.15],.010,"chrome"),R("guide R",[-.08,-1.0,.05],[-.08,-1.0,2.15],.010,"chrome"),Bx("weights",[.26,.13,.30],[0,-1.0,.20],"iron"),Bx("weights up",[.26,.13,.18],T("w"),"iron"),R("cable back",[0,-1.0,2.12],T("w",0,0,.09),.006,"iron"),
            R("cable",PU.tolist(),T("k"),.006,"iron")]+[R("rope "+a,T("k"),T(b+"t"),.012,"iron",hold=True,head=True) for a,b in(("L","l"),("R","r"))]+[R("rope end "+a,T(b+"t"),T(b+"e"),.014,"iron",hold=True) for a,b in(("L","l"),("R","r"))]+[R("knob "+a,T(b+"e"),T(b+"e",0,0,-.03),.022,"iron",hold=True) for a,b in(("L","l"),("R","r"))])
