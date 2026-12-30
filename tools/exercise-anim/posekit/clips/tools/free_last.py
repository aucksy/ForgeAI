"""free_last.py: the last clips (28 Dec 2026), for free.py: ball knee tuck, Hindu push-up, burpee, wrist and finger moves, get-up, swimming. Cards: REVIEW-2026-12-27/experts/new2.md. The left side is the one the camera sees; head at -y when the body faces the floor."""
import math, numpy as np
from free_machines import box,rod,P,two
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
TH,SHN,TR=.4705,.4486,.4840   # hip-knee, knee-ankle, middle of the shoulders - middle of the hips
def add(CH,C_,LEG,NECK,QUAD):
    J=lambda n:[f"p{i}" for i in range(n)]; U=lambda a,b,c,d,s="start",e="end":[[0,s],[a,e],[a+b,e],[a+b+c,s],[a+b+c+d,s]]; AT={"start":0,"end":1}; HD={"neck01":[-4,0,0],"head":[-4,0,0]}
    PALM=dict(aim=[-.0954,.9075,.4091],handle=[-.9945,-.1045,0]); DN=dict(aim=[0,.9125,.4091],handle=[-1,0,0])
    # ==== ball knee tuck: hands on the floor, the ball rolls from the middle of the shins to the tops of the feet; the lower legs always lie on the ball
    RB=.26; HY=-.10; SY,SZ=-.084,.570; C0=.29; RS_=lambda u:float(np.interp(u,[0,.25,.5,.75,1],[.012,.006,.008,.006,.024]))   # RS = the thickness of the leg over the ball
    def kt(u,y0=None):   # y0 = place of the ball at the start; the ball rolls on the floor and under the leg (5 cm of help at the end, where the foot is thinner than the shin)
        hz=.590+.115*u; hy=SY+math.sqrt(TR**2-(hz-SZ)**2); th=rad(6.4+88.6*u); ky=hy+TH*math.cos(th); kz=hz-TH*math.sin(th); lo,hi=-5.,70.; R=RB+RS_(u)
        for _ in range(40):
            t=(lo+hi)/2; c,s_=math.cos(rad(t)),math.sin(rad(t)); by=ky+C0*c+R*s_ if y0 is None else (ky+(C0+.05*u+y0-RB*rad(t))*c+R*s_)/(1+c); d=(by-R*s_-ky)/c
            if kz+d*s_<RB+R*c: lo=t
            else: hi=t
        return dict(hz=hz,ky=ky,t=t,az=kz+SHN*s_,by=by,hy=hy,kz=kz,d=d)
    Y0=kt(0)["by"]; kt0=kt; kt=lambda u:kt0(u,Y0)
    def ktp(i,n):
        u=i/n; k=kt(u); th=math.degrees(math.atan2(k["ky"]-k["hy"],k["hz"]-k["kz"])); return dict(root=[0,k["hy"],k["hz"]],lean=86+14*u,leg=dict(flex=max(0,100*u),knee=6+118*u,ankle=50,toes=12),vars={"root.1":k["hy"],"root.2":k["hz"],"lean":86+14*u,"leg.flex":100*u,"leg.knee":6+118*u},goal=[["shs",1,SY],["shs",2,SZ],["hip.L",2,k["hz"]],["knee.L",1,k["ky"]],["ankle.L",2,k["az"]]],hand=[.235,HY,-.0005],**PALM,pole=[.8,-.15,-1],bones={**HD,"clavicle.L":[4,0,0],"spine04":[3*u,0,0],"spine03":[3*u,0,0]})
    BK=[(i/8,kt(i/8)) for i in range(9)]
    def btr(q,I):   # the ball lies under the lower leg: u from the knee's place
        y=float(I["L"]["knee"][1]); u=float(np.interp(-y,[-k["ky"] for _,k in BK],[a for a,_ in BK])); return {"c":[0,kt(u)["by"],RB]}
    CH["stability_ball_knee_tuck"]=C_("Stability Ball Knee Tuck","abs obliques","front_delts",78,-9,U(1.0,.5,2.0,.3),J(9),{f"p{i}":ktp(i,8) for i in range(9)},at=AT,plant=True,env=LEG,track=btr,machine=[dict(name="ball",shape="ball",size=[RB],at=P("c"),mat="pad")],**QUAD)
    # ==== Hindu push-up: V, dive with the chest close to the floor, up with straight arms and low hips, back to the V. Hands and toes never move
    TY=1.17
    def pch(x,y):   # a soft way through the points that never swings past one
        x,y=np.array(x,float),np.array(y,float); h=np.diff(x); d=np.diff(y)/h; m=np.zeros(len(x))
        for i in range(1,len(x)-1):
            if d[i-1]*d[i]>0: a,b=2*h[i]+h[i-1],h[i]+2*h[i-1]; m[i]=(a+b)/(a/d[i-1]+b/d[i])
        def f(t): i=int(min(len(h)-1,max(0,np.searchsorted(x,t)-1))); s=(t-x[i])/h[i]; return float((2*s**3-3*s*s+1)*y[i]+(s**3-2*s*s+s)*h[i]*m[i]+(3*s*s-2*s**3)*y[i+1]+(s**3-s*s)*h[i]*m[i+1])
        return f
    # v, dive, low, up, end, back, back 2, v: heel height, hip bend, height of the shoulders, five back joints (low to high), neck, head, way of the elbows, shoulder blade; then the first guess of the solver
    HK_=dict(fp=[46,48,52,54,56,54,50,46],fx=[96,74.6,13,-2,-21,41,73,96],sz=[.450,.335,.223,.33,.5694,.549,.542,.450],s5=[0,0,0,-4,-9,-7,-1,0],s4=[0,0,0,-5,-10,-8,-1,0],s3=[0,0,0,-5,-9,-7,-1,0],s2=[0,0,0,-4,-7,-5,-1,0],s1=[0,0,0,-2,-4,-3,0,0],nk=[2,-6,-20,-14,-8,-5,-1,2],hd=[2,-6,-18,-14,-10,-5,-1,2],px=[.8,.8,.7,.5,.5,.7,.8,.8],py=[.3,.1,-.15,-.4,-.5,-.3,0,.3],cl=[4,2,0,0,0,4,5,4],
        r1=[.59,.41,.27,.23,.22,.28,.49,.59],r2=[.88,.726,.478,.24,.233,.52,.847,.88],le=[138,132.6,113,83,64,78,115.7,138],an=[-18,-21.7,-26.6,-30.7,-20,-13,-7.3,-18]); HF={k:pch(range(8),v) for k,v in HK_.items()}
    def hp(t):
        g=lambda k:HF[k](t); return dict(root=[0,g("r1"),g("r2")],lean=g("le"),leg=dict(flex=g("fx"),knee=4,ankle=g("an"),toes=-g("fp"),out=.4),vars={"root.1":g("r1"),"root.2":g("r2"),"lean":g("le"),"leg.ankle":g("an"),"leg.toes":-g("fp"),"leg.turn":0.},goal=[["toe.L",0,.115],["shs",2,g("sz")],["toe.L",1,TY],["toe.L",2,.0335],["sole.L",0,0],["foot.L",0,g("fp")]],hand=[.26,-.10,-.0005],**PALM,pole=[g("px"),g("py"),-1],bones={**{f"spine0{k}":[g(f"s{k}"),0,0] for k in range(1,6)},"neck01":[g("nk"),0,0],"head":[g("hd"),0,0],"clavicle.L":[g("cl"),0,0]})
    NH=28
    CH["hindu_push_up"]=C_("Hindu Push-Up","chest","front_delts triceps",80,7,[[0,"v"],[1.1,"low","linear"],[2.38,"end","linear"],[2.88,"end"],[4.58,"v2"],[4.88,"v2"]],J(NH+1),{f"p{i}":hp(7*i/NH) for i in range(NH+1)},at={"v":0,"low":2/7,"end":4/7,"v2":1},plant=True,us=[0,1/7,2/7,3/7,4/7,5/7,6/7],env={"FA_TRI":"1"},**QUAD)
    # ==== wrist moves: the forearm holds still, only the hand turns; the bar rolls into the half open fingers (tools/rollgrip.py)
    import json; from free_hinge import root,shs,sm; GF=json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/flathand.json")); NK2=lambda a,b_:{"neck01":[a,0,0],"head":[b_,0,0]}
    RG={k:json.load(open(f"D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/{k}.json")) for k in("barroll","hookroll","gripper")}
    def fing(k,w,s="L"):   # finger bones of one hand; w = 0 a fist, 1 half open
        G_=RG[k]; i=min(len(G_["w"])-2,int(np.searchsorted(G_["w"],w,side="right"))-1); i=max(0,i); f=(w-G_["w"][i])/(G_["w"][i+1]-G_["w"][i]); A,B=G_["angles"][i],G_["angles"][i+1]; mx=lambda a,b_:[x+(y-x)*f for x,y in zip(a,b_)] if isinstance(a,list) else [a+(b_-a)*f,0,0]
        return {f"finger{n}-{j}.{s}":mx(x,y) for n in A for j,(x,y) in enumerate(zip(A[n],B[n]),1)}
    def flatf(s="R"): return {f"finger{n}-{j}.{s}":(x if isinstance(x,list) else [x,0,0]) for n,v in GF["angles"].items() for j,x in enumerate(v,1)}
    def flat_on(p,n,f,lift=0.):   # a hand with flat fingers (flatf) beside a fist: palm at the point p, looking along n, fingers along f -> hand, handle, aim (left-hand values)
        n0=un(GF["n"]); y0=un(np.array([0,1.,0])-n0*n0[1]); z0=np.cross(n0,y0); N=un(n); F=un(np.array(f,float)-N*(N@np.array(f,float))); W=np.stack([N,F,np.cross(N,F)],1)@np.stack([n0,y0,z0],1).T; c=np.array([.03422,.10568,.00125]); return (np.array(p,float)-N*lift+W@(c-np.array(GF["c"]))).tolist(),(W@np.array([-.06744,.29604,.95279])).tolist(),(-un(W@c)).tolist()
    def rolled(k,q,s="L"):   # middle of the bar in the hand of side s, and its way; call it after flowkit.state
        import flowkit as FK; G_=RG[k]; a=q[f"bone:finger3-1.{s}"][0]; A=[v["3"][0] for v in G_["angles"]]; w=float(np.interp(-a,[-x for x in A],G_["w"])); M=FK.b.M[FK.b.i["wrist."+s]]; c=np.array([np.interp(w,G_["w"],[v[i] for v in G_["c"]]) for i in range(3)]); m=np.array([1 if s=="L" else -1,1,1]); return (M@np.r_[c*m,1])[:3],w
    def turned_hand(f0,n0,e):   # the hand on a still forearm: f0 = way of the forearm, n0 = way of the palm when the wrist is straight, e = degrees it bends to the palm (minus = back). Gives aim, the hand's way, the palm's way
        c,s=math.cos(rad(e)),math.sin(rad(e)); f0,n0=un(f0),un(n0); d=c*f0+s*n0; n=c*n0-s*f0; return un(-(.1057*d+.0342*n)).tolist(),d,n
    WK=[[0,"start"],[.6,"grip"],[1.8,"end"],[2.3,"end"],[4.0,"grip"],[4.7,"start"],[4.9,"start"]]; GR_=.2
    def wu(u,e0,e1,k0=6):   # u -> finger opening, wrist: first the fingers close, then the wrist curls
        w=1-sm(0,GR_,u) if u<GR_ else 0.; return w,(e0+k0*u/GR_ if u<GR_ else e0+k0+(e1-e0-k0)*(u-GR_)/(1-GR_))
    WU=[0,.1,GR_,.4,.6,.8,1]
    BARM=lambda L,pr,k="m":[rod("bar",P(k,-L,0,0),P(k,L,0,0),.014,"chrome",held=True)]+two(lambda s,m:rod("sleeve "+s,P(k,m*(L-.15),0,0),P(k,m*(L+.10),0,0),.022,"chrome"))+two(lambda s,m:rod("plate "+s,P(k,m*(L-.13),0,0),P(k,m*(L-.095),0,0),pr,"iron"))
    BENCH=lambda top,y,l=1.1,x=0.:[box("bench",[.30,l,.08],[x,y,top-.04],0,"pad"),box("bench rail",[.08,l-.15,.05],[x,y,top-.105])]+[box("bench post "+n,[.07,.07,top-.13],[x,y+k*(l/2-.15),(top-.13)/2]) for n,k in(("front",-1),("rear",1))]+[box("bench foot "+n,[.46,.08,.04],[x,y+k*(l/2-.15),.02]) for n,k in(("front",-1),("rear",1))]
    BZ=.45; HZ_=BZ+.100
    def bwc(u):
        w,e=wu(u,-50,55); S=shs(0,HZ_,39)+[0,.022]; E=np.array([-.268,.655]); f0=[-.02,-1,-.06]; aim,d,n=turned_hand(f0,[0,-.06,1],e); up=E-S; return dict(root=root(0,HZ_,39),lean=39,foot=[.19,-.475,.074,0,0,8,0],knee=[.16,-1,.3],upper=[-.005,*up.tolist()],fore=f0,exact=True,handle=[1,0,0],fist_aim=aim,pole=[.3,-.8,-.4],bones={"spine03":[2,0,0],"spine02":[3,0,0],"spine01":[3,0,0],**NK2(9,8),"clavicle.L":[0,0,8],**fing("barroll",w)})
    CH["barbell_wrist_curl"]=C_("Barbell Wrist Curl","forearms","",58,10,WK,["start","end"],{},fn=bwc,parts=6,knots=61,us=WU,at={"start":0,"grip":GR_,"end":1},env={"FA_FORE":"1"},track=lambda q,I:{"m":[0,*rolled("barroll",q)[0][1:].tolist()]},place="free",hand="bar",machine=BENCH(BZ,.40)+BARM(.62,.095))
    def bbc(u):
        w,e=wu(u,2,58); f0=[.06,.22,-1]; aim,d,n=turned_hand(f0,[0,1,.22],e); return dict(root=root(0,.990,2),lean=2,foot=[.13,0,.074,0,0,8,0],knee=[.12,-1,0],upper=[.21,.31,-1],fore=f0,exact=True,handle=[-1,0,0],fist_aim=aim,pole=[.4,-.9,0],bones={**NK2(-2,-2),"clavicle.L":[0,11,2],**fing("hookroll",w)})
    CH["behind_the_back_wrist_curl"]=C_("Behind-the-Back Wrist Curl","forearms","",138,8,WK,["start","end"],{},fn=bbc,parts=6,knots=61,us=WU,at={"start":0,"grip":GR_,"end":1},env={"FA_FORE":"1"},track=lambda q,I:{"m":[0,*rolled("hookroll",q)[0][1:].tolist()]},place="free",hand="bar",fill=1.25,offset=[0,0,.25],machine=BARM(.66,.100))   # the picture ends under the knees: only the hands move
    B1=.46; YB=-.47   # kneeling behind a bench that lies across: its near and far edge at YB +-.145
    def dwc(u):
        w,e=wu(u,-48,55); w*=.35; hy,hz,l=.0,.530,52.5; hR,xR,aR=flat_on([.27,YB-.03,B1],[0,0,-1],[-.25,-1,0]); S=shs(hy,hz,l); f0=[-.02,-1,-.075]; aim,d,n=turned_hand(f0,[0,-.075,1],e); E=np.array([YB-.145-.030+.273,B1+.043]); up=E-S
        return dict(root=root(hy,hz,l),lean=l,leg=dict(flex=l,out=2,knee=90,ankle=60),vars={"root.1":.0,"root.2":.55,"leg.knee":90},goal=[["knee.L",1,0],["knee.L",2,.06],["ankle.L",2,.075]],upperL=[.0,*up.tolist()],foreL=f0,exact=True,handleL=[1,0,0],fist_aimL=aim,poleL=[.4,-.8,-.4],handR=hR,handleR=xR,fist_aimR=aR,poleR=[1,-.4,.1],bones={"spine03":[2,0,0],"spine02":[2,0,0],"spine01":[2,0,0],**NK2(6,6),**fing("barroll",w),**flatf("R")})
    def dbt_(q,I):
        import flowkit as FK; m,w=rolled("barroll",q); x=un(FK.b.M[FK.b.i["wrist.L"]][:3,:3]@np.array([-.0674,.2960,.9528])); return {k:(m+x*v).tolist() for k,v in(("a",-.118),("b",-.068),("c",.068),("d",.118))}
    CH["single_arm_dumbbell_wrist_curl"]=C_("Single-Arm Dumbbell Wrist Curl","forearms","",40,10,WK,["start","end"],{},fn=dwc,parts=6,knots=61,us=WU,at={"start":0,"grip":GR_,"end":1},env={"FA_FORE":"1","FA_ONE_SIDE":"L"},track=dbt_,place="free",hand="bar",
        machine=[{**p,"at":[p["at"][1]+.05,YB,p["at"][2]],"size":[p["size"][1],p["size"][0],p["size"][2]]} for p in BENCH(B1,0,1.0)]+[rod("pad seam",[-.45,YB-.145,B1-.004],[.55,YB-.145,B1-.004],.0045,"frame")]+[rod("handle",P("b"),P("c"),.0145,"chrome",held=True),rod("head 1",P("a"),P("b"),.046,"iron"),rod("head 2",P("c"),P("d"),.046,"iron")])
    # ==== kettlebell clean and press, left arm: from between the feet to the rack, overhead, and the same way back
    KT=8.1; tk=lambda t:(sm(.20,1.88,t)*(1-sm(5.95,7.95,t)),sm(2.3,3.7,t)*(1-sm(4.3,5.7,t)))   # clean, press
    KC=[0,.3,.5,.7,.85,1]; KF={k:pch(KC,v) for k,v in dict(hz=[float(__import__("os").environ.get("KHZ",".730")),.868,.956,.982,.988,.988],hy=[.212,.122,.050,.012,.001,0],l=[float(__import__("os").environ.get("KLN","72.5")),44,20,7,3,2],x=[.045,.085,.135,.160,.145,.105],px=[.25,.6,.7,.4,.15,.0],py=[-.7,-.8,-1,-1,-.4,.35],pz=[-.1,-.1,-.2,-.4,-.9,-1.]).items()}
    import os; CX=float(os.environ.get("CX","-11.2")); DB,DU,Y0,YT,ZT=map(float,os.environ.get("KCD",".035,-.018,-.150,-.010,2.134").split(","))   # 31 Dec 2026: flat back all the way (spine -5, shoulders behind its line), as in the deadlifts
    def kcp(u):
        t=u*KT; c,p=tk(t); g=lambda k:KF[k](c); hy,hz,l=g("hy"),g("hz"),g("l"); S=shs(hy,hz,l); S=[S[0]+.016*(1-c)-DU*math.sin(rad(l))+DB*math.cos(rad(l)),S[1]+.050*(1-c)+DU*math.cos(rad(l))+DB*math.sin(rad(l))]; y=pch(KC,[Y0,S[0]-.010,-.225,-.245,-.234,-.203])(c); x=g("x"); R_=.6545-.0105*sm(0,.40,c); drop=math.sqrt(R_**2-(.205-x)**2-(y-S[0])**2)
        z=(S[1]-drop)*(1-sm(.30,.62,c))+pch([0,.36,.6,.75,.9,1],[0,.80,1.00,1.20,1.41,1.505])(c)*sm(.30,.62,c); v_=np.array([x-.205,y-S[0],z-S[1]]); d_0=float(np.linalg.norm(v_)); v_*=(R_+.003-.003*math.log1p(math.exp(min(600,(R_+.003-d_0)/.003))) if d_0>R_-.03 else d_0)/d_0; x,y,z=float(.205+v_[0]),float(S[0]+v_[1]),float(S[1]+v_[2]); a=[.105,-.203,1.505]; b_=[.212,YT,ZT]; x,y,z=(v+(w-v0)*p for v,w,v0 in zip((x,y,z),b_,a)); x+=.10*math.sin(math.pi*p); y-=.03*math.sin(math.pi*p)
        # the hand turns round the bell (29 Dec 2026, look 5j: before, the bell stood upside down on the fist): f = way of the forearm, reckoned from two bones; tau = turn of the hand on it (0 palm down, 90 thumb up, over 90 palm up)
        a_=rad(l); po=np.array([g("px")+.6*p,0,0])+g("py")*np.array([0,-math.cos(a_),-math.sin(a_)])+(g("pz")+.5*p)*np.array([0,-math.sin(a_),math.cos(a_)]); H_=np.array([x,y,z]); So=np.array([.205,S[0],S[1]]); D_=H_-So; dl=float(np.linalg.norm(D_)); dv=D_/dl; pp=un(po-dv*(po@dv)); ca=min(1,max(-1,(.30**2+dl*dl-.365**2)/(2*.30*dl))); El=So+.30*(dv*ca+pp*math.sqrt(1-ca*ca)); f=un(H_-El)
        ep=math.degrees(math.asin(max(-1,min(1,f[2])))); tau=rad(float(np.interp(ep,[-90,-76,-62,-45,-10,20,45,62,90],[-20,0,70,122,132,128,115,104,92]))*(1-p)); e1=un(np.array([-1.,0,0])+f*f[0]); h=(math.cos(tau)*e1+math.sin(tau)*np.cross(e1,f)).tolist()
        return dict(root=root(hy,hz,l),lean=l,foot=[.215,0,.074,0,0,14,0],knee=[.36,-1,0],handL=[x,y,z],handleL=h,square=True,poleL=[g("px")+.6*p,g("py"),g("pz")+.5*p],armR=dict(up=62-40*sm(0,.8,c),fwd=40-30*c,bend=16),handleR=[0,-1,0],poleR=[.4,-.9,0],bones={"spine03":[-2-2*(1-c),0,0],"spine02":[-3-2*(1-c),0,0],"spine01":[-5*(1-c),0,0],"neck01":[-15+13*c-5*p,0,0],"head":[-14+12*c-6*p,0,0],"clavicle.L":[CX,0,-8*(1-c)+9*p],"clavicle.R":[CX,0,0]})
    def ktr(q,I):
        h,ax=np.array(q["hand.L"][:3],float),un(np.array(q["hand.L"][3:6],float)); f=un(np.asarray(I["L"]["wrist"],float)-I["L"]["elbow"]); ep=math.degrees(math.asin(max(-1,min(1,f[2])))); ds=np.cross(ax,f); ph=math.degrees(math.atan2(-ds[2],-f[2])); ph=rad(min(117,max(-50,ph+360 if ph<-60 and f[2]>.1 else ph))); d=un(math.cos(ph)*f+math.sin(ph)*ds); k_=un(ax-d*(ax@d)); g=lambda k,x=0:(h+d*k+k_*x).tolist()   # the hand turns round the bell: on the way up the handle turns in the loose fingers
        return {"b":g(.172),"hl":g(0,.062),"hr":g(0,-.062),"kl":g(.085,.050),"kr":g(.085,-.050)}
    CH["kettlebell_clean_and_press"]=C_("Kettlebell Clean and Press","front_delts","triceps glutes hamstrings",56,8,[[0,"start"],[1.6,"rack","linear"],[4.0,"top","linear"],[KT,"end","linear"]],["start","end"],{},fn=kcp,parts=8,knots=109,us=[0,.75/KT,1.1/KT,1.9/KT,3.1/KT,4.0/KT,6.8/KT],at={"start":0,"rack":1.9/KT,"top":4.0/KT,"end":1},armroll=.9,env={"FA_CAP":"1","FA_TRI":"1","FA_HAM":"1","FA_ONE_SIDE":"L",**LEG},track=ktr,place="free",hand="bar",
        machine=[rod("handle",P("hl"),P("hr"),.0165,"iron",held=True)]+[rod("horn "+s,P("h"+s.lower()),P("k"+s.lower()),.0155,"iron",held=True) for s in "LR"]+[dict(name="bell",shape="ball",size=[.092],at=P("b"),mat="iron")])
    # ==== wrist roller: arms level and long, one wrist after the other bends back and winds the rope up; then slowly down again. The roller stands still in the room, so the forearms go up and down a little
    RR=.020; NW=12; TW_=.55; TD_=.70; T1_=NW*TW_; T2_=T1_+.5; RT_=T2_+NW*TD_+.4; hzR=.990; P0_,P1_=-18.,46.; RD0,RDG=.036,.0014;   # 29 Dec 2026 (look 5k): the plate goes the full way of the rope, .61 m; the rope lies in layers on a drum in the middle, each turn thicker
    SR=shs(.02,hzR,1)+[0,.021]; YR=float(SR[0])-.632; ZR=float(SR[1])-.010; AW={"t":0.}
    def rol(t):   # -> how far the left and the right hand look up, opening of the fingers, turn of the roller. One stroke = one hand winds while the other goes back, open, for its next grip
        x=t/TW_ if t<T1_ else float(NW) if t<T2_ else max(0.,NW-(t-T2_)/TD_); i=min(NW-1,int(x)); f=sm(0,1,x-i); a,b_=P0_+(P1_-P0_)*f,P1_+(P0_-P1_)*f; o=.6*math.sin(math.pi*f)
        return (a,b_,0.,o,(i+f)*rad(P1_-P0_)) if i%2==0 else (b_,a,o,0.,(i+f)*rad(P1_-P0_))
    def wrl(u):
        t=u*RT_; AW["t"]=t; a,b_,oa,ob,_=rol(t); o=dict(root=root(.02,hzR,1),lean=1,foot=[.13,0,.074,0,0,8,0],knee=[.11,-1,0],hand=[.135,YR,ZR],handle=[-1,0,0],pole=[1,-.05,-.8],bones={**NK2(5,6),**fing("barroll",oa,"L"),**fing("barroll",ob,"R")})
        for s,e in(("L",a),("R",b_)):
            c,k=math.cos(rad(e)),math.sin(rad(e)); w=.1057*np.array([-c,k])+.0342*np.array([-k,-c]); o["fist_aim"+s]=un([0,*(-w)]).tolist(); dy=float(SR[0])-(YR-w[0]); dz=ZR-w[1]-float(SR[1]); back=math.sqrt(.5434**2-.075**2-dz*dz)-dy; o["bones"]["clavicle."+s]=[0,back/.0013,2]   # the shoulder goes with the hand, so the arm stays long
        return o
    LAY=[(0,1/3.,.0400),(1/3.,2/3.,.0460),(2/3.,1.,.0520)]
    def rop(q,I):   # th = turn of the roller; the rope fills one layer after the other from the left cheek to the right one
        th=rol(AW["t"])[4]; al=NW*rad(P1_-P0_); r=RD0+RDG*th; wound=lambda x:RD0*x+RDG*x*x/2; z=ZR-.185-(wound(al)-wound(th)); y=YR-r-.002; o={"a":[0,y,ZR],"b":[0,y,z+.085],"c":[0,y,z]}
        for i,(a,b_,_) in enumerate(LAY): f=min(1.,max(0.,(th/al-a)/(b_-a))); o[f"l{i}"]=[-.032,YR,ZR]; o[f"m{i}"]=[-.031+.062*f,YR,ZR]
        return o
    CH["wrist_roller"]=C_("Wrist Roller","forearms","",23,8,[[0,"start"],[T1_,"top","linear"],[T2_,"top2","linear"],[RT_-.4,"down","linear"],[RT_,"end","linear"]],["start","end"],{},fn=wrl,parts=8,knots=233,us=[0,.5*TW_/RT_,TW_/RT_,5.5*TW_/RT_,T1_/RT_,(T2_+4.5*TD_)/RT_,(T2_+9*TD_)/RT_],at={"start":0,"top":T1_/RT_,"top2":T2_/RT_,"down":(RT_-.4)/RT_,"end":1},env={"FA_FORE":"1"},track=rop,place="free",hand="bar",
        machine=[rod("roller",[-.215,YR,ZR],[.215,YR,ZR],RR,"frame",hold=True),rod("drum",[-.034,YR,ZR],[.034,YR,ZR],.034,"frame"),*[rod("cheek "+n,[m*.034,YR,ZR],[m*.040,YR,ZR],.058,"frame") for n,m in(("L",1),("R",-1))],*[rod(f"rope layer {i+1}",P(f"l{i}"),P(f"m{i}"),r,"pad") for i,(_,_,r) in enumerate(LAY)],rod("rope",P("a"),P("b"),.004,"pad"),rod("plate",P("c",0,-.014,0),P("c",0,.014,0),.09,"iron")])
    # ==== plate pinch: two smooth plates between straight fingers and the thumb; squat down, stand up, hold still, set them down (tools/pinchgrip.py)
    PN=json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/pinch.json")); PM,PD=(np.array(PN[k]) for k in("m","d")); PD=un(PD-PM*(PM@PD)); PW=np.stack([[-1.,0,0],[0,0,-1.],[0,-1.,0]],1)@np.stack([PM,PD,np.cross(PM,PD)],1).T; HC=np.array([.03422,.10568,.00125]); RPL=.125
    PC=PW@(np.array(PN["c"])-HC); PT_=6.4   # PC = from the middle of the hand to the middle of the plates
    def pip(u):
        t=u*PT_; s=sm(.3,1.9,t)*(1-sm(4.2,6.1,t)); sh_,th_,l=30*(1-s)+2*s,73.8*(1-s)+3*s,50.8*(1-s)+1.5; hy,hz=-.4486*math.sin(rad(sh_))+.4705*math.sin(rad(th_)),.074+.4486*math.cos(rad(sh_))+.4705*math.cos(rad(th_)); S=np.array([.212,*shs(hy,hz,l)])
        S0=np.array([.212,*shs(-.4486*math.sin(rad(30))+.4705*math.sin(rad(73.8)),.074+.4486*math.cos(rad(30))+.4705*math.cos(rad(73.8)),52.3)]); lo=np.array([.368,S0[1]-.02,RPL+.0005])-PC-S0; hi=.5440*un([.192,-.02,-1])+PW@HC; h=S+lo+(hi-lo)*s
        return dict(root=root(hy,hz,l),lean=l,foot=[.165,0,.074,0,0,10,0],knee=[.15,-1,0],handL=h.tolist(),handleL=(PW@np.array([-.06744,.29604,.95279])).tolist(),fist_aimL=(-un(PW@HC)).tolist(),poleL=[.6,-.9,0],armR=dict(up=14+30*(1-s),fwd=12+58*(1-s),bend=16+10*(1-s)),handleR=[0,-1,0],poleR=[.4,-.9,0],
            bones={"neck01":[-9*(1-s)-1,0,0],"head":[-9*(1-s)-1,0,0],"clavicle.L":[0,0,-3],"clavicle.R":[0,0,0],**{f"finger{n}-{j}.L":(x if isinstance(x,list) else [x,0,0]) for n,v in PN["angles"].items() for j,x in enumerate(v,1)},**fing("barroll",.8,"R")})
    CH["plate_pinch"]=C_("Plate Pinch","forearms","",16,8,[[0,"start"],[1.9,"end","linear"],[4.2,"hold","linear"],[PT_,"start2","linear"]],["start","end"],{},fn=pip,parts=7,knots=81,us=[0,.7/PT_,1.1/PT_,1.5/PT_,1.9/PT_,3/PT_,5.1/PT_],at={"start":0,"end":1.9/PT_,"hold":4.2/PT_,"start2":1},env={"FA_FORE":"1","FA_ONE_SIDE":"L"},track=lambda q,I:{"c":(np.array(q["hand.L"][:3],float)+PC).tolist()},place="free",hand="bar",
        machine=[rod("plate 1",P("c",-.0222,0,0),P("c",-.0008,0,0),RPL,"iron",held=True),rod("plate 2",P("c",.0008,0,0),P("c",.0222,0,0),RPL,"iron",held=True)])
    # ==== hand gripper, left hand: forearm level, thumb and spring up, one handle in the palm, the other in the fingers; only the fingers close (tools/gripfit.py). Close-up camera
    GG=RG["gripper"]; GX=np.array(GG["axis"],float); GSP=np.array(GG["spring"],float); GO=1.05   # opening: 1.05 = 4.9 cm of free gap at the lower end (31 Dec 2026, look 5x: .45 was 2.1 cm, half a movement)
    def grp(u):
        w=GO*(1-u); AW["gw"]=w; S=shs(0,.990,1); f0=un([.02,-1,.42]); aim,d,n=turned_hand(f0,[-1,0,0],-8); z=np.cross(n,d)
        return dict(root=root(0,.990,1),lean=1,foot=[.13,0,.074,0,0,8,0],knee=[.12,-1,0],upperL=[.10,-.52,-.85],foreL=f0.tolist(),exact=True,handleL=(np.stack([n,d,z],1)@np.array([-.06744,.29604,.95279])).tolist(),fist_aimL=aim,poleL=[.3,.9,-.4],armR=dict(up=7,fwd=4,bend=14),handleR=[0,-1,0],poleR=[.4,-.9,0],bones={"neck01":[12,10,0],"head":[13,10,0],"clavicle.L":[0,0,0],"clavicle.R":[0,0,0],**fing("gripper",w),**fing("barroll",.8,"R")})
    def gtr(q,I):
        import flowkit as FK; w=AW["gw"]; M=FK.b.M[FK.b.i["wrist.L"]]; g=lambda p:(M@np.r_[np.array(p,float),1])[:3].tolist(); h2=[[np.interp(w,GG["w"],[v[j][i] for v in GG["h2"]]) for i in range(3)] for j in(0,1)]; h1=GG["h1"]
        top=lambda a,c:np.array(a,float)+un(np.array(a,float)-np.array(c,float))*.016
        return {"a":g(h1[0]),"b":g(h1[1]),"c":g(h2[0]),"d":g(h2[1]),"s1":g(GSP-GX*.008),"s2":g(GSP+GX*.008),"s":g(GSP),"ta":g(GSP),"tc":g(GSP)}
    CH["hand_gripper"]=C_("Hand Gripper","forearms","",-78,14,[[0,"start"],[1.3,"end"],[2.3,"end2","linear"],[4.8,"start2"],[5.1,"start2"]],["start","end"],{},fn=grp,parts=6,knots=61,us=[0,.2,.4,.6,.8,1],at={"start":0,"end":1,"end2":1,"start2":0},env={"FA_FORE":"1","FA_ONE_SIDE":"L"},track=gtr,place="free",hand="bar",lens=223,fill=4.71,offset=[.0585,-.189,.457],
        machine=[rod("handle 1",P("a"),P("b"),.010,"chrome",held=True),rod("handle 2",P("c"),P("d"),.010,"chrome",held=True),rod("arm 1",P("a"),P("ta"),.0045,"chrome",held=True),rod("arm 2",P("c"),P("tc"),.0045,"chrome",held=True),rod("spring",P("s1"),P("s2"),.017,"iron",held=True)])
    # ==== burpee: squat with the hands between the feet, feet jump back, one push-up, feet jump in, jump up with the arms overhead. Shown slower than in a set (one in 5 s) so that each step can be seen
    from free_legs import heel; from free_push import PK9_ as PK9; TB_=5.1; YH=-.283; WF=np.array([.215,YH,-.0005]); n0_=un(GF["n"]); y0_=un(np.array([0,1.,0])-n0_*n0_[1]); CC=np.array(GF["c"]); CN,CY,CZ=float(CC@n0_),float(CC@y0_),float(CC@np.cross(n0_,y0_))
    hip_=lambda hy,hz,l:(root(hy,hz,l)[1],root(hy,hz,l)[2],l); pu_=lambda u:(lambda r:(r[0]+YH+.10,r[1]+.0125*(1-u),r[2]))([float(np.interp(u*8,range(9),[r[i] for r in PK9])) for i in range(3)])
    SQ_=hip_(.217,.4485,70); SK=[(0,hip_(0,.985,2)),(.10,hip_(0,.985,2)),(.55,hip_(.17,.70,46)),(.95,SQ_),(1.08,SQ_),(1.15,hip_(.207,.504,79)),(1.23,hip_(.198,.510,80)),(1.40,pu_(.02)),(1.60,pu_(0)),(2.15,pu_(.90)),(2.25,pu_(.90)),(2.72,pu_(0)),(2.84,pu_(0)),(2.98,hip_(.198,.512,80.5)),(3.05,hip_(.206,.501,78.5)),(3.12,SQ_),(3.22,SQ_),(3.48,hip_(.13,.74,38)),(3.70,hip_(-.02,1.078,7)),(3.875,hip_(-.03,1.224,3)),(4.05,hip_(-.02,1.060,6)),(4.35,hip_(.09,.880,22)),(4.95,hip_(0,.985,2)),(TB_,hip_(0,.985,2))]
    TK=[k for k,_ in SK]; RK_=[pch(TK,[v[i] for _,v in SK]) for i in range(3)]
    BF=dict(p=pch([0,.55,.95,1.08,1.20,1.40,2.84,3.0,3.12,3.22,3.52,3.70,3.875,4.05,4.35,4.6,TB_],[0,0,0,4,60,57.6,57.6,45,10,0,0,38,36,34,0,0,0]),   # turn of the foot, place of its ball, its height, sideways, toes out
        y=pch([0,1.08,1.22,1.40,2.84,2.99,3.12,TB_],[-.158,-.158,.52,1.052,1.052,.46,-.158,-.158]),z=pch([0,1.08,1.23,1.40,2.84,2.98,3.12,3.70,3.875,4.05,TB_],[0,0,.060,.0,.0,.065,0,0,.150,0,0]),x=pch([0,1.12,1.40,2.84,3.08,TB_],[.27,.27,.14,.14,.27,.27]),o=pch([0,1.08,1.40,2.84,3.12,TB_],[20,20,2,2,20,20]))
    KX,KY,KZ=(pch([0,.55,.95,1.12,1.37,2.88,3.08,3.22,3.42,3.70,4.05,4.35,TB_],v) for v in([.15,.66,.86,.82,.05,.05,.80,.80,.66,.15,.15,.25,.15],[-1,-1,-1,-1,-.3,-.3,-1,-1,-1,-1,-1,-1,-1],[0,0,0,0,-1,-1,0,0,0,0,0,0,0]))
    FF_=un([.14,-1,0])   # the fingers point a little out
    def bup(u,arm=True):
        t=u*TB_; ry,rz,l=(k(t) for k in RK_); hy,hz=ry-(.054*math.cos(rad(l))+.012*math.sin(rad(l))),rz+.012*math.cos(rad(l))-.054*math.sin(rad(l)); S=np.array([.205,*shs(hy,hz,l)]); W0=WF-FF_*CY-np.array([0,0,-1])*CN-np.array([1.,0,0])*0
        if not arm: v=W0-S; return math.degrees(math.atan2(-v[1],-v[2])),math.hypot(v[1],v[2])
        w=sm(.40,.95,t)*(1-sm(3.22,3.55,t)); over=sm(3.4,3.8,t)*(1-sm(4.05,4.6,t))
        if .95<=t<=3.22: W_=W0; ph=0.
        else:
            ph,r,x=(k(t) for k in AK); W_=np.array([x,S[1]-r*math.sin(rad(ph)),S[2]-r*math.cos(rad(ph))])
        d=np.array([0,-math.sin(rad(ph)),-math.cos(rad(ph))]); f=un(d*(1-w)+FF_*w); n=np.array([-1.,0,0])*(1-w)+np.array([0,0,-1.])*w; n=un(n-f*(n@f)); p=W_+f*CY+n*CN+np.cross(n,f)*0
        pt=BF["p"](t); fo=lambda m:(lambda q:[q[0],*q[1:]])(heel(pt,BF["o"](t),BF["x"](t),BF["z"](t),BF["y"](t)+.158))
        pl=[.4+.4*w-.60*sm(1.60,2.15,t)*(1-sm(2.25,2.72,t)),-.9*math.cos(rad(ph))*(1-w)-.15*w,-.9*math.sin(rad(ph))*(1-w)-1.*w]; hd=sm(.4,.95,t)*(1-sm(3.2,3.6,t))
        return dict(root=[0,ry,rz],lean=l,foot=fo(1),knee=[KX(t),KY(t),KZ(t)],flat=dict(at="room",p=p.tolist(),n=n.tolist(),f=f.tolist()),pole=pl,bones={"neck01":[-1-7*hd,0,0],"head":[-1-7*hd,0,0],"clavicle.L":[6*w,0,12*over]})
    a0_,a1_=bup(.95/TB_,False),bup(3.22/TB_,False); AK=[pch([0,.15,.55,.78,.95,3.22,3.45,3.70,3.875,4.05,4.40,4.95,TB_],v) for v in([5,5,20,10,a0_[0],a1_[0],35,140,166,160,50,5,5],[.531,.531,.520,.505,a0_[1]-.001,a1_[1],.50,.550,.580,.560,.50,.531,.531],[.262,.268,.256,.222,.215,.215,.222,.235,.225,.23,.27,.262,.262])]
    CH["burpee"]=C_("Burpee","quads","chest front_delts triceps glutes",78,8,[[0,"start"],[.95,"squat","linear"],[1.92,"plank","linear"],[2.52,"low","linear"],[3.10,"plank2","linear"],[3.74,"squat2","linear"],[4.52,"air","linear"],[5.78,"end","linear"]],["start","end"],{},fn=bup,parts=8,knots=205,us=[0,.55/TB_,1.0/TB_,1.23/TB_,1.6/TB_,2.2/TB_,2.98/TB_,3.17/TB_,3.5/TB_,3.875/TB_,4.35/TB_],at={"start":0,"squat":1.0/TB_,"plank":1.6/TB_,"low":2.2/TB_,"plank2":2.78/TB_,"squat2":3.17/TB_,"air":3.875/TB_,"end":1},env={**LEG,"FA_TRI":"1","FA_SPLIT_Z":"1.02"},**QUAD)
    # ==== Turkish get-up, bell in the left hand: lie, elbow, hand, hips up, leg under the body, half kneel, stand, and the same way back. Every joint of the trunk is given as a turn (long axis d, line of the shoulders s)
    import flowkit as FKT; euler=FKT.euler; TT_=19.4; TM=7.8   # TM = the middle in the old seconds of the tables below; since 29 Dec 2026 (look 5k) the film is slower, with half a second still in each pose: tw_ turns the seconds of the film into them
    def rotv(v,ax,a): ax=un(ax); return v*math.cos(a)+np.cross(ax,v)*math.sin(a)+ax*(ax@v)*(1-math.cos(a))
    def fromto(a,b_): c=np.cross(a,b_); n=np.linalg.norm(c); return (lambda v:np.asarray(v,float)) if n<1e-9 else (lambda v:rotv(np.asarray(v,float),c,math.atan2(n,float(a@b_))))
    V0=np.array([-.205,-.025,.471])
    def trunk_to(hip,sr,dz,bk):   # turn of the trunk: hips at `hip`, right shoulder toward `sr`, long axis with height dz, the back looking toward bk
        D_=un(np.array(sr,float)-hip); f=fromto(un(V0),D_); M0=np.stack([f(e) for e in np.eye(3)],1); best=None
        for a in np.linspace(-180,180,1441):
            M=np.stack([rotv(M0[:,i],D_,rad(a)) for i in range(3)],1); v=abs(M[2,2]-dz)+.6*(1-M[:,1]@un(bk))
            if best is None or v<best[0]-1e-9: best=(v,M)
        return best[1]
    PH1=PH2=np.array([-.662,.085,-.0005]); AL=[.170,-.560,.074]   # the support hand stays at one place, 50 deg from the side
    TG=dict(hip=[[0,0,.091],[-.04,-.02,.130],[-.02,-.02,.125],[-.10,-.13,.360],[-.170,-.08,.622],[-.03,-.110,.530],[.03,-.555,.988]])
    def eul_(M): return M
    TG["R"]=[euler((-90,0,0)),trunk_to(np.array(TG["hip"][1]),[-.424,.279,.325],.55,[.2,.65,-.7]),trunk_to(np.array(TG["hip"][2]),[-.317,.208,.476],.83,[.10,.80,-.5]),trunk_to(np.array(TG["hip"][3]),[-.484,.154,.560],.62,[.40,.88,-.2]),trunk_to(np.array(TG["hip"][4]),[-.603,.114,.572],.27,[.534,.847,0]),euler((2,0,0)),euler((2,0,0))]
    tw_=lambda t:float(np.interp(t,[0,.5,1.6,2.1,3.1,3.6,4.5,5.0,6.1,6.6,7.6,8.1,9.4,9.7],[0,.35,1.35,1.65,2.55,2.85,3.55,3.80,4.75,4.95,5.85,6.05,7.35,7.8]))
    TKK=[(0,.35),(1.35,1.65),(2.55,2.85),(3.55,3.80),(4.75,4.95),(5.85,6.05),(7.35,8.0)]   # each pose: comes at, leaves at (s)
    def seg(t):   # -> pose before, share of the way to the next one
        for i,(a,b_) in enumerate(TKK):
            if t<=b_: return (i,0.) if t>=a else (i-1,sm(TKK[i-1][1],a,t))
        return 6,0.
    def lin(K,t): i,f=seg(t); return np.array(K[i],float)+(np.array(K[min(6,i+1)],float)-np.array(K[i],float))*f
    def slerp(A,B,f):
        R_=B@A.T; a=math.acos(np.clip((np.trace(R_)-1)/2,-1,1))
        if a<1e-6: return A
        ax=np.array([R_[2,1]-R_[1,2],R_[0,2]-R_[2,0],R_[1,0]-R_[0,1]])/(2*math.sin(a)); return np.stack([rotv(A[:,k],ax,a*f) for k in range(3)],1)
    AKR=pch([0,3.80,4.12,4.40,4.75,4.95,5.70,6.05,6.45,6.90,7.35,9],[-.72,-.72,-.50,-.22,.060,.060,-.145,-.145,-.145,-.125,-.11,-.11]),pch([0,3.80,4.12,4.40,4.75,4.95,5.70,6.05,6.45,6.90,7.35,9],[-.70,-.70,-.44,-.16,.130,.130,.330,.330,.300,-.11,-.56,-.56]),pch([0,2.85,3.30,3.80,4.12,4.40,4.75,4.95,5.70,6.05,6.22,6.45,6.62,6.90,7.08,7.35,9],[.079,.079,.083,.083,.215,.222,.082,.082,.082,.082,.166,.200,.225,.245,.205,.074,.074])
    PFR=pch([0,3.55,4.30,4.75,5.70,6.05,6.45,6.90,7.35,9],[12,12,14,62,62,62,-14,12,0,0]); TOR=pch([0,5.9,6.45,6.75,9],[0,0,-76,0,0])
    KDR=[[-.2,-.1,1],[-.2,-.1,1],[-.2,-.1,1],[-.2,-.3,1],[-.534,-.847,-.35],[0,-1,-.45],[0,-1,0]]; KDL=[[.1,-.5,1],[.1,-.5,1],[.1,-.6,1],[.15,-1,.8],[.25,-1,.3],[.05,-1,0],[.05,-1,0]]
    HR=[PH1,PH1,PH2,PH2,PH2,[-.330,-.18,.42],[-.250,-.60,.86]]; NR=[[0,0,-1]]*5+[[1,0,0]]*2; FR=[[-.78,-.62,0],[-.78,-.62,0],[-.96,-.28,0],[-.96,-.28,0],[-.96,-.28,0],[0,-.1,-1],[0,-.1,-1]]
    def tst(t):   # everything of the get-up at the time t (0..TM) as turns and places, no euler numbers yet
        i,f=seg(t); R_=slerp(TG["R"][i],TG["R"][min(6,i+1)],f); h=lin(TG["hip"],t); a=np.array([k(t) for k in AKR]); H=h+R_@np.array([-.112,0,0]); kd=lin(KDR,t); v=a-H; D=float(np.linalg.norm(v)); L1,L2=FKT.LEN["thigh"],FKT.LEN["shin"]
        if D>.9175: a=H+v*.9175/D; v=a-H; D=.9175
        w=v/D; x=(L1*L1+D*D-L2*L2)/(2*D); p=un(kd-w*(kd@w)); K_=H+w*x+p*math.sqrt(max(0,L1*L1-x*x)); sg=un(a-K_); nu=un(p-sg*(p@sg)); pf=rad(PFR(t)); ta=math.cos(pf)*nu+math.sin(pf)*sg; do=-math.cos(pf)*sg+math.sin(pf)*nu
        F_=np.stack([np.cross(-ta,do),-ta,do],1); w_=sm(6.95,7.35,t); return R_,h,a,kd,slerp(F_,euler((0,0,-6)),w_) if w_>0 else F_
    bump_=lambda a,b_,t:math.sin(math.pi*(t-a)/(b_-a))**2 if a<t<b_ else 0.
    TBL=[]
    def table():
        n1=n2=None
        for k in range(161):
            R_,_,_,_,F_=tst(TM*k/160); n1=FKT.unwrap(R_,n1 or [-90,0,0]); n2=FKT.unwrap(F_,n2 or [-90,0,0]); TBL.append((n1,n2))
    import os as os_; NL_=float(os_.environ.get("TGN","-9"))
    def tgu(u):
        if not TBL: table()
        t=u*TT_; t=tw_(min(t,TT_-t)); R_,h,a,kd,F_=tst(t); h=h+np.array([0,0,.024*bump_(.20,1.6,t)]); t9=t+.29*sm(4.885,5.20,t); n1,n2=TBL[int(round(t/TM*160))]; r=FKT.unwrap(R_,n1); fr=FKT.unwrap(F_,n2); ro=h+R_@np.array([0,.054,-.012]); S=h+R_@np.array([-.205,-.025,.471])
        p=lin(HR,t)+np.array([0,0,.19*bump_(4.95,5.85,t)+.035*bump_(4.96,5.40,t)]); fd=un(lin(FR,t9)); nn=un(lin(NR,t9)); E1=np.array([-.424,.276,.056]); W_=p-fd*.07+np.array([0,0,.0256]); el=lin([(S+W_)/2+[-.06,.07,-.03],E1,(S+W_)/2+[-.1,.12,0],(S+W_)/2+[-.1,.12,0],(S+W_)/2+[-.1,.12,0],(S+W_)/2+[-.03,.2,0],(S+W_)/2+[-.03,.2,0]],t)+np.array([0,0,.03*bump_(.35,1.60,t)]); q_=R_.T@(el-(S+W_)/2); lie_=1-sm(1.0,2.4,t)
        mx=np.array([-1.,1,1]); hR,xR,aR=flat_on(p*mx,nn*mx,fd*mx); lk=1-sm(5.0,5.8,t); li_=sm(.15,.85,t); nk_=-4*lk*sm(1,2.4,t)+9*li_*(1-sm(.8,2.2,t))+NL_*(1-li_)   # eyes on the bell until the kneel, then to the front; NL_ = the head lies on the floor (30 Dec 2026, look 5v: it was 9 cm in the air)
        return dict(root=ro.tolist(),lean=r[0],roll=r[1],turn=r[2],footL=[*AL,0,0,8,0],footR=[*a.tolist(),*fr,TOR(t)],kneeL=lin(KDL,t).tolist(),kneeR=kd.tolist(),upperL=[.025,.0,1],foreL=[-.025,.0,1],exact=True,handleL=[-1,0,0],fist_aimL=turned_hand([0,0,1],[0,-1,0],0)[0],poleL=[.6,.5,0],handR=hR,handleR=xR,fist_aimR=aR,poleR=un([-q_[0],-q_[1],q_[2]]).tolist(),
            bones={"neck01":[nk_,30*lk*sm(.35,1.35,t),0],"head":[nk_,30*lk*sm(.35,1.35,t),0],"clavicle.L":[0,0,4],"clavicle.R":[0,0,0],**flatf("R")})
    def tgb(q,I):
        h,ax=np.array(q["hand.L"][:3],float),un(np.array(q["hand.L"][3:6],float)); f=un(np.asarray(I["L"]["wrist"],float)-I["L"]["elbow"]); d=un(-.638*f+.770*np.cross(ax,f)); g=lambda k,x=0:(h+d*k+ax*x).tolist(); return {"b":g(.172),"hl":g(0,.062),"hr":g(0,-.062),"kl":g(.085,.050),"kr":g(.085,-.050)}
    CH["turkish_get_up"]=C_("Turkish Get-Up","abs","front_delts obliques glutes",-76,9,[[0,"lie"],[1.85,"elbow","linear"],[3.35,"hand","linear"],[4.75,"hips","linear"],[6.35,"under","linear"],[7.85,"kneel","linear"],[TT_/2-.2,"stand","linear"],[TT_/2+.2,"stand2","linear"],[TT_,"end","linear"]],["start","end"],{},fn=tgu,parts=9,knots=389,us=[x/TT_ for x in(0,1.85,3.35,4.75,5.6,6.35,7.85,8.7,9.6)],at={"lie":0,"elbow":1.85/TT_,"hand":3.35/TT_,"hips":4.75/TT_,"under":6.35/TT_,"kneel":7.85/TT_,"stand":(TT_/2-.2)/TT_,"stand2":(TT_/2+.2)/TT_,"end":1},env={"FA_FRONT":"1",**LEG},track=tgb,place="free",hand="bar",
        machine=[rod("handle",P("hl"),P("hr"),.0165,"iron",held=True)]+[rod("horn "+s,P("h"+s.lower()),P("k"+s.lower()),.0155,"iron",held=True) for s in "LR"]+[dict(name="bell",shape="ball",size=[.080],at=P("b"),mat="iron")])
    # ==== stomach vacuum on hands and knees: only the belly moves (flow name "belly", metres to the spine; - = it hangs), small breaths in the hold
    CH["stomach_vacuum"]=C_("Stomach Vacuum","abs obliques","",78,0,[[0,"start"],[2.6,"end"],[3.6,"mid"],[4.6,"end"],[5.6,"mid"],[6.6,"end"],[8.0,"start"],[8.5,"start"]],["start","p1","p2","p3","mid","end"],{"start":dict(CH["bird_dog"]["poses"]["mid"],goal=[["knee.L",2,.055],["knee.L",1,0],["hip.L",1,0],["ankle.L",2,.08],["shs",2,.5700]],belly=-.025,bones={"neck01":[-2,0,0],"head":[-4,0,0],"spine05":[5,0,0],"spine04":[5,0,0],"spine03":[2,0,0]}),**{k:dict(base="start",belly=v) for k,v in dict(p1=-.010,p2=.010,p3=.029,mid=.046,end=.052).items()}},at={"start":0,"mid":.8,"end":1},us=[0,.4,1],env=LEG,**QUAD)
    # ==== swimming, front crawl: one full cycle = two arm strokes, one breath to the left. The swimmer stays in the picture, the lane line behind goes by at the height of the water
    WC=2.8; ZB=.95; ZW=ZB+.040   # seconds for a cycle (card 2.0-2.4: a little slower to see it), height of the hips, height of the water
    def ring(ts,vs):   # soft closed way through (time, value)
        n=len(ts); m=[(vs[(i+1)%n]-vs[i-1])/((ts[(i+1)%n]-ts[i-1])%1. or 1.) for i in range(n)]
        def f(t):
            t%=1.
            for i in range(n):
                a=ts[i]; b_=ts[(i+1)%n] if i<n-1 else ts[0]+1.
                if a<=t<=b_ or (i==n-1 and t<ts[0]):
                    t_=t if t>=a else t+1.; h=b_-a; x=(t_-a)/h; return (2*x**3-3*x*x+1)*vs[i]+(x**3-2*x*x+x)*h*m[i]+(3*x*x-2*x**3)*vs[(i+1)%n]+(x**3-x*x)*h*m[(i+1)%n]
        return f
    TS=[0,.15,.28,.42,.55,.64,.70,.82,.92]   # goes in, long, catch, pull, push, past the hip, elbow out, half way, reach
    SW={k:ring(TS,v) for k,v in dict(fw=[.640,.620,.440,.06,-.27,-.48,-.44,-.03,.46],dn=[.07,.10,.36,.46,.38,.12,-.05,-.10,-.08],ox=[-.01,-.01,.03,-.04,.005,.045,.105,.20,.09],
        f0=[0,0,0,-.10,0,.05,.42,.72,.10],f1=[-1,-1,-.35,-.10,.30,.85,.65,.10,-.95],f2=[-.22,-.08,-1,-1,-1,-.35,-.50,-.45,-.25],n0=[0,0,0,0,-.2,-.7,-.6,-.25,0],n1=[-.1,.1,.95,1,.95,.35,.5,.80,.35],n2=[-1,-1,-.35,-.1,.2,.5,.2,-.5,-.95],
        p0=[.6,.6,.75,.85,.6,.35,.3,.35,.5],p1=[-.9,-.9,-.85,-.55,-.7,-1,-1,-1,-1],p2=[.1,.1,.35,.1,-.1,-.1,0,.1,.1]).items()}
    def swm(u):
        rl=33*math.cos(2*math.pi*(u-.13)); l=85.5; hip=np.array([0,0,ZB+.008*math.cos(4*math.pi*u)]); R_=euler((l,rl,0)); ro=hip+R_@np.array([0,.054,-.012]); br=sm(.50,.63,u)*(1-sm(.73,.88,u)); hd=94*br; nk=(hd*1.+rl)/2
        o=dict(root=ro.tolist(),lean=l,roll=rl,bones={"neck01":[-3,nk,0],"head":[-3,nk,0]})
        for s,m,x in(("L",1,u),("R",-1,(u+.5)%1)):
            S=hip+R_@np.array([m*.205,-.025,.471]); g=lambda k:SW[k](x); f=un([g("f0"),g("f1"),g("f2")]); n=np.array([g("n0"),g("n1"),g("n2")]); n=un(n-f*(n@f)); S_=S*[m,1,1]
            w=2*math.pi*3*x; reach=1-sm(.20,.32,x)+sm(.86,1,x); o["flat"+s]=dict(at="room",p=[float(S_[0]+g("ox")),float(S_[1]-g("fw")),float(S_[2]-g("dn"))],n=n.tolist(),f=f.tolist()); o["pole"+s]=[g("p0"),g("p1"),g("p2")]
            o["bones"]["clavicle."+s]=[0,0,13*reach]; o["leg"+s]=dict(flex=9.6+3.8*math.sin(w),out=1,knee=10+5*math.cos(w+rad(50)),ankle=58+8*math.sin(w-rad(40)))
        return o
    FL_=.24
    # goggles with a strap and an open mouth: they show which way the face looks (29 Dec 2026: the face was an empty shape, nobody could see that he breathes)
    import pk; b=pk.b; HI=b.i["head"]; HP=b.R[HI][:3,3].copy(); HV=(pk.HEAD&pk.isb); b.reset(); HQ=1.09*(b.P[HV]-HP); EY=1.09*(np.mean([b.R[b.i["eye."+s_]][:3,3]*[m_,1,1] for s_,m_ in(("L",1),("R",-1))],0)-HP); near_=lambda x,z,r:float(HQ[np.hypot(np.abs(HQ[:,0])-x,HQ[:,2]-z)<r][:,1].min())
    ey_y=near_(EY[0],EY[2],.012); HB_=HQ[np.abs(HQ[:,2]-EY[2])<.012]; cy=float((HB_[:,1].min()+HB_[:,1].max())/2); RGO=[]
    for i in range(33):
        a_=2*math.pi*i/32-math.pi/2; d_=np.array([math.cos(a_),math.sin(a_)]); bk=(1+d_[1])/2; r_=float((HB_[:,:2]@d_-cy*d_[1]).max())+.004+.012*bk; RGO.append([r_*d_[0],cy+r_*d_[1],EY[2]+.012*bk])
    STR=[[x,y,z+h] for h in(-.009,.009) for x,y,z in RGO]; MZ=1.09*(1.6430-HP[2]); my=near_(0,MZ,.012); LE=lambda m_,k:[m_*(EY[0]+.10*k),ey_y+.006-k,EY[2]]; NS=lambda x,z:[x,near_(x,z,.006)-.006,z]; NZ0,NZ1=EY[2]-.012,EY[2]-.047   # the face of the film stands about 1 cm further out than in the sketch: lenses, nose and mouth come out by that much (30 Dec 2026: they lay under the skin)
    def lane(q,I):
        d=AT_S["u"]*6*FL_; o={f"f{i}":[-.72,-1.80+FL_*i+d%(2*FL_),ZW] for i in range(14)}; o_=b.M[HI][:3,3]; T_=b.M[HI][:3,:3]@b.R[HI][:3,:3].T; g=lambda v:(o_+T_@np.array(v,float)).tolist(); in_=.035*sm(.62,.80,float((T_@np.array([0.,1.,0.]))[2])); gi=lambda v:g(np.array(v,float)+[0,in_,0])   # face down: nose and mouth go into the head (30 Dec 2026, look 5v: they floated under the face as 2 black crumbs)
        return {**o,"h0":g([0,0,0]),"h1":g([0,1,0]),"h2":g([0,0,1]),"la":g(LE(1,0)),"lb":g(LE(1,.029)),"ra":g(LE(-1,0)),"rb":g(LE(-1,.029)),"ma":gi([0,my+.004,MZ]),"mb":gi([0,my-.011,MZ]),"n0":gi(NS(.011,NZ0)),"n1":gi(NS(.018,NZ1)),"n2":gi(NS(-.004,NZ1-.004))}
    GOG=[dict(name="goggle strap",shape="strap",size=[.004,2,*[round(float(x),5) for v in STR for x in v]],frame=[P("h0"),P("h1"),P("h2")],mat="iron",check=False),rod("goggle L",P("la"),P("lb"),.023,"iron",check=False),rod("goggle R",P("ra"),P("rb"),.023,"iron",check=False),rod("mouth",P("ma"),P("mb"),.0125,"iron",check=False),rod("nose 1",P("n0"),P("n1"),.0028,"iron",check=False),rod("nose 2",P("n1"),P("n2"),.0028,"iron",check=False)]
    # the pool: its top line stands at the height of the back; the head makes a wave, and behind that wave is a hollow with air for the mouth (29 Dec 2026)
    WP=[(-1.62,1.022),(-1.15,1.022),(-1.02,1.030),(-.93,1.046),(-.87,1.044),(-.81,1.006),(-.76,.950),(-.71,.924),(-.65,.919),(-.59,.935),(-.52,.973),(-.44,1.006),(-.34,1.022),(1.62,1.022)]; WX=-.60; WD=round(-WX*math.sin(rad(3)),4); WT=[v for y,z in WP for v in(y,round(z-WD,4))]
    POOL=[dict(name="water",shape="water",size=[.004,-.34,*WT],at=[WX,0,0],mat="water",check=False,in_view=False),dict(name="water top",shape="water",size=[.004,.010,*[v for y,z in WP for v in(y,round(z+.52*math.sin(rad(3)),4))]],at=[.52,0,0],mat="waterline",check=False,in_view=False)]   # the line runs in front of him: it shows which part of the face is in the air
    AT_S={"u":0.}; sw0=swm
    def swm2(u): AT_S["u"]=u; return sw0(u)
    CH["swimming"]=C_("Swimming","","lats front_delts triceps",84,3,[[0,"start"],[WC/2,"other","linear"],[WC,"end","linear"]],["start","end"],{},fn=swm2,parts=8,knots=121,us=[0,.125,.25,.375,.5,.625,.75,.875],at={"start":0,"other":.5,"end":1},env={"FA_LATS":"1","FA_FRONT":"1","FA_TRI":"1","FA_BARE":"1"},track=lane,place="free",hand="flat",
        machine=POOL+GOG+[rod("line",[-.72,-1.60,ZW],[-.72,1.60,ZW],.006,"iron",in_view=False)]+[rod(f"float {i}",P(f"f{i}",0,-.085,0),P(f"f{i}",0,.085,0),.030,"pad" if i%2 else "frame",in_view=False) for i in range(14)])
    # ==== side bend: the free hand lies flat on the hip bone (29 Dec 2026: it was a fist in the air beside the hip)
    hR,xR,aR=flat_on([.178,-.047,1.074],[-1,.45,-.20],[-.38,-.34,-.86]); D_=CH["dumbbell_side_bend"]; PS=D_["poses"]; PS["start"]={**PS["start"],"handR":hR,"handleR":xR,"fist_aimR":aR,"poleR":[1,.15,-.1],"bones":{**PS["start"].get("bones",{}),**flatf("R")}}; PS["end"]={**PS["end"],"handR":[hR[0]+.024,hR[1],hR[2]],"bones":{**PS["end"].get("bones",{}),**flatf("R")}}
