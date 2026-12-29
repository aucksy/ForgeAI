"""free_machines.py: the clips on machines for free.py (27 Dec 2026). Numbers from the expert cards (REVIEW-2026-12-27/experts/new.md). Every lever turns round ONE axle: the way of the hands or the roller is a circle round it, worked out here.
pole = [out, forward, up] of the trunk (measured). Room: the athlete looks to -y, +y is behind, z up. box(name, size, at, rx): rx turns the box round x (90 - a = a back pad that leans back a degrees)."""
import numpy as np, math
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def box(n,size,at,rx=0,mat="frame",**k): return dict(name=n,shape="box",size=[round(float(x),4) for x in size],at=at if isinstance(at,dict) else [round(float(x),4) for x in at],rot=[rx,0,0],mat=mat,**k)
def rod(n,a,b,r,mat="frame",**k): return dict(name=n,shape="rod",size=[r],a=a,b=b,mat=mat,**k)
P=lambda n,*o:{"track":n,**({"off":list(o)} if o else {})}
def two(f): return [f("L",1),f("R",-1)]
def circle(p,q,t):
    """the axle (y, z): as far from p as from q, t = metres off the middle, to the left of the way p -> q"""
    p,q=np.array(p,float),np.array(q,float); d=un(q-p); return (p+q)/2+t*np.array([-d[1],d[0]])
def on_circle(p,q,t,u):
    c=circle(p,q,t); a,b=(math.atan2(*(np.array(x)-c)[::-1]) for x in(p,q)); b=a+(b-a+math.pi)%(2*math.pi)-math.pi; r=float(np.linalg.norm(np.array(p)-c)); w=a+(b-a)*u; return [float(c[0]+r*math.cos(w)),float(c[1]+r*math.sin(w))]
SEATED=dict(foot=[.19,-.43,.074,0,0,8,0],knee=[.12,-1,.2])
def seat(top,y=-.12,l=.42): return [box("seat",[.38,l,.08],[0,y,top-.04],0,"pad"),box("seat post",[.09,.09,top-.08],[0,y,(top-.08)/2]),box("foot bar",[.5,.08,.05],[0,y-.12,.025])]
def back(a,root,l=.86,off=.070,at=.42,w=.30):
    """back pad for a trunk that leans back a degrees; off = from the line of the trunk to the middle of the pad"""
    d=np.array([0,math.sin(rad(a)),math.cos(rad(a))]); n=np.array([0,-d[2],d[1]]); return box("back pad",[w,l,.07],np.array(root)+d*at-n*off,90-a,"pad")
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]
    # ---- press machines: one lever a side, hands on a circle
    def press(key,name,pri,sec,yaw,pitch,z,a,h0,h1,x0,x1,t,handle,pole,keys,lx,grip,**k):
        root=[0,0,z+.095]; ax=circle(h0,h1,t); J=[0,.25,.5,.75,1]
        ps={f"p{i}":dict(root=root,lean=-a,**SEATED,hand=[x0+(x1-x0)*u,*on_circle(h0,h1,t,u)],handle=handle,pole=pole,square=True) for i,u in enumerate(J)}
        def tr(q,I): h=np.array(q["hand.L"][:3]); return {"g":h.tolist(),"e":[lx,float(h[1]+grip[1]),float(h[2]+grip[2])]}
        g=np.array(grip,float); M=seat(z)+[back(a,root)]
        for s,m in(("L",1),("R",-1)):
            Q=lambda n,*o:P(n+("" if m>0 else "R"),*o)
            M+=[rod("lever "+s,[m*lx,*ax.round(4).tolist()],Q("e"),.022)]+([rod("handle "+s,Q("g",*(-g*.6*[m,1,1])),Q("e"),.0155,"chrome",hold=True)] if abs(g[1])<1e-6 else [rod("handle "+s,Q("g",0,-g[1],0),Q("g",0,g[1],0),.0155,"chrome",hold=True),rod("link "+s,Q("g",0,g[1],0),Q("e"),.0155,"chrome",hold=True)])
        def both(q,I): d=tr(q,I); return {**d,**{n+"R":[-v[0],*v[1:]] for n,v in d.items()}}
        CH[key]=C_(name,pri,sec,yaw,pitch,[[t_,{"start":"p0","end":"p4"}[n]] for t_,n in keys],[f"p{i}" for i in range(5)],ps,at={"p0":0,"p4":1},track=both,machine=M+[rod("axle",[-lx-.03,*ax.round(4).tolist()],[lx+.03,*ax.round(4).tolist()],.02,"chrome")]+k.pop("frame")(ax),place="free",hand="bar",**k)
    press("machine_chest_press","Machine Chest Press","chest","triceps front_delts",40,14,.47,8,(-.30,.90),(-.6435,.955),.285,.245,-.85,[-1,0,0],[.8,-.3,-.6],U(1.3,.2,2.2,.2),.44,(.155,0,0),env={"FA_TRI":"1","FA_FRONT":"1"},
        frame=lambda ax:[box("top beam",[.08,.42-ax[0],.07],[0,(.42+ax[0])/2,ax[1]]),box("rear post",[.09,.09,ax[1]+.03],[0,.40,(ax[1]+.03)/2]),box("rear foot",[.7,.09,.05],[0,.40,.025]),box("floor beam",[.08,.75,.05],[0,.02,.025])])
    press("machine_shoulder_press","Machine Shoulder Press","front_delts","side_delts triceps",38,10,.47,8,(-.215,1.315),(-.075,1.703),.365,.252,-.62,[0,1,0],[.40,0,-1],U(1.0,.2,2.0,.2),.40,(0,.09,0),armroll=.9,env={"FA_CAP":"1","FA_TRI":"0"},
        frame=lambda ax:[box("rear post",[.09,.09,ax[1]+.05],[0,ax[0]+.02,(ax[1]+.05)/2]),box("rear foot",[.7,.09,.05],[0,ax[0]+.02,.025]),box("floor beam",[.08,ax[0]+.35,.05],[0,(ax[0]-.35)/2,.025])])
    # ---- pec deck: upright axles over the shoulders
    def deck(key,name,pri,sec,yaw,pitch,lean,f0,f1,b0,b1,p0,p1,up,pad,keys,y0=0,**k):
        z=.47; root=[0,0,z+.095]; top=1.60; ax=[.185,y0]
        mk=lambda f,b,p:dict(root=root,lean=lean,**{**SEATED,**k.get("legs",{})},arm=dict(up=up,fwd=f,bend=b),handle=[0,0,1],pole=p)
        def tr(q,I):
            o={}
            for s,m in(("L",1),("R",-1)):
                h=np.array(q["hand."+s][:3])*[m,1,1]; o.update({"g"+s:h.tolist(),"t"+s:[float(h[0]),float(h[1]),top]})
            return o
        M=seat(z)+pad(root)+[box("top beam",[.46,.08,.07],[0,ax[1],top+.09]),box("rear beam",[.08,.42,.07],[0,k.get("rear",.40)/2+ax[1]/2,top+.09]),box("rear post",[.09,.09,top+.12],[0,k.get("rear",.40),(top+.12)/2]),box("rear foot",[k.get("wide",.7),.09,.05],[0,k.get("rear",.40),.025]),box("floor beam",[.08,.75,.05],[0,(k.get("rear",.40)-.35)/2,.025])]
        for s,m in(("L",1),("R",-1)): M+=[rod("axle "+s,[m*ax[0],ax[1],top-.03],[m*ax[0],ax[1],top+.06],.03,"chrome"),rod("arm "+s,[m*ax[0],ax[1],top],P("t"+s),.022),rod("down bar "+s,P("t"+s,0,0,.02),P("g"+s,0,0,.09),.018),rod("handle "+s,P("g"+s,0,0,.09),P("g"+s,0,0,-.09),.0155,"chrome",hold=True)]
        CH[key]=C_(name,pri,sec,yaw,pitch,keys,SE,{"start":mk(f0,b0,p0),"end":mk(f1,b1,p1)},track=tr,machine=M,place="free",hand="bar",**{n:v for n,v in k.items() if n not in("legs","rear","wide")})
    deck("pec_deck_fly","Pec Deck Fly","chest","front_delts",35,16,-4,3,101,30,12,[.1,-1,-.35],[1,0,-.35],84,lambda r:[back(4,r)],U(1.1,.4,2.0,.2),env={"FA_FRONT":"1"})
    deck("reverse_pec_deck","Reverse Pec Deck","rear_delts","upper_back",150,14,3,93,2,10,12,[1,0,-.35],[.1,-1,-.35],87,lambda r:[box("chest pad",[.28,.46,.07],[0,-.272,.92],87,"pad"),box("pad post",[.07,.07,.80],[0,-.335,.40])],U(1.0,.3,2.0,.2),rear=-.44,wide=.36,legs=dict(foot=[.30,-.36,.074,0,0,22,0],knee=[.55,-1,.2]),env={"FA_TRAPS":"1"})
    # ---- leg curls: the roller goes round the knee, the lever's axle is level with the knee joint
    def roll(q,I,far=.06,off=.100):
        k,a=(np.asarray(I["L"][n],float) for n in("knee","ankle")); d=un((a-k)*[0,1,1]); n=np.array([0,-d[2],d[1]]); r=a-d*far+n*off; o={}
        for s,m in(("L",1),("R",-1)): o.update({"r"+s:[m*.20,*r[1:].tolist()],"o"+s:[m*.30,*r[1:].tolist()],"x"+s:[m*.30,*k[1:].tolist()],"c"+s:[m*.30,*(k[1:]-d[1:]*.16).tolist()]})
        return o
    ROLL=[rod("roller",P("rL"),P("rR"),.055,"pad"),rod("roller axle",P("oL"),P("oR"),.012,"chrome")]+[rod("lever "+s,P("x"+s),P("o"+s),.02) for s in "LR"]+[rod("lever head "+s,P("x"+s,-.02*m,0,0),P("x"+s,.03*m,0,0),.045,"chrome") for s,m in(("L",1),("R",-1))]
    lk=dict(flex=-3,out=1,knee=3,ankle=2)
    CH["lying_leg_curl"]=C_("Lying Leg Curl","hamstrings","calves",75,12,U(1.1,.3,2.0,.2),SE,{"start":dict(lean=88,on=["trunk"],height=.665,leg=lk,hand=[.25,-.62,.36],handle=[0,-1,0],pole=[1,0,.2],bones={"neck01":[-8,0,0],"head":[-10,0,0]}),"end":dict(base="start",leg=dict(flex=-3,out=1,knee=122,ankle=2))},env={"FA_LEG":"1","FA_HAM":"1","FA_CALF":"1","FA_HEM":".15"},track=roll,place="lie",hand="bar",
        machine=ROLL+[box("pad",[.42,.92,.08],[0,-.03,.62],0,"pad"),box("rail",[.10,1.05,.07],[0,-.03,.545]),box("post front",[.08,.08,.51],[0,-.42,.255]),box("post rear",[.08,.08,.51],[0,.36,.255]),box("foot front",[.62,.08,.05],[0,-.42,.025]),box("foot rear",[.62,.08,.05],[0,.36,.025])]+two(lambda s,m:box("side "+s,[.05,.10,.10],[m*.30,.47,.60]))+[box("cross",[.60,.05,.05],[0,.45,.545]),rod("handle bar",[-.33,-.62,.30],[.33,-.62,.30],.0155,"chrome",hold=True,off=1)][:1]+two(lambda s,m:rod("handle "+s,[m*.25,-.72,.36],[m*.25,-.50,.36],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,[m*.25,-.50,.36],[m*.05,-.42,.46],.0155)))
    rs=[0,0,.703]; CH["seated_leg_curl"]=C_("Seated Leg Curl","hamstrings","calves",70,10,U(1.1,.3,2.0,.2),SE,{"start":dict(root=rs,lean=-12,leg=dict(flex=78,out=2,knee=7,ankle=0),hand=[.26,-.27,.87],handle=[0,-.9,.436],pole=[.9,-.5,-.3]),"end":dict(base="start",leg=dict(flex=78,out=2,knee=107,ankle=0))},env={"FA_LEG":"1","FA_HAM":"1","FA_CALF":"1","FA_HEM":".15"},track=roll,place="free",hand="bar",
        machine=ROLL+[box("seat",[.42,.46,.08],[0,-.13,.602],0,"pad"),back(12,rs),box("thigh pad",[.42,.12,.09],[0,-.36,.856],0,"pad"),box("seat post",[.09,.09,.56],[0,-.10,.28]),box("rear post",[.09,.09,.62],[0,.24,.31]),box("rear beam",[.08,.35,.06],[0,.08,.53]),box("floor beam",[.08,.80,.05],[0,-.05,.025]),box("rear foot",[.62,.09,.05],[0,.24,.025]),box("front foot",[.62,.09,.05],[0,-.10,.025])]+two(lambda s,m:box("side "+s,[.04,.42,.06],[m*.30,-.27,.63]))+[box("cross",[.60,.05,.05],[0,-.08,.535])]+two(lambda s,m:rod("handle "+s,[m*.26,-.36,.9136],[m*.26,-.18,.8264],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle leg "+s,[m*.26,-.36,.9136],[m*.26,-.36,.63],.0155)))
    # ---- hack squat: the carriage slides on straight rails at 45 degrees, nothing turns
    d=np.array([0,.7071,.7071]); n=np.array([0,-.7071,.7071]); A=np.array([.215,-.55,.30]); m_=np.array([0,.5,.866]); fr=np.array([0,-.866,.5]); g=.9187
    hip0=np.array([0,A[1]+math.sqrt(g*g-(A[0]-.10)**2)*math.sin(rad(56)),A[2]+math.sqrt(g*g-(A[0]-.10)**2)*math.cos(rad(56))]); hip1=hip0-d*.40; r_=lambda h:[0,float(h[1]),float(h[2]-.012)]
    tk=lambda q,I:{"c":[float(x) for x in q["root"][:3]]}; on=lambda s_,o_,x=0:P("c",x,*(d*s_+n*o_)[1:].round(4).tolist())
    CH["hack_squat"]=C_("Hack Squat","quads","glutes adductors",70,8,U(1.8,.3,1.1,.2),SE,{"start":dict(root=r_(hip0),lean=-45,foot=[*A.tolist(),-30,0,12,0],knee=[.15,-1,.6],hold=[.27,.30,.06],handle_t=[0,-.9,.4],pole=[.6,-.3,-1],bones={"neck01":[3,0,0],"head":[4,0,0]}),"end":dict(base="start",root=r_(hip1))},env=LEG,track=tk,place="free",hand="bar",
        machine=[box("back pad",[.34,.92,.07],on(.36,-.070),45,"pad"),box("carriage",[.30,.98,.05],on(.36,-.133),45),box("platform",[.62,.48,.04],A-m_*.0966+fr*.08-[A[0],0,0],-30,"iron"),box("platform post",[.09,.09,.20],[0,-.62,.10]),box("floor beam",[.09,1.75,.05],[0,.14,.025]),box("rear foot",[.75,.09,.05],[0,.98,.025]),box("front foot",[.62,.09,.05],[0,-.62,.025]),box("rear post",[.09,.09,1.15],[0,.98,.575])]
          +two(lambda s,m:box("shoulder pad "+s,[.10,.13,.17],on(.640,.0,m*.175),45,"pad"))+two(lambda s,m:rod("shoulder arm "+s,on(.62,.0,m*.17),on(.62,-.12,m*.17),.02))+two(lambda s,m:rod("handle "+s,on(.55,.18,m*.27),on(.55,.42,m*.27),.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,on(.62,.03,m*.20),on(.55,.18,m*.27),.0155))
          +two(lambda s,m:rod("rail "+s,(hip0+d*.72-n*.183+[m*.12,0,0]).round(4).tolist(),(hip1-d*.36-n*.183+[m*.12,0,0]).round(4).tolist(),.02,"chrome")))
    # ---- calf raises: the foot turns round its ball on the step
    def heel(pitch,yaw=0,x=.11,top=.13,y=0.):
        """ankle place and turn of a foot whose ball stays on the step's edge; pitch - = heel low"""
        a=rad(pitch); B=np.array([0,y-.158,top+.030-.0008]); an=np.array([0,.158*math.cos(a)-.0456*math.sin(a),.158*math.sin(a)+.0456*math.cos(a)]); c,s=math.cos(rad(yaw)),math.sin(rad(yaw)); v=B-[0,-.158,0]+np.array([-an[1]*s+.158*s,an[1]*c-.158*c,0])+[0,0,an[2]]
        return [x+float(v[0]),float(v[1]),float(v[2]),pitch,0,yaw,-pitch]
    pit=lambda u:-17+54*u; Lg=lambda k:math.sqrt(.4705**2+.4486**2+2*.4705*.4486*math.cos(rad(k)))
    def stand(f,hy,x,k=3): return f[2]+math.sqrt(Lg(k)**2-(hy-f[1])**2-(f[0]-x)**2)-.012
    STEP=lambda w,top:box("step",[w,.30,top],[0,-.158+.012-.15,top/2])
    def sc(u):
        f=heel(pit(u),4); y=-.070; return dict(root=[0,y,stand(f,y,.10)],lean=0,foot=f,knee=[.06,-1,0],hold=[.20,.24,-.02],handle_t=[-1,0,0],pole=[.7,0,-1],bones=NECK)
    CH["standing_calf_raise"]=dict(name="Standing Calf Raise",primary=["calves"],secondary=[],yaw=130,pitch=8,keys=U(1.0,.8,2.0,.5),path=SE,poses={},fn=sc,env={"FA_CALF":"1","FA_HEM":"0.15"},track=lambda q,I:(lambda z,y:{"p":[0,y,z],**{"e"+s:[m*.17,y+.62,1.25] for s,m in(("L",1),("R",-1))}})(float(q["root"][2]),float(q["root"][1])),place="free",hand="bar",
        machine=[STEP(.56,.13),box("base",[.60,.95,.05],[0,.25,.025]),box("rear post",[.10,.10,1.55],[0,.62,.775])]+two(lambda s,m:box("shoulder pad "+s,[.10,.20,.07],P("p",m*.155,.0,.594),0,"pad"))+two(lambda s,m:rod("pad arm "+s,P("p",m*.155,.08,.60),[m*.155,.62,1.42],.022))+[rod("axle",[-.19,.62,1.42],[.19,.62,1.42],.02,"chrome")]+two(lambda s,m:rod("handle "+s,P("p",m*.13,-.24,.49),P("p",m*.27,-.24,.49),.0155,"chrome",hold=True))+two(lambda s,m:rod("handle arm "+s,P("p",m*.27,-.24,.49),P("p",m*.20,-.06,.60),.0155)))
    def one(u):
        f=heel(pit(u),4,.055); y=-.070; r=[-.045,y,stand(f,y,.055)]; return dict(root=r,lean=0,footL=f,kneeL=[.02,-1,0],legR=dict(flex=-4,out=0,knee=75,ankle=20),armL=dict(up=8,fwd=20,bend=5),handleL=[0,-1,0],poleL=[.4,-.9,0],handR=[.36,-.42,1.17+.0*u],handleR=[0,-1,0],poleR=[1,-.5,-.2],square=True,bones=NECK)
    CH["single_leg_calf_raise"]=dict(name="Single-Leg Calf Raise",primary=["calves"],secondary=[],yaw=130,pitch=8,keys=U(1.0,.8,2.0,.5),path=SE,poses={},fn=one,env={"FA_CALF":"1","FA_HEM":"0.15"},draw="dbL",props={"db_L":{"type":"dumbbell","lead":True}},place="free",hand="bar",machine=[STEP(.50,.13),rod("rail",[-.36,-.62,1.17],[-.36,-.22,1.17],.0155,"chrome",hold=True)]+[rod("rail post "+a,[-.36,y,1.17],[-.36,y,.02],.0155,"chrome") for a,y in(("a",-.60),("b",-.24))]+[box("rail foot",[.24,.46,.03],[-.40,-.42,.015])])
    def sit(u):
        f=heel(pit(u),4,.11); return dict(root=[0,.470,.590],lean=3,foot=f,knee=[.06,-1,.4],hand=[.135,-.02,.79+.145*u],handle=[-1,0,0],pole=[1,-.2,-.6],square=True,bones=NECK)
    def lev(q,I): k=np.asarray(I["L"]["knee"],float); h=np.asarray(I["L"]["hip"],float); d_=un((k-h)*[0,1,1]); n_=np.array([0,d_[2],-d_[1]]); c=k-d_*.075+n_*.115; return {"p":[0,*c[1:].tolist()],"g":[0,float(q["hand.L"][1]),float(q["hand.L"][2])]}
    CH["seated_calf_raise"]=dict(name="Seated Calf Raise",primary=["calves"],secondary=[],yaw=60,pitch=8,keys=U(1.0,.8,2.0,.5),path=SE,poses={},fn=sit,env={"FA_CALF":"1","FA_HEM":"0.15"},track=lev,place="free",hand="bar",
        machine=[STEP(.56,.13),box("seat",[.38,.34,.07],[0,.485,.481],0,"pad"),box("seat post",[.09,.09,.45],[0,.475,.225]),box("base",[.10,1.2,.05],[0,.05,.025]),box("rear foot",[.56,.09,.05],[0,.525,.025]),box("front post",[.09,.09,.60],[0,-.50,.30]),box("front foot",[.56,.09,.05],[0,-.50,.025]),rod("thigh pad",P("p",-.21,0,0),P("p",.21,0,0),.045,"pad"),rod("lever",[0,-.50,.60],P("p",0,0,.05),.025),rod("handle post",P("p",0,0,.05),P("g"),.016),rod("handle",P("g",-.20,0,0),P("g",.20,0,0),.0155,"chrome",hold=True)])
