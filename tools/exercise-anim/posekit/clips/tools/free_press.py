import os
"""free_press.py: curls and presses with plates, dumbbells and a bar (28 Dec 2026), for free.py. Cards of groups J and K of REVIEW-2026-12-27/experts/new2.md. The working side is the left one."""
import math, numpy as np
from free_machines import box,rod,P,two,seat,back,SEATED
from free_hinge import root,shs,hips,sm
from free_legs import heel
rad=math.radians; un=lambda v:np.asarray(v,float)/np.linalg.norm(v)
W=lambda q,s:(np.array(q["hand."+s][:3])*[1 if s=="L" else -1,1,1],un(np.array(q["hand."+s][3:6])*[1 if s=="L" else -1,1,1]))
wrist=lambda I,s:np.asarray(I[s]["wrist"],float); elb=lambda I,s:np.asarray(I[s]["elbow"],float); sho=lambda I:(np.asarray(I["L"]["sh"],float)+I["R"]["sh"])/2
ways=lambda K,u:next(x+(y-x)*sm(a,b,u) for (a,x),(b,y) in zip(K,K[1:]) if u<=b+1e-9)   # soft way through (time, value), still at every key
def add(CH,C_,LEG,NECK):
    SE=["start","end"]; U=lambda a,b,c,d:[[0,"start"],[a,"end"],[a+b,"end"],[a+b+c,"start"],[a+b+c+d,"start"]]; J=lambda n:[f"p{i}" for i in range(n)]; AT={"start":0,"end":1}; G=lambda f,n:{f"p{i}":f(i/(n-1)) for i in range(n)}; FR=dict(place="free",hand="bar")
    ST=dict(root=root(0,.984,1),lean=1,foot=[.125,0,.074,0,0,8,0],knee=[.10,-1,0]); S1=shs(0,.984,1)
    d_=lambda a:np.array([-math.sin(rad(a)),-math.cos(rad(a))])   # (y, z): a degrees forward of straight down
    # ---- one arm over the back of a steep bench, he stands behind it
    hy,hz=hips(15,12,.13); LN=39; AR=30; AU=AR-float(os.environ.get('AUD','13')); NB=float(os.environ.get('NB','.113')); Sb=shs(hy,hz,LN); dn=d_(AR); nb=np.array([math.cos(rad(AR)),-math.sin(rad(AR))]); top_=Sb+dn*.070+nb*NB;   # AU = the upper arm hangs steeper than the pad: it gets thinner to the elbow, so its back side lies flat (29 Dec 2026: the elbow stood 3-5 cm off the pad)
    XB=.285; pc=top_+dn*.43; E0=Sb+dn*.272
    from free_hand import flat; RH_=flat("R",[-(XB-.143),*(top_+dn*.31-nb*.03).tolist()],[-1,0,0],[0,*dn.tolist()],(8,10,6))
    def ib(u): b=rad(AU+30+106*u); return dict(root=root(hy,hz,LN),lean=LN,footL=[.15,-.02,.074,0,0,8,0],footR=[-.17,.02,.074,0,0,-10,0],knee=[.12,-1,0],upperL=[-.05,-math.sin(rad(AU)),-math.cos(rad(AU))],foreL=[-.03,-math.sin(b),-math.cos(b)],handleL=[1,0,0],**RH_[0],poleR=[1,.35,-.2],bones={**NECK,"neck01":[-4,0,0],"head":[-5,0,0],**RH_[1]})   # the free hand lies on the side of the backrest (card: free hand on the bench)
    low=top_+dn*.86
    CH["incline_bench_preacher_curl"]=C_("Incline Bench Preacher Curl","biceps","forearms",36,10,U(1.1,.8,2.8,.2),J(7),G(ib,7),at=AT,env={"FA_BIC":"1","FA_FORE":"1","FA_ONE_SIDE":"L"},props={"db_L":{"type":"dumbbell","lead":True}},draw="dbL",**FR,
        machine=[(lambda p:{**p,**{k:[p[k][0]+XB,*p[k][1:]] for k in("at","a","b") if k in p}})(p) for p in [box("backrest",[.28,.86,.07],[0,*pc.round(4).tolist()],90-AR,"pad"),box("seat",[.32,.40,.07],[0,float(low[0])-.24,.415],0,"pad"),box("rail",[.08,.95,.06],[0,float(low[0])+.02,.33]),box("post",[.07,.07,.30],[0,float(low[0])-.32,.15]),box("rear post",[.07,.07,.30],[0,float(low[0])+.40,.15]),rod("strut",[0,float(low[0])+.36,.34],[0,*(pc+nb*.04).round(4).tolist()],.020),box("front foot",[.50,.08,.05],[0,float(low[0])-.32,.025]),box("rear foot",[.18,.08,.05],[0,float(low[0])+.40,.025])]])
    # ---- waiter curl: the palms are a tray under the top end of the dumbbell
    TU={f"finger1-{j}.L":(x if isinstance(x,list) else [x,0,0]) for j,x in enumerate(__import__("json").load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/thumbup.json"))["angles"]["1"],1)}   # the thumbs stand up against the sides of the top end (thumbup.py, 29 Dec 2026: before, they pointed out and held nothing)
    def wa(u):
        a=11+2.1*u; b=28+95.4*u; e=S1+np.array([-.022,0])+.264*d_(a); w=e+.2515*d_(a+b); return dict(ST,flat=dict(at="room",p=[.064,float(w[0])-.070,float(w[1])+.030],n=[0,0,1],f=[-.22,-1,0]),pole=[1.32-.66*u,-.8,-.6],bones={**NECK,"clavicle.L":[0,-14,0],**TU})
    def wt(q,I): a,b=W(q,"L")[0],W(q,"R")[0]; m=(a+b)/2; g=lambda k:(m+[0,0,k]).tolist(); return {"a":g(-.0005),"b":g(.0615),"c":g(-.1415),"d":g(-.2035)}   # the top end lies on the palms (29 Dec 2026: it floated 2.7 cm over them)
    CH["waiter_curl"]=C_("Waiter Curl","biceps","forearms",35,8,U(1.1,.8,2.1,.2),J(7),G(wa,7),at=AT,env={"FA_BIC":"1","FA_FORE":"1","FA_FORE_TOP":"low"},track=wt,place="free",hand="flat",machine=[rod("top end",P("a"),P("b"),.0895,"iron"),rod("handle",P("a"),P("c"),.016,"chrome"),rod("low end",P("c"),P("d"),.074,"iron")])
    # ---- plates held by their sides: the plate stays in one line with the forearms
    def plate(R,far=0.,n_=0.,t=.017,tilt=0.,**kw):   # tilt = degrees the plate hangs to the palm side of the forearms
        def f(q,I):
            a,b=W(q,"L")[0],W(q,"R")[0]; m=(a+b)/2; w=(wrist(I,"L")+wrist(I,"R"))/2*[0,1,1]; e=(elb(I,"L")+elb(I,"R"))/2*[0,1,1]; f_=un(w-e); n=np.array([0,f_[2],-f_[1]]); ct_,st_=math.cos(rad(tilt)),math.sin(rad(tilt)); f_,n=ct_*f_-st_*n,ct_*n+st_*f_; c=m+f_*far+n*n_; g=lambda k:(c+n*k).tolist(); return {"a":g(-t),"b":g(t),"c":g(-t-.003),"d":g(t+.003)}
        return dict(track=f,machine=[rod("plate",P("a"),P("b"),R,"iron",**kw),rod("hub",P("c"),P("d"),.030,"chrome",**kw)])
    def pc_(u):
        a=14+1*u; b=14+115*u; e=S1+.272*d_(a); h=e+(.3335+.0045*u)*d_(a+b); f=d_(a+b); return dict(ST,flat=dict(at="room",p=[.178,*h.tolist()],n=[-1,0,0],f=[0,*f.tolist()]),pole=[.23,-1,-.6],bones={**NECK,"clavicle.L":[0,-12,0]})
    CH["plate_curl"]=C_("Plate Curl","biceps","forearms",35,8,U(1.1,.8,2.1,.2),J(7),G(pc_,7),at=AT,env={"FA_BIC":"1"},place="free",hand="loose",**plate(.170,-.01))
    def pr_(u):
        a=16+1*u; b=5+121*u; e=S1+.272*d_(a); f=d_(a+b); fp=d_(a+b-TL_); M,_=pin(fp,[-fp[1],fp[0]]); h=np.array([PX,*(e+(.2645-.0170*u)*f).tolist()])+M@HC_; return dict(ST,hand=h.tolist(),handle=(M@np.array([-.06744,.29604,.95279])).tolist(),fist_aim=(-un(M@HC_)).tolist(),pole=[.86-.36*u,-1,-.6],bones={**NECK,"clavicle.L":[0,-12,0],**{f"finger{k}-{j}.L":(x if isinstance(x,list) else [x,0,0]) for k,v in PN_["angles"].items() for j,x in enumerate(v,1)}})
    # the plate is pinched near its top edge at 10 and 2 o'clock: fingers on the front face, thumbs behind (hinge/pinch.json, 28 Dec 2026: before, no thumb held it)
    import json; PN_=json.load(open("D:/Brain/Projects/mettleup-exercise-clips/clips-2026-12-25/hinge/"+os.environ.get("PNF","pinch14")+".json")); HC_=np.array([.03422,.10568,.00125]); PSI=15.; PX=.170; TL_=float(os.environ.get("PTL","8"))
    def pin(f,n):
        m,d=(np.array(PN_[k],float) for k in("m","d")); d=un(d-m*(m@d)); N=np.array([0,*n],float); D=un(np.array([-math.sin(rad(PSI)),*(math.cos(rad(PSI))*np.array(f,float))])); M=np.stack([N,D,np.cross(N,D)],1)@np.stack([m,d,np.cross(m,d)],1).T; v=M@(np.array(PN_["p"])-HC_); return M,(float(v[0]),float(v[1:]@np.array(f)),float(v[1:]@np.array(n)))
    _,(tx_,tf_,tn_)=pin((0.,-1.),(1.,0.)); print("plate: tips at x",round(PX+float((_@HC_)[0])+tx_,3),"far",round(tf_,3),"n",round(tn_,3))
    CH["plate_reverse_curl"]=C_("Plate Reverse Curl","forearms","biceps",52,8,U(1.1,.8,2.1,.2),J(7),G(pr_,7),at=AT,env={"FA_BIC":"1","FA_FORE":"1"},place="free",hand="bar",**plate(.150,tf_+.033,-tn_,.0205,TL_,held=True))
    # a plate held at its two sides, 3 and 9 o'clock: the four fingers lie on the back face, the thumb on the front face (29 Dec 2026: before, two flat hands only pressed on the rim)
    PSS=float(os.environ.get("PSS","22")); TX=float(os.environ.get("PTX",".114"))
    def side(f,n):
        m,d=(np.array(PN_[k],float) for k in("m","d")); d=un(d-m*(m@d)); N=np.array([0,*n],float); D=un(np.array([-math.sin(rad(PSS)),*(math.cos(rad(PSS))*np.array(f,float))])); M=np.stack([N,D,np.cross(N,D)],1)@np.stack([m,d,np.cross(m,d)],1).T; v=M@(np.array(PN_["p"])-HC_); return M,(float(v[0]),float(v[1:]@np.array(f)),float(v[1:]@np.array(n)))
    def held(e,f,L):   # e = elbow, f = way of the forearm (y, z), L = elbow to wrist: the hand of a plate in one line with the forearm
        M,(tx,_,_)=side(f,[f[1],-f[0]]); w=np.array([TX-tx-float((M@HC_)[0]),*(e+L*f).tolist()]); h=w+M@HC_; return dict(hand=h.tolist(),handle=(M@np.array([-.06744,.29604,.95279])).tolist(),fist_aim=(-un(M@HC_)).tolist())
    PF_={f"finger{k}-{j}.L":(x if isinstance(x,list) else [x,0,0]) for k,v in PN_["angles"].items() for j,x in enumerate(v,1)}; _,(tx2,tf2,tn2)=side((0.,-1.),(-1.,0.)); print("plate side: wrist to tips",round(tx2,3),round(tf2,3),round(tn2,3))
    def pc2_(u): a=16-5*u; b=9+117*u; e=S1+.272*d_(a); return dict(ST,**held(e,d_(a+b),.265-.006*u),pole=[.86-.36*u,-1,-.6],bones={**NECK,"clavicle.L":[0,-12,0],**PF_})
    CH["plate_curl"]=C_("Plate Curl","biceps","forearms",35,8,U(1.1,.8,2.1,.2),J(7),G(pc2_,7),at=AT,env={"FA_BIC":"1","FA_FORE":"1","FA_FORE_TOP":"low"},place="free",hand="bar",**plate(.168,tf2-.030,tn2+.003,.0205,0.,held=True))
    def fr_(u):
        a=16+84*u; f=d_(a+14); e=S1+.272*d_(a); return dict(ST,**held(e,f,.261+.010*u),pole=[.60,-.6,-.6-.4*u],bones={**NECK,**PF_})
    CH["plate_front_raise"]=C_("Plate Front Raise","front_delts","chest",34,34,U(1.1,.7,2.3,.2),J(7),G(fr_,7),at=AT,env={"FA_FRONT":"1"},place="free",hand="bar",**plate(.168,tf2-.030,tn2+.003,.0205,0.,held=True))
    # ---- on a flat bench
    LN={**NECK,"neck01":[-10,0,0],"head":[4,0,0]}; BF=.44; rF=[0,.0,BF+.105]; SB=np.array([.483-.0,rF[2]+.079]); LG=dict(foot=[.22,-.49,.074,0,0,10,0],knee=[.12,-.6,1])
    BN=[back(90,rF,1.10,.070,.30,.28),box("bench rail",[.08,1.0,.05],[0,.30,BF-.105])]+[p for n,y in(("front",-.12),("rear",.72)) for p in(box("bench post "+n,[.07,.07,BF-.13],[0,y,(BF-.13)/2]),box("bench foot "+n,[.46,.08,.04],[0,y,.02]))]
    D=[[0,"start"],[2.6,"end"],[2.8,"end"],[3.9,"start"],[4.3,"start"]]
    def jm(u): return dict(root=rF,lean=-90,**LG,hand=[.205,float(SB[0])+.050*u,float(SB[1])+.6425-.3475*u],handle=[-1,0,0],pole=[.62,.12,-.8],bones=LN)
    jt=lambda q,I:{"m":[0,*W(q,"L")[0][1:].tolist()]}; zs=float(SB[1])+.6425-.3475-.030; ys=float(SB[0])+.05
    CH["jm_press"]=C_("JM Press","triceps","chest front_delts",72,14,D,J(7),G(jm,7),at=AT,env={"FA_TRI":"1"},track=jt,**FR,
        machine=BN+[rod("bar",P("m",-.66,0,0),P("m",.66,0,0),.014,"chrome",held=True)]+two(lambda s,m:rod("sleeve "+s,P("m",m*.66,0,0),P("m",m*.98,0,0),.025,"chrome"))+two(lambda s,m:rod("plate "+s,P("m",m*.68,0,0),P("m",m*.72,0,0),.16,"iron"))+two(lambda s,m:box("upright "+s,[.06,.08,1.35],[m*.60,ys+.42,.675]))+two(lambda s,m:box("upright 2 "+s,[.06,.08,1.35],[m*.60,ys-.42,.675]))+two(lambda s,m:rod("safety bar "+s,[m*.60,ys-.42,zs-.022],[m*.60,ys+.42,zs-.022],.022,"chrome"))+two(lambda s,m:box("rack foot "+s,[.08,1.00,.05],[m*.60,ys,.025]))+[box("rack top",[1.26,.06,.06],[0,ys+.42,1.32])])
    def ta(u):
        a0,a1=un(np.array([.155,0,1.])),un(np.array([.855,-.417,.31])); w=math.acos(float(a0@a1)); d=(math.sin((1-u)*w)*a0+math.sin(u*w)*a1)/math.sin(w); al=math.asin((.208+.273*float(d[0]))/.4644)-rad(20.15); return dict(root=rF,lean=-90,**LG,upper=d.tolist(),fore=[-math.sin(al),.0,math.cos(al)],handle=[-math.cos(al),0,-math.sin(al)],square=True,bones=LN)
    CH["tate_press"]=C_("Tate Press","triceps","",150,24,[[0,"start"],[2.2,"end"],[2.6,"end"],[3.7,"start"],[4.0,"start"]],J(9),G(ta,9),at=AT,env={"FA_TRI":"1"},props={"db_L":{"type":"dumbbell","lead":True},"db_R":{"type":"dumbbell","lead":True}},draw="db",machine=BN,**FR)
    # ---- landmine press with the left arm, left foot back
    BL=1.94; ls=lambda u:11+2.5*u; hp=lambda u:(.06-.090*u,.955+.029*u); S0=shs(*hp(0),ls(0)); h0=np.array([S0[0]-.205,S0[1]+.025]); PV=np.array([0.,.055]); a0=math.asin((h0[1]-PV[1])/BL); PV[0]=h0[0]-BL*math.cos(a0); S1_=shs(*hp(1),ls(1))
    a1=a0
    while float(np.hypot(*(PV+BL*np.array([math.cos(a1),math.sin(a1)])-S1_)))<.681: a1+=.0005   # the bar goes up until the arm is long
    LEN_=lambda a:PV+BL*np.array([math.cos(a),math.sin(a)])
    def lm(u):
        a=a0+(a1-a0)*u; h=LEN_(a); return dict(root=root(*hp(u),ls(u)),lean=ls(u),footR=[-.12,-.165,.074,0,0,-6,0],kneeR=[-.10,-1,0],footL=heel(26+4*u,6,.13,0.,.47),kneeL=[.10,-1,-.2],handL=[.245-.065*u,*h.tolist()],handleL=[0,math.cos(a),math.sin(a)],poleL=[.35-.05*(1-u),.05-.25*u,-1],armR=dict(up=10,fwd=8,bend=16),handleR=[0,-1,0],poleR=[.4,-.9,0],bones={**NECK,"clavicle.L":[0,-8*u,15*u]})
    def lt(q,I): h=W(q,"L")[0]; p=np.array([h[0],PV[0],PV[1]]); d=un(p-h); g=lambda k:(h+d*k).tolist(); return {"e":g(-.055),"s":g(.37),"j":p.tolist(),"c":g(.12),"c2":g(.14),"p":g(.145),"q":g(.18)}
    CH["landmine_press"]=C_("Landmine Press","front_delts","chest triceps",-30,12,U(1.1,.4,2.1,.2),J(9),G(lm,9),at=AT,armroll=.9,env={"FA_CAP":"1","FA_TRI":"0","FA_ONE_SIDE":"L"},track=lt,**FR,
        machine=[rod("bar",P("s"),P("j"),.014,"chrome"),rod("sleeve",P("e"),P("s"),.0245,"chrome",hold="L"),rod("collar",P("c"),P("c2"),.036,"chrome"),rod("plate",P("p"),P("q"),.105,"iron"),box("floor joint",[.30,.34,.03],[.20,float(PV[0])-.02,.015]),box("joint",[.07,.09,.06],[.20,float(PV[0])-.02,.055])])
    # ---- push press: dip, drive, press, hold, lower with soft knees
    import os as os_, json as js_; T=5.4; PPV=js_.loads(os_.environ.get("PPV","[0.120,0.116,0.05,0.24,0.300,20,26,-3,0,5,0.142,0.018]")); RB,RZ,RP,RG,RC,HB_=PPV[0],PPV[1],PPV[2:4],PPV[4],PPV[5],PPV[6]; AI=PPV[7:10]; BF_,DY_=PPV[10:12]   # BF_ = bar before the shoulder joint past the face, DY_ = hips back in the dip (30 Dec, look 5v: 8.5 cm back and 7 cm forward made a loop)
   
    # the bar rests on the front of the shoulders (RB forward, RZ up from the shoulder joint), the shoulders come forward (RC deg) and the elbows are under the bar or a little in front of it (Catalyst Athletics, CrossFit; look 5q)
    def pp(u):
        t=u*T; k=[(0,.990),(.35,.990),(.85,.864),(1.29,.990),(3.0,.990),(3.9,.990),(4.35,.955),(4.9,.990),(T,.990)]; hz=ways(k,t); hy=.010+DY_*(.991-hz)/.127; l=2-0*t; s=shs(hy,hz,l); by=ways([(0,-RB),(.86,-RB),(1.18,-BF_+.002),(1.40,-BF_),(1.95,.030),(2.9,.030),(3.55,-BF_),(3.92,-BF_+.002),(4.25,-RB),(T,-RB)],t); bz=ways([(0,RZ),(.88,RZ),(2.0,.694),(2.9,.694),(4.25,RZ),(T,RZ)],t); m=min(1,max(0,(bz-.088)/.598)); hb=math.sin(math.pi*min(1,1.1*m**.6))
        r=max(0,1-m/.30); r=r*r*(3-2*r); po=[RP[0]+(.2-RP[0])*(1-r)**2,RP[1]+(.8-RP[1])*(1-r)**2,-1+.6*m**2]; h=np.array([RG,float(s[0])+by,float(s[1])+bz])
        al=ways([(0,AI[0]),(.98,AI[0]),(1.35,AI[1]),(2.0,AI[2]),(2.9,AI[2]),(3.62,AI[1]),(4.12,AI[0]),(T,AI[0])],t)
        return dict(root=root(hy,hz,l),lean=l,foot=[.15,0,.074,0,0,12,0],knee=[.20,-1,0],hand=h.tolist(),handle=[-1,0,0],fist_aim=[0,math.sin(math.radians(al)),-math.cos(math.radians(al))],pole=po,bones={**NECK,"neck01":[-HB_*hb,0,0],"head":[-HB_*hb,0,0],"clavicle.L":[2*(1-m)+(RC-2)*r,0,6+8*m-6*r]})
    CH["push_press"]=C_("Push Press","front_delts","triceps side_delts quads",42,8,[[0,"start"],[.85,"low","linear"],[2.4,"top","linear"],[T,"end","linear"]],SE,{},fn=pp,parts=8,knots=109,us=[0,.6/T,.85/T,1.1/T,1.5/T,1.95/T,3.2/T,3.9/T,4.35/T,1],at={"start":0,"low":.85/T,"top":2.4/T,"end":1},armroll=.9,env={"FA_FRONT":"1","FA_CAP":"1",**LEG},track=lambda q,I:{"m":[0,*W(q,"L")[0][1:].tolist()]},**FR,
        machine=[rod("bar",P("m",-.66,0,0),P("m",.66,0,0),.014,"chrome",held=True)]+two(lambda s,m:rod("sleeve "+s,P("m",m*.66,0,0),P("m",m*.98,0,0),.025,"chrome"))+two(lambda s,m:rod("plate "+s,P("m",m*.68,0,0),P("m",m*.72,0,0),.16,"iron")))
    # ---- Svend press: two small plates between the palms
    def sv(u): y=float(S1[0])-.235-.346*u; z=float(S1[1])-.150+.105*u; return dict(ST,flat=dict(at="room",p=[.0215,y,z],n=[-1,0,0],f=[0,-1,.0]),pole=[1,-.05,-.62],bones=NECK)
    CH["svend_press"]=C_("Svend Press","chest","front_delts triceps",35,8,U(2.0,.8,2.0,.3),J(7),G(sv,7),at=AT,env={"FA_FRONT":"1"},track=lambda q,I:{"m":[0,float(W(q,"L")[0][1])-.032,float(W(q,"L")[0][2])]},place="free",hand="flat",flathand="closedhand",machine=[rod("plate L",P("m",.0025,0,0),P("m",.020,0,0),.100,"iron"),rod("plate R",P("m",-.020,0,0),P("m",-.0025,0,0),.100,"iron"),rod("between",P("m",-.0025,0,0),P("m",.0025,0,0),.092,"frame")])
