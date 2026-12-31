"""free_legs.py: machines for the legs (28 Dec 2026), for free.py. Card group G of REVIEW-2026-12-27/experts/new2.md. The working leg is the left one (near the camera).
The leg press and the leg extension take the machine of our drawn clips (specs/leg_press.json, leg_extension.json), so all relatives stand on the same machine."""
import json, math, numpy as np
from free_machines import box,rod,P,two,seat,back
from free_hinge import root,shs,hips,sm
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
TH,SHN=.4705,.4486
def knee2(h,a,s=1):
    """the knee between a hip and an ankle (y, z) in the side view; s = 1: on the front (-y, up) side"""
    h,a=np.asarray(h,float),np.asarray(a,float); v=a-h; d=min(float(np.linalg.norm(v)),TH+SHN-1e-6); t=(TH*TH-SHN*SHN+d*d)/(2*d); e=v/np.linalg.norm(v); n=np.array([e[1],-e[0]]); n=n if (n@np.array([-1,.6])>0)==(s>0) else -n; return h+e*t+n*math.sqrt(max(0,TH*TH-t*t))
def heel(pitch,yaw=0,x=.11,top=.13,y=0.,base=0.):
    """ankle place and turn of a foot whose ball stays at (y - .158, top) on a step; base = how the step itself is turned"""
    a=rad(pitch); b=rad(base); B=np.array([0,y-.158,top])+np.array([0,-math.sin(b),math.cos(b)])*.0292; an=np.array([0,.158*math.cos(a)-.0456*math.sin(a),.158*math.sin(a)+.0456*math.cos(a)]); c,s=math.cos(rad(yaw)),math.sin(rad(yaw)); v=B+np.array([-an[1]*s+.158*s,an[1]*c,0])+[0,0,an[2]]; return [x+float(v[0]),float(v[1]),float(v[2]),pitch,0,yaw,-(pitch-base)]
pit=lambda u:-17+54*u
def parts_of(key,tr,skip=()):
    """the machine of an old recipe for the flow engine: a part that hung on the foot hangs on the track point, a round part is a rod along x"""
    o=[]; D=json.load(open(f"D:/Apps/ForgeAI/wt-tbar-clip/tools/exercise-anim/specs/{key}.json",encoding="utf8")); q=lambda v:P(tr,*v["off"]) if isinstance(v,dict) and v.get("bone")=="foot.L" else v
    for p in D["machine"]["parts"]:
        if p["name"] in skip or any(isinstance(p.get(k),dict) and "along" in p[k] for k in("at","a","b")): continue
        p={k:(q(v) if k in("at","a","b") else v) for k,v in p.items() if k not in("role",)}
        if p["shape"]=="cyl":
            r,h=p["size"]; c=p.pop("at"); p.pop("rot",None); mv=lambda c,d:P(tr,c["off"][0]+d,*c["off"][1:]) if isinstance(c,dict) else [c[0]+d,*c[1:]]; p.update(shape="rod",size=[r],a=mv(c,-h/2),b=mv(c,h/2))
        o.append(p)
    return o
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; J=lambda n:[f"p{i}" for i in range(n)]; HAM={**LEG,"FA_HAM":"1"}; AT={"start":0,"end":1}
    grips=lambda x,c,ax,post:[r for s,m in(("L",1),("R",-1)) for r in(rod("grip "+s,[m*x,*(np.array(c)-np.array(ax)*.062).round(4).tolist()],[m*x,*(np.array(c)+np.array(ax)*.062).round(4).tolist()],.016,"chrome",hold=True),rod("grip stem "+s,[m*x,*(np.array(c)+np.array(ax)*.062).round(4).tolist()],[m*x,*post],.012,"chrome",hold=True))]
    # ---- standing leg curl: hips and thighs on a pad, the roller goes round the left knee
    HP=.09; hz=HP+.988
    def sl(u): return dict(root=root(0,hz,15),lean=15,footR=[-.115,.02,HP+.074,0,0,-6,0],kneeR=[-.08,-1,0],legL=dict(flex=15,out=1,knee=4+101*u,ankle=4),hand=[.17,-.50,1.135],handle=[-1,0,0],pole=[.7,-.5,-.6],bones={**NECK,"neck01":[-3,0,0],"head":[-4,0,0]})
    def r1(q,I):
        k,a=(np.asarray(I["L"][n],float) for n in("knee","ankle")); d=un((a-k)*[0,1,1]); n=np.array([0,-d[2],d[1]]); r=a-d*.06+n*.100; g=lambda x,p:[x,*p[1:].tolist()]; return {"r1":g(.03,r),"r2":g(.21,r),"o":g(.275,r),"k":g(.275,k),"w1":g(.30,r-d*.05),"w2":g(.36,r-d*.05)}
    CH["standing_leg_curl"]=C_("Standing Leg Curl","hamstrings","calves",118,10,U(1.1,.4,2.2,.2),SE,{"start":sl(0),"end":sl(1)},at=AT,env={**HAM,"FA_CALF":"1","FA_ONE_SIDE":"L"},track=r1,place="free",hand="bar",
        machine=[rod("roller",P("r1"),P("r2"),.050,"pad"),rod("roller axle",P("r2"),P("o"),.012,"chrome"),rod("lever",P("k"),P("o"),.018),rod("lever head",P("k",-.03,0,0),P("k",.03,0,0),.042,"chrome"),rod("small plate",P("w1"),P("w2"),.075,"iron"),
            box("step",[.28,.62,HP],[-.165,-.02,HP/2],0,"iron"),box("hip pad",[.40,.42,.07],[0,-.204,.905],90,"pad"),box("front post",[.10,.09,1.20],[0,-.315,.60]),box("base",[.62,.10,.05],[0,-.36,.025]),box("axle arm",[.33,.05,.05],[.16,-.30,hz-.47]),rod("axle holder",[.31,-.30,hz-.47],[.31,0,hz-.47],.018),rod("handle bar",[-.27,-.50,1.135],[.27,-.50,1.135],.0155,"chrome",hold=True),rod("handle arm",[0,-.30,1.135],[0,-.50,1.135],.018)])
    # ---- hip abduction and adduction: the thighs open like a book, the lower legs hang straight down
    Z=.47
    def ab(o_,l,x):
        r=[0,0,Z+.095]; c,s=math.cos(rad(l)),math.sin(rad(l)); hy,hz_=-.054*c-.012*s,Z+.095+.012*c-.054*s; so,co=math.sin(rad(o_)),math.cos(rad(o_)); k=[.112+TH*so,hy-TH*co]; return dict(root=r,lean=l,foot=[k[0],k[1],hz_-SHN,0,0,o_,0],knee=[so,-co,.05],hand=[.275,-.06,Z+.10],handle=[0,-1,0],pole=[.5,-.9,-.2],bones={**NECK,"neck01":[(-3 if l>0 else 4),0,0],"head":[(-3 if l>0 else 3),0,0]})
    def abt(side,r_):
        def f(q,I):
            o={}
            for s,m in(("L",1),("R",-1)):
                h,k,a=(np.asarray(I[s][n],float) for n in("hip","knee","ankle")); d=un((k-h)*[1,1,0]); n=np.array([-d[1]*m,d[0]*m,0])*1.; n=n if n[0]*m>0 else -n; c=k+n*side*(.066+r_)*1.; ax=[m*.112,float(h[1]),.30]; e=c-d*.10; e2=[float(e[0]),float(e[1]),.30]; ft=a+d*.06; ft[2]=a[2]-.074-.019
                o.update({"a"+s:ax,"e"+s:e2,"m"+s:e.tolist(),"p"+s:(c+d*.03).tolist(),"q"+s:(c-d*(.20 if side>0 else .13)).tolist(),"f"+s:(ft+n*.07).tolist(),"g"+s:(ft-n*.07).tolist(),"b"+s:[m*.112,float(h[1]),float(ft[2])],"c"+s:ft.tolist()})
            return o
        return f
    def abm(r_): return seat(Z,-.10,.40)+[box("base",[.09,.95,.05],[0,-.12,.025]),box("rear foot",[.62,.09,.05],[0,.30,.025])]+[p for s,m in(("L",1),("R",-1)) for p in(rod("pad "+s,P("p"+s),P("q"+s),r_,"pad"),rod("pad post "+s,P("m"+s),P("e"+s),.016,hold=True),rod("arm "+s,P("a"+s),P("e"+s),.020),rod("axle "+s,[m*.112,-.054,.05],[m*.112,-.054,.33],.024,"chrome"),rod("rest arm "+s,P("b"+s),P("c"+s),.016),rod("foot rest "+s,P("f"+s),P("g"+s),.018,"iron"),rod("handle "+s,[m*.275,-.13,Z+.10],[m*.275,.01,Z+.10],.0155,"chrome",hold=True),rod("handle stem "+s,[m*.275,.01,Z+.10],[m*.16,.03,Z-.05],.0135))]+[box("axle bar",[.30,.06,.05],[0,-.054,.05])]
    def bk(l): return [back(-l if l<0 else -6,[0,(.0 if l<0 else .10),Z+.095]),box("rear post",[.09,.09,.62],[0,.24,.31]),box("rear beam",[.08,.22,.06],[0,.16,.40])]
    CH["hip_abduction_machine"]=C_("Hip Abduction Machine","abductors","glutes",73,26,U(1.0,1.2,2.6,.2),J(5),{f"p{i}":ab(4+36*i/4,12,0) for i in range(5)},at=AT,env=LEG,track=abt(1,.045),place="free",hand="bar",machine=abm(.045)+bk(12))
    CH["hip_adduction_machine"]=C_("Hip Adduction Machine","adductors","",-25,1,U(1.4,.9,2.4,.2),J(5),{f"p{i}":ab(40-36.5*i/4,-7,0) for i in range(5)},at=AT,env={**LEG,"FA_HEM":".125"},track=abt(-1,.040),place="free",hand="bar",machine=abm(.040)+bk(-7))
    # ---- hip thrust machine: the shoulder blades rest on the edge of a low pad, a belt over the fold of the hips pulls a lever
    HY=float(__import__('os').environ.get('HY','.08'))   # the grips stand behind the hips: the hand does not hide the belt (29 Dec 2026)
    def ht(u):
        w=u; l=-49-41*w; h=np.array([0.,.300+.230*math.sin(rad(90*u))**1.0]); 
        ul=np.array([-math.sin(rad(l)),math.cos(rad(l))]); fl=np.array([-math.cos(rad(l)),-math.sin(rad(l))]); c=h+ul*.33-fl*.112; h=h+np.array([.33,.42])-c if False else np.array([h[0]+(.330-c[0]),h[1]+(.418-c[1])])   # the back stays on the edge of the pad
        return dict(root=root(float(h[0]),float(h[1]),l),lean=l,foot=[.18,-.47,.074,0,0,12,0],knee=[.12,-.6,1],hand=[.33,HY,.43],handle=[0,0,1],square=True,pole=[1,-.3,-.5],bones={**NECK,"neck01":[7+5*w,0,0],"head":[7+6*w,0,0]})
    BR,BJ=5,13
    def hb(q,I):
        r=np.asarray(q["root"][:3],float); a=rad(q["root"][3]); c,s=math.cos(a),math.sin(a); tr=lambda x,y,z:[x,float(r[1]+y*c-z*s),float(r[2]+z*c+y*s)]
        o={}; B_,C_2=(np.array(v,float) for v in([(0,-.190,.045),(.09,-.188,.040),(.158,-.148,.030),(.198,-.086,.012)],[(0,-.190,.083),(.09,-.188,.078),(.158,-.150,.066),(.198,-.090,.044)]))
        f_=1+.19*max(0,1-(abs(q["root"][3])-49)/41); o["f0"],o["f1"],o["f2"]=tr(0,0,0),tr(0,f_,0),tr(0,0,1)   # the space of the strap: it goes with the hips, a little fuller in front when he sits low
        o["b3"]=tr(*((B_+C_2)/2)[3]); o.update({n+"R":[-v[0],*v[1:]] for n,v in list(o.items())}); y=o["b3"][1]+.02; e=[.225,y,o["b3"][2]-.13]; o["e"]=e; o["eR"]=[-e[0],*e[1:]]; return o
    AX=[.66,.11]
    OUT=.016   # over the shorts, which are thicker than the skin
    def strap():   # one smooth flat belt over the fold of the hips, 5 cm wide rows between two edge lines, round the front from side to side (29 Dec 2026; rods, thick or thin, looked like a rolled towel)
        B_,C_2=(np.array(v,float) for v in([(0,-.190,.045),(.09,-.188,.040),(.158,-.148,.030),(.198,-.086,.012)],[(0,-.190,.083),(.09,-.188,.078),(.158,-.150,.066),(.198,-.090,.044)])); z=[]
        for k in range(BR):
            t=-.35+1.7*k/(BR-1); R_=B_+(C_2-B_)*t; r=[]
            for j in range(BJ): w=3*j/(BJ-1); i=min(int(w),2); a_,b_,c_,d_4=R_[abs(i-1)]*([-1,1,1] if i==0 else [1,1,1]),R_[i],R_[i+1],R_[min(i+2,3)]; g=w-i; r.append(.5*((2*b_)+(-a_+c_)*g+(2*a_-5*b_+4*c_-d_4)*g*g+(-a_+3*b_-3*c_+d_4)*g**3))
            r=[v+OUT*un(np.array([v[0]*.8,v[1]+.03,0.])) for v in r]; z+=[[-v[0],v[1],v[2]] for v in r[:0:-1]]+[v.tolist() for v in r]
        return dict(name="belt",shape="strap",size=[.018,BR,*[round(float(x),5) for v in z for x in v]],frame=[P("f0"),P("f1"),P("f2")],mat="chrome",role="belt",check=False)
    CH["hip_thrust_machine"]=C_("Hip Thrust Machine","glutes","hamstrings",76,16,U(1.1,1.0,2.4,.2),J(7),{f"p{i}":ht(i/6) for i in range(7)},at=AT,env=HAM,track=hb,place="free",hand="bar",
        machine=[box("back pad",[.62,.20,.12],[0,.425,.358],0,"pad"),box("pad base",[.50,.10,.28],[0,.45,.16]),box("base",[.10,1.55,.05],[0,-.05,.025]),box("rear foot",[.70,.10,.05],[0,.66,.025]),box("foot plate",[.70,.40,.012],[0,-.55,-.0045],0,"iron")]+two(lambda s,m:rod("axle holder "+s,[m*.225,.66,.05],[m*.225,*AX],.02))+[rod("lever "+(s or "L"),[m*.225,*AX],P("e"+s),.018) for s,m in(("",1),("R",-1))]+[strap()]+[rod("belt end "+(s or "L"),P("b3"+s),P("e"+s),.012,"chrome",check=False) for s in("","R")]+[rod("lever cross",[-.225,*AX],[.225,*AX],.018,"chrome")]
            +two(lambda s,m:rod("handle "+s,[m*.33,HY,.33],[m*.33,HY,.51],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle post "+s,[m*.33,HY,.33],[m*.33,HY,.03],.0155,"chrome",hold=True)))
    # ---- glute kickback machine: forearms on a rest, the left foot pushes a plate back; the plate hangs on a lever
    KB=np.array([0.,.978]); LK=45; S_=shs(*KB,LK); XK=KB+np.array([.30,.02]); p0=KB+np.array([-.103,-.655]); p1=KB+np.array([.712,-.548]); R_=float(np.linalg.norm(p0-XK)); g0=math.atan2(p0[0]-XK[0],-(p0[1]-XK[1])); g1=math.atan2(p1[0]-XK[0],-(p1[1]-XK[1])); R1=float(np.linalg.norm(p1-XK))
    def gk(u):
        g=g0+(g1-g0)*u; r_=R_+(R1-R_)*u; a=XK+r_*np.array([math.sin(g),-math.cos(g)]); return dict(root=root(*KB.tolist(),LK),lean=LK,footL=[.10,*a.tolist(),32+26*u,0,3,0],kneeL=[.03,-1,-.35],footR=[-.115,-.02,.074,0,0,-6,0],kneeR=[-.08,-1,0],upper=[.06,-.04,-1],fore=[-.10,-1,.10],handle=[0,-.1,1],square=True,pole=[.5,-.6,-.6],bones={**NECK,"neck01":[-5,0,0],"head":[-7,0,0]})
    def gt(q,I):
        a=np.asarray(q["foot.L"][:3],float); p=rad(q["foot.L"][3]); f=np.array([0,-math.cos(p),-math.sin(p)]); n=np.array([0,math.sin(p),-math.cos(p)]); g=lambda k,m,x:(np.array([x,a[1],a[2]])+f*k+n*m).tolist(); h=np.asarray(q["hand.L"][:3],float); return {"h1":g(-.055,.092,.03),"h2":g(-.055,.092,.215),"t1":g(.16,.092,.03),"t2":g(.16,.092,.215),"c":g(.05,.092,.215),"o":g(.05,.092,.29)}
    ez=float(S_[1])-.272; 
    CH["glute_kickback_machine"]=C_("Glute Kickback Machine","glutes","hamstrings",80,8,U(1.1,.8,2.4,.2),J(7),{f"p{i}":gk(i/6) for i in range(7)},at=AT,env=HAM,track=gt,place="free",hand="bar",
        machine=[rod("plate heel",P("h1"),P("h2"),.018,"iron"),rod("plate toe",P("t1"),P("t2"),.018,"iron"),rod("plate side 1",P("h1"),P("t1"),.014,"iron"),rod("plate side 2",P("h2"),P("t2"),.014,"iron"),rod("plate arm",P("c"),P("o"),.014),rod("lever",[.29,*XK.tolist()],P("o"),.020),rod("axle",[.25,*XK.tolist()],[.34,*XK.tolist()],.032,"chrome"),box("side post",[.05,.09,float(XK[1])],[.36,float(XK[0]),float(XK[1])/2]),box("side foot",[.09,.80,.05],[.36,.05,.025]),box("floor bar",[.80,.09,.05],[0,-.56,.025]),box("long bar",[.09,.60,.05],[.36,-.30,.025]),
            box("arm rest",[.52,.30,.07],[0,float(S_[0])-.16,ez-.048-.035],0,"pad"),box("rest post",[.10,.10,ez-.12],[0,-.56,(ez-.12)/2])]+two(lambda s,m:rod("handle "+s,[m*.191,float(S_[0])-.399,ez-.055],[m*.191,float(S_[0])-.3895,ez+.11],.0155,"chrome",hold=True))+[box("handle bar",[.42,.05,.04],[0,float(S_[0])-.390,ez-.075]),box("handle beam",[.06,.16,.04],[0,float(S_[0])-.33,ez-.10])])
    # ---- leg press on the drawn machine: one leg, and calves
    LP=dict(root=[0,0,.42],lean=-63); HL=np.array([-.0138,.4735]); e_=np.array([-.7071,.7071]); GR=dict(hand=[.30,-.0852,.4551],handle=[0,-.469,.883],square=True,pole=[.5,-.8,-.2]); LPB={**NECK,"neck01":[8,0,0],"head":[6,0,0]}; A0=np.array([-.634,1.1485])   # the foot stands lower on the plate than in the drawn leg press, so the hip bend is the 75-80 of the card; the sled itself stays on its rails (OFF)
    OFF=.16*np.array([.7071,.7071]); UP_=.060*np.array([.7071,.7071])-.006*e_   # one leg: the foot stands in the middle of the plate, the plate stays (29 Dec 2026)
    PG=grips(.30,(-.0852,.4551),(.469,-.883),(-.0365,.2762))
    def sp(u): a=A0+UP_-e_*.32*u; return dict(LP,footL=[.075,*a.tolist(),-135,0,5,0],kneeL=[.12,.75,.8],footR=[-.525,-.30,.074,0,0,-44,0],kneeR=[-1.1,-1,1.3],**{k:v for k,v in GR.items() if k!="hand"},handL=GR["hand"],handR=[.30,-.0758,.4375],poleR=[1,.2,.3],bones=LPB)
    ft=lambda q,I:{"f":[.205,*(np.array(q["foot.L"][1:3],float)+OFF).tolist()]}
    ft1=lambda q,I:{"f":[.205,*(np.array(q["foot.L"][1:3],float)+OFF*.100/.16).tolist()]}
    CH["single_leg_press"]=C_("Single-Leg Press","quads","glutes",88,10,[[0,"start"],[2.2,"end"],[2.3,"end"],[3.7,"start"],[3.9,"start"]],J(7),{f"p{i}":sp(i/6) for i in range(7)},at=AT,env=LEG,track=ft1,place="free",hand="bar",machine=[({**p,"at":[.060,*p["at"][1:]],"size":[.240,*p["size"][1:]]} if p["name"]=="seat" else {**p,"at":[.055,*p["at"][1:]],"size":[.17,*p["size"][1:]]} if p["name"]=="seat plate" else {**p,"at":{**p["at"],"off":[p["at"]["off"][0],round(p["at"]["off"][1]-.032,4),round(p["at"]["off"][2]-.032,4)]}} if p["name"]=="foot plate" else p) for p in parts_of("leg_press","f")]+[rod("rail R",[-.345,.0698,.05],[-.345,-1.0153,1.1352],.02)]+PG)
    n0=un(e_); td=np.array([.7071,.7071])   # n0 = the way of the sled, td = from the heel to the toes on the plate
    def cal(u):
        p=-163+53*u; a_=heel(p,0,.13,0,0,-135); an=np.array(a_[1:3])-np.array([-.158,0]); lo,hi=-.35,.35; B0=A0-(np.array(heel(-163,0,.13,0,0,-135)[1:3])-np.array([-.158,0]))   # an = the ankle from the point of the plate under the ball
        for _ in range(50):
            m=(lo+hi)/2
            if float(np.linalg.norm(B0+n0*m+an-HL))>.9168: hi=m
            else: lo=m
        return p,B0+n0*lo,B0+n0*lo+an
    def short(ps):   # calf raise: the foot plate ends just under the balls of the feet, so the heels are free
        for p in ps:
            if p["name"]=="foot plate": p["size"]=[.74,.27,.03]; p["at"]=P("f",-.205,-.0912+.1025-.007,.0346+.1025+.007)
            if p["name"] in("plate pin","pin holder") or p["name"].startswith("weight plate"):   # behind the plate, so that the feet are free to see
                for k in("at","a","b"):
                    if isinstance(p.get(k),dict): p[k]={**p[k],"off":[p[k]["off"][0],p[k]["off"][1]+.062,p[k]["off"][2]+.174]}
                if p["name"].startswith("weight plate"): p["size"]=[.13,*p["size"][1:]]
            if p["name"] in("sled frame","pin holder"): p.pop("mirror",None); p["at"]={**p["at"],"off":[-.205,*p["at"]["off"][1:]]}; p["size"]=[.07,*p["size"][1:]]   # one beam in the middle, between the feet
            if p["name"]=="plate pin": p["a"]={**p["a"],"off":[-.205,*p["a"]["off"][1:]]}
        return ps
    def cr_(u): p,B,a=cal(u); return dict(LP,foot=[.13,*a.tolist(),p,0,0,-(p+135)],knee=[.03,.75,.8],**GR,bones=LPB)
    def ct(q,I):
        p=q["foot.L"][3]; a=np.asarray(q["foot.L"][1:3],float); B=a-(np.array(heel(p,0,.13,0,0,-135)[1:3])-np.array([-.158,0])); c=B+np.array(heel(-135,0,.13,0,0,-135)[1:3])-np.array([-.158,0])+OFF+n0*.003; return {"f":[.205,float(c[0]),float(c[1])]}
    CH["leg_press_calf_raise"]=C_("Leg Press Calf Raise","calves","",70,8,U(1.0,1.2,2.2,.3),J(9),{f"p{i}":cr_(i/8) for i in range(9)},at=AT,env={"FA_CALF":"1","FA_HEM":"0.15"},track=ct,place="free",hand="bar",machine=short(parts_of("leg_press","f"))+PG)
    # ---- seated leg press: the plate slides level on a rail
    ZS=.47; LS=-22; rS=[0,0,ZS+.095]; c_,s_=math.cos(rad(LS)),math.sin(rad(LS)); HS=np.array([-.054*c_-.012*s_,ZS+.095+.012*c_-.054*s_]); PT=-82
    def pr(u):
        k=90-82*u; D=math.sqrt(TH**2+SHN**2+2*TH*SHN*math.cos(rad(k)))**1; dz=.12; dx=.065; y=float(HS[0])-math.sqrt(D*D-dz*dz-dx*dx); return dict(root=rS,lean=LS,foot=[.177,y,float(HS[1])+dz,PT,0,11,0],knee=[.14,-.3,1],hand=[.27,-.10,ZS+.02],handle=[0,-1,0],pole=[.7,-.6,-.2],bones={**NECK,"neck01":[7,0,0],"head":[6,0,0]})
    CH["seated_leg_press"]=C_("Seated Leg Press","quads","glutes adductors",76,10,U(1.2,.2,2.2,.2),J(7),{f"p{i}":pr(i/6) for i in range(7)},at=AT,env=LEG,track=lambda q,I:{"p":[0,float(q["foot.L"][1])-.096,float(HS[1])+.12+.055],"b":[0,float(q["foot.L"][1])-.115,.16]},place="free",hand="bar",
        machine=seat(ZS,-.10,.40)[:2]+[back(-LS,rS),box("rear post",[.09,.09,.60],[0,.34,.30]),box("rear beam",[.08,.40,.06],[0,.17,.37]),box("rail 1",[.05,1.75,.05],[.10,-.45,.12],0,"chrome"),box("rail 2",[.05,1.75,.05],[-.10,-.45,.12],0,"chrome"),box("rear foot",[.70,.09,.10],[0,.36,.05]),box("front foot",[.70,.09,.10],[0,-1.28,.05]),box("foot plate",[.62,.035,.46],P("p",0,-.007,0),8,"iron"),box("carriage",[.32,.16,.06],P("b"),0),rod("plate post",P("b"),P("p",0,-.02,-.10),.035),box("weights",[.34,.14,.62],[0,-1.33,.36],0,"iron")]+two(lambda s,m:rod("handle "+s,[m*.27,-.17,ZS+.02],[m*.27,-.03,ZS+.02],.0155,"chrome",hold=True))+two(lambda s,m:rod("handle stem "+s,[m*.27,-.03,ZS+.02],[m*.10,.0,ZS-.09],.0135)))
    # ---- single-leg extension on the drawn machine
    KX=np.array([-.5188,.6917]); ank=lambda a:KX+SHN*np.array([-math.sin(rad(a)),-math.cos(rad(a))])
    def se(u): a=4+84.5*u; f=lambda b,m,x:[x,*ank(b).tolist(),-(b+8),0,0,0]; return dict(root=[0,0,.62],lean=-21,footL=f(a,1,.1122),kneeL=[0,-1,1],footR=f(1,-1,-.1122),kneeR=[0,-1,1],hand=[.29,-.075,.5702],handle=[0,-.90,.436],square=True,pole=[.8,-.6,-.2],bones={**NECK,"neck01":[6,0,0],"head":[6,0,0]})
    def st(q,I):
        k,a=(np.asarray(I["L"][n],float) for n in("knee","ankle")); v=a-k; d=un(v*[0,1,1]); n=np.array([0,d[2],-d[1]]); g=lambda t,m:[0,*(k+v*t+n*m)[1:].tolist()]; return {"r":g(.7994,.0729),"l":g(.8194,.0729),"w":g(.62,.0566)}
    CH["single_leg_extension"]=C_("Single-Leg Extension","quads","",50,20,U(1.1,.8,3.0,.2),J(5),{f"p{i}":se(i/4) for i in range(5)},at=AT,env=LEG,track=st,place="free",hand="bar",
        machine=[p for p in parts_of("leg_extension","f",("back pad","head pad holder","head pad","back beam","rear post"))]+[back(21,[0,0,.62],.84),box("back beam",[.07,.84,.05],(np.array([0,0,.62])+.42*np.array([0,math.sin(rad(21)),math.cos(rad(21))])+.130*np.array([0,math.cos(rad(21)),-math.sin(rad(21))])).tolist(),90-21),box("rear post",[.07,.07,.82],[0,.2272,.41])]+grips(.29,(-.075,.5702),(.90,-.436),(-.0047,.4387))+[rod("round pad",P("r",.025,0,0),P("r",.21,0,0),.05,"pad",check=False),rod("pad axle",P("r",-.285,0,0),P("r",.025,0,0),.012,"chrome"),rod("lever arm",[-.285,*KX.tolist()],P("l",-.285,0,0),.02),rod("turning point",[-.31,*KX.tolist()],[-.26,*KX.tolist()],.045,"iron"),rod("plate pin",P("w",-.285,0,0),P("w",-.415,0,0),.02,"chrome"),rod("weight plate 1",P("w",-.31,0,0),P("w",-.35,0,0),.16,"iron"),rod("weight plate 2",P("w",-.354,0,0),P("w",-.394,0,0),.16,"iron")])
    # ---- donkey calf raise: bent forward, forearms on a rest, the pad lies on the back of the hips
    ZR=.98; Lg=lambda k:math.sqrt(TH**2+SHN**2+2*TH*SHN*math.cos(rad(k))); YH=-.075
    hzd=lambda u:(lambda f:f[2]+math.sqrt(Lg(7)**2-(YH-f[1])**2-.02**2))(heel(pit(u),3,.13)); SZ=float(shs(YH,hzd(.5),86.5)[1])
    def dk(u):   # the shoulders stay at one height over the rest, only the hips go up
        f=heel(pit(u),3,.13); hz_=hzd(u); l=60.
        while float(shs(YH,hz_,l)[1])>SZ: l+=.05
        S=shs(YH,hz_,l); return dict(root=root(YH,hz_,l),lean=l,foot=f,knee=[.05,-1,0],upper=[.07,-.12,-1],fore=[-.05,-1,.02],handle=[0,-.06,1],square=True,pole=[.5,-.6,-.6],bones={**NECK,"neck01":[-6,0,0],"head":[-8,0,0]})
    def dt(q,I):
        r=np.asarray(q["root"][:3],float); a=rad(q["root"][3]); c,s=math.cos(a),math.sin(a); p=[0,float(r[1]+.090*c+.018*s),float(r[2]-.018*c+.090*s)]; e=(np.asarray(I["L"]["elbow"],float)+I["R"]["elbow"])/2; h=np.asarray(q["hand.L"][:3],float); return {"p":p,"e":[0,float(e[1]),float(e[2])],"h":[0,float(h[1]),float(h[2])]}
    f0=dk(.5); 
    CH["donkey_calf_raise"]=C_("Donkey Calf Raise","calves","",80,6,U(1.0,.9,2.2,.6),J(7),{f"p{i}":dk(i/6) for i in range(7)},at=AT,env={"FA_CALF":"1","FA_HEM":"0.15"},track=dt,place="free",hand="bar",
        machine=[box("arm rest",[.56,.27,.07],[0,-.80,SZ-.272-.052-.035],0,"pad"),box("rest post",[.09,.09,SZ-.38],[0,-.80,(SZ-.38)/2]),box("step",[.56,.30,.13],[0,-.158+.012-.15,.065]),box("base",[.60,.80,.04],[0,-.55,.02]),rod("hip pad",P("p",-.17,0,0),P("p",.17,0,0),.060,"pad"),rod("pad lever",P("p"),[0,.78,1.02],.024),box("rear post",[.10,.10,1.05],[0,.80,.525]),box("rear foot",[.70,.10,.05],[0,.80,.025]),box("floor beam",[.10,1.20,.04],[0,.28,.02])])
    # ---- seated calf raises on a bench: a padded bar on the thighs, or one leg with a dumbbell
    BT=.47; rB=[0,.535,BT+.076]; hB=np.array([.535-.054*math.cos(rad(3))-.012*math.sin(rad(3)),BT+.076+.012-.003])
    def thigh(f,back_,up): k=knee2(hB,f[1:3]); d=un(k-hB); n=np.array([d[1],-d[0]]); n=n if n[1]>0 else -n; return k-d*back_+n*up,d,n
    BENCH=[box("bench",[.30,1.10,.08],[0,.945,BT-.04],0,"pad"),box("bench rail",[.08,.95,.05],[0,.945,BT-.105])]+[box("bench post "+n,[.07,.07,BT-.13],[0,y,(BT-.13)/2]) for n,y in(("front",.565),("rear",1.345))]+[box("bench foot "+n,[.46,.08,.04],[0,y,.02]) for n,y in(("front",.565),("rear",1.345))]+[box("block",[.60,.30,.10],[0,-.158+.012-.15,.05],0,"frame")]
    def sbar(u): f=heel(pit(u),4,.115,.10); c,d,n=thigh(f,.085,.120); return dict(root=rB,lean=1.5,foot=f,knee=[.06,-1,.4],hand=[.39,*c.tolist()],handle=[-1,0,0],pole=[1,-.1,-.5],bones=NECK)
    CH["seated_barbell_calf_raise"]=C_("Seated Barbell Calf Raise","calves","",60,8,U(1.0,1.2,2.2,.5),J(7),{f"p{i}":sbar(i/6) for i in range(7)},at=AT,env={"FA_CALF":"1","FA_HEM":"0.15"},track=lambda q,I:{"w":[0,*map(float,q["hand.L"][1:3])]},place="free",hand="bar",
        machine=BENCH+[rod("bar",P("w",-.66,0,0),P("w",.66,0,0),.014,"chrome",held=True),rod("bar pad",P("w",-.20,0,0),P("w",.20,0,0),.047,"pad")]+two(lambda s,m:rod("sleeve "+s,P("w",m*.66,0,0),P("w",m*.90,0,0),.025,"chrome"))+two(lambda s,m:rod("plate "+s,P("w",m*.68,0,0),P("w",m*.72,0,0),.16,"iron")))
    from free_hand import flat as FH_
    def thigh_(f,tl=12): c,d,n=thigh(f,.108,.077); return c,d,un(n+math.tan(rad(tl))*d)   # the dumbbell stands on the top line of the thigh, not square to the bone
    def sdb(u):
        f=heel(pit(u),4,.115,.10); c,d,n=thigh_(f); g=lambda k:c+n*k; q_,fb_=FH_("R",[-.085,*(g(.246)+d*.0).tolist()],[0,*(-n).tolist()],[-.95,*(d*.31).tolist()],(3,4,3)); return dict(root=rB,lean=1.5,footL=f,kneeL=[.06,-1,.4],footR=[-.13,-.02,.074,0,0,-6,0],kneeR=[-.06,-1,.4],handL=[.115,*g(.1365).tolist()],handleL=[0,*n.tolist()],**q_,pole=[1,.1,-.5],bones={**NECK,"neck01":[4,0,0],"head":[5,0,0],**fb_})
    def dbt(q,I):
        f=q["foot.L"]; c,d,n=thigh_(f); g=lambda k:[.115,*(c+n*k).tolist()]; return {"a":g(.014),"b":g(.074),"c":g(.184),"d":g(.244)}
    CH["seated_dumbbell_calf_raise"]=C_("Seated Dumbbell Calf Raise","calves","",55,8,U(1.0,1.2,2.2,.5),J(7),{f"p{i}":sdb(i/6) for i in range(7)},at=AT,env={"FA_CALF":"1","FA_HEM":"0.15","FA_ONE_SIDE":"L"},track=dbt,place="free",hand="bar",
        machine=[({**p,"size":[.24,.30,.10],"at":[.125,p["at"][1],.05]} if p["name"]=="block" else p) for p in BENCH]+[rod("bell low",P("a"),P("b"),.078,"iron"),rod("bell handle",P("b"),P("c"),.016,"chrome"),rod("bell top",P("c"),P("d"),.078,"iron",held=True)])
