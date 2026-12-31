"""free_cables.py: cable clips and preacher curls (28 Dec 2026), for free.py. Card group I of REVIEW-2026-12-27/experts/new2.md. The working side is the left one. A pulley = wheel(place, way): the cable leaves the wheel, the column stands behind it."""
import math, os, numpy as np
from free_machines import box,rod,P,two,seat,back,circle,on_circle,SEATED
from free_hinge import root,shs,hips,sm
from free_legs import heel
from free_upper import S,RT,Z
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
def tower(n,p,way,h=2.10,base=True):
    """p = the wheel (x, y, z), way = (x, y) from the wheel to its column (one of the four sides)"""
    p=np.array(p,float); w=np.array([*way,0.]); c=p+w*.17; ax=np.array([abs(w[1]),abs(w[0]),0.]); s=lambda a,b,z:[a,b,z] if abs(w[1])>.5 else [b,a,z]; o=[box("column "+n,s(.09,.09,h),[c[0],c[1],h/2]),box("arm "+n,s(.05,.12,.05),[*(p+w*.075)[:2],p[2]]),rod("wheel "+n,(p-ax*.016).tolist(),(p+ax*.016).tolist(),.045,"chrome")]
    return o+([box("base "+n,s(.60,.45,.05),[*(c+w*.05)[:2],.025])] if base else [])
W=lambda q,s:(np.array(q["hand."+s][:3])*[1 if s=="L" else -1,1,1],un(np.array(q["hand."+s][3:6])*[1 if s=="L" else -1,1,1]))
def dee(q,s,p,L=.13):   # D-handle: grip, two straps to a ring, cable to the pulley p
    h,d=W(q,s); k=h+un(np.array(p)-h)*L; return {"a"+s:(h-d*.062).tolist(),"b"+s:(h+d*.062).tolist(),"k"+s:k.tolist()}
def deep_(s,p): return [rod("handle "+s,P("a"+s),P("b"+s),.0155,"chrome",hold=s),rod("strap 1 "+s,P("a"+s),P("k"+s),.007,"iron",hold=s),rod("strap 2 "+s,P("b"+s),P("k"+s),.007,"iron",hold=s),rod("cable "+s,list(map(float,p)),P("k"+s),.006,"iron",held=True)]
def bar_(q,p,L=.07):
    a,b=W(q,"L")[0],W(q,"R")[0]; m=(a+b)/2; return {"m":m.tolist(),"k":(m+un(np.array(p)-m)*L).tolist()}
def barp(p,half,r=.014): return [rod("bar",P("m",-half,0,0),P("m",half,0,0),r,"chrome",held=True),rod("eye",P("m"),P("k"),.009,"iron"),rod("cable",list(map(float,p)),P("k"),.006,"iron")]
def rope_(q,p,L=.20,kn=1,up=(0,0,0),sg=0):
    """the rope hangs on the cable at k; kn = 1: the knobs stand at the far end of the grips; sg = 1 or -1: the rope comes in at this end of the hand axis for the whole movement (29 Dec 2026: with 0 the nearer end is taken in each step, and the rope turned over in the hands: flips.py)"""
    (a,da),(b,db)=W(q,"L"),W(q,"R"); m=(a+b)/2; k=m+un(np.array(p)-m)*L+np.array(up); o={"k":k.tolist()}
    for n,h,d in(("l",a,da),("r",b,db)): d=d*sg if sg else d if d@(k-h)>0 else -d; o[n+"t"]=(h+d*.055).tolist(); o[n+"e"]=(h-d*.060).tolist(); o[n+"f"]=(h-d*.080).tolist()
    return o
def ropep(p): return [rod("cable",list(map(float,p)),P("k"),.006,"iron")]+[r for a,b in(("L","l"),("R","r")) for r in(rod("rope "+a,P("k"),P(b+"t"),.012,"iron",hold=True),rod("rope end "+a,P(b+"t"),P(b+"e"),.014,"iron",hold=True),rod("knob "+a,P(b+"e"),P(b+"f"),.021,"iron",hold=True))]
def cuff(I,s,p,L=.05):   # ankle cuff with a ring
    k,a=(np.asarray(I[s][n],float) for n in("knee","ankle")); d=un(k-a); c=a+d*.065; r=c+un(np.array(p)-c)*(L+.045); return {"c1":(c-d*.025).tolist(),"c2":(c+d*.025).tolist(),"c":c.tolist(),"k":r.tolist()}
def cuffp(p): return [rod("cuff",P("c1"),P("c2"),.052,"pad",check=False),rod("ring strap",P("c"),P("k"),.010,"iron",check=False),rod("cable",list(map(float,p)),P("k"),.006,"iron")]
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; J=lambda n:[f"p{i}" for i in range(n)]; AT={"start":0,"end":1}; FR=dict(place="free",hand="bar"); G=lambda f,n:{f"p{i}":f(i/(n-1)) for i in range(n)}
    B=lambda n=0,h=0:{**NECK,"neck01":[n,0,0],"head":[h,0,0]}
    HANGR=dict(armR=dict(up=9,fwd=14,bend=16),handleR=[0,-1,0],poleR=[.4,-.9,0])
    # ---- flies on a bench between two low pulleys
    BF=.44; rF=[0,.0,BF+.105]; pf=[1.02,.47,.15]; pi_=[1.02,.33,.15]
    fly=lambda q,I,p:{**dee(q,"L",p),**dee(q,"R",[-p[0],*p[1:]])}; flp=lambda p:deep_("L",p)+deep_("R",[-p[0],*p[1:]])+tower("L",p,(1,0),1.6)+tower("R",[-p[0],*p[1:]],(-1,0),1.6)
    LN={**NECK,"neck01":[-10,0,0],"head":[4,0,0]}   # lying: the back of the head lies on the pad (29 Dec 2026: it was 4 cm over it)
    ff=lambda r,l,f,b,u,p,h,n:dict(root=r,lean=l,**n,arm=dict(up=u,fwd=f,bend=b),handle=h,pole=p,square=True,bones=LN if l==-90 else NECK)
    LG=dict(foot=[.22,-.435,.074,0,0,10,0],knee=[.12,-.6,1])
    CH["flat_bench_cable_fly"]=C_("Flat-Bench Cable Fly","chest","front_delts",150,16,U(1.5,.8,2.5,.2),SE,{"start":ff(rF,-90,-1,32,82,[.1,-1,-.35],[0,1,0],LG),"end":ff(rF,-90,104,27,91,[1,0,-.35],[0,1,0],LG)},at=AT,env={"FA_FRONT":"1"},track=lambda q,I:fly(q,I,pf),**FR,
        machine=[back(90,rF,1.10,.070,.30,.28),box("bench rail",[.08,1.0,.05],[0,.30,BF-.105])]+[p for n,y in(("front",-.12),("rear",.72)) for p in(box("bench post "+n,[.07,.07,BF-.13],[0,y,(BF-.13)/2]),box("bench foot "+n,[.46,.08,.04],[0,y,.02]))]+flp(pf))
    RQ=[RT[0],RT[1],RT[2]-.03]; SI=dict(foot=[.19,-.40,.074,0,0,8,0],knee=[.12,-1,.2]); LI=-56; uI=[0,-math.sin(rad(LI)),math.cos(rad(LI))]
    CH["incline_cable_fly"]=C_("Incline Cable Fly","chest","front_delts",50,12,U(1.5,.8,2.5,.2),SE,{"start":ff(RQ,LI,0,32,82,[.1,-1,-.35],uI,SI),"end":ff(RQ,LI,104,27,110,[1,0,-.35],uI,SI)},at=AT,env={"FA_FRONT":"1"},track=lambda q,I:fly(q,I,pi_),**FR,
        machine=seat(Z-.03)+[back(-LI,RQ),box("rear post",[.08,.08,.62],[0,.50,.31]),box("rear foot",[.50,.09,.05],[0,.50,.025]),box("floor beam",[.08,.75,.05],[0,.15,.025])]+flp(pi_))
    # ---- glute kickback: hold the column, the straight left leg goes back
    pk_=[.10,-.70,.12]; HK=.992
    def gk(u):
        f=31-46*u; v=u**.8; k=14-7*u+12*math.sin(math.pi*v); return dict(root=root(0,HK,20),lean=20,legL=dict(flex=f,out=1,turn=8,knee=k,ankle=-8-4*u-16*math.sin(math.pi*v)),footR=[-.105,.0,.074,0,0,-8,0],kneeR=[-.07,-1,0],hand=[.17,-.705,1.17],handle=[-1,0,0],pole=[.6,-.5,-.7],bones=B(-4,-6))
    CH["cable_glute_kickback"]=C_("Cable Glute Kickback","glutes","hamstrings",80,8,U(1.1,1.0,2.4,.2),J(9),G(gk,9),at=AT,env={**LEG,"FA_HAM":"1"},track=lambda q,I:cuff(I,"L",pk_),**FR,
        machine=tower("",pk_,(0,-1))+cuffp(pk_)+[rod("grip bar",[-.27,-.705,1.17],[.27,-.705,1.17],.0155,"chrome",hold=True),rod("grip arm 1",[.07,-.87,1.17],[.07,-.705,1.17],.014,"chrome",hold=True),rod("grip arm 2",[.13,-.87,1.17],[.13,-.705,1.17],.014,"chrome",hold=True)])
    # ---- leg out, leg in: beside a low pulley, one hand on a pole
    HIP=dict(up=17,fwd=-6,bend=14)
    ST=dict(footR=[-.085,0,.074,0,0,-6,0],kneeR=[-.06,-1,0],bones=NECK)
    pa=[-.78,-.16,.12]; pd=[.98,-.10,.12]
    def ha(u): return dict(root=[-.045,.054,.987-.0],lean=2,legL=dict(flex=20-16*u,out=-8.5+41.5*u,knee=5-1*u,ankle=-8),**ST,handR=[.50,-.20,1.17],handleR=[0,0,1],poleR=[.4,-.6,-.9],armL=HIP,handleL=[0,-1,.2],poleL=[.6,-.9,0])
    CH["cable_hip_abduction"]=C_("Cable Hip Abduction","abductors","glutes",45,8,U(1.1,1.0,2.4,.2),J(7),G(ha,7),at=AT,env=LEG,track=lambda q,I:cuff(I,"L",pa),**FR,
        machine=tower("",pa,(-1,0))+cuffp(pa)+[rod("hand pole",[-.50,-.20,.05],[-.50,-.20,1.60],.0155,"chrome",hold="R"),box("pole foot",[.50,.09,.05],[-.66,-.20,.025]),box("pole arm",[.42,.04,.04],[-.71,-.20,1.60]),box("pole link",[.05,.24,.04],[-.95,-.10,1.60])])
    def hd(u): return dict(root=[-.045,.054,.987],lean=2,legL=dict(flex=4+16*u+20*u*u*(1-u),out=23.5-41*u,knee=4,ankle=-8),**ST,handL=[.52,-.32,1.17],handleL=[0,0,1],poleL=[.4,-.6,-.9],armR=HIP,handleR=[0,-1,.2],poleR=[.6,-.9,0])
    CH["cable_hip_adduction"]=C_("Cable Hip Adduction","adductors","",4,8,U(1.1,1.0,2.4,.2),J(7),G(hd,7),at=AT,env={**LEG,"FA_HEM":".125","FA_INNER":"1"},track=lambda q,I:cuff(I,"L",pd),**FR,
        machine=tower("",pd,(1,0))+cuffp(pd)+[rod("hand pole",[.52,-.32,.05],[.52,-.32,1.60],.0155,"chrome",hold="L"),box("pole foot",[.09,.50,.05],[.52,-.42,.025]),box("pole arm",[.60,.04,.04],[.83,-.32,1.60]),box("pole link",[.05,.26,.04],[1.15,-.20,1.60])])
    # ---- woodchop: from over the left shoulder to the outside of the right knee; the ribs turn, the arms follow
    pw=[1.12,-.50,1.95]
    def wc(u):
        w=u; ea,el,eh=[float(x) for x in os.environ.get("WC_END","46,18,.9645").split(",")]; r=44-90*w; rt=16-44*w; tw=r-rt; hz=.9767+(eh-.9767)*w; l=3+(el-3)*w; a=134+(ea-134)*w; hy=.02+.07*w; bo={"spine05":[0,.10*tw,0],"spine04":[0,.22*tw,0],"spine03":[0,.26*tw,0],"spine02":[0,.24*tw,0],"spine01":[0,.18*tw,0],"neck01":[0,0,0],"head":[0,0,0],"clavicle.L":[0,-8,4-4*w]}
        rr=root(hy,hz,l); return dict(root=[.05-.124*w,*rr[1:]],lean=l,turn=rt,footL=heel(28*w,14-34*w,.27,0.),kneeL=[.10-.35*w,-1,0],footR=[-.27,0,.074,0,0,-14,0],kneeR=[-.22,-1,0],hold=[.045,.620*math.sin(rad(a)),-.620*math.cos(rad(a))],handle_t=[0,math.cos(rad(a)),math.sin(rad(a))],square=True,pole=[1,-.2,-.4],bones={**NECK,**bo})
    CH["cable_woodchop"]=C_("Cable Woodchop","obliques","abs front_delts",8,8,U(1.6,.5,2.6,.3),J(9),G(wc,9),at=AT,env=LEG,track=lambda q,I:rope_(q,pw,.17,up=(-.006,-.028,.018),sg=1),**FR,machine=tower("",pw,(1,0),2.2)+ropep(pw))
    # ---- Pallof press: the cable pulls from the right side, only the hands move
    HP_=.974; SP=shs(.0,HP_,1); pp=[-1.12,float(SP[0])-.36,1.30]
    def pl(u): y=float(SP[0])-.185-.414*u; return dict(root=root(0,HP_,1),lean=1,foot=[.27,0,.074,0,0,14,0],knee=[.22,-1,0],handL=[.0,y,1.347+.104*u],handR=[.0,y,1.264+.104*u],handle=[0,0,1],square=False,pole=[1,-.05,-.75],bones={**NECK,"clavicle.L":[0,0,0],"clavicle.R":[0,-6*u,0]})
    def pt(q,I):
        a,b=W(q,"L")[0],W(q,"R")[0]; m=(a+b)/2; k=m+un(np.array(pp)-m)*.17; return {"a":(a+[0,0,.055]).tolist(),"b":(b-[0,0,.055]).tolist(),"k":k.tolist()}
    CH["pallof_press"]=C_("Pallof Press","obliques","abs",38,10,U(1.4,1.4,1.5,.3),J(7),G(pl,7),at=AT,track=pt,**FR,machine=tower("",pp,(-1,0))+[rod("handle",P("a"),P("b"),.0155,"chrome",hold=True),rod("strap 1",P("a"),P("k"),.007,"iron",hold=True),rod("strap 2",P("b"),P("k"),.007,"iron",hold=True),rod("cable",pp,P("k"),.006,"iron")])
    # ---- one-arm pulldown at the seat, both arms on the knees
    LL=-12; SL=S(LL); pu=[.20,float(SL[0])-.13,2.12]; ROLLER=[rod("thigh roller",[-.27,-.33,.700],[.27,-.33,.700],.055,"pad"),box("roller post",[.06,.06,.66],[0,-.33,.33]),box("roller foot",[.20,.09,.05],[0,-.33,.025])]
    h0=SL+[0,.045]+.647*un(np.array([pu[1]-SL[0],pu[2]-SL[1]])); h1=SL+np.array([-.155,.100])
    from free_hand import flat; RH_=flat("R",[.20,-.360,.744],[0,.55,-.83],[0,-.83,-.55],(30,30,14))
    def sa(u): return dict(root=RT,lean=LL,**SEATED,handL=[.205+.035*u,*(h0+(h1-h0)*u).tolist()],handleL=[-math.cos(rad(75*u)),math.sin(rad(75*u)),0],poleL=[.55-.33*u,-.2,-1],**RH_[0],poleR=[1,-.4,-.4],bones={**B(-2,-3),"clavicle.L":[0,0,14*(1-u)-2*u],"clavicle.R":[0,0,0],**RH_[1]})   # the free hand lies on the thigh pad, the fingers go over its front edge
    CH["single_arm_lat_pulldown"]=C_("Single-Arm Lat Pulldown","lats","biceps upper_back",32,8,U(1.1,.8,2.4,.2),J(7),G(sa,7),at=AT,env={"FA_LATS":"1"},track=lambda q,I:dee(q,"L",pu),**FR,machine=seat(Z,-.06,.36)+[rod("thigh roller",[-.32,-.33,.700],[.32,-.33,.700],.055,"pad")]+ROLLER[1:]+[box("column",[.10,.10,2.30],[0,-1.02,1.15]),box("top beam",[.08,1.02+pu[1]+.05,.07],[0,(pu[1]-1.02)/2,2.265]),box("top cross",[.26,.05,.05],[.10,pu[1],2.225]),box("wheel holder",[.05,.10,.12],[pu[0],pu[1],2.165]),rod("wheel",[pu[0]-.016,pu[1]+.045,2.12],[pu[0]+.016,pu[1]+.045,2.12],.045,"chrome"),box("base",[.70,.45,.05],[0,-1.02,.025]),box("floor beam",[.09,1.0,.05],[0,-.50,.025]),box("weights",[.28,.14,.34],[0,-1.12,.24],0,"iron"),rod("guide L",[.09,-1.12,.05],[.09,-1.12,2.24],.010,"chrome"),rod("guide R",[-.09,-1.12,.05],[-.09,-1.12,2.24],.010,"chrome")]+deep_("L",pu))
    # ---- kneeling pulldown with a bar
    KN=lambda l,**k:dict(root=[0,.0,.52],lean=l,leg=dict(flex=l,out=1,knee=90,ankle=60),vars={"root.1":0,"root.2":.52,"leg.knee":90},goal=[["knee.L",1,0],["knee.L",2,.06],["ankle.L",2,.075]],**k)
    pq=[0,-.33,2.12]
    def kp(u):
        l=-3-5*u; s=np.array([.012*1-.0+.471*math.sin(rad(-l))-.025,.53+.471*math.cos(rad(l))-.02]); a=np.array([-.13,1.02]); a0=s+[0,.045]+.655*un(np.array([-.12,1.])); a1=s+np.array([-.215,-.038]); m=a0+(a1-a0)*u; m=m+np.array([-.035*math.sin(math.pi*u),0]); return KN(l,hand=[.30,*m.tolist()],handle=[-1,0,0],pole=[.75,-.3-.1*u,-1],bones={**B(-3,-4),"clavicle.L":[0,0,12*(1-u)-2*u]})
    MAT=box("mat",[.66,.80,.012],[0,.16,-.004],0,"pad",check=False)
    CH["kneeling_cable_pulldown"]=C_("Kneeling Cable Pulldown","lats","biceps upper_back",128,8,U(1.1,.8,2.4,.2),J(7),G(kp,7),at=AT,env={"FA_LATS":"1"},track=lambda q,I:bar_(q,pq),**FR,machine=tower("",pq,(0,-1),2.25)+barp(pq,.55)+[MAT])
    # ---- one-arm row at the low pulley, seated
    ZR=.36; rR=[0,0,ZR+.095]; pr=[.10,-1.24,.42]; SR=S(1,rR[2]); FTR=dict(foot=[.15,-.932,.285,-72,0,7,0],knee=[.12,-.3,1])
    def ro(u): l=3-4*u; s=S(l,rR[2]); a0=s+[-.035,0]+.618*np.array([-math.sin(rad(74)),-math.cos(rad(74))]); a1=s+np.array([-.255,-.274]); return dict(root=rR,lean=l,**FTR,handL=[.195+.015*u,*(a0+(a1-a0)*u).tolist()],handleL=[0,-.15,1],square=True,poleL=[.35,-1,-.4],handR=[.16,-.27,.635],handleR=[-1,0,0],poleR=[1,-.3,-.3],bones={**B(-2,-3),"clavicle.L":[0,-13+23*u,0],"clavicle.R":[0,0,0]})
    CH["single_arm_cable_row"]=C_("Single-Arm Cable Row","lats","upper_back biceps rear_delts",80,10,U(1.1,.8,2.4,.2),J(7),G(ro,7),at=AT,env={"FA_LATS":"1"},track=lambda q,I:dee(q,"L",pr),**FR,machine=[box("seat",[.34,.62,.08],[0,.0,ZR-.04],0,"pad"),box("seat post",[.09,.09,ZR-.08],[0,.12,(ZR-.08)/2]),box("beam",[.08,1.45,.06],[0,-.50,.05]),box("rear foot",[.50,.09,.05],[0,.22,.025]),box("foot plate",[.62,.03,.34],[0,-1.030,.28],18,"iron")]+tower("",pr,(0,-1),1.7)+deep_("L",pr))
    # ---- rear shoulder fly, sitting bent over: every hand has the cable of the other side
    LB=62; sB=S(LB); pb=[1.05,-.77,.12]; yB=float(sB[0])-.125
    def rf(u):
        t=rad(-14+101*u); b=rad(31); c0=-.54*(1-u); d=un(np.array([math.sin(t),c0-.09,-math.cos(t)])); e=un(np.array([math.sin(t-b),c0*1.0-.03,-math.cos(t-b)])); f=[0,-1,0]; return dict(root=[0,0,Z+.123],lean=LB,foot=[.13,-.37,.074,0,0,6,0],knee=[.08,-1,.2],upper=d.tolist(),foreL=[e[0],e[1]-.13*(1-u),e[2]],foreR=[e[0],e[1]+.10*(1-u),e[2]],handle=f,square=True,bones=B(-5,-8))
    CH["seated_cable_rear_delt_fly"]=C_("Seated Cable Rear Delt Fly","rear_delts","upper_back",40,34,U(1.1,.7,2.4,.2),J(7),G(rf,7),at=AT,env={"FA_REAR":"1"},track=lambda q,I:{**dee(q,"L",[-pb[0],pb[1]-.04,pb[2]]),**dee(q,"R",[pb[0],pb[1]+.04,pb[2]])},**FR,
        machine=seat(Z,.02,.36)+deep_("L",[-pb[0],pb[1]-.04,pb[2]])+deep_("R",[pb[0],pb[1]+.04,pb[2]])+[{**p_,"in_view":False} for p_ in tower("L",[pb[0],pb[1]+.04,pb[2]],(1,0),1.6)+tower("R",[-pb[0],pb[1]-.04,pb[2]],(-1,0),1.6)])   # the towers may leave the picture: the man is drawn larger
    # ---- hammer curl with one end of the rope, facing the low pulley
    ph=[.23,-.62,.14]
    def hc(u): a=rad(4); b=rad(4+7+123*u); return dict(root=root(0,.989,2),lean=2,foot=[.125,0,.074,0,0,8,0],knee=[.10,-1,0],upperL=[.15,-math.sin(a),-math.cos(a)],foreL=[-.03,-math.sin(b),-math.cos(b)],handleL=[0,-math.cos(b),math.sin(b)],square=True,exact=True,**HANGR,bones=NECK)
    def hct(q,I): h,d=W(q,"L"); f=un(np.asarray(I["L"]["elbow"],float)-h); lo=h-d*.055; return {"a":lo.tolist(),"b":(h+d*.058).tolist(),"c":(h+d*.082).tolist(),"k":(lo+un(np.array(ph)-lo)*.16).tolist()}
    CH["single_arm_cable_hammer_curl"]=C_("Single-Arm Cable Hammer Curl","biceps","forearms",36,10,U(1.1,.8,2.4,.2),J(7),G(hc,7),at=AT,env={"FA_BIC":"1","FA_FORE":"1","FA_ONE_SIDE":"L"},track=hct,**FR,machine=tower("",ph,(0,-1))+[rod("cable",ph,P("k"),.006,"iron"),rod("rope",P("k"),P("a"),.012,"iron",hold="L"),rod("rope end",P("a"),P("b"),.014,"iron",hold="L"),rod("knob",P("b"),P("c"),.021,"iron",hold="L")])
    # ---- preacher curls: the upper arms lie on a slope
    LP_=6; SP_=S(LP_)+np.array([-.0155,.0077])
    def pre(AR,x=.05): return dict(a=rad(AR),E=SP_+.272*np.array([-math.sin(rad(AR)),-math.cos(rad(AR))]),dn=np.array([-math.sin(rad(AR)),-math.cos(rad(AR))]),un=np.array([math.cos(rad(AR)),-math.sin(rad(AR))]))
    def cu(AR,u,one=False,b0=31,b1=95):
        a=rad(AR); b=rad(AR+b0+b1*u); d=dict(root=RT,lean=LP_,**SEATED,bones={**B(-3,-4),"clavicle.L":[0,-14,0]}); arm=dict(upper=[-.02,-math.sin(a),-math.cos(a)],fore=[-.03,-math.sin(b),-math.cos(b)],handle=[1,0,0],square=False)
        if not one: return {**d,**arm}
        return {**d,**{k+"L":v for k,v in arm.items() if k!="square"},**HANGR}   # 28 Dec 22:40: the free arm hangs down (first it hung in the air in front of the pad); the pad ends before the free arm
    def pad(AR,w=.60,up=.0,l=.36,x=0,nw=.345,nd=.145,t=6,pd=.070,side=0):   # 29 Dec 2026: the pad goes up to the armpits (it ended 11 cm over the elbow); a cut-out nw wide, nd deep for the chest; t = degrees flatter than the arm, which is thicker near the shoulder
        g=pre(AR); d=pre(AR+t)["dn"]; c=g["E"]-d*(l/2-.15+up)+g["un"]*pd; py=float(g["E"][0]+.02*g["dn"][0]+.077*g["un"][0])-.09; return [box("arm pad",[w,l,.05]+([nw,nd] if nw else []),[x,*c.round(4).tolist()],90-AR-t,"pad"),box("pad post",[.06,.06,float(c[1])-.10],[0,py-.02,(float(c[1])-.10)/2]),box("pad arm",[.06,.08,.05],[0,py-.004,float(c[1])-.085]),box("front foot",[.24,.12,.05],[0,py-.02,.025]),box("floor beam",[.08,abs(py)+.10,.05],[0,py/2,.025])]+([box("side arm",[side,.05,.04],[side/2,py-.004,float(c[1])-.105])] if side else [])
    pz=[0,-1.42,.12]
    CH["cable_preacher_curl"]=C_("Cable Preacher Curl","biceps","forearms",72,8,U(1.1,.9,2.4,.2),J(7),G(lambda u:cu(47,u),7),at=AT,env={"FA_BIC":"1"},track=lambda q,I:bar_(q,pz),**FR,machine=seat(Z)+pad(47)+tower("",pz,(0,-1))+barp(pz,.30))
    CH["single_arm_cable_preacher_curl"]=C_("Single-Arm Cable Preacher Curl","biceps","forearms",70,8,U(1.1,.9,2.4,.2),J(7),G(lambda u:cu(47,u,True),7),at=AT,env={"FA_BIC":"1","FA_ONE_SIDE":"L"},track=lambda q,I:dee(q,"L",[.20,*pz[1:]]),**FR,machine=seat(Z)+pad(47,w=.26,x=.312,nw=0,side=.33)+tower("",[.20,*pz[1:]],(0,-1))+deep_("L",[.20,*pz[1:]]))
    for key,name,AR in(("machine_bicep_curl","Machine Biceps Curl",47),("preacher_curl","Preacher Curl Machine",47)):
        g=pre(AR); E=g["E"]; py=float((E-g["dn"]*.115+g["un"]*.09)[0]); L_=.355
        def tk(q,I,E=E): m=(W(q,"L")[0]+W(q,"R")[0])/2; c=np.array([m[1],m[2]]); r=un(c-E)*.0; o={"m":m.tolist()}; [o.update({"e"+s:[k*.31,*m[1:].tolist()]}) for s,k in(("L",1),("R",-1))]; v=c-E; w=E-un(v)*.0; o["w"]=[.31,*(E+v*.55).tolist()]; return o
        CH[key]=C_(name,"biceps","forearms",76,8,U(1.1,.9,2.3,.2),J(7),G(lambda u,AR=AR:cu(AR,u),7),at=AT,env={"FA_BIC":"1"},track=tk,**FR,
            machine=seat(Z)+pad(AR,.50)+[rod("handle bar",P("eL"),P("eR"),.0155,"chrome",hold=True)]+two(lambda s,k,E=E:rod("lever "+s,[k*.31,*E.round(4).tolist()],P("e"+s),.018))+two(lambda s,k,E=E:rod("axle "+s,[k*.27,*E.round(4).tolist()],[k*.35,*E.round(4).tolist()],.032,"chrome"))+two(lambda s,k,E=E,py=py:rod("axle holder "+s,[k*.335,*E.round(4).tolist()],[k*.335,py-.02,.05],.018))+[box("holder foot",[.74,.08,.05],[0,py-.02,.025])])
    # ---- concentration curl with a low cable
    CC=CH["concentration_curl"]; pc=[.17,-1.02,.12]
    CH["cable_concentration_curl"]=dict({k:v for k,v in CC.items() if k not in("draw","props")},name="Cable Concentration Curl",env={**CC["env"],"FA_ONE_SIDE":"L","FA_FORE":"1","FA_FORE_TOP":"low"},yaw=-24,pitch=11,keys=U(1.1,.8,2.2,.2),track=lambda q,I:dee(q,"L",pc),machine=CC["machine"]+tower("",pc,(0,-1),1.7)+deep_("L",pc))
    # ---- lying on the floor, curl from the low pulley
    zL=.105; rL=[0,.0,zL]; py_=[0,-1.30,.14]
    def lc(u):
        a=.5; e0=15.; b=a+e0+(126-e0)*u; s=1; ua=rad(a); fb=rad(b); return dict(root=rL,lean=-90,foot=[.13,-.86,.074,0,0,4,0],knee=[.10,-.3,1],upper=[.14,-math.cos(ua),math.sin(ua)],fore=[.02,-math.cos(fb),math.sin(fb)],handle=[1,0,0],square=True,exact=True,bones=B(4,6))
    CH["lying_cable_curl"]=C_("Lying Cable Curl","biceps","forearms",78,40,U(1.1,.9,2.4,.2),J(7),G(lc,7),at=AT,env={"FA_BIC":"1"},track=lambda q,I:bar_(q,py_),**FR,machine=tower("",py_,(0,-1),1.0)+barp(py_,.29)+[MAT and box("mat",[.70,1.75,.012],[0,.10,-.004],0,"pad",check=False)])
    # ---- triceps: only the forearms move; w = the way of the upper arm off upright (+ = to the front), the forearm goes back over the head
    def tri(w,b,x=-.24,xf=-.02): a=rad(w); c=rad(w-b); return dict(upper=[x,-math.sin(a)*.97,math.cos(a)*.97],fore=[xf,-math.sin(c),math.cos(c)])
    CLV={"clavicle.L":[0,4,12]}
    pn=[0,.86,2.0]
    def kt(u): b=124-106*u; c=rad(60-b); return KN(35,**tri(60,b,-.10,-.10+.07*u),handle=[0,math.cos(c),math.sin(c)],square=True,bones={**B(-4,-6),**CLV})
    kx=lambda f:{**f,"leg":dict(flex=35,out=1,knee=90,ankle=60)}
    CH["kneeling_cable_triceps_extension"]=C_("Kneeling Cable Triceps Extension","triceps","",80,8,U(1.1,.9,2.4,.2),J(7),G(lambda u:kx(kt(u)),7),at=AT,env={"FA_TRI":"1"},track=lambda q,I:rope_(q,pn,.22,sg=1),**FR,machine=tower("",pn,(0,1),2.2)+ropep(pn)+[MAT])
    pm=[0,1.42,.14]; BKi=lambda l,L=.77:seat(Z)+[back(-l,RT,l=L,off=.079,at=L/2-.01)]
    CH["incline_cable_triceps_extension"]=C_("Incline Cable Triceps Extension","triceps","",80,8,U(1.3,.8,2.4,.2),J(7),G(lambda u:dict(root=RT,lean=-45,**SEATED,exact=True,**tri(-6+4*u,107-95*u,-.05,.0),handle=[-1,0,0],square=False,bones={**B(float(__import__("os").environ.get("NK","-20")),float(__import__("os").environ.get("HD","6"))),**CLV}),7),at=AT,env={"FA_TRI":"1"},track=lambda q,I:bar_(q,pm),**FR,
        machine=BKi(-45,float(__import__("os").environ.get("BL",".88")))+[box("rear post",[.08,.08,.70],[0,.40,.35]),box("rear foot",[.50,.09,.05],[0,.40,.025]),box("floor beam",[.08,.65,.05],[0,.10,.025])]+tower("",pm,(0,1),1.7)+barp(pm,.23))
    pj=[0,1.62,.30]; BN=[back(90,rF,1.16,.070,.28,.28),box("bench rail",[.08,1.0,.05],[0,.26,BF-.105])]+[p for n,y in(("front",-.14),("rear",.56)) for p in(box("bench post "+n,[.07,.07,BF-.13],[0,y,(BF-.13)/2]),box("bench foot "+n,[.46,.08,.04],[0,y,.02]))]
    D=[[0,"start"],[2.6,"end"],[2.8,"end"],[4.1,"start"],[4.5,"start"]]
    CH["cable_skull_crusher"]=C_("Cable Skull Crusher","triceps","",80,8,D,J(7),G(lambda u:dict(root=rF,lean=-90,**LG,exact=True,**tri(8,12+100*u,-.05),handle=[-1,0,0],square=False,bones={**LN,**CLV}),7),at=AT,env={"FA_TRI":"1"},track=lambda q,I:bar_(q,pj),**FR,machine=BN+tower("",pj,(0,1),1.7)+barp(pj,.23))
    def lr(u): b=20+112*u; c=rad(-17-b); return dict(root=rF,lean=-90,**LG,**tri(-17,b,-.05,-.06+.02*u),handle=[0,math.cos(c),math.sin(c)],square=True,bones={**LN,**CLV})
    CH["lying_rope_triceps_extension"]=C_("Lying Rope Triceps Extension","triceps","",80,8,D,J(7),G(lr,7),at=AT,env={"FA_TRI":"1"},track=lambda q,I:rope_(q,pj,.22,sg=1),**FR,machine=BN+tower("",pj,(0,1),1.7)+ropep(pj))
