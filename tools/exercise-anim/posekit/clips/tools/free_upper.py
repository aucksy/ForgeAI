"""free_upper.py: machines for the upper body (28 Dec 2026), for free.py. Card group H of REVIEW-2026-12-27/experts/new2.md.
Every lever turns round ONE axle: the hands go on a circle through the first and the last place of the card (free_machines.on_circle)."""
import math, numpy as np
from free_machines import box,rod,P,two,seat,back,circle,on_circle,SEATED
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
Z=.47; RT=[0,0,Z+.095]
def S(l,z=RT[2]): a=rad(l); return np.array([-.483*math.sin(a)-.079*math.cos(a),z+.483*math.cos(a)-.079*math.sin(a)])   # middle of the shoulders (y, z) of a trunk that leans l degrees forward (- = back)
def fg(l,f,g): a=rad(l); return S(l)+f*np.array([-math.cos(a),-math.sin(a)])-g*np.array([-math.sin(a),math.cos(a)])   # f in front of the shoulders, g under them, along the trunk
def el(l,e,n=.636): return S(l)+n*np.array([-math.cos(rad(e)),math.sin(rad(e))])   # straight arms that point e degrees over level
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; J=lambda n:[f"p{i}" for i in range(n)]; AT={"start":0,"end":1}
    def lev(key,name,pri,sec,yaw,pitch,l,h0,h1,x0,x1,t,hd,pole,keys,lx,end=1,plates=None,legs=SEATED,bones=None,frame=None,body=None,n=7,peg=1,**k):
        """levers with handles: h0, h1 = first and last place of the hands (y, z); t = where the axle is (circle); hd = the handle's way (left hand); end = which end of the handle goes to the lever; plates = part of the way from the axle to the handle where the plate sits"""
        ax=circle(h0,h1,t); hd_=(lambda u:np.asarray(hd(u),float)) if callable(hd) else (lambda u:np.asarray(hd,float)); B=bones or (lambda u:{})
        ps={f"p{i}":dict(root=RT,lean=l,**legs,hand=[x0+(x1-x0)*u,*on_circle(h0,h1,t,u)],handle=un(hd_(u)).tolist(),pole=pole(u) if callable(pole) else pole,square=True,bones={**NECK,**B(u)}) for i in range(n) for u in[i/(n-1)]}
        def tr(q,I):
            o={}
            for s,m in(("L",1),("R",-1)):
                h=np.array(q["hand."+s][:3])*[m,1,1]; d=un(np.array(q["hand."+s][3:6])*[m,1,1]); d=d*(1 if d@(un(hd_(0))*[m,1,1])>0 else -1); a=h-d*.066*end; b=h+d*.066*end; e=np.array([m*lx,b[1],b[2]]); A=np.array([m*lx,*ax]); o.update({"a"+s:a.tolist(),"b"+s:b.tolist(),"e"+s:e.tolist()})
                if plates: c=A+(e-A)*plates; o["w"+s]=c.tolist()
            return o
        M=[p for s,m in(("L",1),("R",-1)) for p in([rod("handle "+s,P("a"+s),P("b"+s),.0155,"chrome",hold=True),rod("handle arm "+s,P("b"+s),P("e"+s),.0155,"chrome",hold=True),rod("lever "+s,[m*lx,*ax.round(4).tolist()],P("e"+s),.022)]+([rod("peg "+s,P("w"+s),P("w"+s,m*.13*peg,0,0),.016,"chrome"),rod("plate "+s,P("w"+s,m*.04*peg,0,0),P("w"+s,m*.10*peg,0,0),.150,"iron")] if plates else []))]
        axl=[rod("axle "+s,[m*(lx-.05),*ax.round(4).tolist()],[m*(lx+.04),*ax.round(4).tolist()],.030,"chrome") for s,m in(("L",1),("R",-1))] if plates else [rod("axle",[-lx-.03,*ax.round(4).tolist()],[lx+.03,*ax.round(4).tolist()],.02,"chrome")]
        CH[key]=C_(name,pri,sec,yaw,pitch,keys,J(n),ps,at=AT,track=tr,place="free",hand="bar",machine=M+axl+frame(ax)+(body if body is not None else seat(Z)+[back(-l,RT)]),**k)
    def over(y,lx,two_=False):   # a post behind (or in front) with a beam to an axle over the head
        return lambda ax:[box("top beam",[(2*lx-.04 if two_ else .08),.08,.07],[0,float(ax[0]),float(ax[1])]) if two_ else box("cross",[.10,.10,.09],[0,float(ax[0]),float(ax[1])]),box("top arm",[.08,abs(y-float(ax[0]))+.06,.07],[0,(y+float(ax[0]))/2,float(ax[1])]),box("post",[.10,.10,float(ax[1])+.035],[0,y,(float(ax[1])+.035)/2]),box("post foot",[.72,.10,.05],[0,y,.025]),box("floor beam",[.08,abs(y)+.30,.05],[0,(y-.30*np.sign(y))/2,.025])]
    PX=[-1,0,0]; FR={"FA_TRI":"1","FA_FRONT":"1"}
    lev("iso_lateral_chest_press","Iso-Lateral Chest Press","chest","triceps front_delts",40,14,-15,fg(-15,.297,.145),el(-15,4,.6410),.300,.235,-.80,PX,[.8,-.3,-.6],U(1.2,.2,2.4,.2),.47,end=-1,plates=.42,frame=over(.46,.47,True),env=FR)
    lev("incline_machine_chest_press","Incline Machine Chest Press","chest","front_delts triceps",50,12,-32,fg(-32,.30,.10),el(-32,45,.6430),.300,.235,-.75,PX,[.8,-.3,-.6],U(1.1,.3,2.1,.2),.47,end=-1,frame=over(.62,.47),env=FR)
    lev("decline_machine_chest_press","Decline Machine Chest Press","chest","triceps front_delts",48,12,-8,fg(-8,.28,.22),el(-8,-25),.290,.225,-.85,PX,[.7,-.4,-.6],U(1.1,.4,2.1,.2),.46,end=-1,frame=over(.42,.46),env=FR)
    # ---- incline fly: the axles lie like the back pad, near the shoulder joints
    LF=-34; a_=rad(LF); upv=np.array([-math.sin(a_),math.cos(a_)]); fwv=np.array([-math.cos(a_),-math.sin(a_)]); T3=lambda x,f,g:[x,*(np.array(RT[1:])+fwv*f+upv*g).round(4).tolist()]
    def ft(q,I):
        o={}
        for s,m in(("L",1),("R",-1)):
            h=np.array(q["hand."+s][:3])*[m,1,1]; v=h[1:]-np.array(RT[1:]); f,g=float(v@fwv),float(v@upv); o.update({"g"+s:h.tolist(),"h1"+s:T3(float(h[0]),f,g+.075),"h2"+s:T3(float(h[0]),f,g-.075),"t"+s:T3(float(h[0]),f,.80)})
        return o
    fl=lambda f,b,u,p:dict(root=RT,lean=LF,**SEATED,arm=dict(up=u,fwd=f,bend=b),handle=[0,*upv.tolist()],pole=p,square=True,bones=NECK)
    CH["incline_machine_fly"]=C_("Incline Machine Fly","chest","front_delts",35,18,U(1.4,.5,2.4,.2),SE,{"start":fl(2,24,82,[.1,-1,-.35]),"end":fl(100,34,96,[1,0,-.35])},at=AT,env={"FA_FRONT":"1"},track=ft,place="free",hand="bar",
        machine=seat(Z)+[back(-LF,RT),box("rear post",[.10,.10,1.42],[0,.60,.71]),box("rear foot",[.72,.10,.05],[0,.60,.025]),box("floor beam",[.08,.90,.05],[0,.15,.025]),box("axle head",[.46,.07,.07],T3(0,.108,.90),-LF)]+[p for s,m in(("L",1),("R",-1)) for p in(rod("axle "+s,T3(m*.185,.079,.76),T3(m*.185,.079,.93),.028,"chrome"),rod("arm "+s,T3(m*.185,.079,.80),P("t"+s),.022),rod("down bar "+s,P("t"+s),P("h1"+s),.018),rod("handle "+s,P("h1"+s),P("h2"+s),.0155,"chrome",hold=True))])
    # ---- pulldown and rows
    ROLLER=[rod("thigh roller",[-.27,-.33,.700],[.27,-.33,.700],.055,"pad"),box("roller post",[.06,.06,.66],[0,-.33,.33]),box("roller foot",[.20,.09,.05],[0,-.33,.025])]
    lev("machine_lat_pulldown","Machine Lat Pulldown","lats","biceps upper_back",150,10,-7,np.array([-.060,1.7398]),fg(-7,.200,.03),.30,.31,-1.05,PX,lambda u:[.7,-.2-.1*u,-1],U(1.1,.5,2.4,.2),.47,end=-1,frame=over(-1.12,.47),body=seat(Z,-.06,.36)+ROLLER,bones=lambda u:{"clavicle.L":[0,0,13*(1-u)-3*u]},env={"FA_LATS":"1"})
    lev("iso_lateral_high_row","Iso-Lateral High Row","lats","upper_back biceps rear_delts",140,12,-5,S(-5)+.648*np.array([-.64,.768]),fg(-5,.225,.16),.27,.30,.85,[-.6,0,.8],lambda u:[.75,-.3-.3*u,-1],U(1.1,.6,2.4,.2),.46,end=-1,plates=.40,frame=over(.50,.46,True),body=seat(Z,-.06,.36)+ROLLER,bones=lambda u:{"clavicle.L":[0,-9+18*u,6-8*u]},env={"FA_LATS":"1"})
    WD=dict(foot=[.30,-.36,.074,0,0,22,0],knee=[.55,-1,.2]); PAD=lambda l,z=.835,dy=0:[box("chest pad",[.28,.34,.07],[0,float(S(l)[0])-.178+dy+.205*math.sin(rad(l)),z],90-l,"pad"),box("pad post",[.07,.07,.78],[0,float(S(l)[0])-.235,.39]),box("post foot",[.40,.09,.05],[0,float(S(l)[0])-.235,.025])]
    low=lambda lx:(lambda ax:[box("cross beam",[2*lx-.04,.08,.07],[0,float(ax[0]),float(ax[1])]),box("floor beam",[.09,.90,.05],[0,-.20,.025]),box("rear foot",[.72,.09,.05],[0,.24,.025])])
    PRO=lambda u:{"clavicle.L":[0,-13+25*u,0]}
    lev("iso_lateral_low_row","Iso-Lateral Low Row","lats","upper_back biceps rear_delts",130,12,5,el(5,-35,.6475),fg(5,.325,.29),.235,.250,-.78,[0,-.25,1],[.35,-1,-.4],U(1.1,.6,2.4,.2),.44,end=-1,plates=.62,legs=WD,frame=low(.44),body=seat(Z,-.06,.36)+PAD(5,dy=-.022),bones=PRO,env={"FA_LATS":"1"})
    lev("seated_machine_row","Seated Machine Row","upper_back","lats biceps rear_delts",130,12,3,el(3,-18,.6495),fg(3,.275,.25),.24,.30,.85,[0,0,1],lambda u:[.42,-.9,-.55],U(1.1,.6,2.4,.2),.44,end=1,legs=WD,frame=over(-1.02,.44),body=seat(Z,-.06,.36)+PAD(3),bones=PRO,env={"FA_LATS":"1"})
    lev("iso_lateral_row","Iso-Lateral Row","upper_back","lats biceps rear_delts",130,12,3,el(3,-17.5,.6495),fg(3,.275,.27),.24,.30,-.76,[0,0,1],lambda u:[.42,-.9,-.55],U(1.1,.6,2.4,.2),.44,end=-1,plates=.62,legs=WD,frame=low(.44),body=seat(Z,-.06,.36)+PAD(3),bones=PRO,env={"FA_LATS":"1"})
    # ---- pullover: elbows and bar are one stiff frame round the shoulder joints
    LP=-7; SP=S(LP); TT=lambda u:158-148*u
    def po(u): a=rad(TT(u)+7); b=a+rad(68); return dict(root=RT,lean=LP,**SEATED,upper=[-.05+.13*u*u,-math.sin(a),-math.cos(a)],fore=[-.10,-math.sin(b),-math.cos(b)],handle=PX,square=True,bones={**NECK,"clavicle.L":[0,0,10*(1-u)]})
    def pt(q,I):
        o={}
        for s,m in(("L",1),("R",-1)):
            e,w=(np.asarray(I[s][n],float) for n in("elbow","sh")); h=np.array(q["hand."+s][:3])*[m,1,1]; d=un((e-w)*[0,1,1]); n=np.array([0,-d[2],d[1]]); n=n if n@((h-e)*[0,1,1])<0 else -n; c=e-d*.05+n*.098; o.update({"p"+s:[m*.165,*c[1:].tolist()],"q"+s:[m*.29,*c[1:].tolist()],"o"+s:[m*.345,*c[1:].tolist()],"h"+s:h.tolist(),"b"+s:[m*.345,float(h[1]),float(h[2])]})
        return o
    CH["machine_pullover"]=C_("Machine Pullover","lats","upper_back chest",80,8,U(1.5,.8,2.9,.2),J(9),{f"p{i}":po(i/8) for i in range(9)},at=AT,env={"FA_LATS":"1"},track=pt,place="free",hand="bar",
        machine=seat(Z)+[back(7,RT),box("rear post",[.10,.10,1.20],[0,.44,.60]),box("rear foot",[.80,.10,.05],[0,.44,.025]),box("floor beam",[.08,.80,.05],[0,.05,.025]),box("rear cross",[.80,.06,.06],[0,.44,float(SP[1])]),rod("bar",P("bL"),P("bR"),.0155,"chrome",hold=True)]+[p for s,m in(("L",1),("R",-1)) for p in(box("side arm "+s,[.05,.50,.05],[m*.385,.20,float(SP[1])]),rod("axle "+s,[m*.33,*SP.round(4).tolist()],[m*.40,*SP.round(4).tolist()],.035,"chrome"),rod("yoke "+s,[m*.345,*SP.round(4).tolist()],P("o"+s),.020),rod("yoke arm "+s,P("o"+s),P("b"+s),.018),rod("elbow pad "+s,P("p"+s),P("q"+s),.050,"pad"),rod("pad axle "+s,P("q"+s),P("o"+s),.014,"chrome"))])
    # ---- lateral raise: the axles point front to back through the shoulder joints
    SL=S(2)
    def lr(u): a=rad(13+72*u); return dict(root=RT,lean=2,**SEATED,upper=[math.sin(a),0,-math.cos(a)],fore=[0,-1,-.02],handle=[-math.sin(a),0,math.cos(a)],square=True,bones={**NECK,"clavicle.L":[0,0,6*u]})
    def lt(q,I):
        o={}
        for s,m in(("L",1),("R",-1)):
            e,w=(np.asarray(I[s][n],float) for n in("elbow","sh")); d=un((e-w)*[1,0,1]); n=np.array([-d[2]*m,0,d[0]*m]); n=n if n[2]>0 or n[0]*m>0 else -n; n=n if n[0]*m>-.2 else -n; c=e-d*.05+n*.0815; g=lambda y:[float(c[0]),float(c[1])+y,float(c[2])]; h=np.array(q["hand."+s][:3])*[m,1,1]; o.update({"p"+s:g(-.12),"q"+s:g(.10),"r"+s:[float(c[0]),.24,float(c[2])],"h1"+s:(h-un(np.array(q["hand."+s][3:6])*[m,1,1])*.055).tolist(),"h2"+s:(h+un(np.array(q["hand."+s][3:6])*[m,1,1])*.055).tolist()})
        return o
    CH["machine_lateral_raise"]=C_("Machine Lateral Raise","side_delts","traps",52,10,U(1.1,.7,2.3,.2),J(7),{f"p{i}":lr(i/6) for i in range(7)},at=AT,env={"FA_SIDE":"1"},track=lt,place="free",hand="bar",
        machine=seat(Z)+[back(-2,RT),box("rear post",[.10,.10,1.12],[0,.36,.56]),box("rear foot",[.72,.10,.05],[0,.36,.025]),box("floor beam",[.08,.75,.05],[0,.02,.025]),box("rear cross",[.52,.07,.07],[0,.33,float(SL[1])])]+[p for s,m in(("L",1),("R",-1)) for p in(rod("axle "+s,[m*.205,.20,float(SL[1])],[m*.205,.34,float(SL[1])],.030,"chrome"),rod("lever "+s,[m*.205,.24,float(SL[1])],P("r"+s),.020),rod("pad arm "+s,P("q"+s),P("r"+s),.016),rod("pad "+s,P("p"+s),P("q"+s),.045,"pad"),rod("handle "+s,P("h1"+s),P("h2"+s),.0155,"chrome",hold=True),rod("handle bar "+s,P("p"+s),P("h2"+s),.011,"chrome"))])
    # ---- standing shrug: levers from behind, handles front to back
    SH0=.984+.471; HZ=SH0-.628
    def sg(u): return dict(root=[0,.054,.9738],lean=1,foot=[.20,0,.074,0,0,10,0],knee=[.17,-1,0],hand=[.292,-.005,HZ+.078*u],handle=[0,-1,0],square=True,pole=[.5,-.9,0],bones={**NECK,"clavicle.L":[0,0,24*u]})
    def gt(q,I):
        o={}
        for s,m in(("L",1),("R",-1)): h=np.array(q["hand."+s][:3])*[m,1,1]; o.update({"a"+s:(h+[0,-.075,0]).tolist(),"b"+s:(h+[0,.16,0]).tolist(),"e"+s:[m*.40,float(h[1])+.16,float(h[2])],"w"+s:[m*.40,float(h[1])+.33,float(h[2])+(.30-float(h[2]))*.17/.94]})
        return o
    CH["machine_shrug"]=C_("Machine Shrug","traps","forearms",150,10,U(1.0,1.2,2.4,.2),J(5),{f"p{i}":sg(i/4) for i in range(5)},at=AT,env={"FA_TRAPS":"1","FA_FORE":"1"},track=gt,place="free",hand="bar",
        machine=[box("rear post",[.86,.09,.09],[0,1.10,.30]),box("rear foot",[.90,.10,.05],[0,1.10,.025]),box("floor beam",[.08,1.15,.05],[0,.55,.025]),box("post",[.10,.09,.30],[0,1.10,.15])]+[p for s,m in(("L",1),("R",-1)) for p in(rod("handle "+s,P("a"+s),P("b"+s),.0155,"chrome",hold=True),rod("handle link "+s,P("b"+s),P("e"+s),.0155,"chrome",hold=True),rod("lever "+s,P("e"+s),[m*.40,1.10,.30],.022),rod("peg "+s,P("w"+s),P("w"+s,m*.14,0,0),.016,"chrome"),rod("plate "+s,P("w"+s,m*.045,0,0),P("w"+s,m*.105,0,0),.20,"iron"))])
    # ---- ab crunch machine: only the back rolls; pads behind the shoulder blades and under the arms go with it
    def ac(u): k=u; return dict(root=RT,lean=-4,**SEATED,arm=dict(up=100,fwd=88,bend=95),handle_t=[-1,0,0],pole=[.25,.6,-1],square=True,bones={"spine05":[7*k,0,0],"spine04":[10*k,0,0],"spine03":[10*k,0,0],"spine02":[7*k,0,0],"spine01":[4*k,0,0],"neck01":[3*k,0,0],"head":[3*k,0,0]})
    AY,AZ=-.02,Z+.27
    def at_(q,I):
        T=np.asarray(I["T"],float); s=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2; fw,up=T[:,1]*1.,T[:,2]*1.; fw=fw if fw[1]<0 or True else -fw; b=s-fw*(.163 if fw[1]<0 else -.163)-up*.10; o={"b":b.tolist()}
        for sd,m in(("L",1),("R",-1)):
            e=np.asarray(I[sd]["elbow"],float); w=np.asarray(I[sd]["sh"],float); h=np.array(q["hand."+sd][:3])*[m,1,1]; d=un(e-w); n=-(un((h-e)-d*((h-e)@d))); c=e-d*.09+n*.092; o.update({"c"+sd:[m*.30,*c[1:].tolist()],"i"+sd:[m*.12,*c[1:].tolist()],"h"+sd:h.tolist(),"k"+sd:[m*.33,float(h[1]),float(h[2])],"d"+sd:[m*.33,*c[1:].tolist()],"b"+sd:[m*.33,*b[1:].tolist()]})
        return o
    CH["ab_crunch_machine"]=C_("Ab Crunch Machine","abs","",78,8,U(1.4,.9,2.9,.2),J(5),{f"p{i}":ac(i/4) for i in range(5)},at=AT,track=at_,place="free",hand="bar",
        machine=seat(Z)+[box("rear post",[.10,.10,.80],[0,.34,.40]),box("rear foot",[.80,.10,.05],[0,.34,.025]),box("floor beam",[.08,.80,.05],[0,.0,.025]),rod("back pad",P("b",-.20,0,0),P("b",.20,0,0),.060,"pad"),rod("pad axle",P("bL"),P("bR"),.014,"chrome"),rod("grip bar L",P("hL",-.07,0,0),P("kL"),.0155,"chrome",hold=True),rod("grip bar R",P("hR",.07,0,0),P("kR"),.0155,"chrome",hold=True)]+[p for s,m in(("L",1),("R",-1)) for p in(rod("lever "+s,[m*.33,AY,AZ],P("b"+s),.020),rod("arm pad "+s,P("i"+s),P("c"+s),.045,"pad"),rod("arm rod "+s,P("b"+s),P("d"+s),.016),rod("arm rod 2 "+s,P("d"+s),P("k"+s),.016,hold=True),rod("arm pad axle "+s,P("c"+s),P("d"+s),.012,"chrome"),rod("axle "+s,[m*.30,AY,AZ],[m*.38,AY,AZ],.032,"chrome"),box("side post "+s,[.05,.08,AZ],[m*.385,AY,AZ/2]),box("side beam "+s,[.05,.40,.05],[m*.385,.16,.08]))])
    # ---- rotary torso: the ribs turn as one block over still hips
    def rt(u):
        w=34*(1-2*u); return dict(root=RT,lean=2.1,**SEATED,arm=dict(up=85,fwd=84,bend=100),handle_t=[0,0,1],pole=[1,0,-.12],square=True,bones={"spine05":[0,.10*w,0],"spine04":[0,.22*w,0],"spine03":[0,.26*w,0],"spine02":[0,.24*w,0],"spine01":[0,.18*w,0],"neck01":[0,0,0],"head":[0,0,0]})
    def rr(q,I):
        o={}; T=np.asarray(I["T"],float); s=(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2
        for sd,m in(("L",1),("R",-1)):
            h=np.array(q["hand."+sd][:3])*[m,1,1]; e,w=(np.asarray(I[sd][n],float) for n in("elbow","sh")); c=e+un(un(w-e)+un(h-e))*.150; c[2]=h[2]; o.update({"a"+sd:(h+[0,0,-.21]).tolist(),"b"+sd:(h+[0,0,.065]).tolist(),"c"+sd:c.tolist(),"t"+sd:[float(c[0]),float(c[1]),1.50]})   # the arms go round two upright pads, the hands hold the bars behind them (29 Dec 2026, look 5h)
        return o
    CH["rotary_torso_machine"]=C_("Rotary Torso Machine","obliques","abs",35,16,U(2.0,.5,2.0,.5),J(7),{f"p{i}":rt(i/6) for i in range(7)},at=AT,track=rr,place="free",hand="bar",
        machine=seat(Z)+[box("low back pad",[.32,.20,.07],[0,.135,Z+.20],90,"pad"),box("rear post",[.10,.10,1.62],[0,.36,.81]),box("rear foot",[.72,.10,.05],[0,.36,.025]),box("floor beam",[.08,.75,.05],[0,.02,.025]),box("pad arm",[.07,.16,.06],[0,.24,Z+.20]),box("top beam",[.09,.46,.07],[0,.16,1.60]),rod("axle",[0,-.02,1.48],[0,-.02,1.60],.030,"chrome"),rod("turn bar",P("tL"),P("tR"),.022),rod("turn arm L",[0,-.02,1.50],P("tL"),.020),rod("turn arm R",[0,-.02,1.50],P("tR"),.020),box("knee pad",[.13,.10,.18],[0,-.43,Z+.05],0,"pad"),box("knee post",[.06,.06,Z-.04],[0,-.43,(Z-.04)/2])]+[p for s in "LR" for p in(rod("down bar "+s,P("t"+s),P("c"+s,0,0,-.21),.017),rod("arm pad "+s,P("c"+s,0,0,-.17),P("c"+s,0,0,.18),.050,"pad"),rod("grip arm "+s,P("c"+s,0,0,-.21),P("a"+s),.014),rod("handle "+s,P("a"+s),P("b"+s),.0155,"chrome",hold=True))])
    # ---- triceps machine: the back of the upper arms on two pads, the handles go round the elbows
    LT=3; ST_=S(LT); AU=55-LT
    def tx(u): a=rad(AU); b=rad(AU+116-105*u); return dict(root=RT,lean=LT,**SEATED,upper=[-.02,-math.sin(a),-math.cos(a)],fore=[-.02,-math.sin(b),-math.cos(b)],handle=[0,-math.cos(b),math.sin(b)],square=True,exact=True,bones=NECK)
    def tt(q,I):
        o={}
        for s,m in(("L",1),("R",-1)):
            e,w=(np.asarray(I[s][n],float) for n in("elbow","sh")); h=np.array(q["hand."+s][:3])*[m,1,1]; d=un(np.array(q["hand."+s][3:6])*[m,1,1]); f=un(h-e); o.update({"a"+s:(h-d*.065).tolist(),"b"+s:(h+d*.065).tolist(),"c"+s:(np.array([m*.31,*(h+d*.065)[1:]])).tolist(),"k"+s:[m*.31,*e[1:].tolist()]})
        return o
    E_=ST_+.272*np.array([-math.sin(rad(AU)),-math.cos(rad(AU))]); dn=np.array([-math.sin(rad(AU)),-math.cos(rad(AU))]); un_=np.array([math.cos(rad(AU)),-math.sin(rad(AU))]); AP=AU+13; PC=E_-dn*.085+un_*.083   # the pad lies along the under side of the upper arm (it gets thinner to the elbow), up to the armpit (29 Dec 2026)
    CH["machine_triceps_extension"]=C_("Machine Triceps Extension","triceps","",80,10,U(1.1,.8,2.3,.2),J(7),{f"p{i}":tx(i/6) for i in range(7)},at=AT,env={"FA_TRI":"1"},track=tt,place="free",hand="bar",
        machine=seat(Z)+[back(-LT,RT),box("rear post",[.09,.09,.60],[0,.24,.30]),box("rear foot",[.62,.09,.05],[0,.24,.025]),box("floor beam",[.08,.95,.05],[0,-.12,.025]),box("front post",[.09,.09,float(PC[1])-.10],[0,float(PC[0])-.16,(float(PC[1])-.10)/2]),box("front foot",[.20,.30,.05],[0,float(PC[0])-.16,.025]),box("pad beam",[.66,.05,.05],[0,float(PC[0])-.165,float(PC[1])-.085])]+[p for s,m in(("L",1),("R",-1)) for p in(box("arm pad "+s,[.10,.19,.07],[m*.226,*PC.round(4).tolist()],90-AP,"pad"),rod("pad arm "+s,[m*.226,*(PC+un_*.03).round(4).tolist()],[m*.226,float(PC[0])-.16,float(PC[1])-.10],.018),rod("axle holder "+s,[m*.31,*E_.round(4).tolist()],[m*.31,float(PC[0])-.16,float(PC[1])-.10],.018),rod("axle "+s,[m*.285,*E_.round(4).tolist()],[m*.335,*E_.round(4).tolist()],.032,"chrome"),rod("lever "+s,P("k"+s),P("c"+s),.018),rod("handle "+s,P("a"+s),P("b"+s),.0155,"chrome",hold=True),rod("handle arm "+s,P("b"+s),P("c"+s),.0155,"chrome",hold=True))])
